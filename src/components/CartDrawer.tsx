import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  LogIn,
  MapPin,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { getLocalizedProductText, TRANSLATIONS, type Language } from '../i18n/translations';
import type {
  AgeSizeKey,
  AuthUserProfile,
  CartItem,
  DeliveryMethod,
  Order,
  PaymentProvider,
  Product,
  PromoCode,
} from '../types/store';
import {
  formatUZS,
  splitAddressAndMapsUrl,
  STORE_GOOGLE_MAPS_URL,
  STORE_YANDEX_MAPS_URL,
} from '../utils/format';
import { PaymentBrandMark } from './PaymentBadges';
import { SafeImage } from './SafeImage';
import { OrderConfirmModal } from './OrderConfirmModal';

const LocationPickerModal = lazy(() =>
  import('./LocationPickerModal').then((m) => ({ default: m.LocationPickerModal })),
);

interface CartDrawerProps {
  lang: Language;
  isOpen: boolean;
  cart: CartItem[];
  products: Product[];
  promos: PromoCode[];
  user: AuthUserProfile | null;
  isSigningIn?: boolean;
  pendingTgAuthUrl?: string | null;
  onSignInGoogle: () => void;
  onSaveContact?: (contact: {
    displayName: string;
    phone: string;
    defaultAddress: string;
  }) => Promise<void> | void;
  onOpenAssistant?: () => void;
  onClose: () => void;
  onUpdateQty: (productId: string, size: AgeSizeKey, delta: number) => void;
  onRemoveItem: (productId: string, size: AgeSizeKey) => void;
  onCheckOrderStatus?: (orderId: string) => Promise<Order>;
  onPlaceOrder: (payload: {
    customerName: string;
    phone: string;
    deliveryMethod: DeliveryMethod;
    address: string;
    paymentProvider: PaymentProvider;
    promoCode?: string;
    discountUzs: number;
    totalUzs: number;
  }) => Promise<Order> | Order;
}

const DEFAULT_QR_CARD_NUMBER = '8888 0124 6579 5503';

export function CartDrawer({
  lang,
  isOpen,
  cart,
  products,
  promos,
  user,
  isSigningIn = false,
  pendingTgAuthUrl = null,
  onSignInGoogle,
  onSaveContact,
  onOpenAssistant,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onCheckOrderStatus,
  onPlaceOrder,
}: CartDrawerProps) {
  const t = TRANSLATIONS[lang];

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<PromoCode | null>(null);
  const [promoError, setPromoError] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('courier');
  const [address, setAddress] = useState('');
  const paymentProvider: PaymentProvider = 'QR';
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [copiedField, setCopiedField] = useState<'card' | 'orderId' | null>(null);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string;
    phone?: string;
    address?: string;
  }>({});

  const handleCopyText = (field: 'card' | 'orderId', value: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedField(field);
    setTimeout(() => {
      setCopiedField((prev) => (prev === field ? null : prev));
    }, 2000);
  };

  // Pre-fill saved profile contact details when drawer opens or user logs in
  useEffect(() => {
    if (!user) return;
    setCustomerName((prev) => (prev.trim() === '' && user.displayName ? user.displayName : prev));
    setPhone((prev) =>
      (prev.trim() === '' || prev.trim() === '+998') && user.phone ? user.phone : prev,
    );
    setAddress((prev) =>
      prev.trim() === '' && user.defaultAddress ? user.defaultAddress : prev,
    );
  }, [user, isOpen]);

  if (!isOpen) return null;

  const enrichedItems = cart
    .map((item) => {
      const product = products.find((p) => p.id === item.productId);
      return product ? { ...item, product } : null;
    })
    .filter((entry): entry is CartItem & { product: Product } => entry !== null);

  const subtotalUzs = enrichedItems.reduce(
    (sum, item) => sum + item.product.priceUzs * item.quantity,
    0,
  );

  const discountUzs = appliedPromo
    ? appliedPromo.type === 'percent'
      ? Math.round((subtotalUzs * appliedPromo.value) / 100)
      : Math.min(appliedPromo.value, subtotalUzs)
    : 0;

  const deliveryFeeUzs = 0;
  const totalUzs = Math.max(0, subtotalUzs - discountUzs + deliveryFeeUzs);

  const handleApplyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    const now = Date.now();
    const match = promos.find((p) => {
      if (p.code.toUpperCase() !== code || !p.active) return false;
      if (!p.expiresAt) return true;
      const expMs = Date.parse(`${p.expiresAt.trim()}T23:59:59Z`);
      return Number.isNaN(expMs) ? true : expMs >= now;
    });
    if (match) {
      setAppliedPromo(match);
      setPromoError('');
    } else {
      setAppliedPromo(null);
      setPromoError(t.cart.promoInvalid);
    }
  };

  const isGoogleVerified = Boolean(
    user && user.email && (user.provider === 'google' || user.googleLinked),
  );
  const isTelegramUnlinked = Boolean(user && user.provider === 'telegram' && !isGoogleVerified);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (enrichedItems.length === 0 || isSubmitting || !isGoogleVerified || !user) return;

    const cleanName = customerName.trim();
    const cleanPhone = phone.trim();
    const phoneDigits = cleanPhone.replace(/\D/g, '');
    const cleanAddress = address.trim();

    const nextErrors: { name?: string; phone?: string; address?: string } = {};
    if (cleanName.length < 2) {
      nextErrors.name = t.cart.nameRequiredError;
    }
    if (phoneDigits.length < 9 || phoneDigits.length > 15) {
      nextErrors.phone = t.cart.phoneRequiredError;
    }
    if (deliveryMethod === 'courier' && cleanAddress.length < 5) {
      nextErrors.address = t.cart.addressRequiredError;
    }

    if (nextErrors.name || nextErrors.phone || nextErrors.address) {
      setFieldErrors(nextErrors);
      setSubmitError('');
      return;
    }

    setFieldErrors({});
    setSubmitError('');
    setIsConfirmModalOpen(true);
  };

  const handleConfirmOrder = async () => {
    if (enrichedItems.length === 0 || isSubmitting || !isGoogleVerified || !user) return;

    const cleanName = customerName.trim();
    const cleanPhone = phone.trim();
    const cleanAddress = address.trim();

    setSubmitError('');
    setIsSubmitting(true);

    try {
      const resolvedAddress =
        deliveryMethod === 'courier' ? cleanAddress : t.cart.pickupAddress;

      const created = await onPlaceOrder({
        customerName: cleanName,
        phone: cleanPhone,
        deliveryMethod,
        address: resolvedAddress,
        paymentProvider,
        promoCode: appliedPromo?.code,
        discountUzs,
        totalUzs,
      });

      if (onSaveContact) {
        void Promise.resolve(
          onSaveContact({
            displayName: cleanName,
            phone: cleanPhone,
            defaultAddress:
              deliveryMethod === 'courier' ? cleanAddress : user.defaultAddress || '',
          }),
        ).catch(() => {});
      }

      setIsConfirmModalOpen(false);
      setConfirmedOrder(created);
      setAppliedPromo(null);
      setPromoInput('');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCloseDrawer = () => {
    setIsConfirmModalOpen(false);
    setConfirmedOrder(null);
    setSubmitError('');
    setFieldErrors({});
    onClose();
  };

  const parsedOrderAddress = confirmedOrder
    ? splitAddressAndMapsUrl(confirmedOrder.address)
    : null;
  const parsedDraftAddress = splitAddressAndMapsUrl(address);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={t.cart.title}
    >
      <div
        className="fixed inset-0 bg-zinc-950/50 backdrop-blur-xs mg-backdrop-enter"
        onClick={handleCloseDrawer}
      />

      <div className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-l border-zinc-200 shadow-2xl mg-drawer-enter">
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-rose-600" />
            <h2 className="font-display text-lg font-bold text-zinc-950">
              {t.cart.title}
            </h2>
            <span className="text-xs font-mono text-zinc-500 tabular-nums">
              ({enrichedItems.reduce((sum, i) => sum + i.quantity, 0)})
            </span>
          </div>
          <button
            type="button"
            onClick={handleCloseDrawer}
            aria-label={t.sizeGuide.close}
            className="w-11 h-11 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {confirmedOrder ? (
          (() => {
            const isPaid = confirmedOrder.status === 'paid' || confirmedOrder.status === 'shipped';
            const isCancelled =
              confirmedOrder.status === 'cancelled' || confirmedOrder.status === 'refunded';
            const isUnpaid = !isPaid && !isCancelled;
            const vp = confirmedOrder.verificationProgress;
            const qrCard = confirmedOrder.qrCardNumber || DEFAULT_QR_CARD_NUMBER;

            return (
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
                <div className="space-y-1.5 text-center">
                  {isCancelled ? (
                    <XCircle className="w-10 h-10 text-rose-600 mx-auto" strokeWidth={1.75} />
                  ) : (
                    <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" strokeWidth={1.75} />
                  )}
                  <h3 className="font-display text-lg sm:text-xl font-bold text-zinc-950">
                    {t.cart.confirmedTitle(
                      confirmedOrder.id.length > 14
                        ? confirmedOrder.id.slice(0, 8)
                        : confirmedOrder.id,
                    )}
                  </h3>
                  <p className="text-xs text-zinc-600">
                    {t.cart.confirmedDesc(
                      confirmedOrder.paymentProvider === 'QR'
                        ? t.admin.qrPaymentLabel
                        : confirmedOrder.paymentProvider,
                    )}
                  </p>
                </div>

                <div className="border border-zinc-200 rounded-xl p-4 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-100">
                    <PaymentBrandMark provider={confirmedOrder.paymentProvider} size="md" />
                    <span
                      className={`text-xs font-semibold text-right ${
                        isPaid
                          ? 'text-emerald-700'
                          : isCancelled
                          ? 'text-rose-600'
                          : 'text-amber-700'
                      }`}
                    >
                      {isPaid
                        ? t.cart.paymentStatusPaid
                        : isCancelled
                        ? t.cart.paymentStatusCancelled
                        : vp?.receiptSubmitted
                        ? t.cart.receiptReviewStatus(vp.approvedCount, vp.requiredCount)
                        : t.cart.awaitingReceiptStatus}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">{t.cart.customer}</span>
                    <span className="font-medium text-zinc-900">{confirmedOrder.customerName}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">{t.cart.phone}</span>
                    <span className="font-mono text-zinc-900">{confirmedOrder.phone}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-zinc-500">{t.cart.delivery}</span>
                    {confirmedOrder.deliveryMethod === 'pickup' ? (
                      <a
                        href={STORE_GOOGLE_MAPS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-rose-600 hover:text-rose-700 underline underline-offset-2 text-right inline-flex items-center gap-1"
                      >
                        <span>{confirmedOrder.address}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" />
                      </a>
                    ) : parsedOrderAddress?.mapsUrl ? (
                      <div className="text-right space-y-0.5">
                        <div className="font-medium text-zinc-900">{parsedOrderAddress.displayAddress}</div>
                        <a
                          href={parsedOrderAddress.mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700"
                        >
                          <MapPin className="w-3 h-3" />
                          <span>{t.mapPicker.openPinnedMap}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    ) : (
                      <span className="font-medium text-zinc-900 text-right">{confirmedOrder.address}</span>
                    )}
                  </div>
                  <div className="flex justify-between pt-2 border-t border-zinc-100 font-bold">
                    <span className="text-zinc-950">{t.cart.total}</span>
                    <span className="text-rose-600 tabular-nums">
                      {formatUZS(confirmedOrder.totalUzs, lang)}
                    </span>
                  </div>
                </div>

                {isCancelled && confirmedOrder.rejectionReason && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                    {confirmedOrder.rejectionReason}
                  </div>
                )}

                {isUnpaid && (
                  <div className="border border-rose-200 bg-rose-50/30 rounded-2xl p-4 space-y-3.5">
                    <div className="flex items-start gap-2.5">
                      <QrCode className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-zinc-950">{t.cart.qrScanTitle}</div>
                        <p className="text-[11px] text-zinc-600 leading-relaxed">
                          {t.cart.qrScanHint}
                        </p>
                      </div>
                    </div>

                    <div className="bg-white border border-zinc-200 rounded-xl p-3 flex justify-center">
                      <img
                        src="/assets/payment-qr.webp"
                        alt="Marvarid Girls QR"
                        loading="eager"
                        className="w-full max-w-[230px] h-auto rounded-lg object-contain"
                      />
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2 bg-white border border-zinc-200 rounded-lg px-3 py-2">
                        <div className="min-w-0">
                          <div className="text-[10px] text-zinc-500">{t.cart.qrCardLabel}</div>
                          <div className="font-mono font-semibold text-zinc-950 truncate">
                            {qrCard}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText('card', qrCard.replace(/\s+/g, ''))}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 hover:border-zinc-900 text-[11px] font-semibold text-zinc-800 shrink-0 cursor-pointer"
                        >
                          {copiedField === 'card' ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedField === 'card' ? t.cart.copiedBtn : t.cart.copyBtn}</span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 bg-white border border-zinc-200 rounded-lg px-3 py-2">
                        <div className="min-w-0">
                          <div className="text-[10px] text-zinc-500">{t.cart.qrOrderIdLabel}</div>
                          <div className="font-mono font-semibold text-zinc-950 truncate">
                            {confirmedOrder.id}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopyText('orderId', confirmedOrder.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-zinc-200 hover:border-zinc-900 text-[11px] font-semibold text-zinc-800 shrink-0 cursor-pointer"
                        >
                          {copiedField === 'orderId' ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedField === 'orderId' ? t.cart.copiedBtn : t.cart.copyBtn}</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <a
                        href={
                          confirmedOrder.telegramReceiptUrl ||
                          `https://t.me/marvarid_gurlsbot?start=pay_${encodeURIComponent(confirmedOrder.id)}`
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <span>{t.cart.sendReceiptTgBtn}</span>
                        <ExternalLink className="w-4 h-4 shrink-0" />
                      </a>

                      <a
                        href="/assets/payment-qr.pdf"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2 px-3 rounded-lg border border-zinc-200 bg-white hover:border-zinc-400 text-zinc-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <span>{t.cart.downloadQrPdfBtn}</span>
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    </div>
                  </div>
                )}

                {onCheckOrderStatus && isUnpaid && (
                  <button
                    type="button"
                    disabled={isCheckingStatus}
                    onClick={async () => {
                      setIsCheckingStatus(true);
                      try {
                        const updated = await onCheckOrderStatus(confirmedOrder.id);
                        setConfirmedOrder((prev) =>
                          prev
                            ? {
                                ...prev,
                                status: updated.status,
                                verificationProgress: updated.verificationProgress,
                                telegramReceiptUrl: updated.telegramReceiptUrl,
                                qrCardNumber: updated.qrCardNumber,
                                rejectionReason: updated.rejectionReason,
                              }
                            : updated,
                        );
                      } catch {
                        // ignore transient refresh failure
                      } finally {
                        setIsCheckingStatus(false);
                      }
                    }}
                    className="w-full py-2.5 rounded-xl border border-zinc-200 hover:border-zinc-900 text-zinc-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`} />
                    <span>
                      {isCheckingStatus ? t.cart.checkingStatus : t.cart.checkPaymentStatus}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCloseDrawer}
                  className="w-full py-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {t.cart.continueShopping}
                </button>
              </div>
            );
          })()
        ) : enrichedItems.length === 0 ? (
          <div className="flex-1 p-8 flex flex-col items-center justify-center text-center space-y-3">
            <ShoppingBag className="w-10 h-10 text-zinc-300" strokeWidth={1.5} />
            <h3 className="font-display text-lg font-bold text-zinc-900">
              {t.cart.emptyTitle}
            </h3>
            <p className="text-sm text-zinc-500 max-w-xs">
              {t.cart.emptyDesc}
            </p>
            <button
              type="button"
              onClick={handleCloseDrawer}
              className="mt-2 px-5 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {t.cart.browseOutfits}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] space-y-6">
            {/* Cart Items */}
            <div className="space-y-4">
              {enrichedItems.map((item) => {
                const maxStock = item.product.ageSizes[item.size] ?? 1;
                const localized = getLocalizedProductText(item.product.id, lang, {
                  title: item.product.title,
                  description: item.product.description,
                  fabric: item.product.fabric,
                  care: item.product.care,
                });
                return (
                  <div
                    key={`${item.productId}-${item.size}`}
                    className="flex gap-3.5 pb-4 border-b border-zinc-100"
                  >
                    <div className="w-18 aspect-[3/4] rounded-lg overflow-hidden bg-zinc-100 shrink-0 border border-zinc-200">
                      <SafeImage
                        src={item.product.images[0]}
                        alt={localized.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-semibold text-zinc-950 truncate">
                            {localized.title}
                          </h3>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.productId, item.size)}
                            aria-label={`${t.cart.remove} ${localized.title}`}
                            className="text-zinc-400 hover:text-rose-600 w-9 h-9 inline-flex items-center justify-center -mr-1.5 -mt-1.5 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs font-mono text-zinc-500 mt-0.5">
                          {t.cart.sizeLabel(item.size)}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-2">
                        <div className="inline-flex items-center border border-zinc-200 rounded-lg">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.productId, item.size, -1)}
                            aria-label="-"
                            className="w-9 h-9 inline-flex items-center justify-center text-zinc-600 hover:text-zinc-950 cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2.5 text-xs font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={item.quantity >= maxStock}
                            onClick={() => onUpdateQty(item.productId, item.size, 1)}
                            aria-label="+"
                            className="w-9 h-9 inline-flex items-center justify-center text-zinc-600 hover:text-zinc-950 disabled:opacity-30 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="text-sm font-bold text-zinc-950 tabular-nums">
                          {formatUZS(item.product.priceUzs * item.quantity, lang)}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Promo Code */}
            <div className="space-y-2">
              <label htmlFor="promo-input" className="block text-xs font-semibold text-zinc-700">
                {t.cart.promoLabel}
              </label>
              <div className="flex gap-2">
                <input
                  id="promo-input"
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder={t.cart.promoPlaceholder}
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-lg border border-zinc-200 text-base sm:text-sm font-mono uppercase focus:border-zinc-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleApplyPromo}
                  className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.cart.apply}
                </button>
              </div>
              {appliedPromo && (
                <div className="flex items-center justify-between text-xs text-emerald-700 font-medium">
                  <span>
                    {t.cart.appliedPromo(appliedPromo.code, formatUZS(discountUzs, lang))}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAppliedPromo(null)}
                    className="underline cursor-pointer"
                  >
                    {t.cart.remove}
                  </button>
                </div>
              )}
              {promoError && <p className="text-xs text-rose-600">{promoError}</p>}
            </div>

            {/* Fast Checkout Details OR Google Anti-Bot Verification Gate */}
            {!isGoogleVerified ? (
              <div className="space-y-4 pt-4 border-t border-zinc-200">
                <div className="p-4 rounded-xl bg-zinc-50 border border-zinc-200 space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />
                      <h3 className="font-display text-base font-bold text-zinc-950">
                        {isTelegramUnlinked
                          ? t.auth.tgGoogleRequiredTitle
                          : t.cart.signInToCheckoutTitle}
                      </h3>
                    </div>
                    <p className="text-xs text-zinc-600 leading-relaxed">
                      {isTelegramUnlinked
                        ? t.auth.tgGoogleRequiredDesc
                        : t.cart.signInToCheckoutDesc}
                    </p>
                  </div>

                  {pendingTgAuthUrl ? (
                    <div className="space-y-2.5 pt-1">
                      <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                        <div className="font-semibold flex items-center gap-1.5">
                          <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                          <span>{t.auth.tgWaitingTitle}</span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-amber-800">
                          {t.auth.tgWaitingDesc}
                        </p>
                      </div>
                      <a
                        href={pendingTgAuthUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.auth.tgOpenBrowserFallback}</span>
                      </a>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isSigningIn}
                      onClick={onSignInGoogle}
                      className="w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <LogIn className="w-4 h-4 shrink-0" />
                      <span>
                        {isSigningIn ? t.auth.signingIn : t.auth.continueWithGoogle}
                      </span>
                    </button>
                  )}
                </div>

                <div className="flex justify-between text-base font-bold text-zinc-950 pt-2 border-t border-zinc-100 tabular-nums">
                  <span>{t.cart.total}</span>
                  <span className="text-rose-600">{formatUZS(totalUzs, lang)}</span>
                </div>

                {onOpenAssistant && (
                  <button
                    type="button"
                    onClick={onOpenAssistant}
                    className="w-full py-2.5 px-4 rounded-xl border border-zinc-200 hover:border-rose-400 text-zinc-700 hover:text-rose-600 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-rose-600" />
                    <span>{t.assistant.needHelpBtn}</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="space-y-4 pt-4 border-t border-zinc-200">
                  <div className="space-y-1.5">
                    <h3 className="font-display text-base font-bold text-zinc-950">
                      {t.cart.fastCheckout}
                    </h3>
                    {user?.email && (
                      <div className="flex items-center gap-1.5 text-xs text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded-lg px-2.5 py-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate font-medium">
                          {t.auth.verifiedAccountBadge}: {user.email}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDeliveryMethod('courier')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        deliveryMethod === 'courier'
                          ? 'border-rose-600 bg-rose-50/40'
                          : 'border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      <div className="text-xs font-semibold text-zinc-950">{t.cart.courierTitle}</div>
                      <div className="text-xs text-zinc-500 mt-0.5">{t.cart.courierSub}</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryMethod('pickup')}
                      className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        deliveryMethod === 'pickup'
                          ? 'border-rose-600 bg-rose-50/40'
                          : 'border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      <div className="text-xs font-semibold text-zinc-950">{t.cart.pickupTitle}</div>
                      <div className="text-xs text-emerald-700 font-medium mt-0.5">
                        {t.cart.pickupSub}
                      </div>
                    </button>
                  </div>

                  {deliveryMethod === 'pickup' && (
                    <div className="p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-700 space-y-2">
                      <a
                        href={STORE_GOOGLE_MAPS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start gap-2 text-zinc-800 hover:text-rose-600 transition-colors font-medium"
                      >
                        <MapPin className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                        <span className="underline underline-offset-2 decoration-zinc-300 hover:decoration-rose-500">
                          {t.cart.pickupLandmarkHint}
                        </span>
                      </a>
                      <div className="flex flex-wrap items-center gap-3 pl-6 text-[11px] font-semibold">
                        <a
                          href={STORE_GOOGLE_MAPS_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700"
                        >
                          <span>{t.location.googleMaps}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <span className="text-zinc-300" aria-hidden="true">·</span>
                        <a
                          href={STORE_YANDEX_MAPS_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-zinc-700 hover:text-rose-600"
                        >
                          <span>{t.location.yandexMaps}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <div>
                      <label htmlFor="checkout-name" className="block text-xs font-semibold text-zinc-700 mb-1">
                        {t.cart.fullNameLabel} <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="checkout-name"
                        type="text"
                        required
                        value={customerName}
                        onChange={(e) => {
                          setCustomerName(e.target.value);
                          if (fieldErrors.name) {
                            setFieldErrors((prev) => ({ ...prev, name: undefined }));
                          }
                        }}
                        placeholder={t.cart.fullNamePlaceholder}
                        className={`w-full min-h-[44px] px-3 py-2.5 rounded-lg border text-base sm:text-sm focus:outline-none ${
                          fieldErrors.name
                            ? 'border-rose-500 focus:border-rose-600 bg-rose-50/30'
                            : 'border-zinc-200 focus:border-zinc-900'
                        }`}
                      />
                      {fieldErrors.name && (
                        <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.name}</p>
                      )}
                    </div>
                    <div>
                      <label htmlFor="checkout-phone" className="block text-xs font-semibold text-zinc-700 mb-1">
                        {t.cart.phoneLabel} <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="checkout-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          if (fieldErrors.phone) {
                            setFieldErrors((prev) => ({ ...prev, phone: undefined }));
                          }
                        }}
                        placeholder="+998 90 123 45 67"
                        className={`w-full min-h-[44px] px-3 py-2.5 rounded-lg border text-base sm:text-sm font-mono focus:outline-none ${
                          fieldErrors.phone
                            ? 'border-rose-500 focus:border-rose-600 bg-rose-50/30'
                            : 'border-zinc-200 focus:border-zinc-900'
                        }`}
                      />
                      {fieldErrors.phone && (
                        <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.phone}</p>
                      )}
                    </div>
                    {deliveryMethod === 'courier' && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label htmlFor="checkout-address" className="block text-xs font-semibold text-zinc-700">
                            {t.cart.addressLabel} <span className="text-rose-600">*</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => setIsMapPickerOpen(true)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700 transition-colors cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {parsedDraftAddress.mapsUrl
                                ? t.mapPicker.changePinBtn
                                : t.mapPicker.pickOnMapBtn}
                            </span>
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => setIsMapPickerOpen(true)}
                          className={`w-full py-2.5 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer ${
                            parsedDraftAddress.mapsUrl
                              ? 'border-emerald-300 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-50'
                              : 'border-rose-200 bg-rose-50/50 text-rose-700 hover:bg-rose-50 hover:border-rose-300'
                          }`}
                        >
                          <MapPin className="w-4 h-4 shrink-0" />
                          <span>
                            {parsedDraftAddress.mapsUrl
                              ? t.mapPicker.pinAttachedBadge
                              : t.mapPicker.pickOnMapBtn}
                          </span>
                        </button>

                        <input
                          id="checkout-address"
                          type="text"
                          required
                          value={address}
                          onChange={(e) => {
                            setAddress(e.target.value);
                            if (fieldErrors.address) {
                              setFieldErrors((prev) => ({ ...prev, address: undefined }));
                            }
                          }}
                          placeholder={t.cart.addressPlaceholder}
                          className={`w-full min-h-[44px] px-3 py-2.5 rounded-lg border text-base sm:text-sm focus:outline-none transition-colors ${
                            fieldErrors.address
                              ? 'border-rose-500 focus:border-rose-600 bg-rose-50/30'
                              : 'border-zinc-200 focus:border-zinc-900'
                          }`}
                        />
                        {fieldErrors.address && (
                          <p className="text-xs text-rose-600 mt-1 font-medium">
                            {fieldErrors.address}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Unified QR Payment Info */}
                  <div className="space-y-2">
                    <span className="block text-xs font-semibold text-zinc-700">
                      {t.cart.paymentMethodLabel}
                    </span>
                    <div className="p-3.5 rounded-xl border border-rose-200 bg-rose-50/40 flex items-start gap-3">
                      <div className="w-9 h-9 rounded-lg bg-white border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                        <QrCode className="w-5 h-5" />
                      </div>
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-zinc-950">
                          {t.cart.qrPaymentTitle}
                        </div>
                        <p className="text-[11px] text-zinc-600 leading-relaxed">
                          {t.cart.qrPaymentDesc}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Totals & Submit */}
                <div className="pt-4 border-t border-zinc-200 space-y-2 text-sm tabular-nums">
                  <div className="flex justify-between text-zinc-600">
                    <span>{t.cart.subtotal}</span>
                    <span>{formatUZS(subtotalUzs, lang)}</span>
                  </div>
                  {discountUzs > 0 && appliedPromo && (
                    <div className="flex justify-between text-emerald-700 font-medium">
                      <span>{t.cart.promoRow(appliedPromo.code)}</span>
                      <span>−{formatUZS(discountUzs, lang)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-zinc-600">
                    <span>{t.cart.deliveryRow}</span>
                    <span>
                      {deliveryMethod === 'courier' ? t.cart.deliveryYandexRate : t.cart.free}
                    </span>
                  </div>
                  <div className="flex justify-between text-base font-bold text-zinc-950 pt-2 border-t border-zinc-100">
                    <span>{t.cart.total}</span>
                    <span className="text-rose-600">{formatUZS(totalUzs, lang)}</span>
                  </div>

                  {submitError && (
                    <p className="text-xs font-medium text-rose-600 pt-1">{submitError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full mt-3 py-3.5 px-4 sm:px-6 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold text-center leading-snug transition-colors cursor-pointer"
                  >
                    {isSubmitting
                      ? t.cart.submittingOrder
                      : t.cart.placeOrderQr(formatUZS(totalUzs, lang))}
                  </button>

                  {onOpenAssistant && (
                    <button
                      type="button"
                      onClick={onOpenAssistant}
                      className="w-full py-2 px-4 rounded-xl text-zinc-500 hover:text-rose-600 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-rose-600" />
                      <span>{t.assistant.needHelpBtn}</span>
                    </button>
                  )}
                </div>
              </>
            )}
          </form>
        )}
      </div>

      {isMapPickerOpen && (
        <Suspense fallback={null}>
          <LocationPickerModal
            lang={lang}
            isOpen={isMapPickerOpen}
            initialAddress={address}
            onConfirm={(formatted) => {
              setAddress(formatted);
              setFieldErrors((prev) => ({ ...prev, address: undefined }));
            }}
            onClose={() => setIsMapPickerOpen(false)}
          />
        </Suspense>
      )}

      <OrderConfirmModal
        lang={lang}
        isOpen={isConfirmModalOpen}
        items={enrichedItems}
        customerName={customerName.trim()}
        phone={phone.trim()}
        deliveryMethod={deliveryMethod}
        address={address.trim()}
        appliedPromo={appliedPromo}
        subtotalUzs={subtotalUzs}
        discountUzs={discountUzs}
        totalUzs={totalUzs}
        isSubmitting={isSubmitting}
        submitError={submitError}
        onCancel={() => setIsConfirmModalOpen(false)}
        onConfirm={() => {
          void handleConfirmOrder();
        }}
      />
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  Minus,
  Plus,
  RefreshCw,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { getLocalizedProductText, TRANSLATIONS, type Language } from '../i18n/translations';
import type {
  AgeSizeKey,
  CartItem,
  DeliveryMethod,
  Order,
  PaymentProvider,
  Product,
  PromoCode,
} from '../types/store';
import { formatUZS } from '../utils/format';
import { PaymentBrandMark } from './PaymentBadges';
import { SafeImage } from './SafeImage';

interface CartDrawerProps {
  lang: Language;
  isOpen: boolean;
  cart: CartItem[];
  products: Product[];
  promos: PromoCode[];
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

const PAYMENT_IDS: PaymentProvider[] = ['Payme', 'Click', 'Uzum'];

export function CartDrawer({
  lang,
  isOpen,
  cart,
  products,
  promos,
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
  const [paymentProvider, setPaymentProvider] = useState<PaymentProvider>('Payme');
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [submitError, setSubmitError] = useState('');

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
    const match = promos.find((p) => p.code.toUpperCase() === code && p.active);
    if (match) {
      setAppliedPromo(match);
      setPromoError('');
    } else {
      setAppliedPromo(null);
      setPromoError(t.cart.promoInvalid);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (enrichedItems.length === 0 || isSubmitting) return;
    setSubmitError('');
    setIsSubmitting(true);

    try {
      const created = await onPlaceOrder({
        customerName: customerName.trim() || t.cart.fullNamePlaceholder,
        phone: phone.trim(),
        deliveryMethod,
        address:
          deliveryMethod === 'courier' ? address.trim() : t.cart.pickupAddress,
        paymentProvider,
        promoCode: appliedPromo?.code,
        discountUzs,
        totalUzs,
      });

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
    setConfirmedOrder(null);
    setSubmitError('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={t.cart.title}
    >
      <div
        className="fixed inset-0 bg-zinc-950/50 backdrop-blur-xs"
        onClick={handleCloseDrawer}
      />

      <div className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-l border-zinc-200 shadow-2xl">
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
            className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        {confirmedOrder ? (
          <div className="flex-1 overflow-y-auto p-6 flex flex-col justify-center space-y-5">
            <div className="space-y-2 text-center">
              <CheckCircle2 className="w-11 h-11 text-emerald-600 mx-auto" strokeWidth={1.75} />
              <h3 className="font-display text-xl font-bold text-zinc-950">
                {t.cart.confirmedTitle(
                  confirmedOrder.id.length > 14
                    ? confirmedOrder.id.slice(0, 8)
                    : confirmedOrder.id,
                )}
              </h3>
              <p className="text-xs text-zinc-600">
                {t.cart.confirmedDesc(confirmedOrder.paymentProvider)}
              </p>
            </div>

            <div className="border border-zinc-200 rounded-xl p-4 space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-100">
                <PaymentBrandMark provider={confirmedOrder.paymentProvider} size="md" />
                <span
                  className={`text-xs font-semibold ${
                    confirmedOrder.status === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {confirmedOrder.status === 'paid'
                    ? t.cart.paymentStatusPaid
                    : t.cart.paymentStatusPending}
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
                <span className="font-medium text-zinc-900 text-right">{confirmedOrder.address}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-zinc-100 font-bold">
                <span className="text-zinc-950">{t.cart.total}</span>
                <span className="text-rose-600 tabular-nums">
                  {formatUZS(confirmedOrder.totalUzs, lang)}
                </span>
              </div>
            </div>

            {confirmedOrder.status !== 'paid' && confirmedOrder.paymentUrl ? (
              <a
                href={confirmedOrder.paymentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>{t.cart.openPaymentApp(confirmedOrder.paymentProvider)}</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            ) : (
              confirmedOrder.status !== 'paid' && (
                <p className="text-xs text-zinc-600 bg-zinc-50 border border-zinc-200 rounded-xl p-3 text-center">
                  {t.cart.paymentPendingHint(confirmedOrder.paymentProvider)}
                </p>
              )
            )}

            {onCheckOrderStatus && confirmedOrder.status !== 'paid' && (
              <button
                type="button"
                disabled={isCheckingStatus}
                onClick={async () => {
                  setIsCheckingStatus(true);
                  try {
                    const updated = await onCheckOrderStatus(confirmedOrder.id);
                    setConfirmedOrder((prev) =>
                      prev ? { ...prev, status: updated.status } : updated,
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
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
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
                            className="text-zinc-400 hover:text-rose-600 p-1 cursor-pointer"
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
                            className="p-1.5 text-zinc-600 hover:text-zinc-950 cursor-pointer"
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
                            className="p-1.5 text-zinc-600 hover:text-zinc-950 disabled:opacity-30 cursor-pointer"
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
                  className="flex-1 px-3 py-2 rounded-lg border border-zinc-200 text-sm font-mono uppercase focus:border-zinc-900 focus:outline-none"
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

            {/* Fast Checkout Details */}
            <div className="space-y-4 pt-4 border-t border-zinc-200">
              <h3 className="font-display text-base font-bold text-zinc-950">
                {t.cart.fastCheckout}
              </h3>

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
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs text-zinc-700">
                  <MapPin className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{t.cart.pickupLandmarkHint}</span>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label htmlFor="checkout-name" className="block text-xs font-semibold text-zinc-700 mb-1">
                    {t.cart.fullNameLabel}
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={t.cart.fullNamePlaceholder}
                    className="w-full px-3 py-2.5 rounded-lg border border-zinc-200 text-sm focus:border-zinc-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="checkout-phone" className="block text-xs font-semibold text-zinc-700 mb-1">
                    {t.cart.phoneLabel}
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+998 90 123 45 67"
                    className="w-full px-3 py-2.5 rounded-lg border border-zinc-200 text-sm font-mono focus:border-zinc-900 focus:outline-none"
                  />
                </div>
                {deliveryMethod === 'courier' && (
                  <div>
                    <label htmlFor="checkout-address" className="block text-xs font-semibold text-zinc-700 mb-1">
                      {t.cart.addressLabel}
                    </label>
                    <input
                      id="checkout-address"
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder={t.cart.addressPlaceholder}
                      className="w-full px-3 py-2.5 rounded-lg border border-zinc-200 text-sm focus:border-zinc-900 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Payment Options: Payme, Click, Uzum */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-zinc-700">
                  {t.cart.paymentMethodLabel}
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_IDS.map((provider) => {
                    const selected = paymentProvider === provider;
                    return (
                      <button
                        key={provider}
                        type="button"
                        onClick={() => setPaymentProvider(provider)}
                        className={`p-2.5 rounded-xl border text-center flex flex-col items-center gap-1 transition-all cursor-pointer ${
                          selected
                            ? 'border-rose-600 bg-rose-50/40 ring-1 ring-rose-600'
                            : 'border-zinc-200 hover:border-zinc-400'
                        }`}
                      >
                        <PaymentBrandMark provider={provider} size="md" />
                        <div className="text-[10px] sm:text-[11px] leading-tight text-zinc-500">
                          {t.cart.paymentSubtitles[provider]}
                        </div>
                      </button>
                    );
                  })}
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
                  : t.cart.payWith(formatUZS(totalUzs, lang), paymentProvider)}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

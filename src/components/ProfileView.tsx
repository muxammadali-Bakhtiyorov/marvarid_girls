import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  LogOut,
  MapPin,
  Package,
  QrCode,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Truck,
  User,
  XCircle,
} from 'lucide-react';
import { getLocalizedProductText, TRANSLATIONS, type Language } from '../i18n/translations';
import type { AuthUserProfile, Order, OrderStatus } from '../types/store';
import { formatUZS, splitAddressAndMapsUrl, STORE_GOOGLE_MAPS_URL } from '../utils/format';
import { LocationPickerModal } from './LocationPickerModal';

interface ProfileViewProps {
  lang: Language;
  user: AuthUserProfile | null;
  orders: Order[];
  isLoadingOrders?: boolean;
  isSigningIn?: boolean;
  pendingTgAuthUrl?: string | null;
  onSignInGoogle: () => Promise<void> | void;
  onSignOut: () => Promise<void> | void;
  onUnlinkTelegramGoogle?: () => Promise<void> | void;
  onSaveContact: (contact: {
    displayName: string;
    phone: string;
    defaultAddress: string;
  }) => Promise<void> | void;
  onCancelOrder: (orderId: string) => Promise<void> | void;
  onRefreshOrders?: () => Promise<void> | void;
  onBrowseStore: () => void;
  onOpenAdmin?: () => void;
}

function getOrderStatusDisplay(status: OrderStatus, label: string) {
  switch (status) {
    case 'paid':
      return {
        label,
        tone: 'text-emerald-700',
        icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />,
      };
    case 'shipped':
      return {
        label,
        tone: 'text-zinc-900',
        icon: <Truck className="w-4 h-4 text-zinc-800 shrink-0" />,
      };
    case 'cancelled':
    case 'refunded':
      return {
        label,
        tone: 'text-zinc-500',
        icon: <XCircle className="w-4 h-4 text-zinc-400 shrink-0" />,
      };
    default:
      return {
        label,
        tone: 'text-amber-700',
        icon: <Clock className="w-4 h-4 text-amber-600 shrink-0" />,
      };
  }
}

export function ProfileView({
  lang,
  user,
  orders,
  isLoadingOrders = false,
  isSigningIn = false,
  pendingTgAuthUrl = null,
  onSignInGoogle,
  onSignOut,
  onUnlinkTelegramGoogle,
  onSaveContact,
  onCancelOrder,
  onRefreshOrders,
  onBrowseStore,
  onOpenAdmin,
}: ProfileViewProps) {
  const t = TRANSLATIONS[lang];

  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [phone, setPhone] = useState(user?.phone || '+998 ');
  const [defaultAddress, setDefaultAddress] = useState(user?.defaultAddress ?? '');
  const [isSaving, setIsSaving] = useState(false);
  const [isMapPickerOpen, setIsMapPickerOpen] = useState(false);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [expandedQrOrderId, setExpandedQrOrderId] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(user?.displayName ?? '');
    setPhone(user?.phone ? user.phone : '+998 ');
    setDefaultAddress(user?.defaultAddress ?? '');
  }, [user?.uid, user?.displayName, user?.phone, user?.defaultAddress]);

  const handleSaveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || isSaving) return;
    setIsSaving(true);
    try {
      await onSaveContact({
        displayName: displayName.trim(),
        phone: phone.trim(),
        defaultAddress: defaultAddress.trim(),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmCancel = async (orderId: string) => {
    if (cancellingId) return;
    setCancellingId(orderId);
    try {
      await onCancelOrder(orderId);
    } finally {
      setCancellingId(null);
      setConfirmCancelId(null);
    }
  };

  if (!user) {
    return (
      <div className="bg-zinc-50/70 min-h-[70vh] flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <User className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-zinc-950">
              {t.profile.signInPromptTitle}
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              {t.profile.signInPromptDesc}
            </p>
          </div>
          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => void onSignInGoogle()}
            className="w-full py-3 px-5 min-h-[46px] rounded-xl bg-zinc-900 hover:bg-rose-600 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
              />
            </svg>
            <span>{isSigningIn ? t.auth.signingIn : t.auth.continueWithGoogle}</span>
          </button>
          <button
            type="button"
            onClick={onBrowseStore}
            className="text-xs font-semibold text-zinc-500 hover:text-zinc-900 cursor-pointer"
          >
            {t.profile.browseStore}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-zinc-50/60 min-h-[80vh] py-8 sm:py-10">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Account Header */}
        <div className="bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-full object-cover border border-zinc-200 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center font-display text-lg font-bold shrink-0">
                {user.displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 space-y-0.5">
              <div className="text-xs font-semibold text-rose-600">{t.profile.kicker}</div>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold text-zinc-950 truncate">
                {user.displayName}
              </h1>
              <div className="text-xs text-zinc-500 flex flex-wrap items-center gap-2">
                <span className="truncate">
                  {user.provider === 'telegram' ? t.auth.telegramConnected : user.email}
                </span>
                {user.provider === 'telegram' && user.googleLinked && user.email && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-emerald-700 font-medium inline-flex items-center gap-1 truncate">
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      {user.email}
                    </span>
                  </>
                )}
                {user.isAdmin && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-rose-600">{t.auth.adminBadge}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {user.isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={onOpenAdmin}
                className="px-4 py-2 min-h-[40px] rounded-xl border border-zinc-200 hover:border-zinc-900 bg-white text-xs font-semibold text-zinc-900 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-rose-600" />
                <span>{t.nav.admin}</span>
              </button>
            )}
            {user.provider === 'telegram' && !user.googleLinked && (
              pendingTgAuthUrl ? (
                <a
                  href={pendingTgAuthUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>{t.auth.tgOpenBrowserFallback}</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={() => void onSignInGoogle()}
                  className="px-4 py-2 min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isSigningIn ? t.auth.signingIn : t.auth.continueWithGoogle}</span>
                </button>
              )
            )}
            {user.provider === 'telegram' && user.googleLinked && onUnlinkTelegramGoogle && (
              <button
                type="button"
                onClick={() => void onUnlinkTelegramGoogle()}
                className="px-4 py-2 min-h-[40px] rounded-xl border border-zinc-200 hover:border-rose-300 hover:bg-rose-50 text-xs font-semibold text-zinc-700 hover:text-rose-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.auth.unlinkGoogle}</span>
              </button>
            )}
            {user.provider === 'google' && (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="px-4 py-2 min-h-[40px] rounded-xl border border-zinc-200 hover:border-rose-300 hover:bg-rose-50 text-xs font-semibold text-zinc-700 hover:text-rose-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.auth.signOut}</span>
              </button>
            )}
          </div>
        </div>

        {user.provider === 'telegram' && !user.googleLinked && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-sm font-bold text-amber-950 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-rose-600 shrink-0" />
                <span>
                  {pendingTgAuthUrl ? t.auth.tgWaitingTitle : t.auth.tgGoogleRequiredTitle}
                </span>
              </div>
              <p className="text-xs text-amber-900 leading-relaxed">
                {pendingTgAuthUrl ? t.auth.tgWaitingDesc : t.auth.tgGoogleRequiredDesc}
              </p>
            </div>
          </div>
        )}

        {/* Two-column layout: Saved Details + Orders Tracker */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Delivery Details */}
          <form
            onSubmit={handleSaveSubmit}
            className="lg:col-span-4 bg-white border border-zinc-200 rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-zinc-950">
                {t.profile.contactTitle}
              </h2>
              <p className="text-xs text-zinc-500">{t.profile.contactDesc}</p>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="profile-name"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  {t.profile.fullNameLabel}
                </label>
                <input
                  id="profile-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-zinc-200 text-sm focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-phone"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  {t.profile.phoneLabel}
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+998 90 123 45 67"
                  className="w-full px-3 py-2.5 rounded-lg border border-zinc-200 text-sm font-mono focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="profile-address"
                  className="block text-xs font-semibold text-zinc-700"
                >
                  {t.profile.addressLabel}
                </label>
                <button
                  type="button"
                  onClick={() => setIsMapPickerOpen(true)}
                  className={`w-full py-2 px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.99] cursor-pointer ${
                    splitAddressAndMapsUrl(defaultAddress).mapsUrl
                      ? 'border-emerald-300 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-50'
                      : 'border-rose-200 bg-rose-50/50 text-rose-700 hover:bg-rose-50 hover:border-rose-300'
                  }`}
                >
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {splitAddressAndMapsUrl(defaultAddress).mapsUrl
                      ? t.mapPicker.pinAttachedBadge
                      : t.mapPicker.pickOnMapBtn}
                  </span>
                </button>
                <input
                  id="profile-address"
                  type="text"
                  value={defaultAddress}
                  onChange={(e) => setDefaultAddress(e.target.value)}
                  placeholder={t.cart.addressPlaceholder}
                  className="w-full px-3 py-2.5 rounded-lg border border-zinc-200 text-sm focus:border-zinc-900 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-2.5 px-4 min-h-[42px] rounded-xl bg-zinc-900 hover:bg-rose-600 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {isSaving ? t.profile.savingProfileBtn : t.profile.saveProfileBtn}
            </button>
          </form>

          {/* Right: My Orders */}
          <div className="lg:col-span-8 bg-white border border-zinc-200 rounded-2xl overflow-hidden">
            <div className="p-5 border-b border-zinc-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  {t.profile.ordersTitle}{' '}
                  <span className="text-sm font-mono font-normal text-zinc-500 tabular-nums">
                    ({orders.length})
                  </span>
                </h2>
                <p className="text-xs text-zinc-500 mt-0.5">{t.profile.trackHint}</p>
              </div>
              {onRefreshOrders && (
                <button
                  type="button"
                  disabled={isLoadingOrders}
                  onClick={() => void onRefreshOrders()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 hover:border-zinc-900 text-xs font-semibold text-zinc-800 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingOrders ? 'animate-spin' : ''}`} />
                  <span>{isLoadingOrders ? t.admin.syncingBtn : t.admin.refreshBtn}</span>
                </button>
              )}
            </div>

            {isLoadingOrders && orders.length === 0 ? (
              <div className="p-10 text-center text-xs text-zinc-500 space-y-2">
                <RefreshCw className="w-5 h-5 animate-spin text-rose-500 mx-auto" />
                <p>{t.catalog.loading}</p>
              </div>
            ) : orders.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <Package className="w-9 h-9 text-zinc-300 mx-auto" strokeWidth={1.5} />
                <p className="text-sm text-zinc-600">{t.profile.noOrdersYet}</p>
                <button
                  type="button"
                  onClick={onBrowseStore}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{t.profile.browseStore}</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-zinc-200">
                {orders.map((order) => {
                  const statusLabel = t.profile.statusLabels[order.status] ?? order.status;
                  const statusInfo = getOrderStatusDisplay(order.status, statusLabel);
                  const canCancel = order.status === 'pending' || order.status === 'processing';

                  return (
                    <div key={order.id} className="p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-sm font-bold text-zinc-950">
                              #{order.id.length > 14 ? order.id.slice(0, 8) : order.id}
                            </span>
                            <span className="text-zinc-300" aria-hidden="true">·</span>
                            <span className="text-xs text-zinc-500 tabular-nums">
                              {order.createdAt}
                            </span>
                          </div>
                          <div className={`inline-flex items-center gap-1.5 text-xs font-semibold ${statusInfo.tone}`}>
                            {statusInfo.icon}
                            <span>
                              {order.status === 'processing' && order.verificationProgress?.receiptSubmitted
                                ? t.profile.receiptUnderReview(
                                    order.verificationProgress.approvedCount,
                                    order.verificationProgress.requiredCount,
                                  )
                                : statusInfo.label}
                            </span>
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-base font-bold text-rose-600 tabular-nums">
                            {formatUZS(order.totalUzs, lang)}
                          </div>
                          <div className="text-xs text-zinc-500">
                            {order.paymentProvider === 'QR'
                              ? t.admin.qrPaymentLabel
                              : order.paymentProvider}
                          </div>
                        </div>
                      </div>

                      <div className="bg-zinc-50 rounded-xl p-3 space-y-2 text-xs">
                        <ul className="space-y-1">
                          {order.items.map((item, idx) => {
                            const loc = getLocalizedProductText(item.productId, lang, {
                              title: item.title,
                              description: '',
                              fabric: '',
                              care: '',
                            });
                            return (
                              <li key={`${order.id}-item-${idx}`} className="flex justify-between gap-2 text-zinc-700">
                                <span className="font-medium text-zinc-900">
                                  {loc.title}{' '}
                                  <span className="font-mono text-zinc-500">
                                    ({item.size} × {item.quantity})
                                  </span>
                                </span>
                                <span className="font-mono tabular-nums shrink-0">
                                  {formatUZS(item.priceUzs * item.quantity, lang)}
                                </span>
                              </li>
                            );
                          })}
                        </ul>

                        <div className="pt-2 border-t border-zinc-200/80 flex flex-wrap items-center justify-between gap-2 text-zinc-600">
                          <span>
                            {order.customerName} · <span className="font-mono">{order.phone}</span>
                          </span>
                          {order.deliveryMethod === 'pickup' ? (
                            <a
                              href={STORE_GOOGLE_MAPS_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-medium"
                            >
                              <MapPin className="w-3.5 h-3.5" />
                              <span>{order.address}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (() => {
                            const parsedAddr = splitAddressAndMapsUrl(order.address);
                            return parsedAddr.mapsUrl ? (
                              <a
                                href={parsedAddr.mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-medium"
                              >
                                <MapPin className="w-3.5 h-3.5 shrink-0" />
                                <span>{parsedAddr.displayAddress}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <span>{order.address}</span>
                            );
                          })()}
                        </div>
                      </div>

                      {(order.status === 'cancelled' || order.status === 'refunded') &&
                        order.rejectionReason && (
                          <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
                            {order.rejectionReason}
                          </div>
                        )}

                      {canCancel && (
                        <div className="space-y-3 pt-1">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            {order.paymentProvider === 'QR' && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedQrOrderId((prev) =>
                                    prev === order.id ? null : order.id,
                                  )
                                }
                                className="px-3.5 py-2 rounded-lg border border-zinc-200 hover:border-zinc-900 text-zinc-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <QrCode className="w-3.5 h-3.5 text-rose-600" />
                                <span>
                                  {expandedQrOrderId === order.id
                                    ? t.profile.hideQrCardBtn
                                    : t.profile.showQrCardBtn}
                                </span>
                              </button>
                            )}

                            {(order.paymentProvider === 'QR' || order.telegramReceiptUrl) && (
                              <a
                                href={
                                  order.telegramReceiptUrl ||
                                  `https://t.me/marvarid_gurlsbot?start=pay_${encodeURIComponent(order.id)}`
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                              >
                                <span>{t.profile.sendReceiptTgBtn}</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}

                            {order.paymentUrl && order.paymentProvider !== 'QR' && (
                              <a
                                href={order.paymentUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                              >
                                <span>{t.cart.openPaymentApp(order.paymentProvider)}</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}

                            {confirmCancelId === order.id ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={cancellingId === order.id}
                                  onClick={() => void handleConfirmCancel(order.id)}
                                  className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                                >
                                  {cancellingId === order.id
                                    ? t.profile.cancellingBtn
                                    : t.profile.confirmCancelBtn}
                                </button>
                                <button
                                  type="button"
                                  disabled={cancellingId === order.id}
                                  onClick={() => setConfirmCancelId(null)}
                                  className="px-3 py-2 rounded-lg border border-zinc-200 text-zinc-700 text-xs font-semibold cursor-pointer"
                                >
                                  {t.profile.keepOrderBtn}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmCancelId(order.id)}
                                className="px-3.5 py-2 rounded-lg border border-zinc-200 hover:border-rose-300 hover:bg-rose-50 text-zinc-700 hover:text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
                              >
                                {t.profile.cancelUnpaidBtn}
                              </button>
                            )}
                          </div>

                          {expandedQrOrderId === order.id && (
                            <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 flex flex-col sm:flex-row items-center gap-4">
                              <img
                                src="/assets/payment-qr.webp"
                                alt="Marvarid Girls QR"
                                className="w-36 h-auto rounded-lg border border-zinc-200 bg-white p-1.5 shrink-0"
                              />
                              <div className="space-y-1.5 text-xs text-zinc-700 min-w-0">
                                <div className="font-bold text-zinc-950">{t.cart.qrScanTitle}</div>
                                <div className="font-mono font-semibold text-zinc-900">
                                  {order.qrCardNumber || '8888 0124 6579 5503'}
                                </div>
                                <p className="text-[11px] text-zinc-500 leading-relaxed">
                                  {t.cart.qrScanHint}
                                </p>
                                <a
                                  href="/assets/payment-qr.pdf"
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                                >
                                  <span>{t.cart.downloadQrPdfBtn}</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <LocationPickerModal
        lang={lang}
        isOpen={isMapPickerOpen}
        initialAddress={defaultAddress}
        onConfirm={(formatted) => setDefaultAddress(formatted)}
        onClose={() => setIsMapPickerOpen(false)}
      />
    </div>
  );
}

import { useEffect } from 'react';
import { MapPin, QrCode, RefreshCw, ShieldCheck, ShoppingBag, X } from 'lucide-react';
import { getLocalizedProductText, TRANSLATIONS, type Language } from '../i18n/translations';
import type { CartItem, DeliveryMethod, Product, PromoCode } from '../types/store';
import { formatUZS, splitAddressAndMapsUrl } from '../utils/format';
import { SafeImage } from './SafeImage';

export interface OrderConfirmItem extends CartItem {
  product: Product;
}

interface OrderConfirmModalProps {
  lang: Language;
  isOpen: boolean;
  items: OrderConfirmItem[];
  customerName: string;
  phone: string;
  deliveryMethod: DeliveryMethod;
  address: string;
  appliedPromo: PromoCode | null;
  subtotalUzs: number;
  discountUzs: number;
  totalUzs: number;
  isSubmitting: boolean;
  submitError?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function OrderConfirmModal({
  lang,
  isOpen,
  items,
  customerName,
  phone,
  deliveryMethod,
  address,
  appliedPromo,
  subtotalUzs,
  discountUzs,
  totalUzs,
  isSubmitting,
  submitError = '',
  onCancel,
  onConfirm,
}: OrderConfirmModalProps) {
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, isSubmitting, onCancel]);

  if (!isOpen) return null;

  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const parsedAddress = splitAddressAndMapsUrl(address);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs mg-backdrop-enter"
      onClick={() => {
        if (!isSubmitting) onCancel();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-confirm-title"
    >
      <div
        className="bg-white rounded-2xl border border-zinc-200 max-w-md w-full max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden mg-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-600">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{t.cart.fastCheckout}</span>
            </div>
            <h2
              id="order-confirm-title"
              className="font-display text-lg sm:text-xl font-bold text-zinc-950"
            >
              {t.cart.confirmModalTitle}
            </h2>
            <p className="text-xs text-zinc-500 leading-relaxed">{t.cart.confirmModalDesc}</p>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            aria-label={t.sizeGuide.close}
            className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 disabled:opacity-40 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Items summary */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
              <ShoppingBag className="w-3.5 h-3.5 text-rose-600" />
              <span>{t.cart.confirmItemsLabel(totalCount)}</span>
            </div>
            <div className="border border-zinc-200 rounded-xl divide-y divide-zinc-100 overflow-hidden bg-zinc-50/40">
              {items.map((item) => {
                const localized = getLocalizedProductText(item.product.id, lang, {
                  title: item.product.title,
                  description: item.product.description,
                  fabric: item.product.fabric,
                  care: item.product.care,
                });
                return (
                  <div
                    key={`${item.productId}-${item.size}`}
                    className="flex items-center gap-3 p-2.5 bg-white"
                  >
                    <div className="w-11 aspect-[3/4] rounded-lg overflow-hidden bg-zinc-100 border border-zinc-200 shrink-0">
                      <SafeImage
                        src={item.product.images[0]}
                        alt={localized.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-zinc-950 truncate">
                        {localized.title}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
                        {t.cart.sizeLabel(item.size)} · ×{item.quantity}
                      </div>
                    </div>
                    <div className="text-xs font-bold text-zinc-950 tabular-nums shrink-0">
                      {formatUZS(item.product.priceUzs * item.quantity, lang)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Delivery & Customer Summary */}
          <div className="border border-zinc-200 rounded-xl p-3.5 space-y-2 text-xs bg-zinc-50/50">
            <div className="flex justify-between gap-3">
              <span className="text-zinc-500 shrink-0">{t.cart.customer}</span>
              <span className="font-semibold text-zinc-900 text-right">{customerName}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-zinc-500 shrink-0">{t.cart.phone}</span>
              <span className="font-mono font-medium text-zinc-900 text-right">{phone}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-zinc-500 shrink-0">{t.cart.delivery}</span>
              <span className="font-medium text-zinc-900 text-right">
                {deliveryMethod === 'courier' ? t.cart.courierTitle : t.cart.pickupTitle}
              </span>
            </div>
            <div className="flex justify-between gap-3 items-start">
              <span className="text-zinc-500 shrink-0">{t.cart.addressLabel}</span>
              <div className="text-right space-y-0.5">
                <div className="font-medium text-zinc-900">
                  {deliveryMethod === 'courier'
                    ? parsedAddress.displayAddress || address
                    : t.cart.pickupAddress}
                </div>
                {deliveryMethod === 'courier' && parsedAddress.mapsUrl && (
                  <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>{t.mapPicker.pinAttachedBadge}</span>
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-between gap-3 pt-1.5 border-t border-zinc-200/70">
              <span className="text-zinc-500 shrink-0">{t.cart.paymentMethodLabel}</span>
              <span className="inline-flex items-center gap-1 font-semibold text-zinc-900 text-right">
                <QrCode className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                <span>{t.cart.qrPaymentTitle}</span>
              </span>
            </div>
          </div>

          {/* Price Breakdown */}
          <div className="space-y-1.5 text-xs tabular-nums pt-1">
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
            <div className="flex justify-between text-base font-bold text-zinc-950 pt-2 border-t border-zinc-200">
              <span>{t.cart.total}</span>
              <span className="text-rose-600">{formatUZS(totalUzs, lang)}</span>
            </div>
          </div>

          {submitError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-medium text-rose-700">
              {submitError}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-zinc-200 bg-zinc-50/70 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onCancel}
            className="py-3 px-4 rounded-xl border border-zinc-300 bg-white hover:border-zinc-900 disabled:opacity-50 text-zinc-800 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
          >
            {t.cart.confirmCancelBtn}
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onConfirm}
            className="py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            {isSubmitting && <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />}
            <span>{isSubmitting ? t.cart.submittingOrder : t.cart.confirmBuyBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

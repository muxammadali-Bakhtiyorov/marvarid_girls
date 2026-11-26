import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Ruler,
  ShoppingBag,
  Sparkles,
  Truck,
  MapPin,
  ExternalLink,
} from 'lucide-react';
import { AGE_SIZE_SPECS } from '../data/initialStoreData';
import { getLocalizedProductText, TRANSLATIONS, type Language } from '../i18n/translations';
import type { AgeSizeKey, Product, ProductCategory } from '../types/store';
import {
  formatUZS,
  normalizeCategoryKey,
  STORE_GOOGLE_MAPS_URL,
  STORE_YANDEX_MAPS_URL,
} from '../utils/format';
import { SafeImage } from './SafeImage';

interface ProductDetailViewProps {
  lang: Language;
  product: Product;
  relatedProducts: Product[];
  onBack: () => void;
  onAddToBag: (productId: string, size: AgeSizeKey) => void;
  onOpenSizeGuide: () => void;
  onSelectProduct: (productId: string) => void;
  onAskAi?: (product: Product) => void;
}

export function ProductDetailView({
  lang,
  product,
  relatedProducts,
  onBack,
  onAddToBag,
  onOpenSizeGuide,
  onSelectProduct,
  onAskAi,
}: ProductDetailViewProps) {
  const t = TRANSLATIONS[lang];
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState<AgeSizeKey>('10-11y');

  const categoryLabel = (cat: ProductCategory): string => {
    const normalized = normalizeCategoryKey(cat);
    switch (normalized) {
      case 'Hoodies':
        return t.nav.hoodies;
      case 'Dresses':
        return t.nav.dresses;
      case 'Denim':
        return t.nav.denim;
      case 'Sets':
        return t.nav.sets;
      default:
        return cat;
    }
  };

  const mobileCarouselRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    if (mobileCarouselRef.current) {
      mobileCarouselRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [product.id]);

  useEffect(() => {
    setActiveImageIdx(0);
    const sizeKeys = Object.keys(product.ageSizes);
    const firstAvailable =
      sizeKeys.find((k) => (product.ageSizes[k] ?? 0) > 0) ??
      sizeKeys[0] ??
      '10-11y';
    setSelectedSize(firstAvailable);
    for (const imgUrl of product.images.slice(1, 5)) {
      if (!imgUrl) continue;
      const pre = new Image();
      pre.decoding = 'async';
      pre.src = imgUrl;
    }
  }, [product]);

  const handleSelectImage = (idx: number) => {
    setActiveImageIdx(idx);
    const el = mobileCarouselRef.current;
    if (el && el.clientWidth > 0) {
      el.scrollTo({ left: idx * el.clientWidth, behavior: 'smooth' });
    }
  };

  const localized = getLocalizedProductText(product.id, lang, {
    title: product.title,
    description: product.description || t.pdp.defaultDescription,
    fabric: product.fabric || t.pdp.defaultFabric,
    care: product.care || t.pdp.defaultCare,
  });

  const currentStock = product.ageSizes[selectedSize] ?? 0;
  const hasDiscount =
    product.originalPriceUzs !== null && product.originalPriceUzs > product.priceUzs;
  const savingsUzs =
    hasDiscount && product.originalPriceUzs ? product.originalPriceUzs - product.priceUzs : 0;

  return (
    <div className="bg-white pb-28 lg:pb-14">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-3 sm:py-8 space-y-6 sm:space-y-10">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-zinc-500 overflow-hidden">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 min-h-[40px] pr-2 font-semibold text-zinc-800 hover:text-rose-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{t.pdp.backToCatalog}</span>
          </button>
          <span aria-hidden="true">/</span>
          <span className="whitespace-nowrap shrink-0">{categoryLabel(product.category)}</span>
          <span aria-hidden="true">/</span>
          <span className="text-zinc-900 font-medium truncate">
            {localized.title}
          </span>
        </nav>

        {/* Main 2-column PDP */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-12 items-start">
          {/* Left: Gallery (Swipe carousel on mobile, large vertical viewer on desktop) */}
          <div className="lg:col-span-7 space-y-3 sm:space-y-4">
            {/* Mobile Swipe Carousel (< lg) */}
            <div className="lg:hidden relative rounded-2xl overflow-hidden bg-zinc-100 border border-zinc-200">
              <div
                ref={mobileCarouselRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (el.clientWidth > 0) {
                    const nextIdx = Math.round(el.scrollLeft / el.clientWidth);
                    if (nextIdx !== activeImageIdx && nextIdx >= 0 && nextIdx < product.images.length) {
                      setActiveImageIdx(nextIdx);
                    }
                  }
                }}
                className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar"
              >
                {product.images.map((img, idx) => (
                  <div
                    key={`${product.id}-slide-${idx}`}
                    className="w-full shrink-0 snap-center aspect-[4/5] max-h-[54vh] bg-zinc-100"
                  >
                    <SafeImage
                      src={img}
                      alt={`${localized.title} ${idx + 1}`}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                ))}
              </div>
              {product.images.length > 1 && (
                <div className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-zinc-950/70 text-white text-[11px] font-mono font-semibold tabular-nums pointer-events-none">
                  {activeImageIdx + 1} / {product.images.length}
                </div>
              )}
            </div>

            {/* Desktop Main Image (>= lg) */}
            <div className="hidden lg:block aspect-[3/4] max-h-[680px] w-full rounded-2xl overflow-hidden bg-zinc-100 border border-zinc-200">
              <SafeImage
                src={product.images[activeImageIdx] || product.images[0]}
                alt={localized.title}
                className="w-full h-full object-cover object-center"
              />
            </div>

            {product.images.length > 1 && (
              <div className="flex items-center gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar pb-0.5">
                {product.images.map((img, idx) => (
                  <button
                    key={`${product.id}-thumb-${idx}`}
                    type="button"
                    onClick={() => handleSelectImage(idx)}
                    className={`w-16 sm:w-20 aspect-[3/4] rounded-xl overflow-hidden border-2 shrink-0 transition-all duration-150 active:scale-95 cursor-pointer ${
                      activeImageIdx === idx
                        ? 'border-rose-600 scale-[1.02]'
                        : 'border-zinc-200 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <SafeImage
                      src={img}
                      alt={`${localized.title} ${idx + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Contiguous Purchase Module */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
            <div className="space-y-3 pb-6 border-b border-zinc-200">
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <span className="uppercase tracking-wider font-semibold">
                  {categoryLabel(product.category)}
                </span>
                <span aria-hidden="true">·</span>
                <span>{t.pdp.agesBadge}</span>
                {hasDiscount && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-rose-600 font-semibold tabular-nums">
                      {t.pdp.saveAmount(formatUZS(savingsUzs, lang))}
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-zinc-950 tracking-tight leading-tight text-balance">
                {localized.title}
              </h1>

              <div className="flex items-baseline gap-3 tabular-nums">
                <span className="text-2xl font-bold text-zinc-950">
                  {formatUZS(product.priceUzs, lang)}
                </span>
                {hasDiscount && product.originalPriceUzs && (
                  <span className="text-base text-zinc-400 line-through">
                    {formatUZS(product.originalPriceUzs, lang)}
                  </span>
                )}
              </div>

              <p className="text-sm text-zinc-600 leading-relaxed pt-1">
                {localized.description}
              </p>
            </div>

            {/* Age / Height Selector */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-zinc-950">
                  {t.pdp.selectSize}
                </span>
                <button
                  type="button"
                  onClick={onOpenSizeGuide}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                >
                  <Ruler className="w-3.5 h-3.5" />
                  <span>{t.pdp.sizeGuide}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {(Object.keys(product.ageSizes).length > 0
                  ? Object.keys(product.ageSizes)
                  : AGE_SIZE_SPECS.map((s) => s.key)
                ).map((sizeKey) => {
                  const spec = AGE_SIZE_SPECS.find((s) => s.key === sizeKey);
                  const qty = product.ageSizes[sizeKey] ?? 0;
                  const isSelected = selectedSize === sizeKey;
                  const available = qty > 0;
                  return (
                    <button
                      key={sizeKey}
                      type="button"
                      onClick={() => setSelectedSize(sizeKey)}
                      className={`p-3.5 rounded-xl border text-left transition-all duration-150 active:scale-[0.98] cursor-pointer ${
                        isSelected
                          ? 'border-rose-600 bg-rose-50/50 ring-1 ring-rose-600'
                          : available
                          ? 'border-zinc-200 bg-white hover:border-zinc-400'
                          : 'border-zinc-200 bg-zinc-50 opacity-60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-zinc-950">
                          {sizeKey}
                        </span>
                        {spec && (
                          <span className="text-xs text-zinc-500 tabular-nums">
                            {spec.heightCm}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-600 mt-0.5">
                        {spec ? t.ageLabels[spec.key] : `${qty} шт.`}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Stock Indicator */}
              <div className="pt-1">
                {currentStock > 4 ? (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span className="tabular-nums">
                      {t.pdp.inStock(currentStock, selectedSize)}
                    </span>
                  </p>
                ) : currentStock > 0 ? (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span className="tabular-nums">
                      {t.pdp.lowStock(currentStock, selectedSize)}
                    </span>
                  </p>
                ) : (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>{t.pdp.outOfStockNote(selectedSize)}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Primary Add to Bag Button */}
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={currentStock <= 0}
                onClick={() => onAddToBag(product.id, selectedSize)}
                className={`w-full py-3.5 px-6 min-h-[48px] rounded-xl font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all duration-150 ${
                  currentStock > 0
                    ? 'bg-rose-600 hover:bg-rose-700 text-white active:scale-[0.98] cursor-pointer'
                    : 'bg-zinc-200 text-zinc-500 cursor-not-allowed'
                }`}
              >
                <ShoppingBag className="w-4 h-4" />
                <span className="tabular-nums">
                  {currentStock > 0
                    ? t.pdp.addToBagWithPrice(formatUZS(product.priceUzs, lang))
                    : t.pdp.sizeOutOfStock}
                </span>
              </button>

              {onAskAi && (
                <button
                  type="button"
                  onClick={() => onAskAi(product)}
                  className="w-full py-2.5 px-4 rounded-xl border border-zinc-200 hover:border-rose-400 hover:text-rose-600 text-zinc-800 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all duration-150 active:scale-[0.98] cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{t.assistant.askAboutProductBtn}</span>
                </button>
              )}
            </div>

            {/* Fabric, Care & Delivery */}
            <div className="pt-6 border-t border-zinc-200 space-y-4 text-sm">
              <div className="space-y-1">
                <h2 className="font-semibold text-zinc-950">{t.pdp.fabricCareTitle}</h2>
                <p className="text-zinc-600">{localized.fabric}</p>
                <p className="text-zinc-500 text-xs">{localized.care}</p>
              </div>

              <div className="pt-4 border-t border-zinc-100 space-y-2">
                <h2 className="font-semibold text-zinc-950 inline-flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-rose-600" />
                  <span>{t.pdp.deliveryPickupTitle}</span>
                </h2>
                <p className="text-zinc-600 text-xs leading-relaxed">
                  {t.pdp.deliveryPickupDesc}
                </p>
                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold pt-0.5">
                  <a
                    href={STORE_GOOGLE_MAPS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700"
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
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
            </div>
          </div>
        </div>

        {/* Related Outfits */}
        {relatedProducts.length > 0 && (
          <section className="pt-8 sm:pt-10 border-t border-zinc-200 space-y-4 sm:space-y-6">
            <h2 className="font-display text-lg sm:text-xl font-bold text-zinc-950">
              {t.pdp.relatedTitle}
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-6">
              {relatedProducts.slice(0, 3).map((item) => {
                const relLoc = getLocalizedProductText(item.id, lang, {
                  title: item.title,
                  description: item.description,
                  fabric: item.fabric,
                  care: item.care,
                });
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectProduct(item.id)}
                    className="group text-left bg-white border border-zinc-200 rounded-xl sm:rounded-2xl overflow-hidden hover:shadow-md transition-all cursor-pointer"
                  >
                    <div className="aspect-[3/4] bg-zinc-100 overflow-hidden">
                      <SafeImage
                        src={item.images[0]}
                        alt={relLoc.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                    <div className="p-2.5 sm:p-4 space-y-1">
                      <div className="text-[10px] sm:text-xs text-zinc-500 uppercase tracking-wider truncate">
                        {categoryLabel(item.category)}
                      </div>
                      <div className="text-xs sm:text-sm font-semibold text-zinc-950 line-clamp-2">
                        {relLoc.title}
                      </div>
                      <div className="text-xs sm:text-sm font-bold text-zinc-950 tabular-nums">
                        {formatUZS(item.priceUzs, lang)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Mobile Sticky Bottom Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-zinc-200 px-4 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-6px_20px_rgba(0,0,0,0.06)] flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs text-zinc-500 font-mono">{selectedSize}</div>
          <div className="text-sm font-bold text-zinc-950 tabular-nums truncate">
            {formatUZS(product.priceUzs, lang)}
          </div>
        </div>
        <button
          type="button"
          disabled={currentStock <= 0}
          onClick={() => onAddToBag(product.id, selectedSize)}
          className={`px-5 py-2.5 min-h-[46px] rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 ${
            currentStock > 0
              ? 'bg-rose-600 text-white hover:bg-rose-700 active:scale-[0.97] cursor-pointer'
              : 'bg-zinc-200 text-zinc-500 cursor-not-allowed'
          }`}
        >
          {currentStock > 0 ? t.pdp.addToBagShort : t.pdp.outOfStockShort}
        </button>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, ExternalLink, MapPin, QrCode, Ruler, Search, Sparkles, Truck, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { HERO_LOOKBOOK_IMAGE } from '../data/initialStoreData';
import { getLocalizedProductText, TRANSLATIONS, type Language } from '../i18n/translations';
import type { AgeSizeKey, CategoryFilter, Product, ProductCategory, StandardAgeSizeKey } from '../types/store';
import {
  formatUZS,
  normalizeCategoryKey,
  STORE_GOOGLE_MAPS_URL,
  STORE_YANDEX_MAPS_URL,
} from '../utils/format';
import { SafeImage } from './SafeImage';

interface StorefrontViewProps {
  lang: Language;
  products: Product[];
  selectedCategory: CategoryFilter;
  selectedAge: AgeSizeKey | 'All';
  searchQuery: string;
  isLoading?: boolean;
  isLiveMode?: boolean;
  onSelectCategory: (cat: CategoryFilter) => void;
  onSelectAge: (age: AgeSizeKey | 'All') => void;
  onSearchChange: (q: string) => void;
  onOpenProduct: (productId: string) => void;
  onQuickAdd: (productId: string, size: AgeSizeKey) => void;
  onOpenSizeGuide: () => void;
}

const CATEGORIES: CategoryFilter[] = ['All', 'Hoodies', 'Dresses', 'Denim', 'Sets', 'Sale'];
const AGE_KEYS: StandardAgeSizeKey[] = ['8-9y', '10-11y', '12-13y', '14-16y'];

export function StorefrontView({
  lang,
  products,
  selectedCategory,
  selectedAge,
  searchQuery,
  isLoading = false,
  isLiveMode = false,
  onSelectCategory,
  onSelectAge,
  onSearchChange,
  onOpenProduct,
  onQuickAdd,
  onOpenSizeGuide,
}: StorefrontViewProps) {
  const t = TRANSLATIONS[lang];
  const preloadedUrlsRef = useRef<Set<string>>(new Set());
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : false,
  );
  const [openPromise, setOpenPromise] = useState<'delivery' | 'swap' | 'pay' | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const categoryLabel = (cat: CategoryFilter | ProductCategory): string => {
    const normalized = normalizeCategoryKey(cat);
    switch (normalized) {
      case 'All':
        return t.nav.all;
      case 'Hoodies':
        return t.nav.hoodies;
      case 'Dresses':
        return t.nav.dresses;
      case 'Denim':
        return t.nav.denim;
      case 'Sets':
        return t.nav.sets;
      case 'Sale':
        return t.nav.sale;
      default:
        return cat;
    }
  };

  const scrollToCatalog = () => {
    const el = document.getElementById('catalog-section');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="bg-white">
      {/* 1. Storefront Hero (compact on mobile so catalog is visible immediately) */}
      <section className="border-b border-zinc-200 bg-zinc-50/60">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-7 lg:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-10 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-2.5 sm:space-y-4 py-0.5 lg:py-2">
              <div className="text-[11px] sm:text-xs font-semibold tracking-wide text-rose-600 flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span>{t.hero.kickerLeft}</span>
                <span aria-hidden="true">·</span>
                <span>{t.hero.kickerRight}</span>
              </div>

              <h1 className="font-display text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-zinc-950 leading-[1.12] text-balance">
                {t.hero.headline}
              </h1>

              <p className="text-xs sm:text-sm lg:text-base text-zinc-600 leading-relaxed max-w-md line-clamp-2 sm:line-clamp-none">
                {t.hero.subtitle}
              </p>

              <div className="flex flex-row items-center gap-2 sm:gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onSelectCategory('All');
                    scrollToCatalog();
                  }}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 sm:gap-2 px-4 sm:px-6 py-2.5 sm:py-3 min-h-[44px] rounded-xl sm:rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2"
                >
                  <span>{t.hero.shopCta}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={onOpenSizeGuide}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3.5 sm:px-5 py-2.5 sm:py-3 min-h-[44px] rounded-xl sm:rounded-lg bg-white border border-zinc-300 hover:border-zinc-900 text-zinc-900 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900"
                >
                  <Ruler className="w-4 h-4 text-zinc-600 shrink-0" />
                  <span>{t.hero.sizeGuideCta}</span>
                </button>
              </div>
            </div>

            {isDesktop && (
              <div className="hidden lg:block lg:col-span-7">
                <div className="relative h-full min-h-[440px] rounded-2xl overflow-hidden border border-zinc-200 bg-zinc-100">
                  <SafeImage
                    src={HERO_LOOKBOOK_IMAGE}
                    alt={t.hero.imageAlt}
                    loading="eager"
                    fetchPriority="high"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Catalog Filter Toolbar & Product Grid */}
      <section id="catalog-section" className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-10 space-y-5 sm:space-y-8">
        <div className="space-y-3 sm:space-y-4 pb-3.5 sm:pb-5 border-b border-zinc-200">
          {/* Mobile 1-Tap Filter Controls (< md) */}
          <div className="md:hidden space-y-2.5">
            <div className="relative w-full">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={t.catalog.searchPlaceholder}
                aria-label={t.catalog.searchAria}
                className="w-full pl-10 pr-10 py-2.5 min-h-[44px] rounded-xl border border-zinc-200 bg-zinc-50 focus:bg-white focus:border-zinc-900 focus:outline-none text-base text-zinc-900 placeholder:text-zinc-400 transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label={t.catalog.clearSearch}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* 1-tap horizontal Category tabs */}
            <div
              role="tablist"
              aria-label={t.catalog.filterByCategory}
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 py-0.5"
            >
              {CATEGORIES.map((category) => {
                const isActive = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onSelectCategory(category)}
                    className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                      isActive
                        ? category === 'Sale'
                          ? 'bg-rose-600 text-white'
                          : 'bg-zinc-900 text-white'
                        : category === 'Sale'
                        ? 'bg-rose-50 text-rose-700 border border-rose-200/70'
                        : 'bg-zinc-100 text-zinc-700'
                    }`}
                  >
                    {categoryLabel(category)}
                  </button>
                );
              })}
            </div>

            {/* 1-tap horizontal Age Size filter strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar -mx-3.5 px-3.5 py-0.5">
              <button
                type="button"
                onClick={() => onSelectAge('All')}
                className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                  selectedAge === 'All'
                    ? 'bg-zinc-900 border-zinc-900 text-white'
                    : 'bg-white border-zinc-200 text-zinc-700'
                }`}
              >
                {t.catalog.allAges}
              </button>
              {AGE_KEYS.map((ageKey) => {
                const isActive = selectedAge === ageKey;
                return (
                  <button
                    key={ageKey}
                    type="button"
                    onClick={() => onSelectAge(ageKey)}
                    className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-zinc-900 border-zinc-900 text-white'
                        : 'bg-white border-zinc-200 text-zinc-700'
                    }`}
                  >
                    {t.ageLabels[ageKey]}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between text-xs text-zinc-500 pt-0.5">
              <span className="tabular-nums font-medium">
                {t.catalog.stylesAvailable(products.length)}
              </span>
              {(selectedCategory !== 'All' || selectedAge !== 'All' || searchQuery.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectCategory('All');
                    onSelectAge('All');
                    onSearchChange('');
                  }}
                  className="text-rose-600 hover:text-rose-700 font-semibold py-1 px-1 cursor-pointer"
                >
                  {t.catalog.resetFilters}
                </button>
              )}
            </div>
          </div>

          {/* Desktop & Tablet Filter Toolbar (>= md) */}
          <div className="hidden md:block space-y-4">
            <div className="flex flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar p-1 bg-zinc-100 rounded-xl w-auto">
                {CATEGORIES.map((category) => {
                  const isActive = selectedCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      onClick={() => onSelectCategory(category)}
                      className={`px-4 py-2 min-h-[40px] rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer ${
                        isActive
                          ? category === 'Sale'
                            ? 'bg-rose-600 text-white shadow-xs'
                            : 'bg-white text-zinc-950 shadow-xs'
                          : category === 'Sale'
                          ? 'text-rose-600 hover:text-rose-700'
                          : 'text-zinc-600 hover:text-zinc-950'
                      }`}
                    >
                      {categoryLabel(category)}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-72 shrink-0">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={t.catalog.searchPlaceholder}
                  aria-label={t.catalog.searchAria}
                  className="w-full pl-10 pr-9 py-2.5 min-h-[42px] rounded-xl border border-zinc-200 bg-zinc-50 focus:bg-white focus:border-zinc-900 focus:outline-none text-sm text-zinc-900 placeholder:text-zinc-400 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onSearchChange('')}
                    aria-label={t.catalog.clearSearch}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                <span className="text-xs font-semibold text-zinc-500 whitespace-nowrap shrink-0 mr-1">
                  {t.catalog.filterByAge}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectAge('All')}
                  className={`px-3.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors duration-150 cursor-pointer ${
                    selectedAge === 'All'
                      ? 'bg-zinc-900 border-zinc-900 text-white'
                      : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-400'
                  }`}
                >
                  {t.catalog.allAges}
                </button>
                {AGE_KEYS.map((ageKey) => {
                  const isActive = selectedAge === ageKey;
                  return (
                    <button
                      key={ageKey}
                      type="button"
                      onClick={() => onSelectAge(ageKey)}
                      className={`px-3.5 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors duration-150 cursor-pointer ${
                        isActive
                          ? 'bg-zinc-900 border-zinc-900 text-white'
                          : 'bg-white border-zinc-200 text-zinc-700 hover:border-zinc-400'
                      }`}
                    >
                      {t.ageLabels[ageKey]}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-4 text-xs text-zinc-500">
                <span className="tabular-nums font-medium">
                  {t.catalog.stylesAvailable(products.length)}
                </span>
                {(selectedCategory !== 'All' || selectedAge !== 'All' || searchQuery.trim() !== '') && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCategory('All');
                      onSelectAge('All');
                      onSearchChange('');
                    }}
                    className="text-rose-600 hover:text-rose-700 font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.catalog.resetFilters}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Product Grid */}
        {isLoading && products.length === 0 ? (
          <div className="py-16 px-6 text-center border border-zinc-200 rounded-2xl bg-zinc-50/50 space-y-3">
            <RefreshCw className="w-7 h-7 text-rose-500 mx-auto animate-spin" strokeWidth={1.75} />
            <p className="text-sm font-medium text-zinc-600">{t.catalog.loading}</p>
          </div>
        ) : products.length === 0 ? (
          <div className="py-16 px-6 text-center border border-zinc-200 rounded-2xl bg-zinc-50/50 space-y-3">
            <Sparkles className="w-8 h-8 text-rose-500 mx-auto" strokeWidth={1.5} />
            <h2 className="font-display text-xl font-bold text-zinc-900">
              {t.catalog.emptyTitle}
            </h2>
            <p className="text-sm text-zinc-600 max-w-md mx-auto">
              {isLiveMode && selectedCategory === 'All' && selectedAge === 'All' && searchQuery.trim() === ''
                ? t.catalog.emptyLiveHint
                : t.catalog.emptyDesc}
            </p>
            {(selectedCategory !== 'All' || selectedAge !== 'All' || searchQuery.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  onSelectCategory('All');
                  onSelectAge('All');
                  onSearchChange('');
                }}
                className="mt-2 px-5 py-2.5 rounded-lg bg-zinc-900 text-white text-sm font-semibold hover:bg-rose-600 transition-colors cursor-pointer"
              >
                {t.catalog.showAll}
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5 lg:gap-7">
            {products.map((product, index) => {
              const localized = getLocalizedProductText(product.id, lang, {
                title: product.title,
                description: product.description,
                fabric: product.fabric,
                care: product.care,
              });
              const hasDiscount =
                product.originalPriceUzs !== null && product.originalPriceUzs > product.priceUzs;
              const discountPct =
                hasDiscount && product.originalPriceUzs
                  ? Math.round(
                      ((product.originalPriceUzs - product.priceUzs) / product.originalPriceUzs) *
                        100,
                    )
                  : 0;

              return (
                <article
                  key={product.id}
                  onMouseEnter={() => {
                    for (const imgUrl of product.images.slice(0, 3)) {
                      if (!imgUrl || preloadedUrlsRef.current.has(imgUrl)) continue;
                      preloadedUrlsRef.current.add(imgUrl);
                      const pre = new Image();
                      pre.decoding = 'async';
                      pre.src = imgUrl;
                    }
                  }}
                  className="group flex flex-col bg-white border border-zinc-200 rounded-xl sm:rounded-2xl overflow-hidden hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200 ease-out"
                >
                  <button
                    type="button"
                    onClick={() => onOpenProduct(product.id)}
                    className="relative aspect-[3/4] w-full bg-zinc-100 overflow-hidden text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose-600"
                  >
                    <SafeImage
                      src={product.images[0]}
                      alt={localized.title}
                      loading={index < 4 ? 'eager' : 'lazy'}
                      fetchPriority={index < 2 ? 'high' : 'auto'}
                      className="w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300 ease-out"
                    />
                  </button>

                  <div className="p-2.5 sm:p-4 lg:p-5 flex-1 flex flex-col justify-between gap-2.5 sm:gap-4">
                    <div className="space-y-1 sm:space-y-1.5">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] sm:text-xs text-zinc-500">
                        <span className="uppercase tracking-wider font-medium truncate">
                          {categoryLabel(product.category)}
                        </span>
                        {hasDiscount && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-rose-600 font-semibold tabular-nums whitespace-nowrap">
                              {t.catalog.savePct(discountPct)}
                            </span>
                          </>
                        )}
                      </div>

                      <h2 className="text-xs sm:text-base font-semibold text-zinc-950 leading-snug">
                        <button
                          type="button"
                          onClick={() => onOpenProduct(product.id)}
                          className="text-left hover:text-rose-600 transition-colors cursor-pointer line-clamp-2"
                        >
                          {localized.title}
                        </button>
                      </h2>

                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 pt-0.5 tabular-nums">
                        <span className="text-xs sm:text-[15px] font-bold text-zinc-950 whitespace-nowrap">
                          {formatUZS(product.priceUzs, lang)}
                        </span>
                        {hasDiscount && product.originalPriceUzs && (
                          <span className="text-[11px] sm:text-xs text-zinc-400 line-through whitespace-nowrap">
                            {formatUZS(product.originalPriceUzs, lang)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 sm:pt-3 border-t border-zinc-100 space-y-1.5 sm:space-y-2">
                      <div className="flex items-center justify-between gap-1 text-[11px] sm:text-xs text-zinc-500">
                        <span className="truncate">{t.catalog.quickAddSize}</span>
                        <button
                          type="button"
                          onClick={() => onOpenProduct(product.id)}
                          className="text-zinc-900 font-semibold hover:text-rose-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {t.catalog.details}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-1 sm:gap-1.5">
                        {(Object.keys(product.ageSizes).length > 0
                          ? Object.keys(product.ageSizes)
                          : AGE_KEYS
                        ).map((sizeKey) => {
                          const qty = product.ageSizes[sizeKey] ?? 0;
                          const available = qty > 0;
                          return (
                            <button
                              key={sizeKey}
                              type="button"
                              disabled={!available}
                              onClick={() => onQuickAdd(product.id, sizeKey)}
                              title={
                                available
                                  ? t.catalog.addTitle(sizeKey, qty)
                                  : t.catalog.outTitle(sizeKey)
                              }
                              className={`sm:flex-1 sm:min-w-[calc(25%-0.375rem)] min-h-[34px] sm:min-h-[36px] py-1.5 px-1 rounded-lg text-[11px] sm:text-xs font-mono font-medium whitespace-nowrap transition-all duration-150 ${
                                available
                                  ? 'bg-zinc-100 text-zinc-900 hover:bg-rose-600 hover:text-white active:scale-95 cursor-pointer'
                                  : 'bg-zinc-50 text-zinc-300 line-through cursor-not-allowed'
                              }`}
                            >
                              {sizeKey}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Promises */}
      <section className="border-t border-zinc-200 bg-zinc-50/70">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 md:py-10">
          {/* Mobile Compact Accordion Strip (< md) */}
          <div className="md:hidden border border-zinc-200 rounded-xl bg-white divide-y divide-zinc-100 overflow-hidden">
            <div>
              <button
                type="button"
                aria-expanded={openPromise === 'delivery'}
                onClick={() => setOpenPromise((prev) => (prev === 'delivery' ? null : 'delivery'))}
                className="w-full px-3.5 py-3 min-h-[46px] flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <Truck className="w-4 h-4 text-rose-600 shrink-0" strokeWidth={1.75} />
                  <span className="font-display text-xs font-bold text-zinc-950 truncate">
                    {t.promises.deliveryTitle}
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-150 ${
                    openPromise === 'delivery' ? 'rotate-180 text-zinc-700' : ''
                  }`}
                />
              </button>
              {openPromise === 'delivery' && (
                <div className="px-3.5 pb-3.5 pl-10 space-y-2">
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    {t.promises.deliveryDesc}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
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
              )}
            </div>

            <div>
              <button
                type="button"
                aria-expanded={openPromise === 'swap'}
                onClick={() => setOpenPromise((prev) => (prev === 'swap' ? null : 'swap'))}
                className="w-full px-3.5 py-3 min-h-[46px] flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <RefreshCw className="w-4 h-4 text-rose-600 shrink-0" strokeWidth={1.75} />
                  <span className="font-display text-xs font-bold text-zinc-950 truncate">
                    {t.promises.swapTitle}
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-150 ${
                    openPromise === 'swap' ? 'rotate-180 text-zinc-700' : ''
                  }`}
                />
              </button>
              {openPromise === 'swap' && (
                <div className="px-3.5 pb-3.5 pl-10">
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    {t.promises.swapDesc}
                  </p>
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                aria-expanded={openPromise === 'pay'}
                onClick={() => setOpenPromise((prev) => (prev === 'pay' ? null : 'pay'))}
                className="w-full px-3.5 py-3 min-h-[46px] flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <QrCode className="w-4 h-4 text-rose-600 shrink-0" strokeWidth={1.75} />
                  <span className="font-display text-xs font-bold text-zinc-950 truncate">
                    {t.promises.payTitle}
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform duration-150 ${
                    openPromise === 'pay' ? 'rotate-180 text-zinc-700' : ''
                  }`}
                />
              </button>
              {openPromise === 'pay' && (
                <div className="px-3.5 pb-3.5 pl-10">
                  <p className="text-xs text-zinc-600 leading-relaxed">
                    {t.promises.payDesc}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Desktop & Tablet 3-Column Grid (>= md) */}
          <div className="hidden md:grid md:grid-cols-3 gap-8">
            <div className="space-y-2">
              <Truck className="w-5 h-5 text-rose-600" strokeWidth={1.75} />
              <h3 className="font-display text-base font-bold text-zinc-950">
                {t.promises.deliveryTitle}
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">
                {t.promises.deliveryDesc}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-semibold">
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
            <div className="space-y-2">
              <RefreshCw className="w-5 h-5 text-rose-600" strokeWidth={1.75} />
              <h3 className="font-display text-base font-bold text-zinc-950">
                {t.promises.swapTitle}
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">
                {t.promises.swapDesc}
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-rose-600">
                <QrCode className="w-5 h-5" strokeWidth={1.75} />
                <ShieldCheck className="w-4 h-4 text-emerald-600" strokeWidth={1.75} />
              </div>
              <h3 className="font-display text-base font-bold text-zinc-950">
                {t.promises.payTitle}
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">
                {t.promises.payDesc}
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

import { ShoppingBag } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import type { CategoryFilter } from '../types/store';

export type ActiveRoute = 'storefront' | 'pdp' | 'admin';

interface NavbarProps {
  lang: Language;
  activeRoute: ActiveRoute;
  activeCategory: CategoryFilter;
  bagCount: number;
  onChangeLang: (lang: Language) => void;
  onNavigateStorefront: (category?: CategoryFilter) => void;
  onNavigateAdmin: () => void;
  onOpenBag: () => void;
}

const NAV_CATEGORIES: CategoryFilter[] = ['All', 'Hoodies', 'Dresses', 'Denim', 'Sets', 'Sale'];
const LANGUAGES: Array<{ code: Language; label: string }> = [
  { code: 'ru', label: 'RU' },
  { code: 'uz', label: 'UZ' },
  { code: 'en', label: 'EN' },
];

export function Navbar({
  lang,
  activeRoute,
  activeCategory,
  bagCount,
  onChangeLang,
  onNavigateStorefront,
  onNavigateAdmin,
  onOpenBag,
}: NavbarProps) {
  const t = TRANSLATIONS[lang];

  const categoryLabel = (cat: CategoryFilter): string => {
    switch (cat) {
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
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-zinc-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigateStorefront('All')}
          className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 rounded"
        >
          Marvarid <span className="text-rose-600">Girls</span>
        </button>

        {/* Zone 2: Clean single-line typography navigation links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-5 text-sm font-medium"
        >
          {NAV_CATEGORIES.map((category) => {
            const isSelected = activeRoute !== 'admin' && activeCategory === category;
            return (
              <button
                key={category}
                type="button"
                onClick={() => onNavigateStorefront(category)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 rounded ${
                  isSelected
                    ? 'text-zinc-950 font-semibold'
                    : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {categoryLabel(category)}
                {isSelected && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-rose-600 rounded-full" />
                )}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onNavigateAdmin}
            className={`relative py-1 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 rounded ${
              activeRoute === 'admin'
                ? 'text-rose-600 font-semibold'
                : 'text-zinc-600 hover:text-zinc-950'
            }`}
          >
            {t.nav.admin}
            {activeRoute === 'admin' && (
              <span className="absolute inset-x-0 -bottom-0.5 h-0.5 bg-rose-600 rounded-full" />
            )}
          </button>
        </nav>

        {/* Zone 3: Language Switcher + Primary Bag Action */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <div
            role="group"
            aria-label="Language selector"
            className="inline-flex items-center p-0.5 bg-zinc-100 rounded-lg border border-zinc-200"
          >
            {LANGUAGES.map((item) => {
              const active = lang === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => onChangeLang(item.code)}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-white text-zinc-950 shadow-xs'
                      : 'text-zinc-500 hover:text-zinc-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onNavigateAdmin}
            className={`lg:hidden text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 py-2 px-1.5 cursor-pointer ${
              activeRoute === 'admin' ? 'text-rose-600' : 'text-zinc-700'
            }`}
          >
            {t.nav.admin}
          </button>

          <button
            type="button"
            onClick={onOpenBag}
            aria-label={`${t.nav.bag} (${bagCount})`}
            className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 min-h-[40px] rounded-lg bg-zinc-900 hover:bg-rose-600 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2"
          >
            <ShoppingBag className="w-4 h-4" strokeWidth={2} />
            <span className="hidden sm:inline">{t.nav.bag}</span>
            <span className="tabular-nums bg-amber-300 text-zinc-950 px-1.5 py-0.5 rounded text-xs font-bold leading-none">
              {bagCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}

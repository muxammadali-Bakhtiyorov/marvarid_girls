import { useState } from 'react';
import { Home, Menu, ShieldCheck, ShoppingBag, Sparkles, UserRound, X } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import type { AuthUserProfile, CategoryFilter } from '../types/store';

export type ActiveRoute = 'storefront' | 'pdp' | 'profile' | 'admin';

interface NavbarProps {
  lang: Language;
  activeRoute: ActiveRoute;
  activeCategory: CategoryFilter;
  bagCount: number;
  user: AuthUserProfile | null;
  onChangeLang: (lang: Language) => void;
  onNavigateStorefront: (category?: CategoryFilter) => void;
  onNavigateProfile: () => void;
  onNavigateAdmin: () => void;
  onOpenBag: () => void;
  onOpenAssistant: () => void;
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
  user,
  onChangeLang,
  onNavigateStorefront,
  onNavigateProfile,
  onNavigateAdmin,
  onOpenBag,
  onOpenAssistant,
}: NavbarProps) {
  const t = TRANSLATIONS[lang];
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isAdmin = Boolean(user?.isAdmin);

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

  const handleMobileSelectCategory = (cat: CategoryFilter) => {
    setMobileMenuOpen(false);
    onNavigateStorefront(cat);
  };

  const handleMobileProfile = () => {
    setMobileMenuOpen(false);
    onNavigateProfile();
  };

  const handleMobileAdmin = () => {
    setMobileMenuOpen(false);
    onNavigateAdmin();
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-zinc-200">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3 lg:gap-6">
        {/* Zone 1: Single-line brand wordmark + contextual Home return button */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigateStorefront('All');
            }}
            className="font-display text-base sm:text-xl font-extrabold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 rounded py-1"
          >
            Marvarid <span className="text-rose-600">Girls</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigateStorefront('All');
            }}
            aria-label={t.nav.home}
            title={t.nav.home}
            className={`${
              activeRoute === 'storefront' ? 'hidden sm:inline-flex' : 'inline-flex'
            } items-center gap-1.5 px-2.5 sm:px-3 py-1.5 min-h-[36px] rounded-lg border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 ${
              activeRoute === 'storefront'
                ? 'border-zinc-200 bg-zinc-100/80 text-zinc-700 hover:border-zinc-400 hover:text-zinc-950'
                : 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            <Home className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.nav.home}</span>
          </button>
        </div>

        {/* Zone 2: Admin shortcut for verified store admins */}
        <nav
          aria-label="Primary Navigation"
          className="hidden lg:flex items-center gap-5 text-sm font-medium"
        >
          {isAdmin && (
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
          )}
        </nav>

        {/* Zone 3: Language + AI Help + Account/Profile + Primary Bag + Mobile Menu */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <div
            role="group"
            aria-label="Language selector"
            className="hidden lg:inline-flex items-center p-0.5 bg-zinc-100 rounded-lg border border-zinc-200"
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
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenAssistant();
            }}
            aria-label={t.nav.assistant}
            className="inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:px-3 sm:py-2 rounded-lg border border-zinc-200 bg-white hover:border-rose-400 hover:text-rose-600 text-zinc-800 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.97] cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-rose-600 shrink-0" />
            <span className="hidden md:inline">{t.nav.assistant}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onNavigateProfile();
            }}
            aria-label={user ? t.nav.profile : t.nav.signIn}
            className={`inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:px-3 sm:py-2 rounded-lg border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.97] cursor-pointer ${
              activeRoute === 'profile'
                ? 'border-rose-600 bg-rose-50 text-rose-700'
                : 'border-zinc-200 bg-white hover:border-zinc-900 text-zinc-800'
            }`}
          >
            <UserRound className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline max-w-[110px] truncate">
              {user ? user.displayName.split(' ')[0] || t.nav.profile : t.nav.signIn}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onOpenBag();
            }}
            aria-label={`${t.nav.bag} (${bagCount})`}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 h-10 rounded-lg bg-zinc-900 hover:bg-rose-600 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-150 active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 focus-visible:ring-offset-2"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" strokeWidth={2} />
            <span className="hidden sm:inline">{t.nav.bag}</span>
            <span className="tabular-nums bg-amber-300 text-zinc-950 px-1.5 py-0.5 rounded text-xs font-bold leading-none">
              {bagCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? t.nav.closeMenu : t.nav.menu}
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-zinc-200 bg-white hover:border-zinc-900 text-zinc-800 transition-colors cursor-pointer shrink-0"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Slide-down Menu Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-zinc-200 bg-white px-4 py-4 pb-6 space-y-4 shadow-lg max-h-[calc(100dvh-3.5rem)] overflow-y-auto mg-slide-down">
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              {t.nav.categoriesHeading}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {NAV_CATEGORIES.map((category) => {
                const isSelected =
                  activeRoute !== 'admin' &&
                  activeRoute !== 'profile' &&
                  activeCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => handleMobileSelectCategory(category)}
                    className={`px-3.5 py-2.5 min-h-[42px] rounded-xl text-sm font-medium text-left transition-colors cursor-pointer ${
                      isSelected
                        ? category === 'Sale'
                          ? 'bg-rose-600 text-white font-semibold'
                          : 'bg-zinc-900 text-white font-semibold'
                        : category === 'Sale'
                        ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                        : 'bg-zinc-100 text-zinc-800 hover:bg-zinc-200'
                    }`}
                  >
                    {categoryLabel(category)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-3 border-t border-zinc-100 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={handleMobileProfile}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                activeRoute === 'profile'
                  ? 'border-rose-600 bg-rose-50 text-rose-700'
                  : 'border-zinc-200 bg-zinc-50 text-zinc-900 hover:border-zinc-400'
              }`}
            >
              <span className="inline-flex items-center gap-2 min-w-0">
                <UserRound className="w-4 h-4 text-rose-600 shrink-0" />
                <span className="truncate">
                  {user ? `${t.nav.profile} (${user.displayName})` : t.nav.signIn}
                </span>
              </span>
              <span className="text-xs text-zinc-400">→</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={handleMobileAdmin}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold border transition-colors cursor-pointer ${
                  activeRoute === 'admin'
                    ? 'border-rose-600 bg-rose-50 text-rose-700'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-900 hover:border-zinc-400'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-rose-600" />
                  <span>{t.footer.adminLink}</span>
                </span>
                <span className="text-xs text-zinc-400">→</span>
              </button>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs font-semibold text-zinc-500">{t.nav.language}</span>
              <div
                role="group"
                aria-label="Mobile language selector"
                className="grid grid-cols-3 gap-1 p-1 bg-zinc-100 rounded-xl border border-zinc-200 flex-1 max-w-[210px]"
              >
                {LANGUAGES.map((item) => {
                  const active = lang === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => onChangeLang(item.code)}
                      className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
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
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

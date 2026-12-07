import { useState } from 'react';
import { ChevronDown, ExternalLink, MapPin } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import type { AgeSizeKey, CategoryFilter, StandardAgeSizeKey } from '../types/store';
import { STORE_GOOGLE_MAPS_URL, STORE_YANDEX_MAPS_URL } from '../utils/format';

interface FooterProps {
  lang: Language;
  isAdmin?: boolean;
  onSelectAge: (age: AgeSizeKey) => void;
  onSelectCategory: (cat: CategoryFilter) => void;
  onOpenSizeGuide: () => void;
  onOpenProfile?: () => void;
  onOpenAssistant?: () => void;
  onOpenAdmin: () => void;
}

const AGE_KEYS: StandardAgeSizeKey[] = ['8-9y', '10-11y', '12-13y', '14-16y'];

export function Footer({
  lang,
  isAdmin = false,
  onSelectAge,
  onSelectCategory,
  onOpenSizeGuide,
  onOpenProfile,
  onOpenAssistant,
  onOpenAdmin,
}: FooterProps) {
  const t = TRANSLATIONS[lang];
  const [openSection, setOpenSection] = useState<'age' | 'cat' | 'support' | null>(null);

  const toggleSection = (key: 'age' | 'cat' | 'support') => {
    setOpenSection((prev) => (prev === key ? null : key));
  };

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
    <footer className="bg-white border-t border-zinc-200">
      {/* Compact Mobile Footer (< md) */}
      <div className="md:hidden px-3.5 py-5 space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="font-display text-base font-extrabold text-zinc-950 whitespace-nowrap">
            Marvarid <span className="text-rose-600">Girls</span>
          </div>
          <div className="flex items-center gap-2.5 text-xs font-semibold">
            <a
              href="https://t.me/marvarid_girls"
              target="_blank"
              rel="noopener noreferrer"
              className="text-rose-600 hover:text-rose-700 whitespace-nowrap"
            >
              Telegram
            </a>
            <span className="text-zinc-300" aria-hidden="true">·</span>
            <a
              href="https://instagram.com/marvarid_girls"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-700 hover:text-rose-600 whitespace-nowrap"
            >
              Instagram
            </a>
          </div>
        </div>

        <div className="border-y border-zinc-200 divide-y divide-zinc-100">
          <div>
            <button
              type="button"
              aria-expanded={openSection === 'age'}
              onClick={() => toggleSection('age')}
              className="w-full py-2.5 min-h-[44px] flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-900 cursor-pointer"
            >
              <span>{t.footer.shopByAge}</span>
              <ChevronDown
                className={`w-4 h-4 text-zinc-400 transition-transform duration-150 ${
                  openSection === 'age' ? 'rotate-180 text-zinc-700' : ''
                }`}
              />
            </button>
            {openSection === 'age' && (
              <div className="grid grid-cols-2 gap-1.5 pb-3">
                {AGE_KEYS.map((age) => (
                  <button
                    key={age}
                    type="button"
                    onClick={() => onSelectAge(age)}
                    className="py-2 px-2.5 min-h-[38px] rounded-lg bg-zinc-50 hover:bg-zinc-100 text-left text-xs text-zinc-700 hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    <span className="font-mono font-semibold">{age}</span> · {t.ageLabels[age]}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <button
              type="button"
              aria-expanded={openSection === 'cat'}
              onClick={() => toggleSection('cat')}
              className="w-full py-2.5 min-h-[44px] flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-900 cursor-pointer"
            >
              <span>{t.footer.categories}</span>
              <ChevronDown
                className={`w-4 h-4 text-zinc-400 transition-transform duration-150 ${
                  openSection === 'cat' ? 'rotate-180 text-zinc-700' : ''
                }`}
              />
            </button>
            {openSection === 'cat' && (
              <div className="grid grid-cols-2 gap-1.5 pb-3">
                {(['Hoodies', 'Dresses', 'Denim', 'Sets', 'Sale'] as CategoryFilter[]).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => onSelectCategory(cat)}
                    className="py-2 px-2.5 min-h-[38px] rounded-lg bg-zinc-50 hover:bg-zinc-100 text-left text-xs font-medium text-zinc-700 hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    {categoryLabel(cat)}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            <button
              type="button"
              aria-expanded={openSection === 'support'}
              onClick={() => toggleSection('support')}
              className="w-full py-2.5 min-h-[44px] flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-zinc-900 cursor-pointer"
            >
              <span>{t.footer.support}</span>
              <ChevronDown
                className={`w-4 h-4 text-zinc-400 transition-transform duration-150 ${
                  openSection === 'support' ? 'rotate-180 text-zinc-700' : ''
                }`}
              />
            </button>
            {openSection === 'support' && (
              <div className="grid grid-cols-1 gap-1 pb-3 text-xs text-zinc-700">
                <button
                  type="button"
                  onClick={onOpenSizeGuide}
                  className="py-2 px-2.5 min-h-[38px] rounded-lg bg-zinc-50 text-left hover:text-rose-600 transition-colors cursor-pointer"
                >
                  {t.footer.sizeGuideLink}
                </button>
                {onOpenProfile && (
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="py-2 px-2.5 min-h-[38px] rounded-lg bg-zinc-50 text-left hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    {t.profile.title}
                  </button>
                )}
                {onOpenAssistant && (
                  <button
                    type="button"
                    onClick={onOpenAssistant}
                    className="py-2 px-2.5 min-h-[38px] rounded-lg bg-zinc-50 text-left hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    {t.assistant.needHelpBtn}
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="py-2 px-2.5 min-h-[38px] rounded-lg bg-zinc-50 text-left hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    {t.footer.adminLink}
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-1.5 text-[11px] text-zinc-600">
          <div className="flex items-start gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
            <span className="leading-snug">{t.footer.storeLocation}</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pl-5 font-semibold">
            <div className="flex items-center gap-2">
              <a
                href={STORE_GOOGLE_MAPS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-rose-600"
              >
                <span>{t.location.googleMaps}</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
              <span className="text-zinc-300" aria-hidden="true">·</span>
              <a
                href={STORE_YANDEX_MAPS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-zinc-700"
              >
                <span>{t.location.yandexMaps}</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </div>
            <div className="flex items-center gap-2 text-zinc-700 tabular-nums">
              <a href="tel:+998335711112" className="hover:text-rose-600">
                +998 33 571 11 12
              </a>
              <span className="text-zinc-300" aria-hidden="true">·</span>
              <a href="tel:+998335711113" className="hover:text-rose-600">
                11 13
              </a>
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-2 text-[11px] text-zinc-500">
          <span>{t.footer.copyright}</span>
        </div>
      </div>

      {/* Desktop & Tablet 4-Column Footer (>= md) */}
      <div className="hidden md:block max-w-7xl mx-auto px-6 lg:px-8 py-12">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          <div className="col-span-2 lg:col-span-1 space-y-2.5">
            <div className="font-display text-lg font-extrabold text-zinc-950">
              Marvarid <span className="text-rose-600">Girls</span>
            </div>
            <p className="text-xs text-zinc-600 leading-relaxed">
              {t.footer.tagline}
            </p>
            <p className="text-[11px] font-medium text-zinc-500">
              {t.promises.payTitle}
            </p>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-950">
              {t.footer.shopByAge}
            </h3>
            <ul className="space-y-2 text-xs text-zinc-600">
              {AGE_KEYS.map((age) => (
                <li key={age}>
                  <button
                    type="button"
                    onClick={() => onSelectAge(age)}
                    className="hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    <span className="font-mono">{age}</span> · {t.ageLabels[age]}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-950">
              {t.footer.categories}
            </h3>
            <ul className="space-y-2 text-xs text-zinc-600">
              {(['Hoodies', 'Dresses', 'Denim', 'Sets', 'Sale'] as CategoryFilter[]).map((cat) => (
                <li key={cat}>
                  <button
                    type="button"
                    onClick={() => onSelectCategory(cat)}
                    className="hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    {categoryLabel(cat)}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="col-span-2 lg:col-span-1 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-950">
              {t.footer.support}
            </h3>
            <ul className="space-y-2 text-xs text-zinc-600">
              <li>
                <button
                  type="button"
                  onClick={onOpenSizeGuide}
                  className="hover:text-rose-600 transition-colors cursor-pointer"
                >
                  {t.footer.sizeGuideLink}
                </button>
              </li>
              {onOpenProfile && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenProfile}
                    className="hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    {t.profile.title}
                  </button>
                </li>
              )}
              {onOpenAssistant && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenAssistant}
                    className="hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    {t.assistant.needHelpBtn}
                  </button>
                </li>
              )}
              {isAdmin && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="hover:text-rose-600 transition-colors cursor-pointer"
                  >
                    {t.footer.adminLink}
                  </button>
                </li>
              )}
              <li className="pt-0.5 space-y-1">
                <a
                  href={STORE_GOOGLE_MAPS_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-start gap-1.5 text-zinc-700 hover:text-rose-600 transition-colors font-medium"
                >
                  <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                  <span className="underline underline-offset-2 decoration-zinc-300 hover:decoration-rose-500">
                    {t.footer.storeLocation}
                  </span>
                </a>
                <div className="flex items-center gap-2.5 pl-5 text-[11px] font-semibold">
                  <a
                    href={STORE_GOOGLE_MAPS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700"
                  >
                    <span>{t.location.googleMaps}</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                  <span className="text-zinc-300" aria-hidden="true">·</span>
                  <a
                    href={STORE_YANDEX_MAPS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-zinc-600 hover:text-rose-600"
                  >
                    <span>{t.location.yandexMaps}</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                </div>
              </li>
              <li className="pt-1 space-y-1 text-[11px]">
                <div className="flex flex-wrap items-center gap-2 font-semibold text-zinc-700">
                  <a href="tel:+998335711112" className="hover:text-rose-600">
                    +998 33 571 11 12
                  </a>
                  <span className="text-zinc-300" aria-hidden="true">·</span>
                  <a href="tel:+998335711113" className="hover:text-rose-600">
                    +998 33 571 11 13
                  </a>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 font-semibold">
                  <a
                    href="https://t.me/marvarid_girls"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-rose-600 hover:text-rose-700"
                  >
                    Telegram
                  </a>
                  <span className="text-zinc-300" aria-hidden="true">·</span>
                  <a
                    href="https://instagram.com/marvarid_girls"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-zinc-700 hover:text-rose-600"
                  >
                    Instagram @marvarid_girls
                  </a>
                </div>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-zinc-100 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
          <span>{t.footer.copyright}</span>
          <span>{t.footer.bottomPromise}</span>
        </div>
      </div>
    </footer>
  );
}

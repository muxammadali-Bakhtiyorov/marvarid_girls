import { ExternalLink, MapPin } from 'lucide-react';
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
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8 text-sm">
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

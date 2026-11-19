import { TRANSLATIONS, type Language } from '../i18n/translations';
import type { AgeSizeKey, CategoryFilter } from '../types/store';
import { PaymentLogoStrip } from './PaymentBadges';

interface FooterProps {
  lang: Language;
  onSelectAge: (age: AgeSizeKey) => void;
  onSelectCategory: (cat: CategoryFilter) => void;
  onOpenSizeGuide: () => void;
  onOpenAdmin: () => void;
}

const AGE_KEYS: AgeSizeKey[] = ['8-9y', '10-11y', '12-13y', '14-16y'];

export function Footer({
  lang,
  onSelectAge,
  onSelectCategory,
  onOpenSizeGuide,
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
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          <div className="space-y-2.5">
            <div className="font-display text-lg font-extrabold text-zinc-950">
              Marvarid <span className="text-rose-600">Girls</span>
            </div>
            <p className="text-xs text-zinc-600 leading-relaxed">
              {t.footer.tagline}
            </p>
            <div className="pt-1">
              <PaymentLogoStrip size="sm" />
            </div>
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

          <div className="space-y-2.5">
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
              <li>
                <button
                  type="button"
                  onClick={onOpenAdmin}
                  className="hover:text-rose-600 transition-colors cursor-pointer"
                >
                  {t.footer.adminLink}
                </button>
              </li>
              <li className="text-zinc-500">{t.footer.storeLocation}</li>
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

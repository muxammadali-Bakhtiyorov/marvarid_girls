import { useEffect } from 'react';
import { ExternalLink, MapPin, Ruler, X } from 'lucide-react';
import { AGE_SIZE_SPECS } from '../data/initialStoreData';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import { STORE_GOOGLE_MAPS_URL, STORE_YANDEX_MAPS_URL } from '../utils/format';

interface SizeGuideModalProps {
  lang: Language;
  isOpen: boolean;
  onClose: () => void;
}

export function SizeGuideModal({ lang, isOpen, onClose }: SizeGuideModalProps) {
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/50 backdrop-blur-xs mg-backdrop-enter"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="size-guide-title"
    >
      <div
        className="bg-white rounded-2xl border border-zinc-200 max-w-xl w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-8 shadow-xl space-y-5 sm:space-y-6 mg-modal-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-600">
              <Ruler className="w-4 h-4" />
              <span>{t.sizeGuide.kicker}</span>
            </div>
            <h2 id="size-guide-title" className="font-display text-xl sm:text-2xl font-bold text-zinc-950">
              {t.sizeGuide.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.sizeGuide.close}
            className="w-11 h-11 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-zinc-600 leading-relaxed">
          {t.sizeGuide.intro}
        </p>

        <div className="overflow-x-auto border border-zinc-200 rounded-xl">
          <table className="w-full text-left text-sm">
            <thead className="bg-zinc-50 border-b border-zinc-200 text-xs font-semibold text-zinc-700">
              <tr>
                <th className="py-3 px-4">{t.sizeGuide.colSize}</th>
                <th className="py-3 px-4">{t.sizeGuide.colAge}</th>
                <th className="py-3 px-4">{t.sizeGuide.colHeight}</th>
                <th className="py-3 px-4">{t.sizeGuide.colChest}</th>
                <th className="py-3 px-4">{t.sizeGuide.colWaist}</th>
                <th className="py-3 px-4">{t.sizeGuide.colHips}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 tabular-nums">
              {AGE_SIZE_SPECS.map((row) => (
                <tr key={row.key} className="hover:bg-zinc-50/70">
                  <td className="py-3 px-4 font-mono font-semibold text-rose-600 whitespace-nowrap">
                    {row.key}
                  </td>
                  <td className="py-3 px-4 text-zinc-900 font-medium whitespace-nowrap">
                    {t.ageLabels[row.key]}
                  </td>
                  <td className="py-3 px-4 text-zinc-900 font-semibold whitespace-nowrap">
                    {row.heightCm}
                  </td>
                  <td className="py-3 px-4 text-zinc-600 whitespace-nowrap">{row.chestCm}</td>
                  <td className="py-3 px-4 text-zinc-600 whitespace-nowrap">{row.waistCm}</td>
                  <td className="py-3 px-4 text-zinc-600 whitespace-nowrap">{row.hipsCm}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
          <div className="space-y-1.5">
            <a
              href={STORE_GOOGLE_MAPS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-start gap-1.5 text-xs text-zinc-600 hover:text-rose-600 transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
              <span className="underline underline-offset-2 decoration-zinc-300 hover:decoration-rose-500">
                {t.sizeGuide.footerNote}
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
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer self-end sm:self-auto"
          >
            {t.sizeGuide.close}
          </button>
        </div>
      </div>
    </div>
  );
}

import { useEffect } from 'react';
import { Ruler, X } from 'lucide-react';
import { AGE_SIZE_SPECS } from '../data/initialStoreData';
import { TRANSLATIONS, type Language } from '../i18n/translations';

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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/50 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="size-guide-title"
    >
      <div
        className="bg-white rounded-2xl border border-zinc-200 max-w-xl w-full p-6 sm:p-8 shadow-xl space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-600">
              <Ruler className="w-4 h-4" />
              <span>{t.sizeGuide.kicker}</span>
            </div>
            <h2 id="size-guide-title" className="font-display text-2xl font-bold text-zinc-950">
              {t.sizeGuide.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.sizeGuide.close}
            className="p-2 rounded-lg text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors cursor-pointer"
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

        <div className="flex items-center justify-between gap-4 pt-2">
          <p className="text-xs text-zinc-500">
            {t.sizeGuide.footerNote}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {t.sizeGuide.close}
          </button>
        </div>
      </div>
    </div>
  );
}

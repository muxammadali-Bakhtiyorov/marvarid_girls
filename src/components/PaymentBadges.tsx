import type { PaymentProvider } from '../types/store';

interface PaymentBadgeProps {
  provider: PaymentProvider;
  size?: 'sm' | 'md';
}

export function PaymentBrandMark({ provider, size = 'md' }: PaymentBadgeProps) {
  const boxClass = size === 'sm' ? 'h-5 px-2 text-[11px]' : 'h-6 px-2.5 text-xs';

  if (provider === 'Payme') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md font-extrabold tracking-tight bg-[#00CCCC]/15 text-[#008E8E] ${boxClass}`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-[#00B5B5] mr-1.5" aria-hidden="true" />
        Payme
      </span>
    );
  }

  if (provider === 'Click') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md font-extrabold tracking-tight bg-[#0073FF]/12 text-[#005CE6] ${boxClass}`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-[#0073FF] mr-1.5" aria-hidden="true" />
        CLICK
      </span>
    );
  }

  if (provider === 'Cash' || provider === 'Card' || provider === 'Transfer') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md font-extrabold tracking-tight bg-emerald-50 text-emerald-700 border border-emerald-200 ${boxClass}`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 mr-1.5" aria-hidden="true" />
        {provider}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-md font-extrabold tracking-tight bg-[#7000FF]/12 text-[#5E00D9] ${boxClass}`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-[#7000FF] mr-1.5" aria-hidden="true" />
      Uzum
    </span>
  );
}

export function PaymentLogoStrip({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <PaymentBrandMark provider="Payme" size={size} />
      <PaymentBrandMark provider="Click" size={size} />
      <PaymentBrandMark provider="Uzum" size={size} />
    </div>
  );
}

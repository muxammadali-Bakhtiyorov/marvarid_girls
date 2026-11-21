import { QrCode } from 'lucide-react';
import type { PaymentProvider } from '../types/store';

interface PaymentBadgeProps {
  provider: PaymentProvider;
  label?: string;
  size?: 'sm' | 'md';
}

export function PaymentBrandMark({ provider, label, size = 'md' }: PaymentBadgeProps) {
  const boxClass = size === 'sm' ? 'h-5 px-2 text-[11px]' : 'h-6 px-2.5 text-xs';

  if (provider === 'QR') {
    return (
      <span
        className={`inline-flex items-center justify-center gap-1.5 rounded-md font-bold tracking-tight bg-rose-50 text-rose-700 border border-rose-200 ${boxClass}`}
      >
        <QrCode className="w-3.5 h-3.5 text-rose-600 shrink-0" aria-hidden="true" />
        <span>{label ?? 'QR'}</span>
      </span>
    );
  }

  if (provider === 'Cash' || provider === 'Card' || provider === 'Transfer') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-md font-extrabold tracking-tight bg-emerald-50 text-emerald-700 border border-emerald-200 ${boxClass}`}
      >
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 mr-1.5" aria-hidden="true" />
        {label ?? provider}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-md font-bold tracking-tight bg-zinc-100 text-zinc-700 border border-zinc-200 ${boxClass}`}
    >
      {label ?? provider}
    </span>
  );
}

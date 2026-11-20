export interface TelegramWebAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

interface TelegramWebAppInstance {
  initData: string;
  initDataUnsafe?: {
    user?: TelegramWebAppUser;
    start_param?: string;
  };
  ready: () => void;
  expand: () => void;
  BackButton?: {
    show: () => void;
    hide: () => void;
    onClick: (cb: () => void) => void;
    offClick: (cb: () => void) => void;
  };
  openTelegramLink?: (url: string) => void;
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebAppInstance;
    };
  }
}

export function getTelegramWebApp(): TelegramWebAppInstance | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

export function isTelegramMiniApp(): boolean {
  const wa = getTelegramWebApp();
  return Boolean(wa && typeof wa.initData === 'string' && wa.initData.trim().length > 0);
}

export function getTelegramInitData(): string {
  const wa = getTelegramWebApp();
  return wa?.initData?.trim() ?? '';
}

export function getTelegramUser(): TelegramWebAppUser | null {
  const wa = getTelegramWebApp();
  return wa?.initDataUnsafe?.user ?? null;
}

export function getTelegramStartParam(): string {
  const wa = getTelegramWebApp();
  return wa?.initDataUnsafe?.start_param?.trim() ?? '';
}

export function initTelegramWebApp(): void {
  const wa = getTelegramWebApp();
  if (!wa) return;
  try {
    wa.ready();
    wa.expand();
  } catch {
    // ignore outside Telegram client
  }
}

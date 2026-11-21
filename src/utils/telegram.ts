export interface TelegramWebAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

interface TelegramCloudStorage {
  getItem: (key: string, cb: (err: unknown, val?: string) => void) => void;
  setItem: (key: string, value: string, cb?: (err: unknown, ok?: boolean) => void) => void;
  removeItem: (key: string, cb?: (err: unknown) => void) => void;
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
  CloudStorage?: TelegramCloudStorage;
  openLink?: (url: string, options?: { try_instant_view?: boolean }) => void;
  openTelegramLink?: (url: string) => void;
  onEvent?: (eventType: string, cb: () => void) => void;
  offEvent?: (eventType: string, cb: () => void) => void;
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

export function openTelegramExternalLink(url: string): boolean {
  const wa = getTelegramWebApp();
  if (wa?.openLink) {
    try {
      wa.openLink(url, { try_instant_view: false });
      return true;
    } catch {
      // fall through
    }
  }
  return false;
}

export function readTgCloudStorage(key: string): Promise<string | null> {
  return new Promise((resolve) => {
    const cs = getTelegramWebApp()?.CloudStorage;
    if (!cs) {
      resolve(null);
      return;
    }
    try {
      cs.getItem(key, (err, val) => {
        if (err || typeof val !== 'string' || val.trim() === '') {
          resolve(null);
          return;
        }
        resolve(val.trim());
      });
    } catch {
      resolve(null);
    }
  });
}

export function writeTgCloudStorage(key: string, value: string): Promise<void> {
  return new Promise((resolve) => {
    const cs = getTelegramWebApp()?.CloudStorage;
    if (!cs) {
      resolve();
      return;
    }
    try {
      if (value === '') {
        cs.removeItem(key, () => resolve());
      } else {
        cs.setItem(key, value, () => resolve());
      }
    } catch {
      resolve();
    }
  });
}

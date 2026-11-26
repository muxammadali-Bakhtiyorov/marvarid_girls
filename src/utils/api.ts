import type {
  AgeSizeKey,
  DeliveryMethod,
  OfflinePaymentMethod,
  Order,
  OrderItem,
  OrderStatus,
  PaymentProvider,
  Product,
  ProductStatus,
  PromoCode,
} from '../types/store';
import { getFirebaseIdToken } from '../lib/firebase';
import { sanitizeSafeUrl } from './format';
import { getTelegramInitData } from './telegram';

export const CONFIGURED_API_URL = (import.meta.env.VITE_API_URL ?? '')
  .toString()
  .trim()
  .replace(/\/+$/, '');

const TG_GOOGLE_LINK_STORAGE_KEY = 'marvarid_tg_google_link_v1';
const TG_GOOGLE_PROFILE_CACHE_KEY = 'marvarid_tg_google_profile_v1';
let cachedTgGoogleLinkToken: string | null = null;

export interface CachedTgGoogleProfile {
  tgUid: string;
  googleUid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  isAdmin: boolean;
  exp: number;
}

export function decodeTgGoogleLinkTokenPayload(
  token: string,
  expectedTgUid?: string,
): Omit<CachedTgGoogleProfile, 'isAdmin'> | null {
  try {
    const [encoded] = token.trim().split('.');
    if (!encoded) return null;
    const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (b64.length % 4)) % 4;
    const padded = b64 + '='.repeat(padLen);
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    const jsonStr = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(jsonStr) as Record<string, unknown>;
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      typeof parsed.tgUid !== 'string' ||
      typeof parsed.googleUid !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowSec
    ) {
      return null;
    }
    if (expectedTgUid && parsed.tgUid !== expectedTgUid) {
      return null;
    }
    return {
      tgUid: parsed.tgUid,
      googleUid: parsed.googleUid,
      email: parsed.email,
      ...(typeof parsed.displayName === 'string' && parsed.displayName.trim()
        ? { displayName: parsed.displayName.trim() }
        : {}),
      ...(typeof parsed.photoURL === 'string' && parsed.photoURL.startsWith('https://')
        ? { photoURL: parsed.photoURL }
        : {}),
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function getCachedTgGoogleProfile(expectedTgUid?: string): CachedTgGoogleProfile | null {
  try {
    const raw = window.localStorage.getItem(TG_GOOGLE_PROFILE_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CachedTgGoogleProfile>;
      const nowSec = Math.floor(Date.now() / 1000);
      if (
        parsed &&
        typeof parsed.tgUid === 'string' &&
        (!expectedTgUid || parsed.tgUid === expectedTgUid) &&
        typeof parsed.googleUid === 'string' &&
        typeof parsed.email === 'string' &&
        typeof parsed.exp === 'number' &&
        parsed.exp > nowSec
      ) {
        return {
          tgUid: parsed.tgUid,
          googleUid: parsed.googleUid,
          email: parsed.email,
          ...(typeof parsed.displayName === 'string' ? { displayName: parsed.displayName } : {}),
          ...(typeof parsed.photoURL === 'string' ? { photoURL: parsed.photoURL } : {}),
          isAdmin: Boolean(parsed.isAdmin),
          exp: parsed.exp,
        };
      }
    }
  } catch {
    // ignore storage errors
  }
  const token = getStoredTgGoogleLinkToken();
  if (!token) return null;
  const decoded = decodeTgGoogleLinkTokenPayload(token, expectedTgUid);
  if (!decoded) return null;
  return { ...decoded, isAdmin: false };
}

export function setCachedTgGoogleProfile(profile: CachedTgGoogleProfile | null): void {
  try {
    if (profile) {
      window.localStorage.setItem(TG_GOOGLE_PROFILE_CACHE_KEY, JSON.stringify(profile));
    } else {
      window.localStorage.removeItem(TG_GOOGLE_PROFILE_CACHE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getStoredTgGoogleLinkToken(): string | null {
  if (cachedTgGoogleLinkToken) return cachedTgGoogleLinkToken;
  try {
    const val = window.localStorage.getItem(TG_GOOGLE_LINK_STORAGE_KEY);
    cachedTgGoogleLinkToken = val && val.trim() ? val.trim() : null;
    return cachedTgGoogleLinkToken;
  } catch {
    return null;
  }
}

export function setStoredTgGoogleLinkToken(token: string | null): void {
  cachedTgGoogleLinkToken = token && token.trim() ? token.trim() : null;
  try {
    if (cachedTgGoogleLinkToken) {
      window.localStorage.setItem(TG_GOOGLE_LINK_STORAGE_KEY, cachedTgGoogleLinkToken);
    } else {
      window.localStorage.removeItem(TG_GOOGLE_LINK_STORAGE_KEY);
      window.localStorage.removeItem(TG_GOOGLE_PROFILE_CACHE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export class AdminAuthError extends Error {
  constructor(message = 'Unauthorized: invalid admin key') {
    super(message);
    this.name = 'AdminAuthError';
  }
}

interface RawDbProduct {
  id: string;
  title: string;
  price_uzs: number | string;
  age_sizes?: Record<string, number> | null;
  category: string;
  images?: unknown;
  status: string;
  created_at?: string;
}

interface RawDbOrder {
  id: string;
  total_uzs: number | string;
  status: string;
  payment_provider?: string | null;
  customer_name?: string | null;
  phone?: string | null;
  delivery_method?: string | null;
  address?: string | null;
  promo_code?: string | null;
  discount_uzs?: number | string | null;
  telegram_receipt_url?: string | null;
  qr_card_number?: string | null;
  rejection_reason?: string | null;
  receipt_submitted?: boolean;
  verification_progress?: {
    approved_count?: number;
    required_count?: number;
    rejected?: boolean;
    receipt_submitted?: boolean;
  } | null;
  items?: unknown;
  created_at?: string | null;
}

interface RawDbPromo {
  id: string;
  code: string;
  type: string;
  value: number | string;
  expires_at?: string;
  expiresAt?: string;
  active: boolean;
  description?: string;
}

function formatTimestamp(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function normalizeAgeSizes(raw?: Record<string, number> | null): Record<AgeSizeKey, number> {
  const source = raw && typeof raw === 'object' ? raw : {};
  const result: Record<AgeSizeKey, number> = {};
  for (const [rawKey, rawVal] of Object.entries(source)) {
    const cleanKey = rawKey.trim();
    if (!cleanKey) continue;
    result[cleanKey] = Math.max(0, Math.floor(Number(rawVal ?? 0) || 0));
  }
  if (Object.keys(result).length === 0) {
    return {
      '8-9y': 0,
      '10-11y': 0,
      '12-13y': 0,
      '14-16y': 0,
    };
  }
  return result;
}

function normalizePaymentProvider(raw?: string | null): PaymentProvider {
  const lower = (raw ?? '').toLowerCase();
  if (lower === 'payme') return 'Payme';
  if (lower === 'click') return 'Click';
  if (lower === 'uzum') return 'Uzum';
  if (lower === 'cash' || lower === 'offline_cash') return 'Cash';
  if (lower === 'card' || lower === 'offline_card') return 'Card';
  if (lower === 'transfer' || lower === 'offline_transfer') return 'Transfer';
  return 'QR';
}

function normalizeOrderStatus(raw?: string): OrderStatus {
  if (raw === 'processing') return 'processing';
  if (raw === 'paid') return 'paid';
  if (raw === 'shipped') return 'shipped';
  if (raw === 'cancelled') return 'cancelled';
  if (raw === 'refunded') return 'refunded';
  return 'pending';
}

function normalizeProductStatus(raw?: string): ProductStatus {
  if (raw === 'published') return 'published';
  if (raw === 'archived') return 'archived';
  return 'draft';
}

export function mapDbProduct(row: RawDbProduct): Product {
  const images = Array.isArray(row.images)
    ? row.images
        .map((url) => sanitizeSafeUrl(url, { allowRelative: true }))
        .filter((url): url is string => Boolean(url))
    : [];

  return {
    id: String(row.id),
    title: String(row.title ?? 'Untitled'),
    category: String(row.category ?? 'Sets'),
    priceUzs: Math.max(0, Number(row.price_uzs ?? 0) || 0),
    originalPriceUzs: null,
    status: normalizeProductStatus(row.status),
    source: 'telegram_bot',
    telegramMeta: {
      uploadedBy: 'Telegram Bot · R2',
      uploadedAt: formatTimestamp(row.created_at),
      captionRaw: '',
    },
    images,
    description: '',
    fabric: '',
    care: '',
    ageSizes: normalizeAgeSizes(row.age_sizes),
  };
}

export function mapDbOrder(row: RawDbOrder): Order {
  const rawItems = Array.isArray(row.items) ? row.items : [];
  const items: OrderItem[] = rawItems
    .filter((i): i is Record<string, unknown> => typeof i === 'object' && i !== null)
    .map((i) => ({
      productId: String(i.productId ?? ''),
      title: String(i.title ?? 'Item'),
      size: (String(i.size ?? '10-11y') as AgeSizeKey),
      quantity: Math.max(1, Number(i.quantity ?? 1) || 1),
      priceUzs: Math.max(0, Number(i.priceUzs ?? 0) || 0),
    }));

  const rawProgress = row.verification_progress;
  const verificationProgress =
    rawProgress && typeof rawProgress === 'object'
      ? {
          approvedCount: Math.max(0, Number(rawProgress.approved_count ?? 0) || 0),
          requiredCount: Math.max(0, Number(rawProgress.required_count ?? 0) || 0),
          rejected: Boolean(rawProgress.rejected),
          receiptSubmitted: Boolean(
            rawProgress.receipt_submitted ?? row.receipt_submitted ?? false,
          ),
        }
      : undefined;

  return {
    id: String(row.id),
    customerName: row.customer_name ? String(row.customer_name) : 'Покупатель',
    phone: row.phone ? String(row.phone) : '—',
    deliveryMethod: row.delivery_method === 'pickup' ? 'pickup' : 'courier',
    address: row.address ? String(row.address) : '—',
    paymentProvider: normalizePaymentProvider(row.payment_provider),
    status: normalizeOrderStatus(row.status),
    totalUzs: Math.max(0, Number(row.total_uzs ?? 0) || 0),
    discountUzs: Math.max(0, Number(row.discount_uzs ?? 0) || 0),
    promoCode: row.promo_code ? String(row.promo_code) : undefined,
    telegramReceiptUrl: sanitizeSafeUrl(row.telegram_receipt_url),
    qrCardNumber: row.qr_card_number ? String(row.qr_card_number) : null,
    verificationProgress,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    createdAt: formatTimestamp(row.created_at),
    items,
  };
}

export function mapDbPromo(row: RawDbPromo): PromoCode {
  return {
    id: String(row.id),
    code: String(row.code).toUpperCase(),
    type: row.type === 'fixed' ? 'fixed' : 'percent',
    value: Math.max(0, Number(row.value ?? 0) || 0),
    expiresAt: String(row.expires_at ?? row.expiresAt ?? '2026-12-31'),
    active: Boolean(row.active),
    description: String(row.description ?? ''),
  };
}

async function requestJson<T>(
  baseUrl: string,
  path: string,
  options: RequestInit = {},
  adminKey?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (adminKey) {
    headers['x-admin-key'] = adminKey;
  }

  const tgInitData = getTelegramInitData();
  if (tgInitData && !headers['X-Telegram-Init-Data']) {
    headers['X-Telegram-Init-Data'] = tgInitData;
    const linkToken = getStoredTgGoogleLinkToken();
    if (linkToken && !headers['X-Telegram-Google-Link']) {
      headers['X-Telegram-Google-Link'] = linkToken;
    }
  }

  if (!headers['Authorization']) {
    const idToken = await getFirebaseIdToken();
    if (idToken) {
      headers['Authorization'] = `Bearer ${idToken}`;
    }
  }

  const res = await fetch(`${baseUrl}${path}`, {
    cache: 'no-store',
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new Error(`Unexpected response from server (HTTP ${res.status})`);
  }

  const data = (await res.json()) as { ok?: boolean; error?: string } & T;
  if (res.status === 401) {
    throw new AdminAuthError(data.error ?? 'Unauthorized');
  }
  if (!res.ok || data.ok === false) {
    throw new Error(data.error ?? `Request failed (HTTP ${res.status})`);
  }
  return data;
}

/**
 * Checks whether a same-origin Express backend is mounted (useful for single-host Render deploys
 * when VITE_API_URL was left blank). Returns products if reachable, or null otherwise.
 */
export async function probeSameOriginProducts(): Promise<Product[] | null> {
  try {
    const res = await fetch('/api/products', {
      headers: { Accept: 'application/json' },
    });
    const contentType = res.headers.get('content-type') ?? '';
    if (!res.ok || !contentType.includes('application/json')) {
      return null;
    }
    const data = (await res.json()) as { ok?: boolean; products?: RawDbProduct[] };
    if (!data.ok || !Array.isArray(data.products)) {
      return null;
    }
    return data.products.map(mapDbProduct);
  } catch {
    return null;
  }
}

export async function fetchPublishedProducts(baseUrl: string): Promise<Product[]> {
  const data = await requestJson<{ products: RawDbProduct[] }>(baseUrl, '/api/products');
  return (data.products ?? []).map(mapDbProduct);
}

export async function fetchActivePromos(baseUrl: string): Promise<PromoCode[]> {
  const data = await requestJson<{ promos: RawDbPromo[] }>(baseUrl, '/api/promos');
  return (data.promos ?? []).map(mapDbPromo);
}

export async function createOrderApi(
  baseUrl: string,
  payload: {
    customerName: string;
    phone: string;
    deliveryMethod: DeliveryMethod;
    address: string;
    paymentProvider: PaymentProvider;
    promoCode?: string;
    items: Array<{ productId: string; size: AgeSizeKey; quantity: number }>;
  },
): Promise<Order> {
  const data = await requestJson<{ order: RawDbOrder }>(baseUrl, '/api/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return mapDbOrder(data.order);
}

export async function fetchOrderStatusApi(baseUrl: string, orderId: string): Promise<Order> {
  const data = await requestJson<{ order: RawDbOrder }>(
    baseUrl,
    `/api/orders/${encodeURIComponent(orderId)}`,
  );
  return mapDbOrder(data.order);
}

export async function fetchMyOrdersApi(baseUrl: string): Promise<Order[]> {
  const data = await requestJson<{ orders: RawDbOrder[] }>(baseUrl, '/api/my/orders');
  return (data.orders ?? []).map(mapDbOrder);
}

export async function cancelMyOrderApi(baseUrl: string, orderId: string): Promise<Order> {
  const data = await requestJson<{ order: RawDbOrder }>(
    baseUrl,
    `/api/my/orders/${encodeURIComponent(orderId)}/cancel`,
    { method: 'POST' },
  );
  return mapDbOrder(data.order);
}

export interface AskAiHistoryItem {
  role: 'user' | 'assistant';
  text: string;
}

export async function askStoreAiApi(
  baseUrl: string,
  payload: {
    question: string;
    lang: string;
    product?: Product | null;
    history?: AskAiHistoryItem[];
    catalog?: Array<{
      id: string;
      title: string;
      category: string;
      priceUzs: number;
      ageSizes: Record<string, number>;
    }>;
  },
): Promise<string> {
  const data = await requestJson<{ answer: string }>(baseUrl, '/api/ai/ask', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.answer;
}

export async function fetchAdminProducts(baseUrl: string, adminKey?: string): Promise<Product[]> {
  const data = await requestJson<{ products: RawDbProduct[] }>(
    baseUrl,
    '/api/admin/products',
    {},
    adminKey,
  );
  return (data.products ?? []).map(mapDbProduct);
}

export async function updateAdminProduct(
  baseUrl: string,
  productId: string,
  patch: {
    status?: ProductStatus;
    ageSizes?: Record<AgeSizeKey, number>;
    title?: string;
    category?: string;
    priceUzs?: number;
  },
  adminKey?: string,
): Promise<Product> {
  const data = await requestJson<{ product: RawDbProduct }>(
    baseUrl,
    `/api/admin/products/${encodeURIComponent(productId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    },
    adminKey,
  );
  return mapDbProduct(data.product);
}

export async function deleteAdminProduct(
  baseUrl: string,
  productId: string,
  adminKey?: string,
): Promise<{ deletedId: string; deletedImagesCount: number }> {
  const data = await requestJson<{ deletedId: string; deletedImagesCount: number }>(
    baseUrl,
    `/api/admin/products/${encodeURIComponent(productId)}`,
    { method: 'DELETE' },
    adminKey,
  );
  return {
    deletedId: data.deletedId ?? productId,
    deletedImagesCount: Number(data.deletedImagesCount ?? 0),
  };
}

export async function cleanupAdminProducts(
  baseUrl: string,
  statuses: Array<'draft' | 'archived'>,
  adminKey?: string,
): Promise<{ deletedCount: number; deletedImagesCount: number; deletedIds: string[] }> {
  const data = await requestJson<{
    deletedCount: number;
    deletedImagesCount: number;
    deletedIds: string[];
  }>(
    baseUrl,
    '/api/admin/products/cleanup',
    {
      method: 'POST',
      body: JSON.stringify({ statuses }),
    },
    adminKey,
  );
  return {
    deletedCount: Number(data.deletedCount ?? 0),
    deletedImagesCount: Number(data.deletedImagesCount ?? 0),
    deletedIds: Array.isArray(data.deletedIds) ? data.deletedIds : [],
  };
}

export async function sellOfflineAdminProduct(
  baseUrl: string,
  productId: string,
  payload: {
    size: AgeSizeKey;
    quantity: number;
    unitPriceUzs: number;
    paymentMethod: OfflinePaymentMethod;
    note?: string;
    archiveIfEmpty?: boolean;
  },
  adminKey?: string,
): Promise<{ product: Product; order: Order }> {
  const data = await requestJson<{ product: RawDbProduct; order: RawDbOrder }>(
    baseUrl,
    `/api/admin/products/${encodeURIComponent(productId)}/sell-offline`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    adminKey,
  );
  return {
    product: mapDbProduct(data.product),
    order: mapDbOrder(data.order),
  };
}

export async function fetchAdminOrders(baseUrl: string, adminKey?: string): Promise<Order[]> {
  const data = await requestJson<{ orders: RawDbOrder[] }>(
    baseUrl,
    '/api/admin/orders',
    {},
    adminKey,
  );
  return (data.orders ?? []).map(mapDbOrder);
}

export async function updateAdminOrderStatus(
  baseUrl: string,
  orderId: string,
  status: OrderStatus,
  adminKey?: string,
): Promise<Order> {
  const data = await requestJson<{ order: RawDbOrder }>(
    baseUrl,
    `/api/admin/orders/${encodeURIComponent(orderId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    },
    adminKey,
  );
  return mapDbOrder(data.order);
}

export async function fetchAdminPromos(baseUrl: string, adminKey?: string): Promise<PromoCode[]> {
  const data = await requestJson<{ promos: RawDbPromo[] }>(
    baseUrl,
    '/api/admin/promos',
    {},
    adminKey,
  );
  return (data.promos ?? []).map(mapDbPromo);
}

export async function createAdminPromo(
  baseUrl: string,
  payload: { code: string; type: 'percent' | 'fixed'; value: number; expiresAt: string; description: string },
  adminKey?: string,
): Promise<PromoCode> {
  const data = await requestJson<{ promo: RawDbPromo }>(
    baseUrl,
    '/api/admin/promos',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    adminKey,
  );
  return mapDbPromo(data.promo);
}

export async function toggleAdminPromo(
  baseUrl: string,
  promoId: string,
  active: boolean,
  adminKey?: string,
): Promise<PromoCode> {
  const data = await requestJson<{ promo: RawDbPromo }>(
    baseUrl,
    `/api/admin/promos/${encodeURIComponent(promoId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    },
    adminKey,
  );
  return mapDbPromo(data.promo);
}

export async function startTelegramGoogleLinkApi(
  baseUrl: string,
): Promise<{ code: string; expiresInSec: number }> {
  const data = await requestJson<{ code: string; expiresInSec: number }>(
    baseUrl,
    '/api/auth/tg-link-start',
    { method: 'POST' },
  );
  return { code: data.code, expiresInSec: data.expiresInSec };
}

export async function getTelegramGoogleLinkStatusApi(
  baseUrl: string,
  code?: string,
): Promise<{
  linked: boolean;
  isAdmin?: boolean;
  linkToken?: string;
  email?: string;
  googleUid?: string;
  displayName?: string;
  photoURL?: string;
}> {
  const qs = code ? `?code=${encodeURIComponent(code)}` : '';
  const path = `/api/auth/tg-link-status${qs}`;
  const maxAttempts = code ? 1 : 3;
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return await requestJson<{
        linked: boolean;
        isAdmin?: boolean;
        linkToken?: string;
        email?: string;
        googleUid?: string;
        displayName?: string;
        photoURL?: string;
      }>(baseUrl, path);
    } catch (err) {
      lastError = err;
      if (err instanceof AdminAuthError || attempt === maxAttempts - 1) {
        throw err;
      }
      await new Promise((r) => window.setTimeout(r, 1500 * (attempt + 1)));
    }
  }
  throw lastError;
}

export async function fetchAuthMeApi(
  baseUrl: string,
): Promise<{ authenticated: boolean; email: string | null; isAdmin: boolean }> {
  return requestJson<{ authenticated: boolean; email: string | null; isAdmin: boolean }>(
    baseUrl,
    '/api/auth/me',
  );
}

export async function completeTelegramGoogleLinkApi(
  baseUrl: string,
  payload: { code: string; displayName?: string; photoURL?: string },
): Promise<{ email: string; displayName: string; photoURL?: string }> {
  return requestJson<{ email: string; displayName: string; photoURL?: string }>(
    baseUrl,
    '/api/auth/tg-link-complete',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}

export async function unlinkTelegramGoogleApi(baseUrl: string): Promise<void> {
  await requestJson<{ ok: boolean }>(baseUrl, '/api/auth/tg-link-unlink', {
    method: 'POST',
  });
}

import type { Language } from '../i18n/translations';
import type { AgeSizeKey, CategoryFilter, ProductCategory } from '../types/store';

export const STORE_COORDS = { lat: 41.347091, lng: 69.199376 } as const;
export const TASHKENT_CENTER_COORDS = { lat: 41.311081, lng: 69.240562 } as const;

export const STORE_GOOGLE_MAPS_URL =
  'https://www.google.com/maps?q=41.347091,69.199376&ll=41.347091,69.199376&z=16';

export const STORE_YANDEX_MAPS_URL =
  'https://yandex.uz/maps/?pt=69.199376,41.347091&z=16&l=map';

export function extractAddressCoords(address: string): { lat: number; lng: number } | null {
  const osmMatch = address.match(/openstreetmap\.org\/\?mlat=(-?\d+(?:\.\d+)?)&mlon=(-?\d+(?:\.\d+)?)/i);
  if (osmMatch) {
    const lat = Number(osmMatch[1]);
    const lng = Number(osmMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  const match = address.match(/(?:maps\.google\.com\/\?q=|google\.com\/maps\?q=)(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

export function sanitizeSafeUrl(
  raw: unknown,
  { allowRelative = false }: { allowRelative?: boolean } = {},
): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function splitAddressAndMapsUrl(address: string): {
  displayAddress: string;
  mapsUrl: string | null;
} {
  const match = address.match(
    /\s*(?:—|-)?\s*(https:\/\/(?:www\.openstreetmap\.org\/\?mlat=|maps\.google\.com\/\?q=|www\.google\.com\/maps\?q=)[^\s]+)\s*$/i,
  );
  if (!match?.[1]) {
    return { displayAddress: address, mapsUrl: null };
  }
  const cleanText = address.slice(0, match.index).trim();
  return {
    displayAddress: cleanText || address,
    mapsUrl: sanitizeSafeUrl(match[1]),
  };
}

export function formatUZS(amount: number, lang: Language = 'ru'): string {
  const rounded = Math.round(amount);
  const formatted = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const unit = lang === 'ru' ? 'сум' : lang === 'uz' ? "so'm" : 'UZS';
  return `${formatted} ${unit}`;
}

export function getTotalStock(ageSizes: Record<AgeSizeKey, number>): number {
  return Object.values(ageSizes).reduce((sum, count) => sum + Math.max(0, count), 0);
}

export interface ParsedTelegramCaption {
  title: string;
  priceUzs: number;
  ageSizes: Record<AgeSizeKey, number>;
  category: ProductCategory;
}

const CATEGORY_MAP: Record<string, string> = {
  hoodies: 'Hoodies',
  hoodie: 'Hoodies',
  'худи': 'Hoodies',
  dresses: 'Dresses',
  dress: 'Dresses',
  'платья': 'Dresses',
  'платье': 'Dresses',
  denim: 'Denim',
  jeans: 'Denim',
  'джинсы': 'Denim',
  sets: 'Sets',
  set: 'Sets',
  'комплекты': 'Sets',
  'комплект': 'Sets',
};

export function normalizeCategoryKey(category: string): CategoryFilter | string {
  const clean = category.trim();
  return CATEGORY_MAP[clean.toLowerCase()] ?? clean;
}

/**
 * Mirrors server.ts caption parser:
 * "Title | PriceUZS | 8-9y:qty, 10-11y:qty | Category"
 */
export function parseTelegramCaption(caption: string): ParsedTelegramCaption {
  const parts = caption.split('|').map((p) => p.trim());
  if (parts.length !== 4) {
    throw new Error('Caption must have 4 fields separated by "|": Title | PriceUZS | Sizes | Category');
  }

  const [title, priceRaw, sizesRaw, categoryRaw] = parts;
  if (!title || title.length > 200) {
    throw new Error('Title must be between 1 and 200 characters.');
  }

  const priceDigits = priceRaw.replace(/[\s,._]/g, '');
  if (!/^\d+$/.test(priceDigits) || Number(priceDigits) <= 0) {
    throw new Error('Price must be a positive whole number in UZS.');
  }
  const priceUzs = Number(priceDigits);

  const ageSizes: Record<AgeSizeKey, number> = {
    '8-9y': 0,
    '10-11y': 0,
    '12-13y': 0,
    '14-16y': 0,
  };

  let parsedAnySize = false;
  for (const chunk of sizesRaw.split(',')) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    const [labelRaw, qtyRaw] = trimmed.split(':').map((s) => s.trim());
    const normalizedLabel = labelRaw?.toLowerCase() as AgeSizeKey;
    if (!(normalizedLabel in ageSizes)) {
      throw new Error(`Unsupported size "${labelRaw}". Use 8-9y, 10-11y, 12-13y, or 14-16y.`);
    }
    if (!qtyRaw || !/^\d+$/.test(qtyRaw)) {
      throw new Error(`Invalid stock quantity for ${labelRaw}.`);
    }
    ageSizes[normalizedLabel] = Number(qtyRaw);
    parsedAnySize = true;
  }

  if (!parsedAnySize) {
    throw new Error('Provide at least one size quantity (e.g. 10-11y:5).');
  }

  const cleanCategory = categoryRaw.trim();
  if (!cleanCategory || cleanCategory.length > 100) {
    throw new Error('Category must be between 1 and 100 characters.');
  }
  const mappedCategory = CATEGORY_MAP[cleanCategory.toLowerCase()] ?? cleanCategory;

  return { title, priceUzs, ageSizes, category: mappedCategory };
}

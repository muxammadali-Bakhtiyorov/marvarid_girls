/**
 * =============================================================================
 *  Marvarid Girls — Backend (single file)
 *  Trendy clothing store for 8-16 year olds, Uzbekistan
 * =============================================================================
 *
 *  Stack : Node.js 18+ (native fetch) · TypeScript · Express · Supabase
 *          Cloudflare R2 (S3 API) · sharp
 *
 *  Install:
 *    npm i express @supabase/supabase-js @aws-sdk/client-s3 sharp
 *    npm i -D typescript tsx @types/node @types/express
 *
 *  Run (dev):   npx tsx server.ts
 *  Build/run:   npx tsc --target ES2022 --module commonjs --esModuleInterop \
 *                    --strict --outDir dist server.ts && node dist/server.js
 *
 * -----------------------------------------------------------------------------
 *  REQUIRED ENV VARS
 *    SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
 *    R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME,
 *    TELEGRAM_BOT_TOKEN, ADMIN_TELEGRAM_ID
 *
 *  OPTIONAL ENV VARS (strongly recommended in production)
 *    PORT                     – HTTP port (default 3000)
 *    R2_PUBLIC_URL            – public base URL of the bucket, e.g.
 *                               https://pub-xxxx.r2.dev or https://cdn.marvaridgirls.uz
 *                               (R2_ENDPOINT is a private S3 API URL, NOT public!)
 *    TELEGRAM_WEBHOOK_SECRET  – the `secret_token` you passed to Telegram setWebhook
 *    PAYME_KEY                – Payme merchant key (Basic auth password for "Paycom")
 *    CLICK_SECRET_KEY         – Click merchant secret key
 *    CLICK_SERVICE_ID         – Click service id (optional extra check)
 *
 * -----------------------------------------------------------------------------
 *  EXPECTED SUPABASE SCHEMA (run once in the SQL editor)
 *
 *    create table if not exists products (
 *      id          uuid primary key default gen_random_uuid(),
 *      title       text        not null,
 *      price_uzs   bigint      not null check (price_uzs > 0),
 *      age_sizes   jsonb       not null default '{}'::jsonb,   -- {"8-9y": 5, "10-11y": 3}
 *      category    text        not null,
 *      images      jsonb       not null default '[]'::jsonb,   -- ["https://.../a.webp"]
 *      status      text        not null default 'draft'
 *                  check (status in ('draft','published','archived')),
 *      created_at  timestamptz not null default now()
 *    );
 *
 *    create table if not exists orders (
 *      id                      uuid primary key default gen_random_uuid(),
 *      total_uzs               bigint      not null,
 *      status                  text        not null default 'pending'
 *                              check (status in ('pending','processing','paid','cancelled','refunded')),
 *      payment_provider        text,
 *      payment_transaction_id  text,
 *      payment_create_time     bigint,   -- ms epoch
 *      payment_perform_time    bigint,
 *      payment_cancel_time     bigint,
 *      payment_reason          integer,
 *      paid_at                 timestamptz,
 *      created_at              timestamptz not null default now()
 *    );
 *
 *  Telegram webhook registration (once):
 *    curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
 *      -d "url=https://YOUR_DOMAIN/api/telegram-webhook" \
 *      -d "secret_token=$TELEGRAM_WEBHOOK_SECRET" \
 *      -d 'allowed_updates=["message"]'
 *
 *  Caption format the admin sends with a photo (or the first photo of an album):
 *    Title | PriceUZS | 8-9y:qty, 10-11y:qty | Category
 *    e.g.  Pink Denim Jacket | 189000 | 8-9y:5, 10-11y:3, 12-13y:2 | Jackets
 *
 *  NOTE: album (media group) buffering is in-memory. Run a single instance (or
 *  use sticky routing) for the Telegram webhook. For multi-instance deployments
 *  move the buffer to Redis / a Supabase table.
 * =============================================================================
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import type { Server } from 'node:http';
import path from 'node:path';
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import sharp from 'sharp';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

// =============================================================================
// 1. CONFIGURATION
// =============================================================================

/** Reads a mandatory env var or aborts startup with a clear message. */
function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

/** Reads an optional env var (empty string counts as unset). */
function optionalEnv(name: string): string | undefined {
  const value = process.env[name];
  return value && value.trim() !== '' ? value.trim() : undefined;
}

interface AppConfig {
  port: number;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  r2Endpoint: string;
  r2AccessKeyId: string;
  r2SecretAccessKey: string;
  r2Bucket: string;
  r2PublicUrl: string | undefined;
  telegramBotToken: string;
  adminTelegramId: string;
  telegramWebhookSecret: string | undefined;
  paymeKey: string | undefined;
  paymeMerchantId: string | undefined;
  clickSecretKey: string | undefined;
  clickServiceId: string | undefined;
  clickMerchantId: string | undefined;
  uzumCheckoutUrl: string | undefined;
  allowedOrigin: string | undefined;
  adminApiKey: string | undefined;
}

const config: AppConfig = {
  port: Number(process.env.PORT ?? 3000),
  supabaseUrl: requireEnv('SUPABASE_URL'),
  supabaseServiceRoleKey: requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  r2Endpoint: requireEnv('R2_ENDPOINT'),
  r2AccessKeyId: requireEnv('R2_ACCESS_KEY_ID'),
  r2SecretAccessKey: requireEnv('R2_SECRET_ACCESS_KEY'),
  r2Bucket: requireEnv('R2_BUCKET_NAME'),
  r2PublicUrl: optionalEnv('R2_PUBLIC_URL'),
  telegramBotToken: requireEnv('TELEGRAM_BOT_TOKEN'),
  adminTelegramId: requireEnv('ADMIN_TELEGRAM_ID'),
  telegramWebhookSecret: optionalEnv('TELEGRAM_WEBHOOK_SECRET'),
  paymeKey: optionalEnv('PAYME_KEY'),
  paymeMerchantId: optionalEnv('PAYME_MERCHANT_ID'),
  clickSecretKey: optionalEnv('CLICK_SECRET_KEY'),
  clickServiceId: optionalEnv('CLICK_SERVICE_ID'),
  clickMerchantId: optionalEnv('CLICK_MERCHANT_ID'),
  uzumCheckoutUrl: optionalEnv('UZUM_CHECKOUT_URL'),
  allowedOrigin: optionalEnv('ALLOWED_ORIGIN'),
  adminApiKey: optionalEnv('ADMIN_API_KEY'),
};

if (!config.r2PublicUrl) {
  console.warn(
    '[config] R2_PUBLIC_URL is not set. Stored image URLs will point at the ' +
      'private S3 endpoint and will NOT be publicly reachable. Set R2_PUBLIC_URL.',
  );
}

/** Image pipeline constants. */
const IMAGE_MAX_WIDTH_PX = 1000;
const IMAGE_TARGET_MAX_BYTES = 200 * 1024; // ~200KB
const WEBP_QUALITY_STEPS: readonly number[] = [82, 72, 62, 52, 42, 32];
const MAX_IMAGES_PER_PRODUCT = 10; // Telegram albums hold at most 10 items
const ALBUM_FLUSH_DELAY_MS = 2000; // wait this long for remaining album parts
const TELEGRAM_TIMEOUT_MS = 20_000;

// =============================================================================
// 2. CLIENTS (Supabase, R2)
// =============================================================================

const supabase: SupabaseClient = createClient(
  config.supabaseUrl,
  config.supabaseServiceRoleKey,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

const r2 = new S3Client({
  region: 'auto', // R2 ignores region but the SDK requires one
  endpoint: config.r2Endpoint,
  credentials: {
    accessKeyId: config.r2AccessKeyId,
    secretAccessKey: config.r2SecretAccessKey,
  },
  forcePathStyle: true,
});

// =============================================================================
// 3. SHARED TYPES & HELPERS
// =============================================================================

/** Minimal subset of Telegram Bot API types we actually use. */
interface TgPhotoSize {
  file_id: string;
  file_unique_id: string;
  width: number;
  height: number;
  file_size?: number;
}
interface TgUser {
  id: number;
  is_bot: boolean;
  first_name?: string;
}
interface TgChat {
  id: number;
  type: 'private' | 'group' | 'supergroup' | 'channel';
}
interface TgMessage {
  message_id: number;
  from?: TgUser;
  chat: TgChat;
  date: number;
  text?: string;
  caption?: string;
  photo?: TgPhotoSize[];
  media_group_id?: string;
}
interface TgUpdate {
  update_id: number;
  message?: TgMessage;
}
interface TgApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
}
interface TgFile {
  file_id: string;
  file_path?: string;
}

/** Product fields parsed from the admin's caption. */
interface ParsedCaption {
  title: string;
  priceUzs: number;
  ageSizes: Record<string, number>;
  category: string;
}

/** Row shape returned from the `products` table. */
interface ProductRow {
  id: string;
  title: string;
  price_uzs: number;
  age_sizes: Record<string, number>;
  category: string;
  images: string[];
  status: string;
}

/** Error whose message is safe to show to the admin in Telegram. */
class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

/** Escapes text for Telegram's HTML parse mode. */
function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** Constant-time string comparison (prevents timing attacks on secrets). */
function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Wraps an async Express handler so rejected promises reach the error middleware. */
function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}

/** Narrow `unknown` to a plain object. */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// =============================================================================
// 4. TELEGRAM API HELPERS
// =============================================================================

const TG_API = `https://api.telegram.org/bot${config.telegramBotToken}`;
const TG_FILE_API = `https://api.telegram.org/file/bot${config.telegramBotToken}`;

/** Calls a Telegram Bot API method and returns its `result`. */
async function tgCall<T>(
  method: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(`${TG_API}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
  });
  const data = (await res.json()) as TgApiResponse<T>;
  if (!res.ok || !data.ok || data.result === undefined) {
    throw new Error(
      `Telegram ${method} failed: ${data.description ?? `HTTP ${res.status}`}`,
    );
  }
  return data.result;
}

/** Sends an HTML message with optional Telegram reply keyboard. Never throws. */
async function sendTelegramMessage(
  chatId: number,
  html: string,
  replyMarkup?: Record<string, unknown>,
): Promise<void> {
  try {
    await tgCall('sendMessage', {
      chat_id: chatId,
      text: html,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  } catch (err) {
    console.error('[telegram] sendMessage failed:', err);
  }
}

/** Downloads a Telegram file (photo) into memory via getFile. */
async function downloadTelegramFile(fileId: string): Promise<Buffer> {
  const file = await tgCall<TgFile>('getFile', { file_id: fileId });
  if (!file.file_path) {
    throw new Error('Telegram getFile returned no file_path');
  }
  const res = await fetch(`${TG_FILE_API}/${file.file_path}`, {
    signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Telegram file download failed: HTTP ${res.status}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

// =============================================================================
// 5. SMART CAPTION PARSER + INTERACTIVE TELEGRAM Q&A
//    Supports both:
//      - Strict: "Title | PriceUZS | 8-9y:qty, 10-11y:qty | Category"
//      - Natural: "Розовое худи 185к все по 5" or photo with Q&A prompts
// =============================================================================

const CAPTION_FORMAT_HELP =
  'Отправьте фото (или альбом) — можно:\n' +
  '• <b>Просто фото</b> или с короткой подписью (например: <code>Розовое худи 185к</code>) — я сам найду цену, категорию и спрошу, чего не хватает.\n' +
  '• Или сразу в 1 строку:\n<code>Title | PriceUZS | 8-9y:qty, 10-11y:qty | Category</code>';

const SIZE_LABEL_RE = /^\d{1,2}(?:-\d{1,2})?y$/i; // 8-9y, 10-11y, 14y

type DraftField = 'title' | 'priceUzs' | 'ageSizes' | 'category';

interface PartialDraft {
  title?: string;
  priceUzs?: number;
  ageSizes?: Record<string, number>;
  category?: string;
}

function parseCaption(caption: string | undefined): ParsedCaption {
  if (!caption || caption.trim() === '') {
    throw new UserFacingError(`Caption is missing.\n${CAPTION_FORMAT_HELP}`);
  }

  const parts = caption.split('|').map((p) => p.trim());
  if (parts.length !== 4) {
    throw new UserFacingError(
      `Expected 4 fields separated by "|", got ${parts.length}.\n${CAPTION_FORMAT_HELP}`,
    );
  }
  const [title, priceRaw, sizesRaw, category] = parts as [
    string,
    string,
    string,
    string,
  ];

  if (title.length === 0 || title.length > 200) {
    throw new UserFacingError('Title must be 1–200 characters.');
  }
  if (category.length === 0 || category.length > 100) {
    throw new UserFacingError('Category must be 1–100 characters.');
  }

  const priceDigits = priceRaw.replace(/[\s,._]/g, '');
  if (!/^\d+$/.test(priceDigits)) {
    throw new UserFacingError(`Invalid price: "${escapeHtml(priceRaw)}".`);
  }
  const priceUzs = Number(priceDigits);
  if (!Number.isSafeInteger(priceUzs) || priceUzs <= 0) {
    throw new UserFacingError('Price must be a positive whole number of UZS.');
  }

  const ageSizes: Record<string, number> = {};
  for (const chunk of sizesRaw.split(',')) {
    const entry = chunk.trim();
    if (entry === '') continue;
    const [labelRaw, qtyRaw, ...rest] = entry.split(':').map((s) => s.trim());
    if (rest.length > 0 || !labelRaw || qtyRaw === undefined) {
      throw new UserFacingError(
        `Invalid size entry: "${escapeHtml(entry)}". Use <code>8-9y:5</code>.`,
      );
    }
    if (!SIZE_LABEL_RE.test(labelRaw)) {
      throw new UserFacingError(
        `Invalid age label: "${escapeHtml(labelRaw)}". Use e.g. 8-9y.`,
      );
    }
    if (!/^\d+$/.test(qtyRaw)) {
      throw new UserFacingError(
        `Invalid quantity for ${escapeHtml(labelRaw)}: "${escapeHtml(qtyRaw)}".`,
      );
    }
    ageSizes[labelRaw.toLowerCase()] = Number(qtyRaw);
  }
  if (Object.keys(ageSizes).length === 0) {
    throw new UserFacingError('At least one size (e.g. 8-9y:5) is required.');
  }

  return { title, priceUzs, ageSizes, category };
}

function inferCategoryFromText(text: string): string | undefined {
  const lower = text.toLowerCase();
  if (/(?:худи|толстов|свитшот|бомбер|куртк|кофт|кардиган|hoodie|jacket|bomber|xudi|kurtka)/i.test(lower)) {
    return 'Hoodies';
  }
  if (/(?:плать|сарафан|юбк|dress|ko['‘’]?ylak|koylak|sundress)/i.test(lower)) {
    return 'Dresses';
  }
  if (/(?:джинс|брюк|штан|карго|denim|jeans|jinsi|shim)/i.test(lower)) {
    return 'Denim';
  }
  if (/(?:комплект|набор|костюм|двойк|тройк|пижам|set|to['‘’]?plam|toplam)/i.test(lower)) {
    return 'Sets';
  }
  return undefined;
}

function normalizeAgeLabel(raw: string): string {
  const clean = raw.trim().toLowerCase();
  return clean.endsWith('y') ? clean : `${clean}y`;
}

function smartExtractFields(
  rawText: string | undefined,
  expectedField?: DraftField,
): PartialDraft {
  const text = (rawText ?? '').trim();
  if (!text) return {};

  // Fast path if strict 4-part pipe format was sent
  if (text.includes('|') && text.split('|').length === 4) {
    try {
      return parseCaption(text);
    } catch {
      // fall through to smart extraction
    }
  }

  // Direct category selection shortcut when bot asked for category
  if (expectedField === 'category') {
    const trimmed = text.trim();
    if (/^1\b/.test(trimmed)) return { category: 'Hoodies' };
    if (/^2\b/.test(trimmed)) return { category: 'Dresses' };
    if (/^3\b/.test(trimmed)) return { category: 'Denim' };
    if (/^4\b/.test(trimmed)) return { category: 'Sets' };
    const inferred = inferCategoryFromText(trimmed);
    if (inferred) return { category: inferred };
    if (trimmed.length >= 2 && trimmed.length <= 60) {
      return { category: trimmed };
    }
    return {};
  }

  const draft: PartialDraft = {};
  let working = text;

  // 1. Extract "все по N" / "hammasi N" / "all N" (and "по N" when bot asked for sizes)
  const allSizesMatch =
    working.match(
      /(?:все\s+размеры\s+по|вс[её]\s+по|hammasi|all(?:\s+sizes)?(?:\s+by)?)\s+(\d{1,3})\b/i,
    ) ??
    (expectedField === 'ageSizes'
      ? working.match(/^(?:вс[её]\s*|по\s*)(\d{1,3})\b/i)
      : null);
  if (allSizesMatch) {
    const qty = Number(allSizesMatch[1]);
    draft.ageSizes = {
      '8-9y': qty,
      '10-11y': qty,
      '12-13y': qty,
      '14-16y': qty,
    };
    working = working.replace(allSizesMatch[0], ' ');
  }

  // 2. Extract explicit size:qty pairs (e.g. "8-9y:5", "10-11=3", "12-13 4")
  const sizePairRe = /\b(8-9|10-11|12-13|14-16|\d{1,2})\s*y?\s*[:=\-]\s*(\d{1,3})\b/gi;
  const extractedSizes: Record<string, number> = { ...(draft.ageSizes ?? {}) };
  working = working.replace(sizePairRe, (_full, lbl: string, qtyStr: string) => {
    extractedSizes[normalizeAgeLabel(lbl)] = Number(qtyStr);
    return ' ';
  });

  // Also detect standalone standard age labels like "8-9y, 10-11y" (default qty 1 if none given)
  const standaloneSizeRe = /\b(8-9y?|10-11y?|12-13y?|14-16y?)\b/gi;
  working = working.replace(standaloneSizeRe, (_full, lbl: string) => {
    const norm = normalizeAgeLabel(lbl);
    if (!(norm in extractedSizes)) {
      extractedSizes[norm] = 1;
    }
    return ' ';
  });

  if (Object.keys(extractedSizes).length > 0) {
    draft.ageSizes = extractedSizes;
  }

  // 3. Extract price (supports "185к", "185 тыс", "185 000 сум", "185000", etc.)
  const kPriceRe = /(\d+(?:[.,]\d+)?)\s*(?:к|k|тыс\.?|ming)\b/i;
  const kMatch = working.match(kPriceRe);
  if (kMatch) {
    const num = Number(kMatch[1].replace(',', '.'));
    if (Number.isFinite(num) && num > 0) {
      draft.priceUzs = Math.round(num * 1000);
      working = working.replace(kMatch[0], ' ');
    }
  } else {
    const fullPriceRe =
      /(?:цена|нархи|narxi|price)?\s*[:=\-]?\s*(\d{2,3}(?:[\s.,]\d{3})+|\d{5,8})\s*(?:сум|сўм|sum|so['‘’]?m|uzs)?\b/i;
    const fullMatch = working.match(fullPriceRe);
    if (fullMatch) {
      const digits = Number(fullMatch[1].replace(/[\s.,]/g, ''));
      if (Number.isSafeInteger(digits) && digits >= 5000 && digits <= 50_000_000) {
        draft.priceUzs = digits;
        working = working.replace(fullMatch[0], ' ');
      }
    } else if (expectedField === 'priceUzs') {
      const bareMatch = working.match(/\b(\d{2,8})\b/);
      if (bareMatch) {
        const val = Number(bareMatch[1]);
        if (val >= 10 && val <= 999) {
          draft.priceUzs = val * 1000;
          working = working.replace(bareMatch[0], ' ');
        } else if (val >= 5000 && val <= 50_000_000) {
          draft.priceUzs = val;
          working = working.replace(bareMatch[0], ' ');
        }
      }
    }
  }

  // 4. Infer category from original text keywords
  const inferredCategory = inferCategoryFromText(text);
  if (inferredCategory) {
    draft.category = inferredCategory;
  }

  // 5. Clean remaining text for product title
  if (expectedField !== 'priceUzs' && expectedField !== 'ageSizes') {
    const cleanedTitle = working
      .replace(/\b(?:цена|стоимость|нархи|narxi|price|сум|сўм|sum|so['‘’]?m|uzs|размеры|размер)\b/gi, ' ')
      .replace(/[|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s,.:;\-–]+|[\s,.:;\-–]+$/g, '')
      .trim();

    if (cleanedTitle.length >= 2 && cleanedTitle.length <= 200) {
      draft.title = cleanedTitle;
    }
  }

  return draft;
}

// =============================================================================
// 6. IMAGE PIPELINE (sharp -> R2)
// =============================================================================

/**
 * Resizes to max 1000px width and re-encodes as WebP, stepping quality down
 * until the result fits ~200KB (or the lowest quality step is reached).
 */
async function toLightweightWebp(input: Buffer): Promise<Buffer> {
  const pipeline = sharp(input, { failOn: 'none' })
    .rotate() // honour EXIF orientation, then strip metadata (sharp default)
    .resize({ width: IMAGE_MAX_WIDTH_PX, withoutEnlargement: true });

  let output: Buffer = Buffer.alloc(0);
  for (const quality of WEBP_QUALITY_STEPS) {
    output = await pipeline.clone().webp({ quality, effort: 4 }).toBuffer();
    if (output.length <= IMAGE_TARGET_MAX_BYTES) break;
  }
  return output;
}

/** Builds the public URL for an R2 object key. */
function buildPublicUrl(key: string): string {
  const base = config.r2PublicUrl ?? `${config.r2Endpoint}/${config.r2Bucket}`;
  return `${base.replace(/\/+$/, '')}/${key}`;
}

interface UploadedImage {
  key: string;
  url: string;
}

/** Downloads one Telegram photo, compresses it and uploads it to R2. */
async function processAndUploadPhoto(fileId: string): Promise<UploadedImage> {
  const original = await downloadTelegramFile(fileId);
  const webp = await toLightweightWebp(original);

  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const key = `products/${yyyy}/${mm}/${crypto.randomUUID()}.webp`;

  await r2.send(
    new PutObjectCommand({
      Bucket: config.r2Bucket,
      Key: key,
      Body: webp,
      ContentType: 'image/webp',
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  );

  return { key, url: buildPublicUrl(key) };
}

/** Extracts the R2 object key from a stored public URL. */
function extractR2KeyFromUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const base = (config.r2PublicUrl ?? `${config.r2Endpoint}/${config.r2Bucket}`).replace(
    /\/+$/,
    '',
  );
  if (trimmed.startsWith(`${base}/`)) {
    return decodeURIComponent(trimmed.slice(base.length + 1).split('?')[0] ?? '');
  }
  try {
    const parsed = new URL(trimmed);
    const match = parsed.pathname.match(/\/?(products\/\d{4}\/\d{2}\/[^?#]+)/);
    if (match?.[1]) return decodeURIComponent(match[1]);
  } catch {
    // ignore invalid URL
  }
  return null;
}

/** Deletes R2 objects by their keys and returns the count of successful removals. */
async function deleteR2Keys(keys: string[]): Promise<number> {
  const uniqueKeys = [...new Set(keys.map((k) => k.trim()).filter(Boolean))];
  if (uniqueKeys.length === 0) return 0;
  const results = await Promise.allSettled(
    uniqueKeys.map((key) =>
      r2.send(new DeleteObjectCommand({ Bucket: config.r2Bucket, Key: key })),
    ),
  );
  return results.filter((r) => r.status === 'fulfilled').length;
}

/** Best-effort removal of uploaded objects (used when DB insert fails or session cancels). */
async function deleteUploadedImages(images: UploadedImage[]): Promise<void> {
  await deleteR2Keys(images.map((img) => img.key));
}

/** Best-effort removal of R2 images referenced by stored product URLs. */
async function deleteProductImagesFromR2(imageUrls: unknown): Promise<number> {
  if (!Array.isArray(imageUrls)) return 0;
  const keys = imageUrls
    .filter((u): u is string => typeof u === 'string')
    .map(extractR2KeyFromUrl)
    .filter((k): k is string => Boolean(k));
  return deleteR2Keys(keys);
}

// =============================================================================
// 7. PRODUCT CREATION & CONVERSATIONAL DRAFT SESSIONS
// =============================================================================

interface PendingProductSession {
  chatId: number;
  uploaded: UploadedImage[];
  draft: PartialDraft;
  awaitingField: DraftField;
  createdAt: number;
}

const pendingSessions = new Map<number, PendingProductSession>();
const SESSION_TTL_MS = 15 * 60 * 1000;

function formatUzsTg(amount: number): string {
  return `${amount.toLocaleString('en-US').replace(/,/g, ' ')} сум`;
}

function nextMissingField(draft: PartialDraft): DraftField | null {
  if (!draft.title) return 'title';
  if (!draft.priceUzs) return 'priceUzs';
  if (!draft.ageSizes || Object.keys(draft.ageSizes).length === 0) return 'ageSizes';
  if (!draft.category) return 'category';
  return null;
}

function formatRecognizedSummary(draft: PartialDraft): string {
  const lines: string[] = [];
  if (draft.title) lines.push(`🏷 ${escapeHtml(draft.title)}`);
  if (draft.priceUzs) lines.push(`💰 ${formatUzsTg(draft.priceUzs)}`);
  if (draft.ageSizes && Object.keys(draft.ageSizes).length > 0) {
    const sizesStr = Object.entries(draft.ageSizes)
      .map(([k, v]) => `${escapeHtml(k)}: ${v}`)
      .join(', ');
    lines.push(`📏 ${sizesStr}`);
  }
  if (draft.category) lines.push(`🗂 ${escapeHtml(draft.category)}`);
  return lines.join('\n');
}

function buildPromptForField(field: DraftField): {
  prompt: string;
  replyMarkup?: Record<string, unknown>;
} {
  switch (field) {
    case 'title':
      return {
        prompt:
          '🏷 <b>Как называется товар?</b>\n' +
          'Можете сразу дописать цену и размеры (например: <code>Розовое худи 185к все по 5</code>)\n' +
          '<i>Для отмены отправьте /cancel</i>',
      };
    case 'priceUzs':
      return {
        prompt:
          '💰 <b>Укажите цену в сумах</b>\n' +
          'Например: <code>185000</code>, <code>185к</code> или <code>220 тыс</code>',
        replyMarkup: {
          keyboard: [
            [{ text: '150000' }, { text: '185000' }, { text: '220000' }],
            [{ text: '250000' }, { text: '290000' }, { text: '350000' }],
          ],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      };
    case 'ageSizes':
      return {
        prompt:
          '📏 <b>Какие размеры и количество есть в наличии?</b>\n' +
          'Нажмите готовую кнопку или напишите, например: <code>8-9y:5, 10-11y:3</code>',
        replyMarkup: {
          keyboard: [
            [{ text: 'Все по 3' }, { text: 'Все по 5' }],
            [{ text: '8-9y:3, 10-11y:4, 12-13y:3' }],
            [{ text: '8-9y:2, 10-11y:2, 12-13y:2, 14-16y:2' }],
          ],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      };
    case 'category':
      return {
        prompt:
          '🗂 <b>Выберите категорию товара</b>\n' +
          'Нажмите кнопку ниже или напишите своё название:',
        replyMarkup: {
          keyboard: [
            [{ text: 'Худи' }, { text: 'Платья' }],
            [{ text: 'Джинсы' }, { text: 'Комплекты' }],
          ],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      };
  }
}

async function insertDraftInSupabase(
  parsed: ParsedCaption,
  uploaded: UploadedImage[],
): Promise<ProductRow> {
  const { data, error } = await supabase
    .from('products')
    .insert({
      title: parsed.title,
      price_uzs: parsed.priceUzs,
      age_sizes: parsed.ageSizes,
      category: parsed.category,
      images: uploaded.map((u) => u.url),
      status: 'draft',
    })
    .select('id,title,price_uzs,age_sizes,category,images,status')
    .single();

  if (error || !data) {
    await deleteUploadedImages(uploaded);
    throw new Error(`Supabase insert failed: ${error?.message ?? 'no data'}`);
  }
  return data as ProductRow;
}

async function notifyDraftCreated(chatId: number, product: ProductRow): Promise<void> {
  const sizes = Object.entries(product.age_sizes)
    .map(([label, qty]) => `${escapeHtml(label)}: ${qty}`)
    .join(', ');

  await sendTelegramMessage(
    chatId,
    [
      '✅ <b>Черновик товара создан</b>',
      `🆔 <code>${escapeHtml(product.id)}</code>`,
      `🏷 ${escapeHtml(product.title)}`,
      `💰 ${formatUzsTg(product.price_uzs)}`,
      `📏 ${sizes}`,
      `🗂 ${escapeHtml(product.category)}`,
      `🖼 Фото: ${product.images.length} шт.`,
      'Статус: <b>черновик (draft)</b> — опубликуйте в админке сайта.',
    ].join('\n'),
    { remove_keyboard: true },
  );
}

// =============================================================================
// 8. TELEGRAM WEBHOOK — album buffering + smart Q&A dispatch
// =============================================================================

interface AlbumBuffer {
  chatId: number;
  parts: Array<{ messageId: number; fileId: string }>;
  caption: string | undefined;
  timer: NodeJS.Timeout;
}

const albumBuffers = new Map<string, AlbumBuffer>();

/** Small LRU-ish memory of recent update_ids to drop duplicate deliveries. */
const seenUpdateIds = new Set<number>();
function markUpdateSeen(id: number): boolean {
  if (seenUpdateIds.has(id)) return false;
  seenUpdateIds.add(id);
  if (seenUpdateIds.size > 1000) {
    const oldest = seenUpdateIds.values().next().value;
    if (oldest !== undefined) seenUpdateIds.delete(oldest);
  }
  return true;
}

/** Picks the highest-resolution variant Telegram provides for a photo. */
function largestPhoto(photo: TgPhotoSize[]): TgPhotoSize | undefined {
  return [...photo].sort(
    (a, b) => (b.file_size ?? b.width * b.height) - (a.file_size ?? a.width * a.height),
  )[0];
}

/** Runs photo upload + smart caption parsing -> creates draft or asks missing info. */
async function handleProductSubmission(
  chatId: number,
  fileIds: string[],
  caption: string | undefined,
): Promise<void> {
  try {
    // Cancel any stale unfinished session from this chat
    const existingSession = pendingSessions.get(chatId);
    if (existingSession) {
      pendingSessions.delete(chatId);
      void deleteUploadedImages(existingSession.uploaded);
    }

    await sendTelegramMessage(
      chatId,
      `⏳ Загружаю и сжимаю фото (${fileIds.length} шт.)…`,
    );

    const limited = fileIds.slice(0, MAX_IMAGES_PER_PRODUCT);
    const uploaded: UploadedImage[] = await Promise.all(
      limited.map((id) => processAndUploadPhoto(id)),
    );

    const draft = smartExtractFields(caption);
    if (draft.title && !draft.category) {
      draft.category = inferCategoryFromText(draft.title);
    }

    const missing = nextMissingField(draft);
    if (!missing) {
      const product = await insertDraftInSupabase(
        {
          title: draft.title as string,
          priceUzs: draft.priceUzs as number,
          ageSizes: draft.ageSizes as Record<string, number>,
          category: draft.category as string,
        },
        uploaded,
      );
      await notifyDraftCreated(chatId, product);
      return;
    }

    // Store session and ask for the first missing piece of info
    pendingSessions.set(chatId, {
      chatId,
      uploaded,
      draft,
      awaitingField: missing,
      createdAt: Date.now(),
    });

    const summary = formatRecognizedSummary(draft);
    const { prompt, replyMarkup } = buildPromptForField(missing);
    const header = summary
      ? `📸 <b>Фото сохранено (${uploaded.length} шт.)</b>\n\nРаспознано:\n${summary}\n\n`
      : `📸 <b>Фото сохранено (${uploaded.length} шт.)</b>\n\n`;

    await sendTelegramMessage(chatId, `${header}${prompt}`, replyMarkup);
  } catch (err) {
    if (err instanceof UserFacingError) {
      await sendTelegramMessage(chatId, `⚠️ ${err.message}`);
    } else {
      console.error('[telegram] product submission failed:', err);
      await sendTelegramMessage(
        chatId,
        '❌ Произошла ошибка при обработке товара. Попробуйте ещё раз.',
      );
    }
  }
}

/** Handles follow-up text replies during an interactive draft Q&A session. */
async function handlePendingSessionReply(
  chatId: number,
  text: string,
): Promise<void> {
  const session = pendingSessions.get(chatId);
  if (!session) return;

  if (Date.now() - session.createdAt > SESSION_TTL_MS) {
    pendingSessions.delete(chatId);
    void deleteUploadedImages(session.uploaded);
    await sendTelegramMessage(
      chatId,
      '⌛ Время ожидания истекло. Отправьте фото товара заново.',
      { remove_keyboard: true },
    );
    return;
  }

  const trimmed = text.trim();
  if (/^\/?cancel$/i.test(trimmed) || /^отмена$/i.test(trimmed)) {
    pendingSessions.delete(chatId);
    void deleteUploadedImages(session.uploaded);
    await sendTelegramMessage(chatId, '❌ Добавление товара отменено.', {
      remove_keyboard: true,
    });
    return;
  }

  const extracted = smartExtractFields(trimmed, session.awaitingField);
  if (extracted.title && !session.draft.title) session.draft.title = extracted.title;
  if (extracted.priceUzs) session.draft.priceUzs = extracted.priceUzs;
  if (extracted.ageSizes && Object.keys(extracted.ageSizes).length > 0) {
    session.draft.ageSizes = {
      ...(session.draft.ageSizes ?? {}),
      ...extracted.ageSizes,
    };
  }
  if (extracted.category) {
    session.draft.category = extracted.category;
  } else if (session.draft.title && !session.draft.category) {
    session.draft.category = inferCategoryFromText(session.draft.title);
  }

  const missing = nextMissingField(session.draft);
  if (!missing) {
    pendingSessions.delete(chatId);
    try {
      const product = await insertDraftInSupabase(
        {
          title: session.draft.title as string,
          priceUzs: session.draft.priceUzs as number,
          ageSizes: session.draft.ageSizes as Record<string, number>,
          category: session.draft.category as string,
        },
        session.uploaded,
      );
      await notifyDraftCreated(chatId, product);
    } catch (err) {
      console.error('[telegram] session save failed:', err);
      await sendTelegramMessage(
        chatId,
        '❌ Не удалось сохранить товар в базу. Отправьте фото ещё раз.',
        { remove_keyboard: true },
      );
    }
    return;
  }

  // If the user's answer didn't satisfy the awaited field, show a helpful retry prompt
  const didNotUnderstand = missing === session.awaitingField;
  session.awaitingField = missing;
  session.createdAt = Date.now();

  const { prompt, replyMarkup } = buildPromptForField(missing);
  const summary = formatRecognizedSummary(session.draft);
  const prefix = didNotUnderstand
    ? '🤔 Не совсем понял ответ.\n\n'
    : summary
    ? `✅ Принял!\n${summary}\n\n`
    : '';

  await sendTelegramMessage(chatId, `${prefix}${prompt}`, replyMarkup);
}

/** Adds an album part to its buffer and (re)starts the flush timer. */
function bufferAlbumPart(message: TgMessage, fileId: string): void {
  const groupId = message.media_group_id as string;
  let buf = albumBuffers.get(groupId);

  if (!buf) {
    buf = {
      chatId: message.chat.id,
      parts: [],
      caption: undefined,
      timer: setTimeout(() => undefined, 0),
    };
    albumBuffers.set(groupId, buf);
  }

  clearTimeout(buf.timer);
  buf.parts.push({ messageId: message.message_id, fileId });
  // Telegram attaches the caption to just one album item; keep whichever has it.
  if (message.caption && !buf.caption) buf.caption = message.caption;

  const captured = buf;
  buf.timer = setTimeout(() => {
    albumBuffers.delete(groupId);
    const fileIds = captured.parts
      .sort((a, b) => a.messageId - b.messageId)
      .map((p) => p.fileId);
    void handleProductSubmission(captured.chatId, fileIds, captured.caption);
  }, ALBUM_FLUSH_DELAY_MS);
}

/** Processes a single Telegram update (runs after we've already replied 200). */
async function handleTelegramUpdate(update: TgUpdate): Promise<void> {
  const message = update.message;
  if (!message || !message.from) return;

  // --- Authorization: only the configured admin, only in a private chat ------
  if (String(message.from.id) !== config.adminTelegramId) {
    console.warn(`[telegram] ignored message from non-admin ${message.from.id}`);
    return;
  }
  if (message.chat.type !== 'private') return;

  const chatId = message.chat.id;

  // --- Text messages & Q&A replies -------------------------------------------
  if (!message.photo || message.photo.length === 0) {
    const text = message.text ?? '';
    if (text.startsWith('/start') || text.startsWith('/help')) {
      pendingSessions.delete(chatId);
      await sendTelegramMessage(
        chatId,
        `👋 <b>Бот магазина Marvarid Girls</b>\n\n${CAPTION_FORMAT_HELP}`,
        { remove_keyboard: true },
      );
      return;
    }

    if (pendingSessions.has(chatId) && text.trim() !== '') {
      await handlePendingSessionReply(chatId, text);
    } else if (text.trim() !== '') {
      await sendTelegramMessage(
        chatId,
        '📸 Сначала отправьте <b>фото товара</b> (можно с текстом или без него).',
      );
    }
    return;
  }

  // --- Photo(s) ---------------------------------------------------------------
  const best = largestPhoto(message.photo);
  if (!best) return;

  if (message.media_group_id) {
    bufferAlbumPart(message, best.file_id); // album: wait for the remaining parts
  } else {
    await handleProductSubmission(chatId, [best.file_id], message.caption);
  }
}

// =============================================================================
// 9. PAYMENTS (Payme JSON-RPC + Click) — stub implementation
// =============================================================================

type OrderStatus = 'pending' | 'processing' | 'paid' | 'cancelled' | 'refunded';

interface OrderRow {
  id: string;
  total_uzs: number;
  status: OrderStatus;
  payment_provider: string | null;
  payment_transaction_id: string | null;
  payment_create_time: number | null;
  payment_perform_time: number | null;
  payment_cancel_time: number | null;
  payment_reason: number | null;
}

const ORDER_COLUMNS =
  'id,total_uzs,status,payment_provider,payment_transaction_id,' +
  'payment_create_time,payment_perform_time,payment_cancel_time,payment_reason';

/** Fetches an order by id; returns null if not found / malformed id. */
async function findOrderById(orderId: string): Promise<OrderRow | null> {
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_COLUMNS)
    .eq('id', orderId)
    .maybeSingle();
  if (error) {
    if (error.code === '22P02') return null; // invalid uuid / bigint syntax
    throw new Error(`Supabase order lookup failed: ${error.message}`);
  }
  return (data as OrderRow | null) ?? null;
}

/** Fetches an order by provider transaction id. */
async function findOrderByTransactionId(
  provider: string,
  txId: string,
): Promise<OrderRow | null> {
  const { data, error } = await supabase
    .from('orders')
    .select(ORDER_COLUMNS)
    .eq('payment_provider', provider)
    .eq('payment_transaction_id', txId)
    .maybeSingle();
  if (error) throw new Error(`Supabase tx lookup failed: ${error.message}`);
  return (data as OrderRow | null) ?? null;
}

/**
 * Updates an order only if it is currently in `expectedStatus`
 * (optimistic guard against double callbacks / races).
 * Returns the updated row or null if the guard didn't match.
 */
async function transitionOrder(
  orderId: string,
  expectedStatus: OrderStatus,
  patch: Record<string, unknown>,
): Promise<OrderRow | null> {
  const { data, error } = await supabase
    .from('orders')
    .update(patch)
    .eq('id', orderId)
    .eq('status', expectedStatus)
    .select(ORDER_COLUMNS);
  if (error) throw new Error(`Supabase order update failed: ${error.message}`);
  const rows = data as unknown as OrderRow[] | null;
  return rows && rows.length > 0 ? (rows[0] as OrderRow) : null;
}

// ---------------------------- Payme (JSON-RPC 2.0) ---------------------------

interface PaymeRequest {
  id: number | string | null;
  method: string;
  params: Record<string, unknown>;
}

/** Payme error codes (subset). */
const PAYME_ERR = {
  AUTH: -32504,
  METHOD_NOT_FOUND: -32601,
  WRONG_AMOUNT: -31001,
  TX_NOT_FOUND: -31003,
  CANT_PERFORM: -31008,
  ORDER_NOT_FOUND: -31050,
  ORDER_BUSY: -31099,
} as const;

class PaymeError extends Error {
  constructor(
    public readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

function paymeOk(id: PaymeRequest['id'], result: unknown) {
  return { jsonrpc: '2.0', id, result };
}
function paymeFail(id: PaymeRequest['id'], code: number, message: string) {
  return {
    jsonrpc: '2.0',
    id,
    error: { code, message: { ru: message, uz: message, en: message } },
  };
}

/** Payme sends `Authorization: Basic base64("Paycom:<KEY>")`. */
function verifyPaymeAuth(req: Request): boolean {
  if (!config.paymeKey) return false;
  const header = req.header('authorization') ?? '';
  if (!header.startsWith('Basic ')) return false;
  const expected = Buffer.from(`Paycom:${config.paymeKey}`).toString('base64');
  return safeEqual(header.slice(6).trim(), expected);
}

/** Payme state codes derived from our order status. */
function paymeState(status: OrderStatus): number {
  switch (status) {
    case 'processing':
      return 1;
    case 'paid':
      return 2;
    case 'cancelled':
      return -1;
    case 'refunded':
      return -2;
    default:
      return 0;
  }
}

/** Extracts + validates `account.order_id` and `amount` (tiyin) from params. */
async function validatePaymeOrder(
  params: Record<string, unknown>,
): Promise<OrderRow> {
  const account = params.account;
  const orderId = isRecord(account) ? account.order_id : undefined;
  if (typeof orderId !== 'string' || orderId === '') {
    throw new PaymeError(PAYME_ERR.ORDER_NOT_FOUND, 'Order not found');
  }
  const order = await findOrderById(orderId);
  if (!order) throw new PaymeError(PAYME_ERR.ORDER_NOT_FOUND, 'Order not found');

  // Payme amounts are in tiyin (1 UZS = 100 tiyin).
  const amount = params.amount;
  if (typeof amount !== 'number' || amount !== Number(order.total_uzs) * 100) {
    throw new PaymeError(PAYME_ERR.WRONG_AMOUNT, 'Incorrect amount');
  }
  return order;
}

async function handlePaymeMethod(rpc: PaymeRequest): Promise<unknown> {
  const { method, params } = rpc;

  switch (method) {
    case 'CheckPerformTransaction': {
      const order = await validatePaymeOrder(params);
      if (order.status !== 'pending') {
        throw new PaymeError(PAYME_ERR.CANT_PERFORM, 'Order is not payable');
      }
      return { allow: true };
    }

    case 'CreateTransaction': {
      const txId = params.id;
      if (typeof txId !== 'string') {
        throw new PaymeError(PAYME_ERR.TX_NOT_FOUND, 'Missing transaction id');
      }
      const order = await validatePaymeOrder(params);

      // Idempotent re-delivery of the same transaction.
      if (order.status === 'processing') {
        if (order.payment_transaction_id === txId && order.payment_create_time) {
          return {
            create_time: order.payment_create_time,
            transaction: order.id,
            state: 1,
          };
        }
        throw new PaymeError(PAYME_ERR.ORDER_BUSY, 'Order has another pending transaction');
      }
      if (order.status !== 'pending') {
        throw new PaymeError(PAYME_ERR.CANT_PERFORM, 'Order is not payable');
      }

      const createTime = Date.now();
      const updated = await transitionOrder(order.id, 'pending', {
        status: 'processing',
        payment_provider: 'payme',
        payment_transaction_id: txId,
        payment_create_time: createTime,
      });
      if (!updated) {
        throw new PaymeError(PAYME_ERR.ORDER_BUSY, 'Order state changed, retry');
      }
      // TODO(prod): enforce Payme's 12h transaction timeout (auto-cancel with reason 4).
      return { create_time: createTime, transaction: order.id, state: 1 };
    }

    case 'PerformTransaction': {
      const txId = params.id;
      if (typeof txId !== 'string') {
        throw new PaymeError(PAYME_ERR.TX_NOT_FOUND, 'Missing transaction id');
      }
      const order = await findOrderByTransactionId('payme', txId);
      if (!order) throw new PaymeError(PAYME_ERR.TX_NOT_FOUND, 'Transaction not found');

      if (order.status === 'paid') {
        return {
          transaction: order.id,
          perform_time: order.payment_perform_time ?? 0,
          state: 2,
        };
      }
      if (order.status !== 'processing') {
        throw new PaymeError(PAYME_ERR.CANT_PERFORM, 'Cannot perform transaction');
      }

      const performTime = Date.now();
      const updated = await transitionOrder(order.id, 'processing', {
        status: 'paid',
        payment_perform_time: performTime,
        paid_at: new Date(performTime).toISOString(),
      });
      if (!updated) {
        throw new PaymeError(PAYME_ERR.CANT_PERFORM, 'Order state changed, retry');
      }
      return { transaction: order.id, perform_time: performTime, state: 2 };
    }

    case 'CancelTransaction': {
      const txId = params.id;
      const reason = typeof params.reason === 'number' ? params.reason : null;
      if (typeof txId !== 'string') {
        throw new PaymeError(PAYME_ERR.TX_NOT_FOUND, 'Missing transaction id');
      }
      const order = await findOrderByTransactionId('payme', txId);
      if (!order) throw new PaymeError(PAYME_ERR.TX_NOT_FOUND, 'Transaction not found');

      // Already cancelled/refunded -> idempotent answer.
      if (order.status === 'cancelled' || order.status === 'refunded') {
        return {
          transaction: order.id,
          cancel_time: order.payment_cancel_time ?? 0,
          state: paymeState(order.status),
        };
      }

      const cancelTime = Date.now();
      const from: OrderStatus = order.status === 'paid' ? 'paid' : 'processing';
      const to: OrderStatus = from === 'paid' ? 'refunded' : 'cancelled';
      const updated = await transitionOrder(order.id, from, {
        status: to,
        payment_cancel_time: cancelTime,
        payment_reason: reason,
      });
      if (!updated) {
        throw new PaymeError(PAYME_ERR.CANT_PERFORM, 'Order state changed, retry');
      }
      // TODO(prod): restock inventory / notify admin about refunds.
      return {
        transaction: order.id,
        cancel_time: cancelTime,
        state: paymeState(to),
      };
    }

    case 'CheckTransaction': {
      const txId = params.id;
      if (typeof txId !== 'string') {
        throw new PaymeError(PAYME_ERR.TX_NOT_FOUND, 'Missing transaction id');
      }
      const order = await findOrderByTransactionId('payme', txId);
      if (!order) throw new PaymeError(PAYME_ERR.TX_NOT_FOUND, 'Transaction not found');
      return {
        create_time: order.payment_create_time ?? 0,
        perform_time: order.payment_perform_time ?? 0,
        cancel_time: order.payment_cancel_time ?? 0,
        transaction: order.id,
        state: paymeState(order.status),
        reason: order.payment_reason,
      };
    }

    default:
      throw new PaymeError(PAYME_ERR.METHOD_NOT_FOUND, `Method not found: ${method}`);
  }
}

// -------------------------------- Click (SHOP-API) ---------------------------

/** Click error codes (subset). */
const CLICK_ERR = {
  OK: 0,
  SIGN_FAILED: -1,
  WRONG_AMOUNT: -2,
  ACTION_NOT_FOUND: -3,
  ALREADY_PAID: -4,
  ORDER_NOT_FOUND: -5,
  TX_NOT_FOUND: -6,
  BAD_REQUEST: -8,
  CANCELLED: -9,
} as const;

interface ClickBody {
  click_trans_id: string;
  service_id: string;
  click_paydoc_id: string;
  merchant_trans_id: string; // our order id
  merchant_prepare_id?: string; // only on action=1 (complete)
  amount: string; // UZS, decimal string
  action: string; // "0" prepare, "1" complete
  error: string;
  error_note: string;
  sign_time: string;
  sign_string: string;
}

/** Validates the shape of a Click callback body (all fields arrive as strings). */
function parseClickBody(body: unknown): ClickBody | null {
  if (!isRecord(body)) return null;
  const required = [
    'click_trans_id',
    'service_id',
    'click_paydoc_id',
    'merchant_trans_id',
    'amount',
    'action',
    'error',
    'sign_time',
    'sign_string',
  ] as const;
  for (const key of required) {
    if (body[key] === undefined || body[key] === null) return null;
  }
  const str = (v: unknown): string => String(v);
  return {
    click_trans_id: str(body.click_trans_id),
    service_id: str(body.service_id),
    click_paydoc_id: str(body.click_paydoc_id),
    merchant_trans_id: str(body.merchant_trans_id),
    merchant_prepare_id:
      body.merchant_prepare_id !== undefined ? str(body.merchant_prepare_id) : undefined,
    amount: str(body.amount),
    action: str(body.action),
    error: str(body.error),
    error_note: body.error_note !== undefined ? str(body.error_note) : '',
    sign_time: str(body.sign_time),
    sign_string: str(body.sign_string),
  };
}

/**
 * Click signature:
 *   md5(click_trans_id + service_id + SECRET_KEY + merchant_trans_id
 *       + [merchant_prepare_id (complete only)] + amount + action + sign_time)
 * MD5 is mandated by Click's protocol; it is used here only for request signing.
 */
function verifyClickSignature(b: ClickBody, secret: string): boolean {
  const raw =
    b.click_trans_id +
    b.service_id +
    secret +
    b.merchant_trans_id +
    (b.action === '1' ? (b.merchant_prepare_id ?? '') : '') +
    b.amount +
    b.action +
    b.sign_time;
  const expected = crypto.createHash('md5').update(raw).digest('hex');
  return safeEqual(expected, b.sign_string.toLowerCase());
}

async function handleClick(body: ClickBody): Promise<Record<string, unknown>> {
  const base = {
    click_trans_id: body.click_trans_id,
    merchant_trans_id: body.merchant_trans_id,
  };
  const reply = (error: number, note: string, extra: Record<string, unknown> = {}) => ({
    ...base,
    ...extra,
    error,
    error_note: note,
  });

  if (!config.clickSecretKey || !verifyClickSignature(body, config.clickSecretKey)) {
    return reply(CLICK_ERR.SIGN_FAILED, 'SIGN CHECK FAILED');
  }
  if (config.clickServiceId && body.service_id !== config.clickServiceId) {
    return reply(CLICK_ERR.BAD_REQUEST, 'Unknown service_id');
  }

  const order = await findOrderById(body.merchant_trans_id);
  if (!order) return reply(CLICK_ERR.ORDER_NOT_FOUND, 'Order not found');

  const amount = Number.parseFloat(body.amount);
  if (!Number.isFinite(amount) || Math.round(amount) !== Number(order.total_uzs)) {
    return reply(CLICK_ERR.WRONG_AMOUNT, 'Incorrect parameter amount');
  }

  // ---- action 0: PREPARE ------------------------------------------------------
  if (body.action === '0') {
    if (order.status === 'paid') return reply(CLICK_ERR.ALREADY_PAID, 'Already paid');
    if (order.status === 'cancelled' || order.status === 'refunded') {
      return reply(CLICK_ERR.CANCELLED, 'Transaction cancelled');
    }
    if (order.status === 'pending') {
      const updated = await transitionOrder(order.id, 'pending', {
        status: 'processing',
        payment_provider: 'click',
        payment_transaction_id: body.click_trans_id,
        payment_create_time: Date.now(),
      });
      if (!updated) return reply(CLICK_ERR.BAD_REQUEST, 'Order state changed, retry');
    }
    // `processing` => idempotent re-prepare.
    return reply(CLICK_ERR.OK, 'Success', { merchant_prepare_id: order.id });
  }

  // ---- action 1: COMPLETE -----------------------------------------------------
  if (body.action === '1') {
    if (body.merchant_prepare_id !== order.id) {
      return reply(CLICK_ERR.TX_NOT_FOUND, 'Transaction not found');
    }
    if (order.status === 'paid') {
      return reply(CLICK_ERR.ALREADY_PAID, 'Already paid', {
        merchant_confirm_id: order.id,
      });
    }
    if (order.status !== 'processing' || order.payment_provider !== 'click') {
      return reply(CLICK_ERR.TX_NOT_FOUND, 'Transaction not found');
    }

    // Click reports a failed payment with a negative `error` code.
    if (Number(body.error) < 0) {
      await transitionOrder(order.id, 'processing', {
        status: 'cancelled',
        payment_cancel_time: Date.now(),
      });
      return reply(CLICK_ERR.CANCELLED, 'Transaction cancelled');
    }

    const now = Date.now();
    const updated = await transitionOrder(order.id, 'processing', {
      status: 'paid',
      payment_perform_time: now,
      paid_at: new Date(now).toISOString(),
    });
    if (!updated) return reply(CLICK_ERR.BAD_REQUEST, 'Order state changed, retry');
    return reply(CLICK_ERR.OK, 'Success', { merchant_confirm_id: order.id });
  }

  return reply(CLICK_ERR.ACTION_NOT_FOUND, 'Action not found');
}

// =============================================================================
// 10. EXPRESS APP
// =============================================================================

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' })); // Telegram + Payme (JSON)
app.use(express.urlencoded({ extended: false, limit: '1mb' })); // Click (form-encoded)

// CORS for Vercel frontend & local dev
app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.header('origin');
  if (config.allowedOrigin) {
    const allowedList = config.allowedOrigin
      .split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean);
    const normalizedReqOrigin = origin?.replace(/\/+$/, '');
    if (normalizedReqOrigin && allowedList.includes(normalizedReqOrigin)) {
      res.setHeader('Access-Control-Allow-Origin', origin as string);
    } else if (allowedList.length > 0) {
      res.setHeader('Access-Control-Allow-Origin', allowedList[0]);
    }
  } else if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-admin-key');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

/** Admin auth guard: enforced when ADMIN_API_KEY env var is set. */
const requireAdmin: RequestHandler = (req, res, next) => {
  if (!config.adminApiKey) {
    next();
    return;
  }
  const headerKey = req.header('x-admin-key') ?? '';
  const bearer = req.header('authorization') ?? '';
  const token = bearer.startsWith('Bearer ') ? bearer.slice(7).trim() : headerKey.trim();
  if (!token || !safeEqual(token, config.adminApiKey)) {
    res.status(401).json({ ok: false, error: 'Unauthorized: invalid admin key' });
    return;
  }
  next();
};

const DEFAULT_PROMOS = [
  {
    id: 'promo-1',
    code: 'SCHOOL15',
    type: 'percent',
    value: 15,
    expires_at: '2026-12-31',
    active: true,
    description: '15% off Back to School essentials',
  },
  {
    id: 'promo-2',
    code: 'MARVARID50',
    type: 'fixed',
    value: 50000,
    expires_at: '2026-12-15',
    active: true,
    description: '50 000 UZS off any order over 200 000 UZS',
  },
];

/** Liveness probe. */
app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ ok: true, service: 'marvarid-girls-backend' });
});

// =============================================================================
// STOREFRONT & ADMIN API ROUTES
// =============================================================================

/** Public catalog: returns all published products from Supabase. */
app.get(
  '/api/products',
  asyncHandler(async (_req, res) => {
    const { data, error } = await supabase
      .from('products')
      .select('id,title,price_uzs,age_sizes,category,images,status,created_at')
      .eq('status', 'published')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Supabase products query failed: ${error.message}`);
    }
    res.status(200).json({ ok: true, products: data ?? [] });
  }),
);

/** Public active promo codes (falls back to built-in promos if table not created yet). */
app.get(
  '/api/promos',
  asyncHandler(async (_req, res) => {
    const { data, error } = await supabase
      .from('promo_codes')
      .select('id,code,type,value,expires_at,active,description')
      .eq('active', true)
      .order('created_at', { ascending: false });

    if (error) {
      res.status(200).json({ ok: true, promos: DEFAULT_PROMOS });
      return;
    }
    res.status(200).json({ ok: true, promos: data ?? [] });
  }),
);

/** Public checkout: creates a pending order in Supabase and deducts stock. */
app.post(
  '/api/orders',
  asyncHandler(async (req, res) => {
    const body = isRecord(req.body) ? req.body : {};
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const deliveryMethod = body.deliveryMethod === 'pickup' ? 'pickup' : 'courier';
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    const paymentProvider = typeof body.paymentProvider === 'string' ? body.paymentProvider : 'Click';
    const promoCode = typeof body.promoCode === 'string' ? body.promoCode.trim().toUpperCase() : undefined;
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (rawItems.length === 0) {
      res.status(400).json({ ok: false, error: 'Cart is empty' });
      return;
    }

    const requestedItems = rawItems
      .filter(isRecord)
      .map((item) => ({
        productId: String(item.productId ?? ''),
        size: String(item.size ?? '').toLowerCase(),
        quantity: Math.max(1, Math.floor(Number(item.quantity ?? 1))),
      }))
      .filter((item) => item.productId !== '' && item.size !== '');

    const productIds = [...new Set(requestedItems.map((i) => i.productId))];
    const { data: dbProducts, error: prodErr } = await supabase
      .from('products')
      .select('id,title,price_uzs,age_sizes,status')
      .in('id', productIds);

    if (prodErr || !dbProducts) {
      throw new Error(`Supabase order product lookup failed: ${prodErr?.message ?? 'no data'}`);
    }

    const productMap = new Map(
      (dbProducts as ProductRow[]).map((p) => [p.id, p]),
    );

    let subtotalUzs = 0;
    const verifiedItems: Array<{
      productId: string;
      title: string;
      size: string;
      quantity: number;
      priceUzs: number;
    }> = [];

    for (const reqItem of requestedItems) {
      const prod = productMap.get(reqItem.productId);
      if (!prod || prod.status !== 'published') {
        res.status(400).json({ ok: false, error: 'One or more products are unavailable' });
        return;
      }
      const available = Number(prod.age_sizes[reqItem.size] ?? 0);
      if (available < reqItem.quantity) {
        res.status(409).json({
          ok: false,
          error: `Insufficient stock for ${prod.title} (${reqItem.size})`,
        });
        return;
      }
      subtotalUzs += Number(prod.price_uzs) * reqItem.quantity;
      verifiedItems.push({
        productId: prod.id,
        title: prod.title,
        size: reqItem.size,
        quantity: reqItem.quantity,
        priceUzs: Number(prod.price_uzs),
      });
    }

    // Promo calculation
    let discountUzs = 0;
    if (promoCode) {
      let activePromo: { type: string; value: number; active: boolean } | undefined;
      const { data: promoRow, error: promoErr } = await supabase
        .from('promo_codes')
        .select('type,value,active')
        .eq('code', promoCode)
        .eq('active', true)
        .maybeSingle();

      if (!promoErr && promoRow) {
        activePromo = promoRow as { type: string; value: number; active: boolean };
      } else {
        activePromo = DEFAULT_PROMOS.find((p) => p.code === promoCode && p.active);
      }

      if (activePromo) {
        discountUzs =
          activePromo.type === 'percent'
            ? Math.round((subtotalUzs * Number(activePromo.value)) / 100)
            : Math.min(Number(activePromo.value), subtotalUzs);
      }
    }

    // Delivery is via Yandex Delivery (paid by customer at Yandex rate) or free pickup
    const deliveryFeeUzs = 0;
    const totalUzs = Math.max(0, subtotalUzs - discountUzs + deliveryFeeUzs);

    // Insert order (gracefully fallback if extended columns haven't been migrated yet)
    const fullPayload = {
      total_uzs: totalUzs,
      status: 'pending',
      payment_provider: paymentProvider.toLowerCase(),
      customer_name: customerName || 'Customer',
      phone,
      delivery_method: deliveryMethod,
      address,
      promo_code: promoCode ?? null,
      discount_uzs: discountUzs,
      items: verifiedItems,
    };

    let insertedOrder: Record<string, unknown> | null = null;
    const { data: orderData, error: orderErr } = await supabase
      .from('orders')
      .insert(fullPayload)
      .select('*')
      .single();

    if (orderErr) {
      // Fallback to minimal schema from initial SQL if extended columns don't exist
      const { data: fallbackOrder, error: fallbackErr } = await supabase
        .from('orders')
        .insert({
          total_uzs: totalUzs,
          status: 'pending',
          payment_provider: paymentProvider.toLowerCase(),
        })
        .select('*')
        .single();

      if (fallbackErr || !fallbackOrder) {
        throw new Error(`Supabase order insert failed: ${fallbackErr?.message ?? orderErr.message}`);
      }
      insertedOrder = fallbackOrder as Record<string, unknown>;
    } else {
      insertedOrder = orderData as Record<string, unknown>;
    }

    // Deduct stock per ordered product/size
    for (const item of verifiedItems) {
      const prod = productMap.get(item.productId);
      if (!prod) continue;
      const updatedSizes = {
        ...prod.age_sizes,
        [item.size]: Math.max(0, Number(prod.age_sizes[item.size] ?? 0) - item.quantity),
      };
      await supabase
        .from('products')
        .update({ age_sizes: updatedSizes })
        .eq('id', prod.id);
      prod.age_sizes = updatedSizes;
    }

    const orderId = String(insertedOrder.id ?? '');
    const providerKey = paymentProvider.toLowerCase();
    let paymentUrl: string | null = null;

    if (providerKey === 'payme' && config.paymeMerchantId && orderId) {
      const encoded = Buffer.from(
        `m=${config.paymeMerchantId};ac.order_id=${orderId};a=${Math.round(totalUzs) * 100}`,
      ).toString('base64');
      paymentUrl = `https://checkout.paycom.uz/${encoded}`;
    } else if (
      providerKey === 'click' &&
      config.clickServiceId &&
      config.clickMerchantId &&
      orderId
    ) {
      paymentUrl =
        `https://my.click.uz/services/pay?service_id=${encodeURIComponent(config.clickServiceId)}` +
        `&merchant_id=${encodeURIComponent(config.clickMerchantId)}` +
        `&amount=${Math.round(totalUzs)}` +
        `&transaction_param=${encodeURIComponent(orderId)}`;
    } else if (providerKey === 'uzum' && config.uzumCheckoutUrl && orderId) {
      const sep = config.uzumCheckoutUrl.includes('?') ? '&' : '?';
      paymentUrl =
        `${config.uzumCheckoutUrl}${sep}order_id=${encodeURIComponent(orderId)}` +
        `&amount=${Math.round(totalUzs)}`;
    }

    res.status(201).json({
      ok: true,
      order: {
        ...insertedOrder,
        customer_name: insertedOrder.customer_name ?? (customerName || 'Customer'),
        phone: insertedOrder.phone ?? phone,
        delivery_method: insertedOrder.delivery_method ?? deliveryMethod,
        address: insertedOrder.address ?? address,
        promo_code: insertedOrder.promo_code ?? promoCode ?? null,
        discount_uzs: insertedOrder.discount_uzs ?? discountUzs,
        items: insertedOrder.items ?? verifiedItems,
        payment_url: paymentUrl,
      },
    });
  }),
);

/** Public order payment status check. */
app.get(
  '/api/orders/:id',
  asyncHandler(async (req, res) => {
    const orderId = String(req.params.id ?? '');
    const order = await findOrderById(orderId);
    if (!order) {
      res.status(404).json({ ok: false, error: 'Order not found' });
      return;
    }
    res.status(200).json({ ok: true, order });
  }),
);

/** Admin: list ALL products (including Telegram drafts and archived). */
app.get(
  '/api/admin/products',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const { data, error } = await supabase
      .from('products')
      .select('id,title,price_uzs,age_sizes,category,images,status,created_at')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Supabase admin products query failed: ${error.message}`);
    }
    res.status(200).json({ ok: true, products: data ?? [] });
  }),
);

/** Admin: update product status, stock, title, price, or category. */
app.patch(
  '/api/admin/products/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const productId = String(req.params.id ?? '');
    const body = isRecord(req.body) ? req.body : {};
    const patch: Record<string, unknown> = {};

    if (
      body.status === 'draft' ||
      body.status === 'published' ||
      body.status === 'archived'
    ) {
      patch.status = body.status;
    }
    if (isRecord(body.ageSizes)) {
      patch.age_sizes = body.ageSizes;
    }
    if (typeof body.title === 'string' && body.title.trim() !== '') {
      patch.title = body.title.trim();
    }
    if (typeof body.category === 'string' && body.category.trim() !== '') {
      patch.category = body.category.trim();
    }
    if (typeof body.priceUzs === 'number' && Number.isSafeInteger(body.priceUzs) && body.priceUzs > 0) {
      patch.price_uzs = body.priceUzs;
    }

    if (Object.keys(patch).length === 0) {
      res.status(400).json({ ok: false, error: 'No valid update fields provided' });
      return;
    }

    const { data, error } = await supabase
      .from('products')
      .update(patch)
      .eq('id', productId)
      .select('id,title,price_uzs,age_sizes,category,images,status,created_at')
      .single();

    if (error || !data) {
      res.status(404).json({ ok: false, error: error?.message ?? 'Product not found' });
      return;
    }

    res.status(200).json({ ok: true, product: data });
  }),
);

/** Admin: permanently delete a product from Supabase AND remove its images from Cloudflare R2. */
app.delete(
  '/api/admin/products/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const productId = String(req.params.id ?? '').trim();
    if (!productId) {
      res.status(400).json({ ok: false, error: 'Missing product ID' });
      return;
    }

    const { data: existing, error: fetchErr } = await supabase
      .from('products')
      .select('id,images')
      .eq('id', productId)
      .maybeSingle();

    if (fetchErr) {
      throw new Error(`Supabase product lookup failed: ${fetchErr.message}`);
    }
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Product not found' });
      return;
    }

    const { error: deleteErr } = await supabase
      .from('products')
      .delete()
      .eq('id', productId);

    if (deleteErr) {
      throw new Error(`Supabase product delete failed: ${deleteErr.message}`);
    }

    const deletedImagesCount = await deleteProductImagesFromR2(
      (existing as { images?: unknown }).images,
    );

    res.status(200).json({
      ok: true,
      deletedId: productId,
      deletedImagesCount,
    });
  }),
);

/** Admin: bulk permanent cleanup for drafts and/or archived products + their R2 images. */
app.post(
  '/api/admin/products/cleanup',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const body = isRecord(req.body) ? req.body : {};
    const rawStatuses = Array.isArray(body.statuses) ? body.statuses : [];
    const statuses = rawStatuses.filter(
      (s): s is 'draft' | 'archived' => s === 'draft' || s === 'archived',
    );

    if (statuses.length === 0) {
      res.status(400).json({
        ok: false,
        error: 'Specify at least one status to clean up ("draft" or "archived")',
      });
      return;
    }

    const { data: rows, error: fetchErr } = await supabase
      .from('products')
      .select('id,images')
      .in('status', statuses);

    if (fetchErr) {
      throw new Error(`Supabase cleanup lookup failed: ${fetchErr.message}`);
    }

    const targets = (rows ?? []) as Array<{ id: string; images?: unknown }>;
    if (targets.length === 0) {
      res.status(200).json({
        ok: true,
        deletedCount: 0,
        deletedImagesCount: 0,
        deletedIds: [],
      });
      return;
    }

    const targetIds = targets.map((r) => String(r.id));
    const { error: deleteErr } = await supabase
      .from('products')
      .delete()
      .in('id', targetIds);

    if (deleteErr) {
      throw new Error(`Supabase bulk delete failed: ${deleteErr.message}`);
    }

    const allImageUrls = targets.flatMap((r) => (Array.isArray(r.images) ? r.images : []));
    const deletedImagesCount = await deleteProductImagesFromR2(allImageUrls);

    res.status(200).json({
      ok: true,
      deletedCount: targetIds.length,
      deletedImagesCount,
      deletedIds: targetIds,
    });
  }),
);

/** Admin: list all orders. */
app.get(
  '/api/admin/orders',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Supabase admin orders query failed: ${error.message}`);
    }
    res.status(200).json({ ok: true, orders: data ?? [] });
  }),
);

/** Admin: update order status. */
app.patch(
  '/api/admin/orders/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const orderId = String(req.params.id ?? '');
    const body = isRecord(req.body) ? req.body : {};
    const status = body.status;
    const allowed = ['pending', 'processing', 'paid', 'shipped', 'cancelled', 'refunded'];
    if (typeof status !== 'string' || !allowed.includes(status)) {
      res.status(400).json({ ok: false, error: 'Invalid order status' });
      return;
    }

    const { data, error } = await supabase
      .from('orders')
      .update({ status })
      .eq('id', orderId)
      .select('*')
      .single();

    if (error || !data) {
      res.status(400).json({ ok: false, error: error?.message ?? 'Order update failed' });
      return;
    }

    res.status(200).json({ ok: true, order: data });
  }),
);

/** Admin: list/create/toggle promo codes. */
app.get(
  '/api/admin/promos',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const { data, error } = await supabase
      .from('promo_codes')
      .select('id,code,type,value,expires_at,active,description')
      .order('created_at', { ascending: false });

    if (error) {
      res.status(200).json({ ok: true, promos: DEFAULT_PROMOS, storage: 'memory' });
      return;
    }
    res.status(200).json({ ok: true, promos: data ?? [], storage: 'supabase' });
  }),
);

app.post(
  '/api/admin/promos',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const body = isRecord(req.body) ? req.body : {};
    const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
    const type = body.type === 'fixed' ? 'fixed' : 'percent';
    const value = Number(body.value ?? 0);
    const expiresAt = typeof body.expiresAt === 'string' ? body.expiresAt : '2026-12-31';
    const description =
      typeof body.description === 'string'
        ? body.description
        : type === 'percent'
        ? `${value}% off`
        : `${value} UZS off`;

    if (!code || !Number.isFinite(value) || value <= 0) {
      res.status(400).json({ ok: false, error: 'Invalid promo code payload' });
      return;
    }

    const { data, error } = await supabase
      .from('promo_codes')
      .insert({
        code,
        type,
        value,
        expires_at: expiresAt,
        active: true,
        description,
      })
      .select('id,code,type,value,expires_at,active,description')
      .single();

    if (error || !data) {
      res.status(400).json({
        ok: false,
        error: error?.message ?? 'Create promo_codes table in Supabase first',
      });
      return;
    }

    res.status(201).json({ ok: true, promo: data });
  }),
);

app.patch(
  '/api/admin/promos/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const promoId = String(req.params.id ?? '');
    const body = isRecord(req.body) ? req.body : {};
    if (typeof body.active !== 'boolean') {
      res.status(400).json({ ok: false, error: 'Missing active boolean' });
      return;
    }

    const { data, error } = await supabase
      .from('promo_codes')
      .update({ active: body.active })
      .eq('id', promoId)
      .select('id,code,type,value,expires_at,active,description')
      .single();

    if (error || !data) {
      res.status(404).json({ ok: false, error: error?.message ?? 'Promo not found' });
      return;
    }

    res.status(200).json({ ok: true, promo: data });
  }),
);

/**
 * Telegram webhook.
 * We ALWAYS answer 200 quickly: if we returned an error Telegram would retry
 * the update repeatedly. Real work happens after the response is sent.
 */
app.post(
  '/api/telegram-webhook',
  asyncHandler(async (req, res) => {
    // Verify the secret token configured via setWebhook (if enabled).
    if (config.telegramWebhookSecret) {
      const provided = req.header('x-telegram-bot-api-secret-token') ?? '';
      if (!safeEqual(provided, config.telegramWebhookSecret)) {
        res.status(401).json({ ok: false, error: 'invalid secret token' });
        return;
      }
    }

    const update = req.body as TgUpdate;
    if (!isRecord(update) || typeof update.update_id !== 'number') {
      res.status(200).json({ ok: true }); // ignore malformed payloads quietly
      return;
    }

    res.status(200).json({ ok: true });

    if (!markUpdateSeen(update.update_id)) return; // duplicate delivery

    handleTelegramUpdate(update).catch((err: unknown) => {
      console.error(`[telegram] update ${update.update_id} failed:`, err);
    });
  }),
);

/**
 * Payment gateway webhook (Payme JSON-RPC or Click form callback).
 * Provider is auto-detected from the payload shape.
 */
app.post(
  '/api/payments/webhook',
  asyncHandler(async (req, res) => {
    const body: unknown = req.body;

    // ---- Payme: JSON-RPC body with `method` ------------------------------------
    if (isRecord(body) && typeof body.method === 'string') {
      const id = (body.id as PaymeRequest['id']) ?? null;

      // Payme expects HTTP 200 with a JSON-RPC error body, even for auth errors.
      if (!verifyPaymeAuth(req)) {
        res.status(200).json(paymeFail(id, PAYME_ERR.AUTH, 'Insufficient privileges'));
        return;
      }

      const rpc: PaymeRequest = {
        id,
        method: body.method,
        params: isRecord(body.params) ? body.params : {},
      };

      try {
        res.status(200).json(paymeOk(id, await handlePaymeMethod(rpc)));
      } catch (err) {
        if (err instanceof PaymeError) {
          res.status(200).json(paymeFail(id, err.code, err.message));
          return;
        }
        throw err; // unexpected -> global error handler
      }
      return;
    }

    // ---- Click: form body with click_trans_id ----------------------------------
    if (isRecord(body) && body.click_trans_id !== undefined) {
      const click = parseClickBody(body);
      if (!click) {
        res.status(200).json({
          error: CLICK_ERR.BAD_REQUEST,
          error_note: 'Error in request from click',
        });
        return;
      }
      res.status(200).json(await handleClick(click));
      return;
    }

    res.status(400).json({ ok: false, error: 'Unrecognized payment payload' });
  }),
);

// ---- Optional static frontend hosting (for single-host Render deploys) ------
const frontendDistDir = [
  path.resolve(__dirname, '../../dist'),
  path.resolve(__dirname, '../dist'),
].find((dir) => fs.existsSync(path.join(dir, 'index.html')));

if (frontendDistDir) {
  app.use(express.static(frontendDistDir));
  app.get('*', (req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith('/api/') || req.path === '/health') {
      next();
      return;
    }
    res.sendFile(path.join(frontendDistDir, 'index.html'));
  });
}

// ---- 404 --------------------------------------------------------------------
app.use((_req: Request, res: Response) => {
  res.status(404).json({ ok: false, error: 'Not found' });
});

// ---- Global error handler (must have 4 params) ------------------------------
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  // Malformed JSON from body-parser.
  if (isRecord(err) && err.type === 'entity.parse.failed') {
    res.status(400).json({ ok: false, error: 'Invalid JSON body' });
    return;
  }
  if (isRecord(err) && err.type === 'entity.too.large') {
    res.status(413).json({ ok: false, error: 'Payload too large' });
    return;
  }
  console.error('[server] unhandled error:', err);
  if (res.headersSent) return;
  res.status(500).json({ ok: false, error: 'Internal server error' });
});

// =============================================================================
// 11. BOOTSTRAP & GRACEFUL SHUTDOWN
// =============================================================================

const server: Server = app.listen(config.port, () => {
  console.log(`[server] Marvarid Girls backend listening on :${config.port}`);
});

function shutdown(signal: string): void {
  console.log(`[server] ${signal} received, shutting down…`);
  for (const buf of albumBuffers.values()) clearTimeout(buf.timer);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref(); // hard stop if hung
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason: unknown) => {
  console.error('[process] unhandledRejection:', reason);
});
process.on('uncaughtException', (err: Error) => {
  console.error('[process] uncaughtException:', err);
  shutdown('uncaughtException');
});

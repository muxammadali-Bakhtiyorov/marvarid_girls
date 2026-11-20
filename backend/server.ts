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
import { GoogleGenAI } from '@google/genai';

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
  adminTelegramIds: string[];
  telegramOwnerSecret: string | undefined;
  telegramWebhookSecret: string | undefined;
  paymeKey: string | undefined;
  paymeMerchantId: string | undefined;
  clickSecretKey: string | undefined;
  clickServiceId: string | undefined;
  clickMerchantId: string | undefined;
  uzumCheckoutUrl: string | undefined;
  allowedOrigin: string | undefined;
  adminApiKey: string | undefined;
  geminiApiKey: string | undefined;
  miniAppUrl: string | undefined;
  firebaseProjectId: string;
  adminEmails: string[];
}

const DEFAULT_ADMIN_EMAIL = 'tashkentmuxammadali@gmail.com';
const configuredAdminEmails = (optionalEnv('ADMIN_EMAILS') ?? '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);
if (!configuredAdminEmails.includes(DEFAULT_ADMIN_EMAIL)) {
  configuredAdminEmails.push(DEFAULT_ADMIN_EMAIL);
}

const rawAdminTelegramId = requireEnv('ADMIN_TELEGRAM_ID');
const configuredAdminTelegramIds = rawAdminTelegramId
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);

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
  adminTelegramId: configuredAdminTelegramIds[0] ?? rawAdminTelegramId,
  adminTelegramIds: configuredAdminTelegramIds,
  telegramOwnerSecret:
    optionalEnv('TELEGRAM_OWNER_SECRET') ?? optionalEnv('ADMIN_API_KEY'),
  telegramWebhookSecret: optionalEnv('TELEGRAM_WEBHOOK_SECRET'),
  paymeKey: optionalEnv('PAYME_KEY'),
  paymeMerchantId: optionalEnv('PAYME_MERCHANT_ID'),
  clickSecretKey: optionalEnv('CLICK_SECRET_KEY'),
  clickServiceId: optionalEnv('CLICK_SERVICE_ID'),
  clickMerchantId: optionalEnv('CLICK_MERCHANT_ID'),
  uzumCheckoutUrl: optionalEnv('UZUM_CHECKOUT_URL'),
  allowedOrigin: optionalEnv('ALLOWED_ORIGIN'),
  adminApiKey: optionalEnv('ADMIN_API_KEY'),
  geminiApiKey: optionalEnv('GEMINI_API_KEY'),
  miniAppUrl: optionalEnv('MINI_APP_URL')?.replace(/\/+$/, ''),
  firebaseProjectId:
    optionalEnv('FIREBASE_PROJECT_ID') ?? 'seraphic-return-sq7xb',
  adminEmails: configuredAdminEmails,
};

if (!config.r2PublicUrl) {
  console.warn(
    '[config] R2_PUBLIC_URL is not set. Stored image URLs will point at the ' +
      'private S3 endpoint and will NOT be publicly reachable. Set R2_PUBLIC_URL.',
  );
}
if (!config.adminApiKey) {
  console.warn(
    '[security] ADMIN_API_KEY is NOT set! /api/admin/* endpoints are unprotected. ' +
      'Set ADMIN_API_KEY in Render environment variables.',
  );
}
if (!config.telegramWebhookSecret) {
  console.warn(
    '[security] TELEGRAM_WEBHOOK_SECRET is not set. Set it and re-register setWebhook.',
  );
}
if (!config.allowedOrigin) {
  console.warn(
    '[security] ALLOWED_ORIGIN is not set; CORS will accept any browser origin.',
  );
}

/** Image pipeline constants (tuned for fast mobile & Telegram Mini App loading). */
const IMAGE_MAX_WIDTH_PX = 720;
const IMAGE_TARGET_MAX_BYTES = 70 * 1024; // ~70KB
const WEBP_QUALITY_STEPS: readonly number[] = [76, 66, 56, 46, 36, 28];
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

const GEMINI_MODEL = 'gemini-4-hydrogen';
const aiClient = config.geminiApiKey
  ? new GoogleGenAI({
      apiKey: config.geminiApiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

if (!aiClient) {
  console.warn(
    '[ai] GEMINI_API_KEY is not set. /api/ai/ask and Telegram customer AI replies will use basic fallback.',
  );
}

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
  language_code?: string;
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
interface TgCallbackQuery {
  id: string;
  from: TgUser;
  message?: TgMessage;
  data?: string;
}
interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  callback_query?: TgCallbackQuery;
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
  created_at?: string;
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

/** Sends a photo with HTML caption and falls back to text message if image fetch fails. */
async function sendTelegramPhoto(
  chatId: number,
  photoUrl: string,
  captionHtml: string,
  replyMarkup?: Record<string, unknown>,
): Promise<void> {
  try {
    await tgCall('sendPhoto', {
      chat_id: chatId,
      photo: photoUrl,
      caption: captionHtml,
      parse_mode: 'HTML',
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  } catch (err) {
    console.warn('[telegram] sendPhoto failed, falling back to sendMessage:', err);
    await sendTelegramMessage(chatId, captionHtml, replyMarkup);
  }
}

/** Acknowledges an inline keyboard callback so Telegram clears the loading spinner. */
async function answerCallbackQuery(
  callbackQueryId: string,
  text?: string,
): Promise<void> {
  try {
    await tgCall('answerCallbackQuery', {
      callback_query_id: callbackQueryId,
      ...(text ? { text } : {}),
    });
  } catch (err) {
    console.warn('[telegram] answerCallbackQuery failed:', err);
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
  'Отправьте фото (или альбом) — можно писать свободно:\n' +
  '• Например: <code>Pushti koylak 180 ming 12y 4 dona</code>\n' +
  '• Или: <code>Розовое худи 185к все по 5</code>\n' +
  '• Или отправьте <b>просто фото</b> — я сам спрошу название, цену, размеры и категорию.';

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

function mapAgeToStorefrontBucket(rawLabel: string): string {
  const clean = rawLabel.trim().toLowerCase().replace(/(?:y|лет|yosh)$/i, '').trim();
  if (clean === '8-9' || clean === '10-11' || clean === '12-13' || clean === '14-16') {
    return `${clean}y`;
  }
  const single = Number(clean);
  if (Number.isInteger(single)) {
    if (single >= 6 && single <= 9) return '8-9y';
    if (single === 10 || single === 11) return '10-11y';
    if (single === 12 || single === 13) return '12-13y';
    if (single >= 14 && single <= 18) return '14-16y';
  }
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

  // 1. Extract PRICE FIRST so "180 ming" is consumed cleanly before parsing size numbers
  const kPriceRe = /(\d+(?:[.,]\d+)?)\s*(?:к|k|тыс\.?|ming|минг)\b/i;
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

  // 2. Extract "все по N" / "hammasidan N dona" / "barchasi N" / "all N"
  const allSizesMatch =
    working.match(
      /(?:все\s+размеры\s+по|вс[её]\s+по|hammasi(?:dan)?|barchasi|all(?:\s+sizes)?(?:\s+by)?)\s+(\d{1,3})\s*(?:dona|ta|шт\.?|штук|pcs)?\b/i,
    ) ??
    (expectedField === 'ageSizes'
      ? working.match(/^(?:вс[её]\s*|по\s*|hammasi\s*)(\d{1,3})\s*(?:dona|ta|шт\.?)?\b/i)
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

  // 3. Extract explicit & natural space-separated size + qty pairs (e.g. "12y 4 dona", "8-9y:5", "10-11 3 ta")
  const extractedSizes: Record<string, number> = { ...(draft.ageSizes ?? {}) };

  const rangeSizePairRe =
    /\b(8-9|10-11|12-13|14-16)\s*(?:y|лет|yosh)?\s*(?:[:=\-]|\s+)\s*(\d{1,3})\s*(?:dona|ta|шт\.?|штук|pcs)?\b/gi;
  working = working.replace(rangeSizePairRe, (_full, lbl: string, qtyStr: string) => {
    const bucket = mapAgeToStorefrontBucket(lbl);
    extractedSizes[bucket] = Number(qtyStr);
    return ' ';
  });

  const singleAgePairRe =
    /\b(\d{1,2})\s*(?:y|лет|yosh)\s*(?:[:=\-]|\s+)\s*(\d{1,3})\s*(?:dona|ta|шт\.?|штук|pcs)?\b/gi;
  working = working.replace(singleAgePairRe, (_full, lbl: string, qtyStr: string) => {
    const bucket = mapAgeToStorefrontBucket(lbl);
    extractedSizes[bucket] = Number(qtyStr);
    return ' ';
  });

  const colonSinglePairRe =
    /\b(\d{1,2})\s*[:=]\s*(\d{1,3})\s*(?:dona|ta|шт\.?|штук|pcs)?\b/gi;
  working = working.replace(colonSinglePairRe, (_full, lbl: string, qtyStr: string) => {
    const bucket = mapAgeToStorefrontBucket(lbl);
    extractedSizes[bucket] = Number(qtyStr);
    return ' ';
  });

  // Standalone age labels like "8-9y, 10-11y" or "12y" (default qty 1 if none given)
  const standaloneSizeRe =
    /\b(8-9|10-11|12-13|14-16)\s*(?:y|лет|yosh)?\b|\b(\d{1,2})\s*(?:y|лет|yosh)\b/gi;
  working = working.replace(standaloneSizeRe, (_full, rangeLbl?: string, singleLbl?: string) => {
    const lbl = rangeLbl ?? singleLbl ?? '';
    if (!lbl) return ' ';
    const bucket = mapAgeToStorefrontBucket(lbl);
    if (!(bucket in extractedSizes)) {
      extractedSizes[bucket] = 1;
    }
    return ' ';
  });

  if (Object.keys(extractedSizes).length > 0) {
    draft.ageSizes = extractedSizes;
  }

  // 4. Infer category from original text keywords
  const inferredCategory = inferCategoryFromText(text);
  if (inferredCategory) {
    draft.category = inferredCategory;
  }

  // 5. Clean remaining text for product title
  if (expectedField !== 'priceUzs' && expectedField !== 'ageSizes') {
    const cleanedTitle = working
      .replace(
        /\b(?:цена|стоимость|нархи|narxi|price|сум|сўм|sum|so['‘’]?m|uzs|размеры|размер|dona|ta|шт\.?|штук|pcs|yosh|лет)\b/gi,
        ' ',
      )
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
    output = await pipeline.clone().webp({ quality, effort: 3, smartSubsample: true }).toBuffer();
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
          'Нажмите кнопку или напишите свободно: <code>12y 4 dona</code> или <code>8-9y 5, 10-11y 3</code>',
        replyMarkup: {
          keyboard: [
            [{ text: 'Все по 3' }, { text: 'Все по 5' }],
            [{ text: '8-9y 3, 10-11y 4, 12-13y 3' }],
            [{ text: '8-9y 2, 10-11y 2, 12-13y 2, 14-16y 2' }],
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

// =============================================================================
// 8B. GEMINI CATALOG AI & CUSTOMER HYBRID TELEGRAM BOT
// =============================================================================

let cachedCatalogSnapshot: { rows: ProductRow[]; fetchedAt: number } | null = null;

async function getPublishedCatalogSnapshot(): Promise<ProductRow[]> {
  const now = Date.now();
  if (cachedCatalogSnapshot && now - cachedCatalogSnapshot.fetchedAt < 30_000) {
    return cachedCatalogSnapshot.rows;
  }
  const { data, error } = await supabase
    .from('products')
    .select('id,title,price_uzs,age_sizes,category,images,status,created_at')
    .eq('status', 'published')
    .order('created_at', { ascending: false })
    .limit(60);

  if (error) {
    return cachedCatalogSnapshot?.rows ?? [];
  }
  const rows = (data ?? []) as ProductRow[];
  cachedCatalogSnapshot = { rows, fetchedAt: now };
  return rows;
}

const STORE_PHONES_DISPLAY = '+998 33 571 11 12 | +998 33 571 11 13';
const STORE_TELEGRAM_CHANNEL = 'https://t.me/marvarid_girls';
const STORE_INSTAGRAM_URL = 'https://instagram.com/marvarid_girls';
const STORE_MAPS_URL =
  'https://www.google.com/maps?q=41.347091,69.199376&ll=41.347091,69.199376&z=16';

const STORE_KNOWLEDGE_PROMPT = `Store: Marvarid Girls (Tashkent, girls 8–16y).
Sizes: 8-9y (128-134cm), 10-11y (140-146cm), 12-13y (152-158cm), 14-16y (164-170cm).
Pay: Payme, Click, Uzum. Pickup: Shaykhantahur near Oncology Hospital. Delivery: Yandex Tashkent.
Contacts: ${STORE_PHONES_DISPLAY} | TG: ${STORE_TELEGRAM_CHANNEL} | IG: @marvarid_girls
Promos: SCHOOL15 (15%), MARVARID50 (50k off 200k+). 14-day exchange.`;

interface CompactCatalogItem {
  id: string;
  title: string;
  category: string;
  priceUzs: number;
  ageSizes: Record<string, number>;
}

/**
 * Zero-token deterministic FAQ & catalog matcher.
 * Handles location, contacts (TG/IG/phones), fitting & size chart, payments,
 * returns, greetings, empty catalog, and direct focused-item stock/price checks
 * without consuming Gemini API tokens.
 */
function matchDeterministicFaq(params: {
  question: string;
  lang: 'ru' | 'uz' | 'en';
  catalog: CompactCatalogItem[];
  focusedProduct?: Record<string, unknown> | null;
}): { answer: string; matchedProductId: string | null } | null {
  const q = params.question.trim().toLowerCase();
  if (!q) return null;

  const lang = params.lang;
  const pick = (uz: string, ru: string, en: string) =>
    lang === 'uz' ? uz : lang === 'en' ? en : ru;

  // 1. Short greetings & thank-yous
  const wordCount = q.split(/\s+/).filter(Boolean).length;
  if (
    wordCount <= 4 &&
    /\b(?:assalom|salom|привет|здравствуй|салом|hello|hi|hey|rahmat|спасибо|thanks|thank)\b/i.test(
      q,
    )
  ) {
    if (/\b(?:rahmat|спасибо|thanks|thank)\b/i.test(q)) {
      return {
        answer: pick(
          'Arzimaydi! 🌸 Yana savollar bo‘lsa bemalol yozing yoki katalogga qarang.',
          'Всегда рады помочь! 🌸 Если появятся вопросы — пишите или открывайте каталог.',
          'You’re welcome! 🌸 Feel free to ask anytime or browse our catalog.',
        ),
        matchedProductId: null,
      };
    }
    return {
      answer: pick(
        'Assalomu alaykum! 🌸 Marvarid Girls do‘koniga xush kelibsiz. Narx, o‘lcham, manzil yoki aloqa bo‘yicha savolingizni yozing!',
        'Assalomu alaykum! 🌸 Добро пожаловать в Marvarid Girls! Напишите, что вас интересует: размеры, цена, адрес или доставка.',
        'Assalomu alaykum! 🌸 Welcome to Marvarid Girls! Ask about sizes, prices, location, or contacts.',
      ),
      matchedProductId: null,
    };
  }

  // Detect garment / price intent so questions like "instagramdagi yashil koylak chiqtimi?" don't get hijacked
  const hasGarmentOrPriceWord =
    /(?:koylak|ko'ylak|xudi|hoodie|dress|плать|худи|джинс|jinsi|shim|kostyum|komplekt|комплект|yubka|юбк|kurtka|куртк|futbolk|narx|qancha|сколько|стоит|цена|bormi|chiqtimi|keldimi|есть ли|how much|price|cost)/i.test(
      q,
    );

  // 2. Contacts, Telegram channel, Instagram, Phone numbers
  const asksContacts =
    /(?:telefon|raqam|nomer|bog'lan|boglan|aloqa|телефон|номер|контакт|позвон|связ|phone|call|contact|tg|канал|kanal|t\.me|channel|соцсет)/i.test(
      q,
    ) || (/(?:insta|instagram|инст)/i.test(q) && !hasGarmentOrPriceWord);

  if (asksContacts) {
    return {
      answer: pick(
        `📞 Aloqa raqamlari:\n• +998 33 571 11 12\n• +998 33 571 11 13\n\n📣 Telegram kanal: ${STORE_TELEGRAM_CHANNEL}\n📸 Instagram: @marvarid_girls (${STORE_INSTAGRAM_URL})`,
        `📞 Контакты магазина:\n• +998 33 571 11 12\n• +998 33 571 11 13\n\n📣 Telegram-канал: ${STORE_TELEGRAM_CHANNEL}\n📸 Instagram: @marvarid_girls (${STORE_INSTAGRAM_URL})`,
        `📞 Store Phones:\n• +998 33 571 11 12\n• +998 33 571 11 13\n\n📣 Telegram Channel: ${STORE_TELEGRAM_CHANNEL}\n📸 Instagram: @marvarid_girls (${STORE_INSTAGRAM_URL})`,
      ),
      matchedProductId: null,
    };
  }

  // 3. Location, Pickup, Yandex Delivery & Hours
  const asksLocation =
    /(?:manzil|qayer|qayda|lokatsiy|xarita|kart|olib ket|yetkaz|dostavk|yandeks|yandex|ish vaqt|nechigacha|адрес|где\b|локац|карт|самовывоз|доставк|яндекс|график|режим|шайхант|онколог|location|address|where\b|maps|pickup|delivery|hours|open)/i.test(
      q,
    );

  if (asksLocation) {
    return {
      answer: pick(
        `📍 Manzil (Olib ketish): Toshkent, Shayxontohur tumani, Onkologiya shifoxonasi yonida.\n🗺 Google Maps: ${STORE_MAPS_URL}\n🕒 Ish vaqti: Har kuni 10:00 – 20:00\n🚕 Yetkazib berish: Toshkent bo‘ylab Yandex Delivery\n📞 Tel: ${STORE_PHONES_DISPLAY}`,
        `📍 Самовывоз: Ташкент, Шайхантахурский р-н, рядом с Онкологической больницей.\n🗺 Google Maps: ${STORE_MAPS_URL}\n🕒 График: Ежедневно 10:00 – 20:00\n🚕 Доставка: Яндекс Доставка по Ташкенту\n📞 Тел: ${STORE_PHONES_DISPLAY}`,
        `📍 Pickup Store: Tashkent, Shaykhantahur district, near Oncology Hospital.\n🗺 Google Maps: ${STORE_MAPS_URL}\n🕒 Hours: Daily 10:00 – 20:00\n🚕 Delivery: Yandex Delivery across Tashkent\n📞 Phone: ${STORE_PHONES_DISPLAY}`,
      ),
      matchedProductId: null,
    };
  }

  // 4. Clothes Fitting & Size Chart (Таблица размеров / O'lchamlar jadvali)
  const asksFittingOrChart =
    /(?:таблиц|размер|подойд|сидит|маломер|большемер|рост\b|груд|тали|бедр|лекал|подбор|jadval|o'lcham|olcham|razmer|sig'ad|sigad|to'g'ri kel|togri kel|mos kel|bo'y|boy\b|katta|kichik|fit|fitting|size chart|size guide|measure|height|chest|waist|hips)/i.test(
      q,
    );
  const asksPriceExplicitly =
    /(?:сколько|стоит|цена|нарх|narx|qancha|how much|price|cost|bormi|есть ли)/i.test(q);

  if (asksFittingOrChart && (!asksPriceExplicitly || /(?:таблиц|jadval|chart|guide|сидит|подойд|fit|bo'y|рост|sm|cm|см)/i.test(q))) {
    return {
      answer: pick(
        '📏 O‘lchamlar jadvali (Marvarid Girls, 8–16 yosh):\n' +
          '• 8–9y: bo‘yi 128–134 sm | ko‘krak 66–69 | bel 58–60 | bo‘ksa 70–73 sm\n' +
          '• 10–11y: bo‘yi 140–146 sm | ko‘krak 72–75 | bel 62–64 | bo‘ksa 76–79 sm\n' +
          '• 12–13y: bo‘yi 152–158 sm | ko‘krak 78–82 | bel 65–68 | bo‘ksa 82–86 sm\n' +
          '• 14–16y: bo‘yi 164–170 sm | ko‘krak 84–88 | bel 68–72 | bo‘ksa 88–92 sm\n\n' +
          '💡 Maslahat: Agar bo‘y ikki o‘lcham orasida bo‘lsa (ayniqsa xudi va kurtkalar uchun), kattaroq o‘lchamni tanlang. 14 kun ichida o‘lchamni almashtirish bepul!',
        '📏 Таблица размеров (Marvarid Girls, 8–16 лет):\n' +
          '• 8–9y: рост 128–134 см | грудь 66–69 | талия 58–60 | бёдра 70–73 см\n' +
          '• 10–11y: рост 140–146 см | грудь 72–75 | талия 62–64 | бёдра 76–79 см\n' +
          '• 12–13y: рост 152–158 см | грудь 78–82 | талия 65–68 | бёдра 82–86 см\n' +
          '• 14–16y: рост 164–170 см | грудь 84–88 | талия 68–72 | бёдра 88–92 см\n\n' +
          '💡 Совет: если рост на границе двух размеров (особенно для худи и верхней одежды), лучше взять размер побольше. Обмен размера в течение 14 дней!',
        '📏 Size Guide (Marvarid Girls, ages 8–16):\n' +
          '• 8–9y: Height 128–134 cm | Chest 66–69 | Waist 58–60 | Hips 70–73 cm\n' +
          '• 10–11y: Height 140–146 cm | Chest 72–75 | Waist 62–64 | Hips 76–79 cm\n' +
          '• 12–13y: Height 152–158 cm | Chest 78–82 | Waist 65–68 | Hips 82–86 cm\n' +
          '• 14–16y: Height 164–170 cm | Chest 84–88 | Waist 68–72 | Hips 88–92 cm\n\n' +
          '💡 Tip: If height sits between two sizes (especially for hoodies/outerwear), size up. 14-day size exchange available!',
      ),
      matchedProductId: null,
    };
  }

  // 5. Payment methods
  if (/(?:payme|click|uzum|оплат|карт|налич|to'lov|tolov|karta|payment|pay\b|card)/i.test(q)) {
    return {
      answer: pick(
        '💳 To‘lov turlari: Payme, Click va Uzum.\nMini App yoki saytda buyurtma bergandan so‘ng darhol onlayn to‘lashingiz mumkin. To‘lanmagan buyurtmani «Profil» bo‘limida to‘lash yoki bekor qilish mumkin.',
        '💳 Способы оплаты: Payme, Click и Uzum.\nОплата проходит онлайн сразу после оформления заказа в Mini App или на сайте. Неоплаченный заказ можно оплатить или отменить в разделе «Профиль».',
        '💳 Payments: Payme, Click, and Uzum.\nYou can pay online right after placing your order in the Mini App or website, and manage or cancel unpaid orders in your Profile.',
      ),
      matchedProductId: null,
    };
  }

  // 6. Returns, Exchange & Order Cancellation
  if (/(?:возврат|обмен|помен|отмен|qaytar|almashtir|bekor|return|exchange|swap|cancel)/i.test(q)) {
    return {
      answer: pick(
        `🔄 Almashtirish va bekor qilish:\n• Kiyilmagan va birkasi saqlangan mahsulotni 14 kun ichida boshqa o‘lchamga almashtirish mumkin.\n• To‘lanmagan buyurtmani «Profil» bo‘limida bir tugma bilan bekor qilishingiz mumkin.\n📞 Yordam: ${STORE_PHONES_DISPLAY}`,
        `🔄 Обмен и отмена:\n• Вещи с бирками без следов носки можно обменять на другой размер в течение 14 дней.\n• Неоплаченный заказ можно отменить самостоятельно в разделе «Профиль».\n📞 Поддержка: ${STORE_PHONES_DISPLAY}`,
        `🔄 Exchange & Cancellation:\n• Unworn items with tags can be exchanged within 14 days.\n• Unpaid orders can be cancelled anytime in your Profile.\n📞 Help: ${STORE_PHONES_DISPLAY}`,
      ),
      matchedProductId: null,
    };
  }

  // 7. Focused product direct price/stock check (saves Gemini call on Mini App PDP)
  if (params.focusedProduct && asksPriceExplicitly) {
    const title = String(params.focusedProduct.title ?? 'Item');
    const price = Number(params.focusedProduct.priceUzs ?? 0);
    const sizesObj = isRecord(params.focusedProduct.ageSizes)
      ? params.focusedProduct.ageSizes
      : {};
    const inStock = Object.entries(sizesObj)
      .filter(([, qty]) => Number(qty) > 0)
      .map(([sz, qty]) => `${sz} (${qty})`)
      .join(', ');
    const priceStr = `${price.toLocaleString('en-US').replace(/,/g, ' ')} UZS`;
    return {
      answer: pick(
        `👗 ${title}\n💰 Narxi: ${priceStr}\n📏 Mavjud o‘lchamlar: ${inStock || 'Hozircha tugagan'}`,
        `👗 ${title}\n💰 Цена: ${priceStr}\n📏 В наличии: ${inStock || 'Нет в наличии'}`,
        `👗 ${title}\n💰 Price: ${priceStr}\n📏 In stock: ${inStock || 'Out of stock'}`,
      ),
      matchedProductId:
        typeof params.focusedProduct.id === 'string' ? params.focusedProduct.id : null,
    };
  }

  // 8. Zero-token short-circuit when catalog has 0 published items (avoids burning AI tokens!)
  if (params.catalog.length === 0) {
    return {
      answer: pick(
        `Assalomu alaykum! 🌸 Hozircha sayt/Mini App katalogi yangilanmoqda. Yangi liboslarni ko‘rish va buyurtma berish uchun:\n📣 Telegram: ${STORE_TELEGRAM_CHANNEL}\n📸 Instagram: @marvarid_girls\n📞 Tel: ${STORE_PHONES_DISPLAY}`,
        `Assalomu alaykum! 🌸 Сейчас каталог на сайте обновляется. Новинки и наличие уточняйте у нас:\n📣 Telegram: ${STORE_TELEGRAM_CHANNEL}\n📸 Instagram: @marvarid_girls\n📞 Тел: ${STORE_PHONES_DISPLAY}`,
        `Assalomu alaykum! 🌸 Our online catalog is currently being updated. Check new arrivals & availability here:\n📣 Telegram: ${STORE_TELEGRAM_CHANNEL}\n📸 Instagram: @marvarid_girls\n📞 Phone: ${STORE_PHONES_DISPLAY}`,
      ),
      matchedProductId: null,
    };
  }

  return null;
}

async function askGeminiAssistant(params: {
  question: string;
  lang?: string;
  catalog: CompactCatalogItem[];
  focusedProduct?: Record<string, unknown> | null;
  history?: Array<{ role: string; text: string }>;
  imageBuffer?: Buffer;
  imageMimeType?: string;
  expectJsonMatch?: boolean;
}): Promise<{ answer: string; matchedProductId: string | null }> {
  if (!aiClient) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  // Compact catalog representation (caps prompt token consumption)
  const catalogLines = params.catalog.slice(0, 25).map((item) => {
    const sizes = Object.entries(item.ageSizes ?? {})
      .filter(([, v]) => Number(v) > 0)
      .map(([k, v]) => `${k}:${v}`)
      .join(',');
    return `[${item.id}] ${item.title}|${item.category}|${Number(
      item.priceUzs,
    )}|${sizes || '0'}`;
  });

  const focusedNote = params.focusedProduct
    ? `\nFocused: ${JSON.stringify({
        id: params.focusedProduct.id,
        title: params.focusedProduct.title,
        priceUzs: params.focusedProduct.priceUzs,
        ageSizes: params.focusedProduct.ageSizes,
        fabric: params.focusedProduct.fabric,
        care: params.focusedProduct.care,
      })}`
    : '';

  const historyText = Array.isArray(params.history)
    ? params.history
        .slice(-4)
        .map(
          (h) =>
            `${h.role === 'user' ? 'U' : 'A'}: ${String(h.text ?? '').slice(0, 220)}`,
        )
        .join('\n')
    : '';

  const langHint =
    params.lang === 'uz'
      ? 'Reply in Uzbek (Latin) unless asked in RU/EN.'
      : params.lang === 'en'
      ? 'Reply in English unless asked in RU/UZ.'
      : 'Reply in RU/UZ/EN matching customer (default RU).';

  const jsonInstruction = params.expectJsonMatch
    ? `\nReturn STRICT JSON only: {"answer":"<plain text <=350 chars>","matchedProductId":"<id or null>"}`
    : '';

  const systemInstruction = `Marvarid Girls assistant. ${langHint} Only cite prices/stock from Catalog below.
${STORE_KNOWLEDGE_PROMPT}
Catalog:
${catalogLines.join('\n')}${focusedNote}${jsonInstruction}`;

  const textPrompt = historyText
    ? `${historyText}\nU: ${params.question}`
    : params.question;

  const contents: unknown =
    params.imageBuffer && params.imageBuffer.length > 0
      ? [
          {
            role: 'user',
            parts: [
              { text: textPrompt },
              {
                inlineData: {
                  mimeType: params.imageMimeType ?? 'image/jpeg',
                  data: params.imageBuffer.toString('base64'),
                },
              },
            ],
          },
        ]
      : textPrompt;

  const response = await aiClient.models.generateContent({
    model: GEMINI_MODEL,
    contents: contents as string,
    config: {
      systemInstruction,
      maxOutputTokens: 260,
      ...(params.expectJsonMatch ? { responseMimeType: 'application/json' } : {}),
    },
  });

  const rawText = response.text?.trim() ?? '';
  if (params.expectJsonMatch && rawText) {
    try {
      const cleaned = rawText.replace(/^```json\s*|\s*```$/g, '').trim();
      const parsed = JSON.parse(cleaned) as {
        answer?: unknown;
        matchedProductId?: unknown;
      };
      const answer =
        typeof parsed.answer === 'string' && parsed.answer.trim() !== ''
          ? parsed.answer.trim()
          : rawText;
      const matchedId =
        typeof parsed.matchedProductId === 'string' &&
        params.catalog.some((p) => p.id === parsed.matchedProductId)
          ? parsed.matchedProductId
          : null;
      return { answer, matchedProductId: matchedId };
    } catch {
      return { answer: rawText, matchedProductId: null };
    }
  }

  return { answer: rawText, matchedProductId: null };
}

const tgCustomerRateLimit = new Map<number, { count: number; resetAt: number }>();

function checkTelegramCustomerLimit(userId: number): boolean {
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const maxMsgs = 15;
  const entry = tgCustomerRateLimit.get(userId);
  if (!entry || now > entry.resetAt) {
    if (tgCustomerRateLimit.size > 5000) tgCustomerRateLimit.clear();
    tgCustomerRateLimit.set(userId, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= maxMsgs;
}

type BotLang = 'ru' | 'uz' | 'en';

const tgCustomerLangs = new Map<number, BotLang>();
const tgAiFocusedProduct = new Map<number, string>();
const authorizedOwnerSessions = new Map<number, number>();
const ownerPreviewCustomerMode = new Set<number>();

const OWNER_SESSION_TTL_MS = 2 * 60 * 60 * 1000;

function isConfiguredOwner(userId: number): boolean {
  return config.adminTelegramIds.includes(String(userId));
}

function isTelegramOwner(userId: number): boolean {
  if (ownerPreviewCustomerMode.has(userId)) return false;
  if (isConfiguredOwner(userId)) return true;
  const expiresAt = authorizedOwnerSessions.get(userId);
  if (expiresAt && Date.now() < expiresAt) return true;
  if (expiresAt) authorizedOwnerSessions.delete(userId);
  return false;
}

function resolveCustomerLang(userId: number, _tgLangCode?: string): BotLang {
  return tgCustomerLangs.get(userId) ?? 'uz';
}

function setCustomerLang(userId: number, lang: BotLang): void {
  if (tgCustomerLangs.size > 10_000) tgCustomerLangs.clear();
  tgCustomerLangs.set(userId, lang);
}

function buildMiniAppUrl(productId?: string | null, lang: BotLang = 'uz'): string | null {
  if (!config.miniAppUrl || !config.miniAppUrl.startsWith('https://')) {
    return null;
  }
  const params = new URLSearchParams();
  params.set('lang', lang);
  if (productId) {
    params.set('product', productId);
  }
  const sep = config.miniAppUrl.includes('?') ? '&' : '?';
  return `${config.miniAppUrl}${sep}${params.toString()}`;
}

function buildWelcomeMessage(lang: BotLang, productId?: string | null): string {
  const miniUrl = buildMiniAppUrl(productId, lang);
  const linkLine = miniUrl
    ? lang === 'uz'
      ? `\n\n🛍 <a href="${escapeHtml(miniUrl)}">Do‘konni ochish (Mini App)</a>`
      : lang === 'ru'
      ? `\n\n🛍 <a href="${escapeHtml(miniUrl)}">Открыть магазин (Mini App)</a>`
      : `\n\n🛍 <a href="${escapeHtml(miniUrl)}">Open Storefront (Mini App)</a>`
    : '';
  return `${BOT_TEXT[lang].welcome}${linkLine}`;
}

const BOT_TEXT = {
  ru: {
    btnMiniApp: '🛍 Открыть Mini App',
    btnMiniAppItem: '🛍 Открыть в Mini App',
    btnCatalog: '👗 Каталог',
    btnAi: '🤖 AI Консультант',
    btnLocation: '📍 Адрес и Доставка',
    btnLang: '🌐 Язык / Til',
    welcome:
      'Assalomu alaykum! 🌸 <b>Добро пожаловать в Marvarid Girls!</b>\n\n' +
      'Здесь вы можете удобно выбирать и заказывать модную одежду для девочек 8–16 лет.\n\n' +
      '• <b>Mini App</b> — полный магазин с ценами, размерами и оплатой (Payme / Click / Uzum)\n' +
      '• <b>Каталог</b> — быстрый просмотр моделей прямо в боте\n' +
      '• <b>AI Консультант</b> — ответит на вопросы о размерах, ценах и доставке',
    quickMenuTitle: '👇 <b>Выберите раздел или язык:</b>',
    langSaved: '✅ Язык переключён на <b>Русский</b>.',
    chooseLang: '🌐 <b>Выберите язык / Tilni tanlang / Choose language:</b>',
    catalogHeader: '👗 <b>Каталог Marvarid Girls</b>\nВыберите категорию:',
    allCategoryBtn: '✨ Все модели',
    emptyCatalog: 'Пока нет опубликованных моделей. Загляните чуть позже!',
    categoryHeader: (cat: string) =>
      `👗 <b>Категория: ${escapeHtml(cat)}</b>\nНажмите на модель, чтобы посмотреть фото и размеры:`,
    backToCatalog: '⬅️ Назад к категориям',
    askAiAboutItem: '🤖 Спросить AI об этой модели',
    aiIntro:
      '🤖 <b>AI Консультант Marvarid Girls</b>\n\n' +
      'Выберите язык, на котором хотите задать вопрос AI, или сразу напишите свой вопрос (например: <i>«Сколько стоит розовое худи на 12 лет?»</i> или <i>«Как работает доставка?»</i>).',
    aiItemIntro: (title: string) =>
      `🤖 <b>AI Консультант — «${escapeHtml(title)}»</b>\n\nВыберите язык вопроса или сразу напишите вопрос о размере, наличии и доставке.`,
    aiLangReady:
      '✅ Язык AI выбран: <b>Русский</b>. Напишите ваш вопрос в чат!',
    photoIgnoredCustomer:
      '🛍 Чтобы сэкономить время, AI-консультант отвечает на текстовые вопросы. Напишите название модели или откройте каталог и Mini App по кнопкам ниже.',
    locationText:
      '📍 <b>Магазин Marvarid Girls (Ташкент)</b>\n\n' +
      '• <b>Самовывоз:</b> Шайхантахурский район, рядом с Онкологической больницей\n' +
      '• <b>График:</b> Ежедневно 10:00 – 20:00\n' +
      '• <b>Доставка:</b> Яндекс Доставка по Ташкенту\n' +
      '• <b>Оплата:</b> Payme, Click, Uzum\n\n' +
      `📞 <b>Телефоны:</b> ${STORE_PHONES_DISPLAY}\n` +
      `📣 <b>Telegram:</b> ${STORE_TELEGRAM_CHANNEL}\n` +
      '📸 <b>Instagram:</b> @marvarid_girls',
    openMapsBtn: '🗺 Открыть в Google Maps',
    rateLimited:
      '⏳ Слишком много сообщений подряд. Пожалуйста, подождите пару минут или откройте каталог напрямую.',
    inStockSizes: 'Размеры',
    outOfStock: 'Нет в наличии',
    fallbackInfo:
      '🛍 Все актуальные цены, фото и размеры доступны в каталоге по кнопкам ниже.\n📍 Самовывоз: Шайхантахурский р-н, возле Онкологической больницы.',
  },
  uz: {
    btnMiniApp: '🛍 Mini Appni ochish',
    btnMiniAppItem: '🛍 Mini Appda ochish',
    btnCatalog: '👗 Katalog',
    btnAi: '🤖 AI Maslahatchi',
    btnLocation: '📍 Manzil va Yetkazish',
    btnLang: '🌐 Til / Язык',
    welcome:
      '<b>Assalomu alaykum! 🌸 Marvarid Girls do‘koniga xush kelibsiz!</b>\n\n' +
      'Bu yerda 8–16 yoshli qizlar uchun zamonaviy va chiroyli liboslarni o‘zbek tilida qulay ko‘rib xarid qilishingiz mumkin.\n\n' +
      '• <b>Mini App</b> — barcha liboslar, narxlar, o‘lchamlar va to‘lov (Payme / Click / Uzum)\n' +
      '• <b>Katalog</b> — botning o‘zida modellarni ko‘rish\n' +
      '• <b>AI Maslahatchi</b> — narx, o‘lcham va yetkazib berish bo‘yicha savol berish',
    quickMenuTitle: '👇 <b>Bo‘lim yoki tilni tanlang:</b>',
    langSaved: '✅ Til <b>O‘zbekcha</b>ga o‘zgartirildi.',
    chooseLang: '🌐 <b>Tilni tanlang / Выберите язык / Choose language:</b>',
    catalogHeader: '👗 <b>Marvarid Girls katalogi</b>\nKategoriyani tanlang:',
    allCategoryBtn: '✨ Barcha modellar',
    emptyCatalog: 'Hozircha modellar yo‘q. Keyinroq qayta tekshiring!',
    categoryHeader: (cat: string) =>
      `👗 <b>Kategoriya: ${escapeHtml(cat)}</b>\nRasm va o‘lchamlarni ko‘rish uchun modelni tanlang:`,
    backToCatalog: '⬅️ Kategoriyalarga qaytish',
    askAiAboutItem: '🤖 AI dan shu model haqida so‘rash',
    aiIntro:
      '🤖 <b>Marvarid Girls AI Maslahatchisi</b>\n\n' +
      'AI ga savol berish tilini tanlang yoki savolingizni hoziroq yozing (masalan: <i>«12 yoshga pushti xudi qancha turadi?»</i> yoki <i>«Yetkazib berish qanday?»</i>).',
    aiItemIntro: (title: string) =>
      `🤖 <b>«${escapeHtml(title)}» bo‘yicha AI Maslahatchi</b>\n\nSavol berish tilini tanlang yoki o‘lcham, narx va yetkazish haqida hoziroq yozing!`,
    aiLangReady:
      '✅ AI tili tanlandi: <b>O‘zbekcha</b>. Savolingizni yozing!',
    photoIgnoredCustomer:
      '🛍 AI maslahatchi matnli savollarga javob beradi. Iltimos, savolingizni yozing yoki quyidagi katalog va Mini App tugmalaridan foydalaning.',
    locationText:
      '📍 <b>Marvarid Girls do‘koni (Toshkent)</b>\n\n' +
      '• <b>Olib ketish:</b> Shayxontohur tumani, Onkologiya shifoxonasi yonida\n' +
      '• <b>Ish vaqti:</b> Har kuni 10:00 – 20:00\n' +
      '• <b>Yetkazib berish:</b> Toshkent bo‘ylab Yandex Delivery\n' +
      '• <b>To‘lov:</b> Payme, Click, Uzum\n\n' +
      `📞 <b>Telefonlar:</b> ${STORE_PHONES_DISPLAY}\n` +
      `📣 <b>Telegram:</b> ${STORE_TELEGRAM_CHANNEL}\n` +
      '📸 <b>Instagram:</b> @marvarid_girls',
    openMapsBtn: '🗺 Google Mapsda ochish',
    rateLimited:
      '⏳ Juda ko‘p xabar yuborildi. Iltimos, biroz kuting yoki katalogni oching.',
    inStockSizes: 'O‘lchamlar',
    outOfStock: 'Qolmagan',
    fallbackInfo:
      '🛍 Barcha narxlar, rasmlar va o‘lchamlar quyidagi tugmalarda.\n📍 Manzil: Shayxontohur tumani, Onkologiya shifoxonasi yonida.',
  },
  en: {
    btnMiniApp: '🛍 Open Mini App',
    btnMiniAppItem: '🛍 Open in Mini App',
    btnCatalog: '👗 Catalog',
    btnAi: '🤖 Contact AI Agent',
    btnLocation: '📍 Location & Delivery',
    btnLang: '🌐 Language',
    welcome:
      'Assalomu alaykum! 🌸 <b>Welcome to Marvarid Girls!</b>\n\n' +
      'Shop stylish apparel for girls ages 8–16 in Tashkent.\n\n' +
      '• <b>Mini App</b> — full storefront with photos, size guide & checkout (Payme / Click / Uzum)\n' +
      '• <b>Catalog</b> — browse categories & prices right inside this chat\n' +
      '• <b>AI Agent</b> — ask about sizing, prices, or delivery anytime',
    quickMenuTitle: '👇 <b>Choose an option or language:</b>',
    langSaved: '✅ Language switched to <b>English</b>.',
    chooseLang: '🌐 <b>Choose your language / Выберите язык / Tilni tanlang:</b>',
    catalogHeader: '👗 <b>Marvarid Girls Catalog</b>\nChoose a category:',
    allCategoryBtn: '✨ All Items',
    emptyCatalog: 'No published items yet. Please check back soon!',
    categoryHeader: (cat: string) =>
      `👗 <b>Category: ${escapeHtml(cat)}</b>\nTap an item to view photos and sizes:`,
    backToCatalog: '⬅️ Back to Categories',
    askAiAboutItem: '🤖 Ask AI Agent about this item',
    aiIntro:
      '🤖 <b>Marvarid Girls AI Agent</b>\n\n' +
      'Choose the language for your AI question or type right away (for example: <i>"How much is a hoodie for 12y?"</i> or <i>"How does delivery work?"</i>).',
    aiItemIntro: (title: string) =>
      `🤖 <b>AI Agent — ${escapeHtml(title)}</b>\n\nChoose a language or type your question about sizing, stock, or delivery!`,
    aiLangReady:
      '✅ AI language set to <b>English</b>. Type your question below!',
    photoIgnoredCustomer:
      '🛍 Our AI assistant answers text questions to keep replies fast. Please type your question or browse the Catalog and Mini App buttons below.',
    locationText:
      '📍 <b>Marvarid Girls Store (Tashkent)</b>\n\n' +
      '• <b>Pickup:</b> Shaykhantahur district, near Oncology Hospital\n' +
      '• <b>Hours:</b> Daily 10:00 – 20:00\n' +
      '• <b>Delivery:</b> Yandex Delivery across Tashkent\n' +
      '• <b>Payments:</b> Payme, Click, Uzum\n\n' +
      `📞 <b>Phones:</b> ${STORE_PHONES_DISPLAY}\n` +
      `📣 <b>Telegram:</b> ${STORE_TELEGRAM_CHANNEL}\n` +
      '📸 <b>Instagram:</b> @marvarid_girls',
    openMapsBtn: '🗺 Open in Google Maps',
    rateLimited:
      '⏳ Too many messages in a row. Please wait a couple of minutes or open the catalog directly.',
    inStockSizes: 'Sizes',
    outOfStock: 'Out of stock',
    fallbackInfo:
      '🛍 All current prices, photos, and sizes are available in our catalog below.\n📍 Pickup: Shaykhantahur district, near Oncology Hospital.',
  },
} as const;

function buildCustomerReplyKeyboard(lang: BotLang): Record<string, unknown> {
  const t = BOT_TEXT[lang];
  const miniAppUrl = buildMiniAppUrl(null, lang);
  const keyboard: Array<Array<Record<string, unknown>>> = [];
  if (miniAppUrl) {
    keyboard.push([{ text: t.btnMiniApp, web_app: { url: miniAppUrl } }]);
  }
  keyboard.push([{ text: t.btnCatalog }, { text: t.btnAi }]);
  keyboard.push([{ text: t.btnLocation }, { text: t.btnLang }]);
  return {
    keyboard,
    resize_keyboard: true,
    is_persistent: true,
  };
}

function buildQuickActionInlineKeyboard(
  lang: BotLang,
  productId?: string | null,
): Record<string, unknown> {
  const t = BOT_TEXT[lang];
  const miniAppUrl = buildMiniAppUrl(productId, lang);
  const rows: Array<Array<Record<string, unknown>>> = [];
  if (miniAppUrl) {
    rows.push([
      {
        text: productId ? t.btnMiniAppItem : t.btnMiniApp,
        web_app: { url: miniAppUrl },
      },
    ]);
  }
  rows.push([
    { text: t.btnCatalog, callback_data: 'menu:catalog' },
    { text: t.btnAi, callback_data: 'menu:ai' },
  ]);
  rows.push([{ text: t.btnLocation, callback_data: 'menu:location' }]);
  rows.push([
    { text: lang === 'ru' ? '🇷🇺 Русский ✓' : '🇷🇺 Русский', callback_data: 'lang:ru' },
    { text: lang === 'uz' ? "🇺🇿 O'zbek ✓" : "🇺🇿 O'zbek", callback_data: 'lang:uz' },
    { text: lang === 'en' ? '🇬🇧 English ✓' : '🇬🇧 English', callback_data: 'lang:en' },
  ]);
  return { inline_keyboard: rows };
}

function buildMiniAppReplyMarkup(
  productId?: string | null,
  lang: BotLang = 'ru',
): Record<string, unknown> {
  const t = BOT_TEXT[lang];
  const url = buildMiniAppUrl(productId, lang);
  const rows: Array<Array<Record<string, unknown>>> = [];
  if (url) {
    rows.push([
      {
        text: productId ? t.btnMiniAppItem : t.btnMiniApp,
        web_app: { url },
      },
    ]);
  }
  rows.push([
    { text: t.btnCatalog, callback_data: 'menu:catalog' },
    { text: t.btnAi, callback_data: 'menu:ai' },
  ]);
  return { inline_keyboard: rows };
}

async function sendCustomerWelcome(
  chatId: number,
  lang: BotLang,
  deepLinkProductId?: string | null,
): Promise<void> {
  const t = BOT_TEXT[lang];
  await sendTelegramMessage(
    chatId,
    buildWelcomeMessage(lang, deepLinkProductId),
    buildCustomerReplyKeyboard(lang),
  );
  await sendTelegramMessage(
    chatId,
    t.quickMenuTitle,
    buildQuickActionInlineKeyboard(lang, deepLinkProductId),
  );
}

async function sendCustomerLanguagePicker(chatId: number, lang: BotLang): Promise<void> {
  const t = BOT_TEXT[lang];
  await sendTelegramMessage(chatId, t.chooseLang, {
    inline_keyboard: [
      [
        { text: lang === 'ru' ? '🇷🇺 Русский ✓' : '🇷🇺 Русский', callback_data: 'lang:ru' },
        { text: lang === 'uz' ? "🇺🇿 O'zbekcha ✓" : "🇺🇿 O'zbekcha", callback_data: 'lang:uz' },
        { text: lang === 'en' ? '🇬🇧 English ✓' : '🇬🇧 English', callback_data: 'lang:en' },
      ],
    ],
  });
}

async function sendCustomerCatalogCategories(chatId: number, lang: BotLang): Promise<void> {
  const t = BOT_TEXT[lang];
  const snapshot = await getPublishedCatalogSnapshot();
  if (snapshot.length === 0) {
    await sendTelegramMessage(chatId, t.emptyCatalog, buildMiniAppReplyMarkup(null, lang));
    return;
  }

  const counts = new Map<string, number>();
  for (const p of snapshot) {
    const cat = (p.category || 'Other').trim();
    counts.set(cat, (counts.get(cat) ?? 0) + 1);
  }

  const catEntries = [...counts.entries()];
  const rows: Array<Array<Record<string, unknown>>> = [];
  for (let i = 0; i < catEntries.length; i += 2) {
    const pair = catEntries.slice(i, i + 2).map(([cat, count]) => ({
      text: `${cat} (${count})`,
      callback_data: `cat:${cat.slice(0, 50)}`,
    }));
    rows.push(pair);
  }
  rows.push([{ text: `${t.allCategoryBtn} (${snapshot.length})`, callback_data: 'cat:__all__' }]);

  const miniUrl = buildMiniAppUrl(null, lang);
  if (miniUrl) {
    rows.push([{ text: t.btnMiniApp, web_app: { url: miniUrl } }]);
  }
  rows.push([{ text: t.btnAi, callback_data: 'menu:ai' }]);

  await sendTelegramMessage(chatId, t.catalogHeader, { inline_keyboard: rows });
}

async function sendCustomerCategoryProducts(
  chatId: number,
  lang: BotLang,
  category: string,
): Promise<void> {
  const t = BOT_TEXT[lang];
  const snapshot = await getPublishedCatalogSnapshot();
  const filtered =
    category === '__all__'
      ? snapshot
      : snapshot.filter((p) => p.category.toLowerCase() === category.toLowerCase());

  if (filtered.length === 0) {
    await sendCustomerCatalogCategories(chatId, lang);
    return;
  }

  const displayCategory = category === '__all__' ? t.allCategoryBtn : category;
  const rows: Array<Array<Record<string, unknown>>> = filtered.slice(0, 10).map((p) => [
    {
      text: `👗 ${p.title.slice(0, 32)} — ${formatUzsTg(Number(p.price_uzs))}`,
      callback_data: `prod:${p.id}`,
    },
  ]);

  const miniUrl = buildMiniAppUrl(null, lang);
  if (miniUrl) {
    rows.push([{ text: t.btnMiniApp, web_app: { url: miniUrl } }]);
  }
  rows.push([
    { text: t.backToCatalog, callback_data: 'menu:catalog' },
    { text: t.btnAi, callback_data: 'menu:ai' },
  ]);

  await sendTelegramMessage(chatId, t.categoryHeader(displayCategory), {
    inline_keyboard: rows,
  });
}

async function sendCustomerProductCard(
  chatId: number,
  lang: BotLang,
  productId: string,
): Promise<void> {
  const t = BOT_TEXT[lang];
  const snapshot = await getPublishedCatalogSnapshot();
  const product = snapshot.find((p) => p.id === productId);
  if (!product) {
    await sendCustomerCatalogCategories(chatId, lang);
    return;
  }

  const sizes = Object.entries(product.age_sizes ?? {})
    .filter(([, qty]) => Number(qty) > 0)
    .map(([sz, qty]) => `${escapeHtml(sz)} (${qty})`)
    .join(', ');

  const caption =
    `👗 <b>${escapeHtml(product.title)}</b>\n` +
    `🗂 ${escapeHtml(product.category)}\n` +
    `💰 <b>${formatUzsTg(Number(product.price_uzs))}</b>\n` +
    `📏 ${t.inStockSizes}: ${sizes || t.outOfStock}`;

  const rows: Array<Array<Record<string, unknown>>> = [
    [{ text: t.askAiAboutItem, callback_data: `ai_prod:${product.id}` }],
  ];
  const miniUrl = buildMiniAppUrl(product.id, lang);
  if (miniUrl) {
    rows.push([{ text: t.btnMiniAppItem, web_app: { url: miniUrl } }]);
  }
  rows.push([{ text: t.backToCatalog, callback_data: 'menu:catalog' }]);

  const replyMarkup = { inline_keyboard: rows };
  const firstImage = Array.isArray(product.images) ? product.images[0] : undefined;
  if (typeof firstImage === 'string' && firstImage.startsWith('https://')) {
    await sendTelegramPhoto(chatId, firstImage, caption, replyMarkup);
  } else {
    await sendTelegramMessage(chatId, caption, replyMarkup);
  }
}

async function sendCustomerAiPrompt(
  chatId: number,
  userId: number,
  lang: BotLang,
  productId?: string | null,
): Promise<void> {
  const t = BOT_TEXT[lang];
  let promptHtml: string = t.aiIntro;

  if (productId) {
    const snapshot = await getPublishedCatalogSnapshot();
    const product = snapshot.find((p) => p.id === productId);
    if (product) {
      tgAiFocusedProduct.set(userId, product.id);
      promptHtml = t.aiItemIntro(product.title);
    } else {
      tgAiFocusedProduct.delete(userId);
    }
  } else {
    tgAiFocusedProduct.delete(userId);
  }

  const rows: Array<Array<Record<string, unknown>>> = [
    [
      { text: lang === 'uz' ? "🇺🇿 O'zbekcha ✓" : "🇺🇿 O'zbekcha", callback_data: 'ai_lang:uz' },
      { text: lang === 'ru' ? '🇷🇺 Русский ✓' : '🇷🇺 Русский', callback_data: 'ai_lang:ru' },
      { text: lang === 'en' ? '🇬🇧 English ✓' : '🇬🇧 English', callback_data: 'ai_lang:en' },
    ],
    [{ text: t.btnCatalog, callback_data: 'menu:catalog' }],
  ];
  const miniUrl = buildMiniAppUrl(productId, lang);
  if (miniUrl) {
    rows.push([{ text: t.btnMiniApp, web_app: { url: miniUrl } }]);
  }

  await sendTelegramMessage(chatId, promptHtml, { inline_keyboard: rows });
}

async function sendCustomerLocation(chatId: number, lang: BotLang): Promise<void> {
  const t = BOT_TEXT[lang];
  const rows: Array<Array<Record<string, unknown>>> = [
    [{ text: t.openMapsBtn, url: STORE_MAPS_URL }],
  ];
  const miniUrl = buildMiniAppUrl(null, lang);
  if (miniUrl) {
    rows.push([{ text: t.btnMiniApp, web_app: { url: miniUrl } }]);
  }
  rows.push([
    { text: t.btnCatalog, callback_data: 'menu:catalog' },
    { text: t.btnAi, callback_data: 'menu:ai' },
  ]);
  await sendTelegramMessage(chatId, t.locationText, { inline_keyboard: rows });
}

async function handleTelegramCustomerCallback(query: TgCallbackQuery): Promise<void> {
  await answerCallbackQuery(query.id);
  const chatId = query.message?.chat.id ?? query.from.id;
  const userId = query.from.id;
  const data = (query.data ?? '').trim();
  const lang = resolveCustomerLang(userId, query.from.language_code);

  if (data === 'lang:ru' || data === 'lang:uz' || data === 'lang:en') {
    const nextLang = data.slice('lang:'.length) as BotLang;
    setCustomerLang(userId, nextLang);
    await sendTelegramMessage(
      chatId,
      BOT_TEXT[nextLang].langSaved,
      buildCustomerReplyKeyboard(nextLang),
    );
    await sendCustomerWelcome(chatId, nextLang);
    return;
  }

  if (data === 'ai_lang:ru' || data === 'ai_lang:uz' || data === 'ai_lang:en') {
    const nextLang = data.slice('ai_lang:'.length) as BotLang;
    setCustomerLang(userId, nextLang);
    await sendTelegramMessage(
      chatId,
      BOT_TEXT[nextLang].aiLangReady,
      buildCustomerReplyKeyboard(nextLang),
    );
    return;
  }

  if (data === 'menu:catalog') {
    await sendCustomerCatalogCategories(chatId, lang);
    return;
  }
  if (data === 'menu:ai') {
    await sendCustomerAiPrompt(chatId, userId, lang, null);
    return;
  }
  if (data === 'menu:location') {
    await sendCustomerLocation(chatId, lang);
    return;
  }
  if (data === 'menu:lang') {
    await sendCustomerLanguagePicker(chatId, lang);
    return;
  }
  if (data.startsWith('cat:')) {
    await sendCustomerCategoryProducts(chatId, lang, data.slice('cat:'.length));
    return;
  }
  if (data.startsWith('prod:')) {
    await sendCustomerProductCard(chatId, lang, data.slice('prod:'.length));
    return;
  }
  if (data.startsWith('ai_prod:')) {
    await sendCustomerAiPrompt(chatId, userId, lang, data.slice('ai_prod:'.length));
  }
}

async function handleTelegramCustomerMessage(message: TgMessage): Promise<void> {
  if (!message.from) return;
  const chatId = message.chat.id;
  const userId = message.from.id;
  const lang = resolveCustomerLang(userId, message.from.language_code);
  const t = BOT_TEXT[lang];
  const text = (message.text ?? message.caption ?? '').trim();

  if (text.startsWith('/start') || text.startsWith('/help')) {
    const startArg = text.split(/\s+/)[1] ?? '';
    const deepLinkProductId = startArg.startsWith('product_')
      ? startArg.slice('product_'.length).trim()
      : null;

    await sendCustomerWelcome(chatId, lang, deepLinkProductId);
    return;
  }

  // Handle persistent Reply Keyboard buttons & slash commands
  if (
    text === '/catalog' ||
    text === BOT_TEXT.ru.btnCatalog ||
    text === BOT_TEXT.uz.btnCatalog ||
    text === BOT_TEXT.en.btnCatalog
  ) {
    await sendCustomerCatalogCategories(chatId, lang);
    return;
  }

  if (
    text === '/ai' ||
    text === BOT_TEXT.ru.btnAi ||
    text === BOT_TEXT.uz.btnAi ||
    text === BOT_TEXT.en.btnAi
  ) {
    await sendCustomerAiPrompt(chatId, userId, lang, null);
    return;
  }

  if (
    text === '/location' ||
    text === BOT_TEXT.ru.btnLocation ||
    text === BOT_TEXT.uz.btnLocation ||
    text === BOT_TEXT.en.btnLocation
  ) {
    await sendCustomerLocation(chatId, lang);
    return;
  }

  if (
    text === '/lang' ||
    text === BOT_TEXT.ru.btnLang ||
    text === BOT_TEXT.uz.btnLang ||
    text === BOT_TEXT.en.btnLang
  ) {
    await sendCustomerLanguagePicker(chatId, lang);
    return;
  }

  // Save Gemini vision tokens: ignore customer photo-only messages without calling Gemini
  if (!text && message.photo && message.photo.length > 0) {
    await sendTelegramMessage(
      chatId,
      t.photoIgnoredCustomer,
      buildMiniAppReplyMarkup(null, lang),
    );
    return;
  }

  if (!text) return;

  if (!checkTelegramCustomerLimit(userId)) {
    await sendTelegramMessage(chatId, t.rateLimited, buildMiniAppReplyMarkup(null, lang));
    return;
  }

  const snapshot = await getPublishedCatalogSnapshot();
  const catalog = snapshot.map((p) => ({
    id: p.id,
    title: p.title,
    category: p.category,
    priceUzs: Number(p.price_uzs),
    ageSizes: p.age_sizes ?? {},
  }));

  const focusedId = tgAiFocusedProduct.get(userId);
  const focusedProduct = focusedId
    ? catalog.find((p) => p.id === focusedId) ?? null
    : null;

  // 0-token deterministic check (location, TG/IG/phones, fitting/size chart, payments, returns, empty catalog)
  const deterministic = matchDeterministicFaq({
    question: text,
    lang,
    catalog,
    focusedProduct: focusedProduct as Record<string, unknown> | null,
  });
  if (deterministic) {
    await sendTelegramMessage(
      chatId,
      escapeHtml(deterministic.answer),
      buildMiniAppReplyMarkup(deterministic.matchedProductId ?? focusedId, lang),
    );
    return;
  }

  if (aiClient) {
    try {
      const result = await askGeminiAssistant({
        question: text,
        lang,
        catalog,
        focusedProduct,
        expectJsonMatch: true,
      });

      await sendTelegramMessage(
        chatId,
        escapeHtml(result.answer),
        buildMiniAppReplyMarkup(result.matchedProductId ?? focusedId, lang),
      );
      return;
    } catch (err) {
      console.error('[telegram-customer] Gemini reply failed:', err);
    }
  }

  // Fallback without Gemini: keyword match against live Supabase catalog
  const q = text.toLowerCase();
  const matches = catalog.filter(
    (item) =>
      q !== '' &&
      (item.title.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)),
  );

  if (matches.length > 0) {
    const top = matches.slice(0, 3);
    const lines = top.map((m) => {
      const sizes = Object.entries(m.ageSizes)
        .filter(([, qty]) => qty > 0)
        .map(([sz, qty]) => `${sz} (${qty})`)
        .join(', ');
      return `• <b>${escapeHtml(m.title)}</b> — ${formatUzsTg(m.priceUzs)}${
        sizes ? ` · ${t.inStockSizes}: ${escapeHtml(sizes)}` : ''
      }`;
    });
    await sendTelegramMessage(
      chatId,
      lines.join('\n'),
      buildMiniAppReplyMarkup(top[0]?.id, lang),
    );
    return;
  }

  await sendTelegramMessage(
    chatId,
    t.fallbackInfo,
    buildMiniAppReplyMarkup(null, lang),
  );
}

/** Processes a single Telegram update (runs after we've already replied 200). */
async function handleTelegramUpdate(update: TgUpdate): Promise<void> {
  if (update.callback_query) {
    if (!isTelegramOwner(update.callback_query.from.id)) {
      await handleTelegramCustomerCallback(update.callback_query);
    } else {
      await answerCallbackQuery(update.callback_query.id);
    }
    return;
  }

  const message = update.message;
  if (!message || !message.from) return;
  if (message.chat.type !== 'private') return;

  const userId = message.from.id;
  const chatId = message.chat.id;
  const rawText = (message.text ?? '').trim();

  // Owner preview toggle & secret upload unlock commands (/upload <secret> or /owner <secret>)
  if (rawText === '/customer' && (isConfiguredOwner(userId) || authorizedOwnerSessions.has(userId))) {
    ownerPreviewCustomerMode.add(userId);
    pendingSessions.delete(chatId);
    const lang = resolveCustomerLang(userId, message.from.language_code);
    await sendTelegramMessage(
      chatId,
      '👀 <b>Режим клиента включён.</b> Чтобы вернуться к загрузке товаров на сайт, отправьте /owner',
    );
    await sendCustomerWelcome(chatId, lang);
    return;
  }

  if (rawText === '/owner' && (isConfiguredOwner(userId) || authorizedOwnerSessions.has(userId))) {
    ownerPreviewCustomerMode.delete(userId);
    await sendTelegramMessage(
      chatId,
      `🔐 <b>Режим владельца включён!</b>\nВсе фото и описания будут загружаться на сайт.\n\n${CAPTION_FORMAT_HELP}`,
      { remove_keyboard: true },
    );
    return;
  }

  const secretCmdMatch = rawText.match(/^\/(?:upload|owner|secret)\s+(.+)$/i);
  if (secretCmdMatch) {
    const providedSecret = secretCmdMatch[1].trim();
    if (config.telegramOwnerSecret && safeEqual(providedSecret, config.telegramOwnerSecret)) {
      ownerPreviewCustomerMode.delete(userId);
      authorizedOwnerSessions.set(userId, Date.now() + OWNER_SESSION_TTL_MS);
      await sendTelegramMessage(
        chatId,
        `🔐 <b>Владелец подтверждён!</b>\nОтправьте следующие фото и описание — они сразу попадут на сайт.\n\n${CAPTION_FORMAT_HELP}\n\n<i>Для возврата в режим покупателя отправьте /customer</i>`,
        { remove_keyboard: true },
      );
    } else {
      await sendTelegramMessage(chatId, '⛔️ Неверный код доступа.');
    }
    return;
  }

  // Auto-detect owner (ADMIN_TELEGRAM_ID or unlocked via secret command)
  if (!isTelegramOwner(userId)) {
    await handleTelegramCustomerMessage(message);
    return;
  }

  // --- Text messages & Q&A replies (Owner) -----------------------------------
  if (!message.photo || message.photo.length === 0) {
    const text = message.text ?? '';
    if (text.startsWith('/start') || text.startsWith('/help')) {
      pendingSessions.delete(chatId);
      await sendTelegramMessage(
        chatId,
        `👋 <b>Бот магазина Marvarid Girls (Владелец)</b>\n\n${CAPTION_FORMAT_HELP}\n\n<i>Чтобы посмотреть бота глазами клиента, отправьте /customer</i>`,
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

  // --- Photo(s) (Owner -> Website R2 + Supabase) -----------------------------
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

type OrderStatus = 'pending' | 'processing' | 'paid' | 'shipped' | 'cancelled' | 'refunded';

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
  user_uid?: string | null;
  items?: unknown;
}

const ORDER_COLUMNS =
  'id,total_uzs,status,payment_provider,payment_transaction_id,' +
  'payment_create_time,payment_perform_time,payment_cancel_time,payment_reason';

async function restoreStockForOrderItems(rawItems: unknown): Promise<void> {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return;
  const items = rawItems
    .filter(isRecord)
    .map((item) => ({
      productId: String(item.productId ?? ''),
      size: String(item.size ?? '').toLowerCase(),
      quantity: Math.max(0, Math.floor(Number(item.quantity ?? 0))),
    }))
    .filter((i) => i.productId !== '' && i.size !== '' && i.quantity > 0);

  if (items.length === 0) return;

  const productIds = [...new Set(items.map((i) => i.productId))];
  const { data: prodRows } = await supabase
    .from('products')
    .select('id,age_sizes')
    .in('id', productIds);

  if (!Array.isArray(prodRows)) return;

  for (const row of prodRows as Array<{ id: string; age_sizes: Record<string, number> | null }>) {
    const nextSizes: Record<string, number> = { ...(row.age_sizes ?? {}) };
    for (const item of items) {
      if (item.productId === row.id) {
        nextSizes[item.size] = Math.max(0, Number(nextSizes[item.size] ?? 0) + item.quantity);
      }
    }
    await supabase.from('products').update({ age_sizes: nextSizes }).eq('id', row.id);
  }
}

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
app.set('trust proxy', 1); // Render sits behind a reverse proxy
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' })); // Telegram + Payme (JSON)
app.use(express.urlencoded({ extended: false, limit: '1mb' })); // Click (form-encoded)

// Baseline HTTP security headers
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});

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
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, x-admin-key, X-Telegram-Init-Data',
  );
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// Simple bounded in-memory IP rate limiter
function createRateLimiter(windowMs: number, maxHits: number): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const entry = hits.get(ip);
    if (!entry || now > entry.resetAt) {
      if (hits.size > 5000) hits.clear();
      hits.set(ip, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    entry.count += 1;
    if (entry.count > maxHits) {
      res.status(429).json({ ok: false, error: 'Too many requests. Please try again later.' });
      return;
    }
    next();
  };
}

const orderCreateLimiter = createRateLimiter(10 * 60 * 1000, 10);
const orderLookupLimiter = createRateLimiter(5 * 60 * 1000, 60);
const aiAskLimiter = createRateLimiter(5 * 60 * 1000, 30);
const failedAdminAuthMap = new Map<string, { fails: number; resetAt: number }>();

// =============================================================================
// AUTHENTICATION HELPERS (Firebase Google ID Tokens & Telegram Mini App InitData)
// =============================================================================

interface VerifiedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  provider: 'google' | 'telegram';
}

let googleCertsCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (googleCertsCache && now < googleCertsCache.expiresAt) {
    return googleCertsCache.certs;
  }
  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(10_000) },
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certs: HTTP ${res.status}`);
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') ?? '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600_000;
  googleCertsCache = { certs, expiresAt: now + Math.max(60_000, ttlMs) };
  return certs;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedUser | null> {
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== config.firebaseProjectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${config.firebaseProjectId}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string') return null;

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec - 30) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const ok = verifier.verify(cert, sigB64, 'base64url');
    if (!ok) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : null,
      emailVerified: Boolean(payload.email_verified),
      provider: 'google',
    };
  } catch {
    return null;
  }
}

function verifyTelegramWebAppInitData(initData: string): VerifiedUser | null {
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    const authDate = Number(params.get('auth_date') ?? 0);
    if (!hash || !Number.isFinite(authDate) || authDate <= 0) return null;

    const ageSec = Math.floor(Date.now() / 1000) - authDate;
    if (ageSec > 86_400 || ageSec < -300) return null;

    const pairs: string[] = [];
    for (const [k, v] of params.entries()) {
      if (k !== 'hash') pairs.push(`${k}=${v}`);
    }
    pairs.sort();
    const dataCheckString = pairs.join('\n');

    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(config.telegramBotToken)
      .digest();
    const computedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    if (!safeEqual(computedHash, hash.toLowerCase())) return null;

    const rawUser = params.get('user');
    if (!rawUser) return null;
    const tgUser = JSON.parse(rawUser) as { id?: number | string };
    if (!tgUser.id) return null;

    return {
      uid: `tg:${tgUser.id}`,
      email: null,
      emailVerified: false,
      provider: 'telegram',
    };
  } catch {
    return null;
  }
}

async function extractVerifiedUser(req: Request): Promise<VerifiedUser | null> {
  const authHeader = req.header('authorization') ?? '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const fbUser = await verifyFirebaseIdToken(token);
      if (fbUser) return fbUser;
    }
  }
  const tgInitData = req.header('x-telegram-init-data') ?? '';
  if (tgInitData.trim() !== '') {
    const tgUser = verifyTelegramWebAppInitData(tgInitData.trim());
    if (tgUser) return tgUser;
  }
  return null;
}

/** Admin auth guard: allows verified admin Google token (email in ADMIN_EMAILS) or ADMIN_API_KEY, with brute-force lockout. */
const requireAdmin: RequestHandler = (req, res, next) => {
  void (async () => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const lockout = failedAdminAuthMap.get(ip);
    if (lockout && now <= lockout.resetAt && lockout.fails >= 10) {
      res.status(429).json({ ok: false, error: 'Too many invalid attempts. Try again in 15 minutes.' });
      return;
    }

    // 1. Check static ADMIN_API_KEY via x-admin-key or Bearer
    const headerKey = (req.header('x-admin-key') ?? '').trim();
    const bearer = req.header('authorization') ?? '';
    const bearerToken = bearer.startsWith('Bearer ') ? bearer.slice(7).trim() : '';

    if (config.adminApiKey) {
      const keyCandidate = headerKey || bearerToken;
      if (keyCandidate && safeEqual(keyCandidate, config.adminApiKey)) {
        failedAdminAuthMap.delete(ip);
        next();
        return;
      }
    }

    // 2. Check verified Firebase ID token for authorized admin email
    if (bearerToken) {
      const verifiedUser = await verifyFirebaseIdToken(bearerToken);
      if (
        verifiedUser &&
        verifiedUser.email &&
        verifiedUser.emailVerified &&
        config.adminEmails.includes(verifiedUser.email.toLowerCase())
      ) {
        failedAdminAuthMap.delete(ip);
        next();
        return;
      }
    }

    // 3. Backwards compatibility only if neither ADMIN_API_KEY nor auth header is configured? Never bypass once adminEmails exists — require admin auth!
    if (failedAdminAuthMap.size > 5000) failedAdminAuthMap.clear();
    if (!lockout || now > lockout.resetAt) {
      failedAdminAuthMap.set(ip, { fails: 1, resetAt: now + 15 * 60 * 1000 });
    } else {
      lockout.fails += 1;
    }
    res.status(401).json({ ok: false, error: 'Unauthorized: admin authentication required' });
  })().catch(next);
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

/** Public catalog: returns all published products from Supabase (cached + SWR headers). */
app.get(
  '/api/products',
  asyncHandler(async (_req, res) => {
    const products = await getPublishedCatalogSnapshot();
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    res.status(200).json({ ok: true, products });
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

/** Authenticated checkout: creates a pending order in Supabase tied to the verified user and deducts stock. */
app.post(
  '/api/orders',
  orderCreateLimiter,
  asyncHandler(async (req, res) => {
    const verifiedUser = await extractVerifiedUser(req);
    if (!verifiedUser) {
      res.status(401).json({ ok: false, error: 'Please sign in with Google or Telegram to place an order.' });
      return;
    }

    const body = isRecord(req.body) ? req.body : {};
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 120) : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 30) : '';
    const deliveryMethod = body.deliveryMethod === 'pickup' ? 'pickup' : 'courier';
    const address = typeof body.address === 'string' ? body.address.trim().slice(0, 300) : '';
    const paymentProvider = typeof body.paymentProvider === 'string' ? body.paymentProvider : 'Click';
    const promoCode = typeof body.promoCode === 'string' ? body.promoCode.trim().toUpperCase().slice(0, 40) : undefined;
    const rawItems = Array.isArray(body.items) ? body.items : [];

    const phoneDigits = phone.replace(/\D/g, '');
    if (customerName.length < 2) {
      res.status(400).json({ ok: false, error: 'Please enter a valid customer name' });
      return;
    }
    if (phoneDigits.length < 9 || phoneDigits.length > 15) {
      res.status(400).json({ ok: false, error: 'Please enter a valid phone number' });
      return;
    }
    if (deliveryMethod === 'courier' && address.length < 5) {
      res.status(400).json({ ok: false, error: 'Please enter a delivery address' });
      return;
    }

    if (rawItems.length === 0 || rawItems.length > 30) {
      res.status(400).json({ ok: false, error: 'Cart is empty or exceeds item limit' });
      return;
    }

    const requestedItems = rawItems
      .filter(isRecord)
      .map((item) => ({
        productId: String(item.productId ?? ''),
        size: String(item.size ?? '').toLowerCase(),
        quantity: Math.floor(Number(item.quantity ?? 0)),
      }))
      .filter(
        (item) =>
          item.productId !== '' &&
          item.size !== '' &&
          Number.isFinite(item.quantity) &&
          item.quantity >= 1 &&
          item.quantity <= 50,
      );

    if (requestedItems.length === 0) {
      res.status(400).json({ ok: false, error: 'Invalid cart items' });
      return;
    }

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

    const legacyPayload = {
      total_uzs: totalUzs,
      status: 'pending',
      payment_provider: paymentProvider.toLowerCase(),
      customer_name: customerName,
      phone,
      delivery_method: deliveryMethod,
      address,
      promo_code: promoCode ?? null,
      discount_uzs: discountUzs,
      items: verifiedItems,
    };

    const fullPayload = {
      ...legacyPayload,
      user_uid: verifiedUser.uid,
      user_email: verifiedUser.email,
    };

    let insertedOrder: Record<string, unknown> | null = null;
    const { data: orderData, error: orderErr } = await supabase
      .from('orders')
      .insert(fullPayload)
      .select('*')
      .single();

    if (orderErr) {
      // Fallback 1: without user_uid / user_email if not migrated yet
      const { data: legacyData, error: legacyErr } = await supabase
        .from('orders')
        .insert(legacyPayload)
        .select('*')
        .single();

      if (!legacyErr && legacyData) {
        insertedOrder = legacyData as Record<string, unknown>;
      } else {
        // Fallback 2: minimal initial SQL schema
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
          throw new Error(
            `Supabase order insert failed: ${fallbackErr?.message ?? orderErr.message}`,
          );
        }
        insertedOrder = fallbackOrder as Record<string, unknown>;
      }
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
    cachedCatalogSnapshot = null;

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
        customer_name: insertedOrder.customer_name ?? customerName,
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

/** Authenticated customer: list orders belonging to the signed-in Google/Telegram user. */
app.get(
  '/api/my/orders',
  orderLookupLimiter,
  asyncHandler(async (req, res) => {
    const verifiedUser = await extractVerifiedUser(req);
    if (!verifiedUser) {
      res.status(401).json({ ok: false, error: 'Sign in required' });
      return;
    }

    const { data, error } = await supabase
      .from('orders')
      .select('*')
      .eq('user_uid', verifiedUser.uid)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      if (error.message.includes('user_uid')) {
        res.status(200).json({ ok: true, orders: [] });
        return;
      }
      throw new Error(`Supabase user orders query failed: ${error.message}`);
    }
    res.status(200).json({ ok: true, orders: data ?? [] });
  }),
);

/** Authenticated customer: cancel an unpaid order and restore product stock. */
app.post(
  '/api/my/orders/:id/cancel',
  orderLookupLimiter,
  asyncHandler(async (req, res) => {
    const verifiedUser = await extractVerifiedUser(req);
    if (!verifiedUser) {
      res.status(401).json({ ok: false, error: 'Sign in required' });
      return;
    }

    const orderId = String(req.params.id ?? '').trim();
    const { data: existing, error: lookupErr } = await supabase
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle();

    if (lookupErr) {
      if (lookupErr.code === '22P02') {
        res.status(404).json({ ok: false, error: 'Order not found' });
        return;
      }
      throw new Error(`Supabase order lookup failed: ${lookupErr.message}`);
    }

    if (!existing) {
      res.status(404).json({ ok: false, error: 'Order not found' });
      return;
    }

    const row = existing as OrderRow;
    if (row.user_uid && row.user_uid !== verifiedUser.uid) {
      res.status(403).json({ ok: false, error: 'You cannot cancel another customer order' });
      return;
    }
    if (row.status !== 'pending' && row.status !== 'processing') {
      res.status(409).json({ ok: false, error: 'Only unpaid orders can be cancelled' });
      return;
    }

    const { data: updated, error: updateErr } = await supabase
      .from('orders')
      .update({
        status: 'cancelled',
        payment_cancel_time: Date.now(),
      })
      .eq('id', orderId)
      .in('status', ['pending', 'processing'])
      .select('*')
      .maybeSingle();

    if (updateErr || !updated) {
      res.status(409).json({ ok: false, error: 'Order could not be cancelled (status changed)' });
      return;
    }

    await restoreStockForOrderItems(row.items);
    cachedCatalogSnapshot = null;

    res.status(200).json({ ok: true, order: updated });
  }),
);

/** Storefront & Telegram Mini App AI Product Advisor & Troubleshooting endpoint. */
app.post(
  '/api/ai/ask',
  aiAskLimiter,
  asyncHandler(async (req, res) => {
    const body = isRecord(req.body) ? req.body : {};
    const question =
      typeof body.question === 'string' ? body.question.trim().slice(0, 1000) : '';
    const lang = body.lang === 'uz' || body.lang === 'en' ? body.lang : 'ru';
    const focusedProduct = isRecord(body.product) ? body.product : null;
    const history = Array.isArray(body.history)
      ? body.history
          .filter(isRecord)
          .map((h) => ({
            role: String(h.role ?? 'user'),
            text: String(h.text ?? ''),
          }))
      : [];

    if (!question) {
      res.status(400).json({ ok: false, error: 'Question is required' });
      return;
    }

    const snapshot = await getPublishedCatalogSnapshot();
    const liveCatalog = snapshot.map((p) => ({
      id: p.id,
      title: p.title,
      category: p.category,
      priceUzs: Number(p.price_uzs),
      ageSizes: p.age_sizes ?? {},
    }));

    const fallbackCatalog = Array.isArray(body.catalog)
      ? body.catalog.filter(isRecord).map((c) => ({
          id: String(c.id ?? ''),
          title: String(c.title ?? ''),
          category: String(c.category ?? ''),
          priceUzs: Number(c.priceUzs ?? 0),
          ageSizes: isRecord(c.ageSizes)
            ? (c.ageSizes as Record<string, number>)
            : {},
        }))
      : [];

    const effectiveCatalog = liveCatalog.length > 0 ? liveCatalog : fallbackCatalog;

    // 0-token deterministic match before invoking Gemini
    const deterministic = matchDeterministicFaq({
      question,
      lang,
      catalog: effectiveCatalog,
      focusedProduct,
    });
    if (deterministic) {
      res.status(200).json({ ok: true, answer: deterministic.answer });
      return;
    }

    if (!aiClient) {
      res.status(503).json({
        ok: false,
        error: 'GEMINI_API_KEY is not configured on the backend server.',
      });
      return;
    }

    const result = await askGeminiAssistant({
      question,
      lang,
      catalog: effectiveCatalog,
      focusedProduct,
      history,
      expectJsonMatch: false,
    });

    res.status(200).json({
      ok: true,
      answer: result.answer || 'Please browse our catalog or message us on Telegram.',
    });
  }),
);

/** Public order payment status check (returns non-sensitive status fields only). */
app.get(
  '/api/orders/:id',
  orderLookupLimiter,
  asyncHandler(async (req, res) => {
    const orderId = String(req.params.id ?? '');
    const order = await findOrderById(orderId);
    if (!order) {
      res.status(404).json({ ok: false, error: 'Order not found' });
      return;
    }
    res.status(200).json({
      ok: true,
      order: {
        id: order.id,
        status: order.status,
        payment_provider: order.payment_provider,
        total_uzs: order.total_uzs,
      },
    });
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

    cachedCatalogSnapshot = null;
    res.status(200).json({ ok: true, product: data });
  }),
);

/** Admin: record an offline boutique sale (deducts stock, optionally archives empty stock, and logs a paid order so revenue counts). */
app.post(
  '/api/admin/products/:id/sell-offline',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const productId = String(req.params.id ?? '').trim();
    const body = isRecord(req.body) ? req.body : {};
    const validSizes = ['8-9y', '10-11y', '12-13y', '14-16y'] as const;
    const sizeRaw = typeof body.size === 'string' ? body.size : '';

    if (!validSizes.includes(sizeRaw as (typeof validSizes)[number])) {
      res.status(400).json({ ok: false, error: 'Valid size (8-9y..14-16y) is required' });
      return;
    }

    const quantity = Math.floor(Number(body.quantity ?? 1));
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 100) {
      res.status(400).json({ ok: false, error: 'Quantity must be between 1 and 100' });
      return;
    }

    const paymentMethodRaw = typeof body.paymentMethod === 'string' ? body.paymentMethod : 'Cash';
    const paymentProvider =
      paymentMethodRaw === 'Card'
        ? 'offline_card'
        : paymentMethodRaw === 'Transfer'
        ? 'offline_transfer'
        : 'offline_cash';

    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 120) : '';
    const archiveIfEmpty = body.archiveIfEmpty !== false;

    const { data: existing, error: fetchErr } = await supabase
      .from('products')
      .select('id,title,price_uzs,age_sizes,category,images,status,created_at')
      .eq('id', productId)
      .maybeSingle();

    if (fetchErr) {
      throw new Error(`Supabase product lookup failed: ${fetchErr.message}`);
    }
    if (!existing) {
      res.status(404).json({ ok: false, error: 'Product not found' });
      return;
    }

    const currentSizes: Record<string, number> = {
      '8-9y': Math.max(0, Number((existing.age_sizes as Record<string, unknown> | null)?.['8-9y'] ?? 0) || 0),
      '10-11y': Math.max(0, Number((existing.age_sizes as Record<string, unknown> | null)?.['10-11y'] ?? 0) || 0),
      '12-13y': Math.max(0, Number((existing.age_sizes as Record<string, unknown> | null)?.['12-13y'] ?? 0) || 0),
      '14-16y': Math.max(0, Number((existing.age_sizes as Record<string, unknown> | null)?.['14-16y'] ?? 0) || 0),
    };

    const availableQty = currentSizes[sizeRaw] ?? 0;
    if (availableQty < quantity) {
      res.status(400).json({
        ok: false,
        error: `Not enough stock for size ${sizeRaw} (available: ${availableQty})`,
      });
      return;
    }

    const basePrice = Math.max(0, Number(existing.price_uzs ?? 0) || 0);
    const requestedPrice = Number(body.unitPriceUzs);
    const unitPriceUzs =
      Number.isFinite(requestedPrice) && requestedPrice >= 0
        ? Math.round(requestedPrice)
        : basePrice;
    const totalUzs = unitPriceUzs * quantity;
    const discountUzs = Math.max(0, (basePrice - unitPriceUzs) * quantity);

    const updatedSizes: Record<string, number> = {
      ...currentSizes,
      [sizeRaw]: Math.max(0, availableQty - quantity),
    };
    const remainingTotal = Object.values(updatedSizes).reduce((sum, n) => sum + n, 0);

    const productPatch: Record<string, unknown> = {
      age_sizes: updatedSizes,
    };
    if (archiveIfEmpty && remainingTotal === 0 && existing.status !== 'archived') {
      productPatch.status = 'archived';
    }

    const { data: updatedProduct, error: updateErr } = await supabase
      .from('products')
      .update(productPatch)
      .eq('id', productId)
      .select('id,title,price_uzs,age_sizes,category,images,status,created_at')
      .single();

    if (updateErr || !updatedProduct) {
      throw new Error(`Supabase product stock update failed: ${updateErr?.message ?? 'Unknown error'}`);
    }

    const customerName = note ? `Оффлайн-продажа (${note})` : 'Оффлайн-продажа (Магазин)';
    const orderItems = [
      {
        productId: String(existing.id),
        title: String(existing.title ?? 'Item'),
        size: sizeRaw,
        quantity,
        priceUzs: unitPriceUzs,
      },
    ];

    const fullOrderPayload = {
      total_uzs: totalUzs,
      status: 'paid',
      payment_provider: paymentProvider,
      customer_name: customerName,
      phone: 'В магазине',
      delivery_method: 'pickup',
      address: 'Магазин Marvarid Girls (Шайхантахурский р-н)',
      promo_code: null,
      discount_uzs: discountUzs,
      items: orderItems,
      paid_at: new Date().toISOString(),
    };

    let insertedOrder: Record<string, unknown> | null = null;
    const { data: orderData, error: orderErr } = await supabase
      .from('orders')
      .insert(fullOrderPayload)
      .select('*')
      .single();

    if (orderErr || !orderData) {
      const { data: fallbackOrder, error: fallbackErr } = await supabase
        .from('orders')
        .insert({
          total_uzs: totalUzs,
          status: 'paid',
          payment_provider: paymentProvider,
        })
        .select('*')
        .single();

      if (fallbackErr || !fallbackOrder) {
        throw new Error(`Supabase offline order insert failed: ${fallbackErr?.message ?? orderErr?.message}`);
      }
      insertedOrder = fallbackOrder as Record<string, unknown>;
    } else {
      insertedOrder = orderData as Record<string, unknown>;
    }

    cachedCatalogSnapshot = null;
    res.status(200).json({ ok: true, product: updatedProduct, order: insertedOrder });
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
    cachedCatalogSnapshot = null;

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
    cachedCatalogSnapshot = null;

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

/** Admin: update order status (restores stock when transitioning to cancelled). */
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

    const { data: existing } = await supabase
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .maybeSingle();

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

    const prev = existing as OrderRow | null;
    if (
      status === 'cancelled' &&
      prev &&
      prev.status !== 'cancelled' &&
      prev.status !== 'refunded'
    ) {
      await restoreStockForOrderItems(prev.items);
      cachedCatalogSnapshot = null;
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

async function syncTelegramBotSetup(): Promise<void> {
  try {
    await tgCall('setMyCommands', {
      commands: [
        { command: 'start', description: 'Welcome menu & Mini App' },
        { command: 'catalog', description: 'Browse catalog in chat' },
        { command: 'ai', description: 'Ask AI shopping assistant' },
        { command: 'location', description: 'Store address & delivery' },
        { command: 'lang', description: 'Change language (RU / UZ / EN)' },
      ],
    });
    if (config.miniAppUrl && config.miniAppUrl.startsWith('https://')) {
      await tgCall('setChatMenuButton', {
        menu_button: {
          type: 'web_app',
          text: 'Shop',
          web_app: { url: config.miniAppUrl },
        },
      });
    }
  } catch (err) {
    console.warn('[telegram] bot menu/commands sync warning:', err);
  }
}

const server: Server = app.listen(config.port, () => {
  console.log(`[server] Marvarid Girls backend listening on :${config.port}`);
  void syncTelegramBotSetup();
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

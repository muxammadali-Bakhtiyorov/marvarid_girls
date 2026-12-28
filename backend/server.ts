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
 *                              check (status in ('pending','processing','paid','shipped','cancelled','refunded')),
 *      payment_provider        text,
 *      customer_name           text,
 *      phone                   text,
 *      delivery_method         text,
 *      address                 text,
 *      promo_code              text,
 *      discount_uzs            bigint      not null default 0,
 *      items                   jsonb       not null default '[]'::jsonb,
 *      user_uid                text,
 *      user_email              text,
 *      receipt_file_id         text,       -- Telegram file_id ONLY (never downloaded/saved to disk or R2)
 *      receipt_file_type       text,       -- 'photo' | 'document'
 *      receipt_caption         text,
 *      customer_tg_chat_id     bigint,
 *      customer_tg_user_id     bigint,
 *      customer_tg_lang        text,
 *      admin_verifications     jsonb       not null default '{}'::jsonb,
 *      rejection_reason        text,
 *      payment_transaction_id  text,
 *      payment_create_time     bigint,   -- ms epoch
 *      payment_perform_time    bigint,
 *      payment_cancel_time     bigint,
 *      payment_reason          integer,
 *      paid_at                 timestamptz,
 *      created_at              timestamptz not null default now()
 *    );
 *
 *    -- Optional (recommended) for Telegram /broadcast subscriber tracking:
 *    create table if not exists telegram_users (
 *      chat_id     bigint primary key,
 *      username    text,
 *      first_name  text,
 *      lang        text not null default 'uz',
 *      blocked     boolean not null default false,
 *      last_seen_at timestamptz not null default now(),
 *      created_at  timestamptz not null default now()
 *    );
 *
 *  Telegram webhook registration (once):
 *    curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
 *      -d "url=https://YOUR_DOMAIN/api/telegram-webhook" \
 *      -d "secret_token=$TELEGRAM_WEBHOOK_SECRET" \
 *      -d 'allowed_updates=["message","callback_query"]'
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
  allowedOrigin: string | undefined;
  adminApiKey: string | undefined;
  geminiApiKey: string | undefined;
  miniAppUrl: string | undefined;
  telegramBotUsername: string | undefined;
  unifiedQrCardNumber: string;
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
const configuredAdminTelegramIds = [
  ...new Set(
    rawAdminTelegramId
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  ),
];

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
  allowedOrigin: optionalEnv('ALLOWED_ORIGIN'),
  adminApiKey: optionalEnv('ADMIN_API_KEY'),
  geminiApiKey: optionalEnv('GEMINI_API_KEY'),
  miniAppUrl: optionalEnv('MINI_APP_URL')?.replace(/\/+$/, ''),
  telegramBotUsername:
    optionalEnv('TELEGRAM_BOT_USERNAME')?.replace(/^@/, '') ?? 'marvarid_gurlsbot',
  unifiedQrCardNumber:
    optionalEnv('UNIFIED_QR_CARD_NUMBER') ?? '8888 0124 6579 5503',
  firebaseProjectId:
    optionalEnv('FIREBASE_PROJECT_ID') ?? 'seraphic-return-sq7xb',
  adminEmails: configuredAdminEmails,
};

let resolvedBotUsername: string | undefined = config.telegramBotUsername;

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
    '[security] ALLOWED_ORIGIN is not set; browser CORS requests will only be accepted from MINI_APP_URL (and localhost in non-production).',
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
interface TgDocument {
  file_id: string;
  file_unique_id: string;
  file_name?: string;
  mime_type?: string;
  file_size?: number;
}
interface TgUser {
  id: number;
  is_bot: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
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
  document?: TgDocument;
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

/** Sends an HTML message and returns the created TgMessage (or null on failure). Never throws. */
async function sendTelegramMessageWithResult(
  chatId: number | string,
  html: string,
  replyMarkup?: Record<string, unknown>,
): Promise<{ ok: boolean; messageId: number | null; error?: string }> {
  try {
    const sent = await tgCall<TgMessage>('sendMessage', {
      chat_id: chatId,
      text: html,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
    return { ok: true, messageId: sent.message_id };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[telegram] sendMessage to ${String(chatId)} failed:`, msg);
    return { ok: false, messageId: null, error: msg };
  }
}

/** Sends an HTML message with optional Telegram reply keyboard. Never throws. */
async function sendTelegramMessage(
  chatId: number | string,
  html: string,
  replyMarkup?: Record<string, unknown>,
): Promise<void> {
  await sendTelegramMessageWithResult(chatId, html, replyMarkup);
}

/**
 * Forwards/sends a customer receipt strictly using Telegram `file_id`
 * (NEVER downloads to server disk, S3/R2, or database binary).
 */
async function sendReceiptMediaByFileId(
  chatId: number | string,
  fileId: string,
  fileType: 'photo' | 'document',
  captionHtml: string,
  replyMarkup?: Record<string, unknown>,
): Promise<{ ok: boolean; messageId: number | null; error?: string }> {
  try {
    const safeCaption =
      captionHtml.length > 1000 ? `${captionHtml.slice(0, 990)}…` : captionHtml;
    const method = fileType === 'document' ? 'sendDocument' : 'sendPhoto';
    const mediaKey = fileType === 'document' ? 'document' : 'photo';
    const sent = await tgCall<TgMessage>(method, {
      chat_id: chatId,
      [mediaKey]: fileId,
      caption: safeCaption,
      parse_mode: 'HTML',
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
    return { ok: true, messageId: sent.message_id };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[telegram] ${fileType} forward by file_id to ${String(chatId)} failed:`, msg);
    return { ok: false, messageId: null, error: msg };
  }
}

/** Updates an existing admin receipt media caption + inline keyboard cleanly. */
async function editTelegramMediaCaptionAndMarkup(
  chatId: number | string,
  messageId: number,
  captionHtml: string,
  replyMarkup?: Record<string, unknown>,
): Promise<void> {
  try {
    const safeCaption =
      captionHtml.length > 1000 ? `${captionHtml.slice(0, 990)}…` : captionHtml;
    await tgCall('editMessageCaption', {
      chat_id: chatId,
      message_id: messageId,
      caption: safeCaption,
      parse_mode: 'HTML',
      reply_markup: replyMarkup ?? { inline_keyboard: [] },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes('message is not modified')) {
      console.warn(`[telegram] editMessageCaption failed for ${String(chatId)}:${messageId}:`, msg);
    }
  }
}

/** Removes inline buttons from an existing message safely. */
async function clearTelegramInlineKeyboard(
  chatId: number | string,
  messageId: number,
): Promise<void> {
  try {
    await tgCall('editMessageReplyMarkup', {
      chat_id: chatId,
      message_id: messageId,
      reply_markup: { inline_keyboard: [] },
    });
  } catch {
    // ignore if already cleared or deleted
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
  showAlert = false,
): Promise<void> {
  try {
    await tgCall('answerCallbackQuery', {
      callback_query_id: callbackQueryId,
      ...(text ? { text: text.slice(0, 195), show_alert: showAlert } : {}),
    });
  } catch (err) {
    console.warn('[telegram] answerCallbackQuery failed:', err);
  }
}

const MAX_TELEGRAM_DOWNLOAD_BYTES = 20 * 1024 * 1024;
const SAFE_TG_FILE_PATH_RE = /^[a-zA-Z0-9._\-\/]+$/;

/** Downloads a Telegram file (photo) into memory via getFile with path & size guards. */
async function downloadTelegramFile(fileId: string): Promise<Buffer> {
  const file = await tgCall<TgFile>('getFile', { file_id: fileId });
  const rawPath = (file.file_path ?? '').trim();
  if (
    !rawPath ||
    rawPath.startsWith('/') ||
    rawPath.includes('..') ||
    !SAFE_TG_FILE_PATH_RE.test(rawPath)
  ) {
    throw new Error('Telegram getFile returned an invalid file_path');
  }
  const res = await fetch(`${TG_FILE_API}/${rawPath}`, {
    signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`Telegram file download failed: HTTP ${res.status}`);
  }
  const declaredLen = Number(res.headers.get('content-length') ?? 0);
  if (Number.isFinite(declaredLen) && declaredLen > MAX_TELEGRAM_DOWNLOAD_BYTES) {
    throw new Error('Telegram file exceeds maximum allowed size');
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.byteLength === 0 || buf.byteLength > MAX_TELEGRAM_DOWNLOAD_BYTES) {
    throw new Error('Telegram file size out of allowed bounds');
  }
  return buf;
}

// =============================================================================
// 5. SMART CAPTION PARSER + INTERACTIVE TELEGRAM Q&A
//    Supports both:
//      - Strict: "Title | PriceUZS | 8-9y:qty, 10-11y:qty | Category"
//      - Natural: "Розовое худи 185к все по 5" or photo with Q&A prompts
// =============================================================================

const CAPTION_FORMAT_HELP =
  'Отправьте 1 фото, альбом (до 10 фото сразу) или добавляйте фото по одному — можно писать свободно:\n' +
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

  const PRICE_LABEL_SRC =
    "(?:цена|стоимость|прайс|нарх[и]?|nar[hx]i|nar[hx]|baho(?:si)?|price)";
  const CURRENCY_UNIT_SRC = "(?:сум|сўм|sum|so['‘’]?m|uzs)";

  // 1. Extract PRICE FIRST so "180 ming" or "narhi 180000" is consumed cleanly before parsing sizes/title
  const kPriceRe = new RegExp(
    `(?:(?<![\\p{L}\\p{N}_])${PRICE_LABEL_SRC}\\s*[:=\\-–—]?\\s*)?(\\d+(?:[.,]\\d+)?)\\s*(?:к|k|тыс\\.?|ming|минг)(?![\\p{L}\\p{N}_])`,
    'iu',
  );
  const kMatch = working.match(kPriceRe);
  if (kMatch) {
    const num = Number(kMatch[1].replace(',', '.'));
    if (Number.isFinite(num) && num > 0) {
      draft.priceUzs = Math.round(num * 1000);
      working = working.replace(kMatch[0], ' ');
    }
  } else {
    const fullPriceRe = new RegExp(
      `(?:(?<![\\p{L}\\p{N}_])${PRICE_LABEL_SRC}\\s*[:=\\-–—]?\\s*)?(\\d{2,3}(?:[\\s.,]\\d{3})+|\\d{5,8})(?:\\s*${CURRENCY_UNIT_SRC})?(?![\\p{L}\\p{N}_])`,
      'iu',
    );
    const fullMatch = working.match(fullPriceRe);
    if (fullMatch) {
      const digits = Number(fullMatch[1].replace(/[\s.,]/g, ''));
      if (Number.isSafeInteger(digits) && digits >= 5000 && digits <= 50_000_000) {
        draft.priceUzs = digits;
        working = working.replace(fullMatch[0], ' ');
      }
    } else {
      const labeledCompactPriceRe = new RegExp(
        `(?<![\\p{L}\\p{N}_])${PRICE_LABEL_SRC}\\s*[:=\\-–—]?\\s*(\\d{2,3})(?!\\s*(?:-\\s*\\d|y(?![\\p{L}\\p{N}_])|лет(?![\\p{L}\\p{N}_])|yosh(?![\\p{L}\\p{N}_])|dona(?![\\p{L}\\p{N}_])|ta(?![\\p{L}\\p{N}_])|шт|pcs(?![\\p{L}\\p{N}_])))(?:\\s*${CURRENCY_UNIT_SRC})?(?![\\p{L}\\p{N}_])`,
        'iu',
      );
      const compactMatch = working.match(labeledCompactPriceRe);
      if (compactMatch) {
        const val = Number(compactMatch[1]);
        if (val >= 10 && val <= 999) {
          draft.priceUzs = val * 1000;
          working = working.replace(compactMatch[0], ' ');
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

  // 5. Clean remaining text for product title (Unicode boundaries so Cyrillic & apostrophes strip properly)
  if (expectedField !== 'priceUzs' && expectedField !== 'ageSizes') {
    const noiseWordsRe = new RegExp(
      `(?<![\\p{L}\\p{N}_])(?:${PRICE_LABEL_SRC}|${CURRENCY_UNIT_SRC}|размеры|размер|razmer(?:i|lar)?|o['‘’]?lcham(?:i|lar)?|olcham(?:i|lar)?|soni|dona|ta|шт\\.?|штук|pcs|yosh|лет)(?![\\p{L}\\p{N}_])`,
      'giu',
    );
    const cleanedTitle = working
      .replace(noiseWordsRe, ' ')
      .replace(/[|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s,.:;\-–—]+|[\s,.:;\-–—]+$/g, '')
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
  const pipeline = sharp(input, { failOn: 'none', limitInputPixels: 25_000_000 })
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

const pendingOwnerPhotoTarget = new Map<
  number,
  { productId: string; title: string; expiresAt: number }
>();

async function notifyDraftCreated(chatId: number, product: ProductRow): Promise<void> {
  const sizes = Object.entries(product.age_sizes)
    .map(([label, qty]) => `${escapeHtml(label)}: ${qty}`)
    .join(', ');

  const canAddMore = product.images.length < MAX_IMAGES_PER_PRODUCT;
  const replyMarkup = canAddMore
    ? {
        inline_keyboard: [
          [
            {
              text: `➕ Добавить ещё фото (${product.images.length}/${MAX_IMAGES_PER_PRODUCT})`,
              callback_data: `owner_add_photos:${product.id}`,
            },
          ],
        ],
      }
    : { remove_keyboard: true };

  await sendTelegramMessage(
    chatId,
    [
      '✅ <b>Черновик товара создан</b>',
      `🆔 <code>${escapeHtml(product.id)}</code>`,
      `🏷 ${escapeHtml(product.title)}`,
      `💰 ${formatUzsTg(product.price_uzs)}`,
      `📏 ${sizes}`,
      `🗂 ${escapeHtml(product.category)}`,
      `🖼 Фото: ${product.images.length} из ${MAX_IMAGES_PER_PRODUCT} шт.`,
      'Статус: <b>черновик (draft)</b> — опубликуйте в админке сайта.',
    ].join('\n'),
    replyMarkup,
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

async function appendPhotosToExistingProduct(
  chatId: number,
  productId: string,
  fileIds: string[],
): Promise<boolean> {
  const { data: prod, error } = await supabase
    .from('products')
    .select('id,title,images')
    .eq('id', productId)
    .maybeSingle();

  if (error || !prod) {
    pendingOwnerPhotoTarget.delete(chatId);
    return false;
  }

  const existingImages = Array.isArray((prod as { images?: unknown }).images)
    ? ((prod as { images: unknown[] }).images.filter((u): u is string => typeof u === 'string'))
    : [];
  const remainingSlots = Math.max(0, MAX_IMAGES_PER_PRODUCT - existingImages.length);

  if (remainingSlots <= 0) {
    pendingOwnerPhotoTarget.delete(chatId);
    await sendTelegramMessage(
      chatId,
      `ℹ️ У товара <b>«${escapeHtml(String((prod as { title?: string }).title ?? ''))}»</b> уже максимум (${MAX_IMAGES_PER_PRODUCT} фото).`,
    );
    return true;
  }

  await sendTelegramMessage(
    chatId,
    `⏳ Добавляю фото (${Math.min(fileIds.length, remainingSlots)} шт.)…`,
  );

  const limited = fileIds.slice(0, remainingSlots);
  const uploaded = await Promise.all(limited.map((id) => processAndUploadPhoto(id)));
  const nextImages = [...existingImages, ...uploaded.map((u) => u.url)];

  const { error: updateErr } = await supabase
    .from('products')
    .update({ images: nextImages })
    .eq('id', productId);

  if (updateErr) {
    await deleteUploadedImages(uploaded);
    throw new Error(`Supabase photo append failed: ${updateErr.message}`);
  }
  cachedCatalogSnapshot = null;

  const title = String((prod as { title?: string }).title ?? 'Товар');
  if (nextImages.length >= MAX_IMAGES_PER_PRODUCT) {
    pendingOwnerPhotoTarget.delete(chatId);
    await sendTelegramMessage(
      chatId,
      `✅ <b>Фото добавлены!</b> У товара «${escapeHtml(title)}» теперь ${nextImages.length}/${MAX_IMAGES_PER_PRODUCT} фото.`,
    );
  } else {
    await sendTelegramMessage(
      chatId,
      `✅ <b>Добавлено +${uploaded.length} фото!</b> У товара «${escapeHtml(title)}» теперь <b>${nextImages.length}/${MAX_IMAGES_PER_PRODUCT}</b> фото.\n\nМожете отправить ещё фото или нажать «Готово».`,
      {
        inline_keyboard: [
          [{ text: '✅ Готово', callback_data: 'owner_add_photos_done' }],
        ],
      },
    );
  }
  return true;
}

/** Runs photo upload + smart caption parsing -> creates draft or asks missing info. */
async function handleProductSubmission(
  chatId: number,
  fileIds: string[],
  caption: string | undefined,
): Promise<void> {
  try {
    const hasCaption = Boolean(caption && caption.trim() !== '');

    // 1. If owner tapped "➕ Добавить ещё фото" on an already-created product and sends uncaptioned photos
    const photoTarget = pendingOwnerPhotoTarget.get(chatId);
    if (photoTarget && !hasCaption) {
      if (Date.now() <= photoTarget.expiresAt) {
        const handled = await appendPhotosToExistingProduct(
          chatId,
          photoTarget.productId,
          fileIds,
        );
        if (handled) return;
      } else {
        pendingOwnerPhotoTarget.delete(chatId);
      }
    }

    // 2. If a draft Q&A session is already active and owner sends more photos without caption, append them!
    const existingSession = pendingSessions.get(chatId);
    if (existingSession && !hasCaption && Date.now() - existingSession.createdAt <= SESSION_TTL_MS) {
      const remaining = Math.max(0, MAX_IMAGES_PER_PRODUCT - existingSession.uploaded.length);
      if (remaining > 0) {
        await sendTelegramMessage(
          chatId,
          `⏳ Добавляю ещё фото (${Math.min(fileIds.length, remaining)} шт.)…`,
        );
        const added = await Promise.all(
          fileIds.slice(0, remaining).map((id) => processAndUploadPhoto(id)),
        );
        existingSession.uploaded.push(...added);
        existingSession.createdAt = Date.now();
        const { prompt, replyMarkup } = buildPromptForField(existingSession.awaitingField);
        await sendTelegramMessage(
          chatId,
          `📸 <b>Добавлено! Всего фото: ${existingSession.uploaded.length}/${MAX_IMAGES_PER_PRODUCT} шт.</b>\nМожете отправить ещё фото или ответить на вопрос:\n\n${prompt}`,
          replyMarkup,
        );
        return;
      }
      await sendTelegramMessage(
        chatId,
        `ℹ️ Достигнут максимум (${MAX_IMAGES_PER_PRODUCT} фото для одного товара). Ответьте на вопрос ниже или отправьте /cancel.`,
      );
      return;
    }

    // Cancel any stale unfinished session from this chat when starting a brand-new product
    if (existingSession) {
      pendingSessions.delete(chatId);
      void deleteUploadedImages(existingSession.uploaded);
    }
    pendingOwnerPhotoTarget.delete(chatId);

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
      : `📸 <b>Фото сохранено (${uploaded.length} шт.)</b>\n<i>Можете сразу дослать ещё фото (до ${MAX_IMAGES_PER_PRODUCT} шт.) или ответить:</i>\n\n`;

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
Pay: Unified QR Code (any banking/payment app in Uzbekistan, card ${config.unifiedQrCardNumber}; send receipt photo/PDF here in Telegram bot). Pickup: Shaykhantahur near Oncology Hospital. Delivery: Yandex Tashkent.
Contacts: ${STORE_PHONES_DISPLAY} | TG: ${STORE_TELEGRAM_CHANNEL} | IG: @marvarid_girls
Exchange: 14-day size exchange.`;

interface CompactCatalogItem {
  id: string;
  title: string;
  category: string;
  priceUzs: number;
  ageSizes: Record<string, number>;
}

type FaqLang = 'ru' | 'uz' | 'en';
type AgeSizeBucket = '8-9y' | '10-11y' | '12-13y' | '14-16y';
type RuleCategoryKey = 'Dresses' | 'Hoodies' | 'Denim' | 'Sets' | 'Jackets' | 'Skirts';
type ColorBucket = 'pink' | 'lilac' | 'blue' | 'yellow' | 'mint' | 'white' | 'black' | 'beige';
type SynonymGroup = readonly RegExp[];

interface RuleIntentDefinition {
  id: string;
  requiredSynonymGroups: readonly SynonymGroup[];
  optionalSynonymGroups?: readonly SynonymGroup[];
  excludedPatterns?: readonly RegExp[];
  maxWords?: number;
  requiresFocusedProduct?: boolean;
  baseConfidence: number;
  buildAnswer: (
    lang: FaqLang,
    focusedProduct?: Record<string, unknown> | null,
  ) => { answer: string; matchedProductId: string | null } | null;
}

interface ExtractedQueryConstraints {
  category: RuleCategoryKey | null;
  sizeKey: AgeSizeBucket | null;
  color: ColorBucket | null;
  maxPriceUzs: number | null;
  minPriceUzs: number | null;
  excludedCategories: RuleCategoryKey[];
  excludedColors: ColorBucket[];
  excludedTerms: string[];
  asksStockOrCatalog: boolean;
  isOpenEndedAdvice: boolean;
}

interface RuleEvaluationResult {
  ruleId: string;
  answer: string;
  matchedProductId: string | null;
  confidence: number;
}

const RULE_CONFIDENCE_THRESHOLD = 0.72;
const RULE_AMBIGUITY_MARGIN = 0.14;

const FAQ_CATEGORY_SYNONYM_GROUPS: Record<RuleCategoryKey, readonly RegExp[]> = {
  Dresses: [/плать/i, /сарафан/i, /koylak/i, /ko'ylak/i, /ko‘ylak/i, /\bdress(?:es)?\b/i, /\bsundress\b/i],
  Hoodies: [/худи/i, /толстовк/i, /свитшот/i, /кофт/i, /\bxudi\b/i, /\bhoodie/i, /\bsweatshirt/i],
  Denim: [/джинс/i, /брюк/i, /карго/i, /\bjinsi\b/i, /\bshim\b/i, /\bdenim\b/i, /\bjeans\b/i, /\bcargo\b/i],
  Sets: [/комплект/i, /костюм/i, /набор/i, /двойк/i, /komplekt/i, /kostyum/i, /\bsets?\b/i, /\boutfit/i],
  Jackets: [/куртк/i, /бомбер/i, /ветровк/i, /жилет/i, /kurtka/i, /bomber/i, /\bjacket/i, /\bvarsity\b/i],
  Skirts: [/юбк/i, /yubka/i, /\bskirt/i],
};

const FAQ_COLOR_SYNONYM_GROUPS: Record<ColorBucket, readonly RegExp[]> = {
  pink: [/розов/i, /пудр/i, /малин/i, /клубнич/i, /pushti/i, /\bpink\b/i, /\bberry\b/i, /\brose\b/i],
  lilac: [/сирен/i, /лавандов/i, /фиолет/i, /лилов/i, /binafsha/i, /siyohrang/i, /\blilac\b/i, /\blavender\b/i, /\bpurple\b/i],
  blue: [/син(?:ий|яя|ее|ие)?/i, /голуб/i, /индиго/i, /ko'k/i, /ko‘k/i, /\bkok\b/i, /havorang/i, /\bblue\b/i, /\bindigo\b/i],
  yellow: [/желт/i, /жёлт/i, /лимон/i, /солнеч/i, /sariq/i, /\byellow\b/i, /\bsunshine\b/i],
  mint: [/зелен/i, /зелён/i, /мят/i, /yashil/i, /yalpiz/i, /\bmint\b/i, /\bgreen\b/i],
  white: [/бел(?:ый|ая|ое|ые)?/i, /кремов/i, /молоч/i, /\boq\b/i, /qaymoq/i, /\bwhite\b/i, /\bcream\b/i, /\bivory\b/i],
  black: [/черн/i, /чёрн/i, /\bqora\b/i, /\bblack\b/i],
  beige: [/беж/i, /песоч/i, /кофе/i, /och\s+jigarrang/i, /\bbeige\b/i, /\bsand\b/i],
};

function matchesFaqSynonymGroup(text: string, group: SynonymGroup): boolean {
  return group.some((pattern) => pattern.test(text));
}

function mapAgeOrHeightToSizeBucket(age?: number | null, heightCm?: number | null): AgeSizeBucket | null {
  if (typeof age === 'number' && Number.isFinite(age)) {
    if (age >= 7 && age <= 9) return '8-9y';
    if (age >= 10 && age <= 11) return '10-11y';
    if (age >= 12 && age <= 13) return '12-13y';
    if (age >= 14 && age <= 17) return '14-16y';
  }
  if (typeof heightCm === 'number' && Number.isFinite(heightCm)) {
    if (heightCm >= 122 && heightCm <= 137) return '8-9y';
    if (heightCm >= 138 && heightCm <= 149) return '10-11y';
    if (heightCm >= 150 && heightCm <= 161) return '12-13y';
    if (heightCm >= 162 && heightCm <= 176) return '14-16y';
  }
  return null;
}

function parseFaqPriceAmount(rawDigits: string, unitRaw?: string): number {
  const num = Number(rawDigits.replace(/[\s.,_]/g, ''));
  if (!Number.isFinite(num) || num <= 0) return 0;
  const unit = (unitRaw ?? '').toLowerCase();
  if (/^(?:k|к|тыс|ming|thousand)$/.test(unit) || (num < 1000 && unit !== '')) {
    return Math.round(num * 1000);
  }
  return num < 1000 ? Math.round(num * 1000) : Math.round(num);
}

function extractFaqQueryConstraints(q: string): ExtractedQueryConstraints {
  const excludedColors: ColorBucket[] = [];
  const excludedCategories: RuleCategoryKey[] = [];
  const excludedTerms: string[] = [];

  // Parse explicit NOT phrases (RU/UZ/EN)
  const negationRegex =
    /(?:^|\s)(?:не|без|кроме|not|no|without|except)\s+([a-zа-яёўқғҳ'‘-]+)|([a-zа-яёўқғҳ'‘-]+)\s+(?:emas|kerak\s+emas|bo'lmasin|bolmasin)/gi;
  for (const match of q.matchAll(negationRegex)) {
    const token = (match[1] ?? match[2] ?? '').trim().toLowerCase();
    if (!token || token.length < 2) continue;
    let mappedNegation = false;
    for (const [color, patterns] of Object.entries(FAQ_COLOR_SYNONYM_GROUPS) as Array<
      [ColorBucket, readonly RegExp[]]
    >) {
      if (patterns.some((p) => p.test(token))) {
        if (!excludedColors.includes(color)) excludedColors.push(color);
        mappedNegation = true;
      }
    }
    for (const [cat, patterns] of Object.entries(FAQ_CATEGORY_SYNONYM_GROUPS) as Array<
      [RuleCategoryKey, readonly RegExp[]]
    >) {
      if (patterns.some((p) => p.test(token))) {
        if (!excludedCategories.includes(cat)) excludedCategories.push(cat);
        mappedNegation = true;
      }
    }
    if (!mappedNegation) {
      excludedTerms.push(token);
    }
  }

  let category: RuleCategoryKey | null = null;
  for (const [cat, patterns] of Object.entries(FAQ_CATEGORY_SYNONYM_GROUPS) as Array<
    [RuleCategoryKey, readonly RegExp[]]
  >) {
    if (!excludedCategories.includes(cat) && matchesFaqSynonymGroup(q, patterns)) {
      category = cat;
      break;
    }
  }

  let color: ColorBucket | null = null;
  for (const [c, patterns] of Object.entries(FAQ_COLOR_SYNONYM_GROUPS) as Array<
    [ColorBucket, readonly RegExp[]]
  >) {
    if (!excludedColors.includes(c) && matchesFaqSynonymGroup(q, patterns)) {
      color = c;
      break;
    }
  }

  let sizeKey: AgeSizeBucket | null = null;
  const explicitSize = q.match(
    /(?<![a-zа-яёўқғҳ0-9])(8-9|10-11|12-13|14-16)\s*(?:y|лет|yosh)?(?![a-zа-яёўқғҳ0-9])/i,
  );
  if (explicitSize) {
    sizeKey = `${explicitSize[1]}y` as AgeSizeBucket;
  } else {
    const ageMatch = q.match(
      /(?:на\s*)?(\d{1,2})\s*(?:лет|года|год|yosh|yo'sh|y\.o\.|years?\s*old)(?![a-zа-яёўқғҳ0-9])/i,
    );
    const heightMatch = q.match(
      /(?:рост|bo'y|bo‘y|boy|height)?\s*(1[2-7]\d)\s*(?:см|sm|cm)(?![a-zа-яёўқғҳ0-9])/i,
    );
    sizeKey = mapAgeOrHeightToSizeBucket(
      ageMatch ? Number(ageMatch[1]) : null,
      heightMatch ? Number(heightMatch[1]) : null,
    );
  }

  let maxPriceUzs: number | null = null;
  let minPriceUzs: number | null = null;
  const maxMatch = q.match(
    /(?:до|дешевле|не\s+дороже|меньше|under|below|max|up\s*to)\s*(\d[\d\s.,]{0,10})\s*(k|к|тыс|ming|сум|so'm|som|uzs)?(?![a-zа-яёўқғҳ0-9])|(\d[\d\s.,]{0,10})\s*(k|к|тыс|ming)?\s*(?:gacha|dan\s+kam|дан\s+кам)(?![a-zа-яёўқғҳ0-9])/i,
  );
  if (maxMatch) {
    const rawVal = maxMatch[1] ?? maxMatch[3] ?? '';
    const unitVal = maxMatch[2] ?? maxMatch[4];
    const parsed = parseFaqPriceAmount(rawVal, unitVal);
    if (parsed >= 20_000) maxPriceUzs = parsed;
  }
  const minMatch = q.match(
    /(?:от|дороже|выше|from|over|min|above)\s*(\d[\d\s.,]{0,10})\s*(k|к|тыс|ming|сум|so'm|som|uzs)?(?![a-zа-яёўқғҳ0-9])|(\d[\d\s.,]{0,10})\s*(k|к|тыс|ming)?\s*(?:dan\s+boshlab|dan\s+yuqori)(?![a-zа-яёўқғҳ0-9])/i,
  );
  if (minMatch) {
    const rawVal = minMatch[1] ?? minMatch[3] ?? '';
    const unitVal = minMatch[2] ?? minMatch[4];
    const parsed = parseFaqPriceAmount(rawVal, unitVal);
    if (parsed >= 20_000) minPriceUzs = parsed;
  }

  const asksStockOrCatalog =
    /(?:есть\s+ли|в\s+наличии|покажи|подбери|посоветуй|найди|хочу|нужн|сколько\s+стоит|цена|bormi|chiqtimi|narx|qancha|ko'rsat|topib\s+ber|kerak|show|find|available|in\s+stock|price|how\s+much)/i.test(
      q,
    );

  const isOpenEndedAdvice =
    /(?:почему|зачем|с\s+чем\s+носить|сочетать|отличи|сравни|подарок|лучше\s+взять|какая\s+ткань|состав|уход|стирать|why|combine|outfit\s+idea|gift|compare|which\s+is\s+better|fabric|wash|nimaga|nima\s+bilan|sovg'a|qaysi\s+biri\s+yaxshi)/i.test(
      q,
    );

  return {
    category,
    sizeKey,
    color,
    maxPriceUzs,
    minPriceUzs,
    excludedCategories,
    excludedColors,
    excludedTerms,
    asksStockOrCatalog,
    isOpenEndedAdvice,
  };
}

function itemMatchesFaqColor(itemText: string, color: ColorBucket): boolean {
  return FAQ_COLOR_SYNONYM_GROUPS[color].some((pattern) => pattern.test(itemText));
}

function itemMatchesFaqCategory(categoryText: string, titleText: string, cat: RuleCategoryKey): boolean {
  const normalized = categoryText.trim().toLowerCase();
  if (normalized === cat.toLowerCase()) return true;
  return FAQ_CATEGORY_SYNONYM_GROUPS[cat].some((pattern) =>
    pattern.test(`${categoryText} ${titleText}`),
  );
}

function evaluateBackendCatalogConstraintRule(params: {
  q: string;
  lang: FaqLang;
  catalog: CompactCatalogItem[];
  constraints: ExtractedQueryConstraints;
}): RuleEvaluationResult | null {
  const { constraints, catalog, lang } = params;
  if (catalog.length === 0) return null;

  const attributeCount =
    (constraints.category ? 1 : 0) +
    (constraints.sizeKey ? 1 : 0) +
    (constraints.color ? 1 : 0) +
    (constraints.maxPriceUzs !== null || constraints.minPriceUzs !== null ? 1 : 0);
  const exclusionCount =
    (constraints.excludedColors.length > 0 ? 1 : 0) +
    (constraints.excludedCategories.length > 0 ? 1 : 0) +
    (constraints.excludedTerms.length > 0 ? 1 : 0);
  const totalConstraints = attributeCount + exclusionCount;

  if (totalConstraints === 0 || constraints.isOpenEndedAdvice) return null;

  const matches = catalog.filter((item) => {
    const title = String(item.title ?? '');
    const category = String(item.category ?? '');
    const combinedText = `${title} ${category}`.toLowerCase();
    const price = Number(item.priceUzs ?? 0);
    const sizes = item.ageSizes ?? {};

    // AND logic across required attributes
    if (constraints.category && !itemMatchesFaqCategory(category, title, constraints.category)) {
      return false;
    }
    if (constraints.color && !itemMatchesFaqColor(combinedText, constraints.color)) {
      return false;
    }
    if (constraints.sizeKey) {
      const qty = Number(sizes[constraints.sizeKey] ?? 0);
      if (qty <= 0) return false;
    } else {
      const totalStock = Object.values(sizes).reduce((sum, n) => sum + Math.max(0, Number(n) || 0), 0);
      if (totalStock <= 0) return false;
    }
    if (constraints.maxPriceUzs !== null && price > constraints.maxPriceUzs) {
      return false;
    }
    if (constraints.minPriceUzs !== null && price < constraints.minPriceUzs) {
      return false;
    }

    // NOT logic across excluded attributes/terms
    if (constraints.excludedCategories.some((exCat) => itemMatchesFaqCategory(category, title, exCat))) {
      return false;
    }
    if (constraints.excludedColors.some((exCol) => itemMatchesFaqColor(combinedText, exCol))) {
      return false;
    }
    if (constraints.excludedTerms.some((term) => combinedText.includes(term))) {
      return false;
    }
    return true;
  });

  let confidence = 0.54 + Math.min(0.36, totalConstraints * 0.12);
  if (constraints.asksStockOrCatalog) confidence += 0.12;
  if (matches.length === 0 && totalConstraints < 2) confidence -= 0.25;
  if (params.q.split(/\s+/).filter(Boolean).length > 14) confidence -= 0.18;
  confidence = Math.max(0, Math.min(0.96, confidence));

  if (confidence < RULE_CONFIDENCE_THRESHOLD) return null;

  const pick = (uz: string, ru: string, en: string) =>
    lang === 'uz' ? uz : lang === 'en' ? en : ru;

  if (matches.length === 0) {
    return {
      ruleId: 'catalog_filter_empty',
      matchedProductId: null,
      confidence,
      answer: pick(
        'Afsuski, siz so‘ragan barcha shartlarga mos mahsulot hozircha topilmadi. Boshqa o‘lcham yoki toifani ko‘rib chiqing!',
        'К сожалению, по всем заданным фильтрам сейчас нет вещей в наличии. Попробуйте изменить размер или бюджет!',
        'No items currently match all of those filters in stock. Try adjusting the size or price range!',
      ),
    };
  }

  const lines = matches.slice(0, 3).map((item) => {
    const priceStr = `${Math.round(Number(item.priceUzs ?? 0)).toLocaleString('en-US').replace(/,/g, ' ')} UZS`;
    const availableSizes = Object.entries(item.ageSizes ?? {})
      .filter(([, q]) => Number(q) > 0)
      .map(([sz, q]) => `${sz} (${q})`)
      .join(', ');
    return `• ${item.title} — ${priceStr}${availableSizes ? ` · ${availableSizes}` : ''}`;
  });

  const header = pick(
    `Topilgan modellar (${matches.length}):`,
    `Найдено по вашему запросу (${matches.length}):`,
    `Matching items in stock (${matches.length}):`,
  );

  return {
    ruleId: 'catalog_filter',
    matchedProductId: matches[0]?.id ?? null,
    confidence,
    answer: `${header}\n${lines.join('\n')}`,
  };
}

function buildBackendFaqRules(): readonly RuleIntentDefinition[] {
  const hasGarmentExcluded: readonly RegExp[] = [
    /koylak|ko'ylak|ko‘ylak|xudi|hoodie|dress|плать|худи|джинс|jinsi|shim|kostyum|komplekt|комплект|yubka|юбк|kurtka|куртк|futbolk/i,
  ];
  const priceWordsExcluded: readonly RegExp[] = [
    /сколько|стоит|цена|нарх|narx|qancha|how much|price|cost|bormi|есть ли/i,
  ];
  const cancelRefundExcluded: readonly RegExp[] = [
    /возврат|обмен|помен|отмен|qaytar|almashtir|bekor|return|exchange|swap|refund|cancel/i,
  ];

  return [
    {
      id: 'thanks',
      requiredSynonymGroups: [
        [/(?<![a-zа-яёўқғҳ0-9])(?:rahmat|спасибо|благодар[а-яё]*|thanks?|thank\s+you)(?![a-zа-яёўқғҳ0-9])/i],
      ],
      excludedPatterns: [...hasGarmentExcluded, ...priceWordsExcluded, /адрес|достав|оплат|размер/i],
      maxWords: 5,
      baseConfidence: 0.95,
      buildAnswer: (lang) => ({
        answer:
          lang === 'uz'
            ? 'Arzimaydi! 🌸 Yana savollar bo‘lsa bemalol yozing yoki katalogga qarang.'
            : lang === 'en'
            ? 'You’re welcome! 🌸 Feel free to ask anytime or browse our catalog.'
            : 'Всегда рады помочь! 🌸 Если появятся вопросы — пишите или открывайте каталог.',
        matchedProductId: null,
      }),
    },
    {
      id: 'greeting',
      requiredSynonymGroups: [
        [/(?<![a-zа-яёўқғҳ0-9])(?:assalom[a-z]*|salom|привет|здравствуй[а-яё]*|салом|hello|hi|hey)(?![a-zа-яёўқғҳ0-9])/i],
      ],
      excludedPatterns: [
        ...hasGarmentExcluded,
        ...priceWordsExcluded,
        ...cancelRefundExcluded,
        /адрес|где|достав|оплат|размер|телефон|manzil|narx|address|size|pay/i,
      ],
      maxWords: 4,
      baseConfidence: 0.92,
      buildAnswer: (lang) => ({
        answer:
          lang === 'uz'
            ? 'Assalomu alaykum! 🌸 Marvarid Girls do‘koniga xush kelibsiz. Narx, o‘lcham, manzil yoki aloqa bo‘yicha savolingizni yozing!'
            : lang === 'en'
            ? 'Assalomu alaykum! 🌸 Welcome to Marvarid Girls! Ask about sizes, prices, location, or contacts.'
            : 'Assalomu alaykum! 🌸 Добро пожаловать в Marvarid Girls! Напишите, что вас интересует: размеры, цена, адрес или доставка.',
        matchedProductId: null,
      }),
    },
    {
      id: 'contacts',
      requiredSynonymGroups: [
        [
          /telefon|raqam|nomer|bog'lan|boglan|aloqa|телефон|номер|контакт|позвон|связ|phone|call|contact|канал|kanal|соцсет/i,
          /(?<![a-zа-яёўқғҳ0-9])(?:tg|t\.me|insta|instagram|инст[а-яё]*)(?![a-zа-яёўқғҳ0-9])/i,
        ],
      ],
      optionalSynonymGroups: [[/telegram|телеграм|номер|manager|менеджер/i]],
      excludedPatterns: [...hasGarmentExcluded, ...priceWordsExcluded, /chiqtimi|keldimi/i],
      baseConfidence: 0.88,
      buildAnswer: (lang) => ({
        answer:
          lang === 'uz'
            ? `📞 Aloqa raqamlari:\n• +998 33 571 11 12\n• +998 33 571 11 13\n\n📣 Telegram kanal: ${STORE_TELEGRAM_CHANNEL}\n📸 Instagram: @marvarid_girls (${STORE_INSTAGRAM_URL})`
            : lang === 'en'
            ? `📞 Store Phones:\n• +998 33 571 11 12\n• +998 33 571 11 13\n\n📣 Telegram Channel: ${STORE_TELEGRAM_CHANNEL}\n📸 Instagram: @marvarid_girls (${STORE_INSTAGRAM_URL})`
            : `📞 Контакты магазина:\n• +998 33 571 11 12\n• +998 33 571 11 13\n\n📣 Telegram-канал: ${STORE_TELEGRAM_CHANNEL}\n📸 Instagram: @marvarid_girls (${STORE_INSTAGRAM_URL})`,
        matchedProductId: null,
      }),
    },
    {
      id: 'location_delivery',
      requiredSynonymGroups: [
        [
          /manzil|qayer|qayda|lokatsiy|xarita|kart|olib ket|yetkaz|dostavk|yandeks|yandex|ish vaqt|nechigacha|адрес|где(?![а-яё])|локац|карт|самовывоз|доставк|яндекс|график|режим|шайхант|онколог|location|address|where\b|maps|pickup|delivery|hours|open/i,
        ],
      ],
      optionalSynonymGroups: [[/ташкент|toshkent|шайхант|онколог|время|со скольких|до скольких/i]],
      excludedPatterns: [/как\s+оплат|to'lov\s+qanday|payment\s+method/i],
      baseConfidence: 0.88,
      buildAnswer: (lang) => ({
        answer:
          lang === 'uz'
            ? `📍 Manzil (Olib ketish): Toshkent, Shayxontohur tumani, Onkologiya shifoxonasi yonida.\n🗺 Google Maps: ${STORE_MAPS_URL}\n🕒 Ish vaqti: Har kuni 10:00 – 20:00\n🚕 Yetkazib berish: Toshkent bo‘ylab Yandex Delivery\n📞 Tel: ${STORE_PHONES_DISPLAY}`
            : lang === 'en'
            ? `📍 Pickup Store: Tashkent, Shaykhantahur district, near Oncology Hospital.\n🗺 Google Maps: ${STORE_MAPS_URL}\n🕒 Hours: Daily 10:00 – 20:00\n🚕 Delivery: Yandex Delivery across Tashkent\n📞 Phone: ${STORE_PHONES_DISPLAY}`
            : `📍 Самовывоз: Ташкент, Шайхантахурский р-н, рядом с Онкологической больницей.\n🗺 Google Maps: ${STORE_MAPS_URL}\n🕒 График: Ежедневно 10:00 – 20:00\n🚕 Доставка: Яндекс Доставка по Ташкенту\n📞 Тел: ${STORE_PHONES_DISPLAY}`,
        matchedProductId: null,
      }),
    },
    {
      id: 'size_guide',
      requiredSynonymGroups: [
        [
          /таблиц|размер|подойд|сидит|маломер|большемер|рост(?![а-яё])|груд|тали|бедр|лекал|подбор|jadval|o'lcham|olcham|razmer|sig'ad|sigad|to'g'ri kel|togri kel|mos kel|bo'y|boy(?![a-z])|katta|kichik|fit|fitting|size chart|size guide|measure|height|chest|waist|hips/i,
        ],
      ],
      optionalSynonymGroups: [[/см|sm|cm|8-9|10-11|12-13|14-16/i]],
      excludedPatterns: priceWordsExcluded,
      baseConfidence: 0.85,
      buildAnswer: (lang) => ({
        answer:
          lang === 'uz'
            ? '📏 O‘lchamlar jadvali (Marvarid Girls, 8–16 yosh):\n' +
              '• 8–9y: bo‘yi 128–134 sm | ko‘krak 66–69 | bel 58–60 | bo‘ksa 70–73 sm\n' +
              '• 10–11y: bo‘yi 140–146 sm | ko‘krak 72–75 | bel 62–64 | bo‘ksa 76–79 sm\n' +
              '• 12–13y: bo‘yi 152–158 sm | ko‘krak 78–82 | bel 65–68 | bo‘ksa 82–86 sm\n' +
              '• 14–16y: bo‘yi 164–170 sm | ko‘krak 84–88 | bel 68–72 | bo‘ksa 88–92 sm\n\n' +
              '💡 Maslahat: Agar bo‘y ikki o‘lcham orasida bo‘lsa (ayniqsa xudi va kurtkalar uchun), kattaroq o‘lchamni tanlang. 14 kun ichida o‘lchamni almashtirish bepul!'
            : lang === 'en'
            ? '📏 Size Guide (Marvarid Girls, ages 8–16):\n' +
              '• 8–9y: Height 128–134 cm | Chest 66–69 | Waist 58–60 | Hips 70–73 cm\n' +
              '• 10–11y: Height 140–146 cm | Chest 72–75 | Waist 62–64 | Hips 76–79 cm\n' +
              '• 12–13y: Height 152–158 cm | Chest 78–82 | Waist 65–68 | Hips 82–86 cm\n' +
              '• 14–16y: Height 164–170 cm | Chest 84–88 | Waist 68–72 | Hips 88–92 cm\n\n' +
              '💡 Tip: If height sits between two sizes (especially for hoodies/outerwear), size up. 14-day size exchange available!'
            : '📏 Таблица размеров (Marvarid Girls, 8–16 лет):\n' +
              '• 8–9y: рост 128–134 см | грудь 66–69 | талия 58–60 | бёдра 70–73 см\n' +
              '• 10–11y: рост 140–146 см | грудь 72–75 | талия 62–64 | бёдра 76–79 см\n' +
              '• 12–13y: рост 152–158 см | грудь 78–82 | талия 65–68 | бёдра 82–86 см\n' +
              '• 14–16y: рост 164–170 см | грудь 84–88 | талия 68–72 | бёдра 88–92 см\n\n' +
              '💡 Совет: если рост на границе двух размеров (особенно для худи и верхней одежды), лучше взять размер побольше. Обмен размера в течение 14 дней!',
        matchedProductId: null,
      }),
    },
    {
      id: 'payment',
      requiredSynonymGroups: [
        [/payme|click|uzum|qr|оплат|карт|чек|to'lov|tolov|karta|chek|payment|pay\b|card|receipt/i],
      ],
      optionalSynonymGroups: [[/как|qanday|how|номер|счет|karta/i]],
      excludedPatterns: cancelRefundExcluded,
      baseConfidence: 0.87,
      buildAnswer: (lang) => ({
        answer:
          lang === 'uz'
            ? `💳 To‘lov barcha bank va to‘lov ilovalari uchun Yagona QR-kod orqali amalga oshiriladi (biznes karta: ${config.unifiedQrCardNumber}). Sayt yoki Mini Appda buyurtma bergandan so‘ng QR-kod orqali to‘lab, chek rasmi yoki PDF-faylni shu botga yuboring.`
            : lang === 'en'
            ? `💳 Payment works via our Unified QR Code using any banking or payment app in Uzbekistan (business card: ${config.unifiedQrCardNumber}). After checkout, scan the QR code on the website and send your photo or PDF receipt to this Telegram bot.`
            : `💳 Оплата работает по Единому QR-коду через любое банковское или платёжное приложение Узбекистана (бизнес-карта: ${config.unifiedQrCardNumber}). После оформления заказа отсканируйте QR-код на сайте и отправьте фото или PDF чека в этот Telegram-бот.`,
        matchedProductId: null,
      }),
    },
    {
      id: 'exchange_cancel',
      requiredSynonymGroups: [
        [/возврат|обмен|помен|отмен|qaytar|almashtir|bekor|return|exchange|swap|refund|cancel/i],
      ],
      optionalSynonymGroups: [[/заказ|товар|размер|buyurtma|order|14/i]],
      baseConfidence: 0.88,
      buildAnswer: (lang) => ({
        answer:
          lang === 'uz'
            ? `🔄 Almashtirish va bekor qilish:\n• Kiyilmagan va birkasi saqlangan mahsulotni 14 kun ichida boshqa o‘lchamga almashtirish mumkin.\n• To‘lanmagan buyurtmani «Profil» bo‘limida bir tugma bilan bekor qilishingiz mumkin.\n📞 Yordam: ${STORE_PHONES_DISPLAY}`
            : lang === 'en'
            ? `🔄 Exchange & Cancellation:\n• Unworn items with tags can be exchanged within 14 days.\n• Unpaid orders can be cancelled anytime in your Profile.\n📞 Help: ${STORE_PHONES_DISPLAY}`
            : `🔄 Обмен и отмена:\n• Вещи с бирками без следов носки можно обменять на другой размер в течение 14 дней.\n• Неоплаченный заказ можно отменить самостоятельно в разделе «Профиль».\n📞 Поддержка: ${STORE_PHONES_DISPLAY}`,
        matchedProductId: null,
      }),
    },
    {
      id: 'focused_product_price',
      requiredSynonymGroups: [priceWordsExcluded],
      requiresFocusedProduct: true,
      baseConfidence: 0.91,
      buildAnswer: (lang, focusedProduct) => {
        if (!focusedProduct) return null;
        const title = String(focusedProduct.title ?? 'Item');
        const price = Number(focusedProduct.priceUzs ?? 0);
        const sizesObj = isRecord(focusedProduct.ageSizes) ? focusedProduct.ageSizes : {};
        const inStock = Object.entries(sizesObj)
          .filter(([, qty]) => Number(qty) > 0)
          .map(([sz, qty]) => `${sz} (${qty})`)
          .join(', ');
        const priceStr = `${price.toLocaleString('en-US').replace(/,/g, ' ')} UZS`;
        return {
          answer:
            lang === 'uz'
              ? `👗 ${title}\n💰 Narxi: ${priceStr}\n📏 Mavjud o‘lchamlar: ${inStock || 'Hozircha tugagan'}`
              : lang === 'en'
              ? `👗 ${title}\n💰 Price: ${priceStr}\n📏 In stock: ${inStock || 'Out of stock'}`
              : `👗 ${title}\n💰 Цена: ${priceStr}\n📏 В наличии: ${inStock || 'Нет в наличии'}`,
          matchedProductId:
            typeof focusedProduct.id === 'string' ? focusedProduct.id : null,
        };
      },
    },
  ];
}

const BACKEND_FAQ_RULES = buildBackendFaqRules();

/**
 * Rule-based pre-AI matcher with:
 * - Synonym groups (OR logic)
 * - Attribute/constraint matching (AND logic for age/size/color/price)
 * - Excluded word checks (NOT logic)
 * - Confidence & ambiguity threshold falling back to Gemini when low or ambiguous.
 */
function matchDeterministicFaq(params: {
  question: string;
  lang: FaqLang;
  catalog: CompactCatalogItem[];
  focusedProduct?: Record<string, unknown> | null;
}): { answer: string; matchedProductId: string | null; confidence?: number; matchedRule?: string } | null {
  const q = params.question.trim().toLowerCase();
  if (!q) return null;

  const lang = params.lang;
  const pick = (uz: string, ru: string, en: string) =>
    lang === 'uz' ? uz : lang === 'en' ? en : ru;

  const words = q.split(/\s+/).filter(Boolean);
  const constraints = extractFaqQueryConstraints(q);
  const candidates: RuleEvaluationResult[] = [];

  for (const rule of BACKEND_FAQ_RULES) {
    if (rule.requiresFocusedProduct && !params.focusedProduct) continue;
    if (rule.maxWords && words.length > rule.maxWords) continue;

    // OR logic inside each synonym group, AND logic across all required groups
    const allRequiredMatched = rule.requiredSynonymGroups.every((group) =>
      matchesFaqSynonymGroup(q, group),
    );
    if (!allRequiredMatched) continue;

    // NOT logic for excluded patterns
    const hasExcluded =
      rule.excludedPatterns?.some((pattern) => pattern.test(q)) ?? false;
    if (hasExcluded) {
      const hasExplicitChartSignal =
        rule.id === 'size_guide' &&
        /(?:таблиц|jadval|chart|guide|сидит|подойд|fit|bo'y|рост|sm|cm|см)/i.test(q);
      if (!hasExplicitChartSignal) continue;
    }

    let confidence = rule.baseConfidence;
    if (rule.optionalSynonymGroups) {
      const bonusHits = rule.optionalSynonymGroups.filter((g) => matchesFaqSynonymGroup(q, g)).length;
      confidence += Math.min(0.08, bonusHits * 0.04);
    }
    if (constraints.isOpenEndedAdvice) {
      confidence -= 0.25;
    }
    if (words.length > 14) {
      confidence -= 0.14;
    }

    const built = rule.buildAnswer(lang, params.focusedProduct);
    if (!built) continue;

    candidates.push({
      ruleId: rule.id,
      answer: built.answer,
      matchedProductId: built.matchedProductId,
      confidence: Math.max(0, Math.min(1, confidence)),
    });
  }

  const catalogMatch = evaluateBackendCatalogConstraintRule({
    q,
    lang,
    catalog: params.catalog,
    constraints,
  });
  if (catalogMatch) {
    candidates.push(catalogMatch);
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.confidence - a.confidence);
    const top = candidates[0];
    const runnerUp = candidates[1];

    // Fall back to Gemini when confidence is low or top two intents are ambiguously close
    if (
      top.confidence >= RULE_CONFIDENCE_THRESHOLD &&
      (!runnerUp || top.confidence - runnerUp.confidence >= RULE_AMBIGUITY_MARGIN)
    ) {
      return {
        answer: top.answer,
        matchedProductId: top.matchedProductId,
        confidence: top.confidence,
        matchedRule: top.ruleId,
      };
    }

    // Ambiguous or low-confidence query -> let Gemini handle it
    return null;
  }

  // Zero-token short-circuit when catalog has 0 published items (avoids burning AI tokens!)
  if (params.catalog.length === 0) {
    return {
      answer: pick(
        `Assalomu alaykum! 🌸 Hozircha sayt/Mini App katalogi yangilanmoqda. Yangi liboslarni ko‘rish va buyurtma berish uchun:\n📣 Telegram: ${STORE_TELEGRAM_CHANNEL}\n📸 Instagram: @marvarid_girls\n📞 Tel: ${STORE_PHONES_DISPLAY}`,
        `Assalomu alaykum! 🌸 Сейчас каталог на сайте обновляется. Новинки и наличие уточняйте у нас:\n📣 Telegram: ${STORE_TELEGRAM_CHANNEL}\n📸 Instagram: @marvarid_girls\n📞 Тел: ${STORE_PHONES_DISPLAY}`,
        `Assalomu alaykum! 🌸 Our online catalog is currently being updated. Check new arrivals & availability here:\n📣 Telegram: ${STORE_TELEGRAM_CHANNEL}\n📸 Instagram: @marvarid_girls\n📞 Phone: ${STORE_PHONES_DISPLAY}`,
      ),
      matchedProductId: null,
      confidence: 0.8,
      matchedRule: 'empty_catalog',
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
const ownerSecretFailures = new Map<number, { fails: number; resetAt: number }>();
const ownerPreviewCustomerMode = new Set<number>();

const OWNER_SESSION_TTL_MS = 2 * 60 * 60 * 1000;

function canTelegramUserAccessOrder(order: OrderRow, tgUserId: number): boolean {
  if (order.customer_tg_user_id && order.customer_tg_user_id !== tgUserId) {
    return false;
  }
  if (
    order.user_uid &&
    order.user_uid.startsWith('tg:') &&
    order.user_uid !== `tg:${tgUserId}`
  ) {
    return false;
  }
  return true;
}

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

// =============================================================================
// 7B. TELEGRAM SUBSCRIBER TRACKING & OWNER BROADCAST
// =============================================================================

const DEFAULT_UZ_RESTOCK_MESSAGE = [
  'Assalomu alaykum! ✨',
  '',
  'Marvarid Girls do‘konimizga yangi to‘plam va modellar keldi! 👗🧥',
  '8–16 yoshli qizlar uchun eng zamonaviy kiyimlarni hoziroq ko‘rib chiqing — o‘lchamlar soni cheklangan!',
  '',
  '🛍 Katalog: /catalog',
].join('\n');

const BROADCAST_MAX_LENGTH = 3500;
const BROADCAST_DELAY_MS = 50; // ~20 msg/sec (safely below Telegram's 30 msg/sec limit)
const PENDING_BROADCAST_TTL_MS = 15 * 60 * 1000;

const TELEGRAM_USERS_RETRY_MS = 60_000;
let telegramUsersRetryAfter = 0;
let activeBroadcastRunning = false;

const knownTelegramChatIds = new Set<string>();
const pendingBroadcasts = new Map<
  string,
  { ownerChatId: number; text: string; createdAt: number }
>();

function parseNumericChatId(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0) return raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    const withoutPrefix = trimmed.startsWith('tg:') ? trimmed.slice(3) : trimmed;
    if (/^\d{4,20}$/.test(withoutPrefix)) {
      const n = Number(withoutPrefix);
      if (Number.isSafeInteger(n) && n > 0) return n;
    }
  }
  return null;
}

function trackTelegramSubscriber(user: TgUser | undefined, chatId: number, lang?: BotLang): void {
  if (!user || user.is_bot || chatId <= 0) return;
  const chatIdStr = String(chatId);
  if (knownTelegramChatIds.size > 20_000) knownTelegramChatIds.clear();
  knownTelegramChatIds.add(chatIdStr);

  if (Date.now() < telegramUsersRetryAfter) return;
  void (async () => {
    try {
      const { error } = await supabase.from('telegram_users').upsert(
        {
          chat_id: chatId,
          username: user.username ?? null,
          first_name: (user.first_name ?? '').slice(0, 120) || null,
          lang: lang ?? resolveCustomerLang(user.id, user.language_code),
          blocked: false,
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: 'chat_id' },
      );
      if (!error) {
        telegramUsersRetryAfter = 0;
      } else if (error.code === '42P01' || error.code === 'PGRST205') {
        telegramUsersRetryAfter = Date.now() + TELEGRAM_USERS_RETRY_MS;
      }
    } catch {
      // Non-fatal; in-memory set + orders/links fallback still apply
    }
  })();
}

async function markTelegramUserBlocked(chatId: number): Promise<void> {
  if (Date.now() < telegramUsersRetryAfter) return;
  try {
    const { error } = await supabase
      .from('telegram_users')
      .update({ blocked: true, last_seen_at: new Date().toISOString() })
      .eq('chat_id', chatId);
    if (!error) {
      telegramUsersRetryAfter = 0;
    } else if (error.code === '42P01' || error.code === 'PGRST205') {
      telegramUsersRetryAfter = Date.now() + TELEGRAM_USERS_RETRY_MS;
    }
  } catch {
    // ignore
  }
}

async function collectBroadcastRecipients(): Promise<{
  chatIds: number[];
  sources: { telegramUsers: number; orders: number; googleLinks: number; memory: number };
  diagnostics: {
    telegramUsersTableOk: boolean;
    ordersRowsScanned: number;
    ordersError?: string;
    googleLinksTableOk: boolean;
  };
}> {
  const adminSet = new Set(config.adminTelegramIds);
  const recipientSet = new Set<string>();
  const sources = { telegramUsers: 0, orders: 0, googleLinks: 0, memory: 0 };
  const diagnostics: {
    telegramUsersTableOk: boolean;
    ordersRowsScanned: number;
    ordersError?: string;
    googleLinksTableOk: boolean;
  } = {
    telegramUsersTableOk: false,
    ordersRowsScanned: 0,
    googleLinksTableOk: !tgGoogleLinksTableUnavailable,
  };

  const addIfValid = (raw: unknown, sourceKey: keyof typeof sources) => {
    const id = parseNumericChatId(raw);
    if (!id) return;
    const key = String(id);
    if (adminSet.has(key)) return;
    if (!recipientSet.has(key)) {
      recipientSet.add(key);
      sources[sourceKey] += 1;
    }
  };

  // 1. Dedicated telegram_users table (always probed on /broadcast so newly created tables work immediately)
  try {
    const { data, error } = await supabase
      .from('telegram_users')
      .select('chat_id,blocked')
      .limit(10_000);
    if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
      telegramUsersRetryAfter = Date.now() + TELEGRAM_USERS_RETRY_MS;
      diagnostics.telegramUsersTableOk = false;
    } else if (!error && Array.isArray(data)) {
      telegramUsersRetryAfter = 0;
      diagnostics.telegramUsersTableOk = true;
      for (const row of data) {
        const r = row as { chat_id?: unknown; blocked?: unknown };
        if (r.blocked === true) continue;
        addIfValid(r.chat_id, 'telegramUsers');
      }
    } else if (error) {
      diagnostics.telegramUsersTableOk = false;
    }
  } catch {
    diagnostics.telegramUsersTableOk = false;
  }

  // 2. Existing customers from orders (with fallback to select('*') if optional columns differ)
  try {
    let ordersRes = await supabase
      .from('orders')
      .select('customer_tg_chat_id,customer_tg_user_id,user_uid')
      .limit(10_000);
    if (ordersRes.error) {
      ordersRes = await supabase.from('orders').select('*').limit(10_000);
    }
    if (ordersRes.error) {
      diagnostics.ordersError = ordersRes.error.message;
    } else if (Array.isArray(ordersRes.data)) {
      diagnostics.ordersRowsScanned = ordersRes.data.length;
      for (const row of ordersRes.data) {
        const r = row as {
          customer_tg_chat_id?: unknown;
          customer_tg_user_id?: unknown;
          user_uid?: unknown;
        };
        addIfValid(r.customer_tg_chat_id, 'orders');
        addIfValid(r.customer_tg_user_id, 'orders');
        if (typeof r.user_uid === 'string' && r.user_uid.startsWith('tg:')) {
          addIfValid(r.user_uid, 'orders');
        }
      }
    }
  } catch (err) {
    diagnostics.ordersError = err instanceof Error ? err.message : 'orders query failed';
  }

  // 2b. Include any metadata cached in memory for orders created before column migrations
  for (const meta of orderMetaFallbackCache.values()) {
    addIfValid(meta.customer_tg_chat_id, 'orders');
    addIfValid(meta.customer_tg_user_id, 'orders');
    if (typeof meta.user_uid === 'string' && meta.user_uid.startsWith('tg:')) {
      addIfValid(meta.user_uid, 'orders');
    }
  }

  // 3. Users who linked Google inside Telegram Mini App
  if (!tgGoogleLinksTableUnavailable) {
    try {
      const { data, error } = await supabase
        .from('telegram_google_links')
        .select('tg_uid')
        .limit(10_000);
      if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
        tgGoogleLinksTableUnavailable = true;
        diagnostics.googleLinksTableOk = false;
      } else if (!error && Array.isArray(data)) {
        diagnostics.googleLinksTableOk = true;
        for (const row of data) {
          addIfValid((row as { tg_uid?: unknown }).tg_uid, 'googleLinks');
        }
      }
    } catch {
      diagnostics.googleLinksTableOk = false;
    }
  }

  // 4. In-memory chat IDs seen since server start
  for (const rawId of knownTelegramChatIds) {
    addIfValid(rawId, 'memory');
  }

  return {
    chatIds: [...recipientSet].map((id) => Number(id)),
    sources,
    diagnostics,
  };
}

function buildBroadcastMarkup(): Record<string, unknown> | undefined {
  const miniAppUrl = buildMiniAppUrl(null, 'uz');
  if (!miniAppUrl) return undefined;
  return {
    inline_keyboard: [[{ text: '🛍 Yangi to‘plamni ko‘rish', web_app: { url: miniAppUrl } }]],
  };
}

async function executeTelegramBroadcast(text: string): Promise<{
  total: number;
  sent: number;
  blocked: number;
  failed: number;
  sources: { telegramUsers: number; orders: number; googleLinks: number; memory: number };
}> {
  if (activeBroadcastRunning) {
    throw new UserFacingError('Рассылка уже выполняется. Дождитесь завершения.');
  }
  activeBroadcastRunning = true;
  try {
    const { chatIds, sources } = await collectBroadcastRecipients();
    const html = escapeHtml(text);
    const replyMarkup = buildBroadcastMarkup();

    let sent = 0;
    let blocked = 0;
    let failed = 0;

    for (let i = 0; i < chatIds.length; i += 1) {
      const targetId = chatIds[i];
      const res = await sendTelegramMessageWithResult(targetId, html, replyMarkup);
      if (res.ok) {
        sent += 1;
      } else if (res.error && /blocked|deactivated|chat not found/i.test(res.error)) {
        blocked += 1;
        await markTelegramUserBlocked(targetId);
      } else {
        failed += 1;
      }
      if (i < chatIds.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, BROADCAST_DELAY_MS));
      }
    }

    return { total: chatIds.length, sent, blocked, failed, sources };
  } finally {
    activeBroadcastRunning = false;
  }
}

async function handleOwnerBroadcastCallback(query: TgCallbackQuery): Promise<void> {
  const userId = query.from.id;
  const chatId = query.message?.chat.id ?? userId;
  const data = (query.data ?? '').trim();

  if (!isTelegramOwner(userId)) {
    await answerCallbackQuery(query.id, 'Нет доступа', true);
    return;
  }

  if (query.message?.message_id) {
    await clearTelegramInlineKeyboard(chatId, query.message.message_id);
  }

  const colonIdx = data.indexOf(':');
  const action = colonIdx >= 0 ? data.slice(0, colonIdx) : data;
  const token = colonIdx >= 0 ? data.slice(colonIdx + 1) : '';

  if (action === 'owner_broadcast_cancel') {
    if (token) pendingBroadcasts.delete(token);
    await answerCallbackQuery(query.id, 'Отменено');
    await sendTelegramMessage(chatId, '❌ Рассылка отменена.');
    return;
  }

  if (action === 'owner_broadcast_send') {
    const pending = pendingBroadcasts.get(token);
    if (!pending || pending.ownerChatId !== chatId || Date.now() - pending.createdAt > PENDING_BROADCAST_TTL_MS) {
      pendingBroadcasts.delete(token);
      await answerCallbackQuery(query.id, 'Запрос устарел', true);
      await sendTelegramMessage(chatId, '⏳ Время подтверждения истекло. Отправьте /broadcast снова.');
      return;
    }
    pendingBroadcasts.delete(token);
    await answerCallbackQuery(query.id, 'Запускаю рассылку…');
    await sendTelegramMessage(chatId, '📤 Начинаю отправку сообщений пользователям…');

    try {
      const result = await executeTelegramBroadcast(pending.text);
      await sendTelegramMessage(
        chatId,
        [
          '✅ <b>Рассылка завершена</b>',
          `👥 Найдено получателей: <b>${result.total}</b>`,
          `📨 Доставлено: <b>${result.sent}</b>`,
          `🚫 Заблокировали / недоступны: <b>${result.blocked}</b>`,
          `⚠️ Ошибки: <b>${result.failed}</b>`,
          telegramUsersRetryAfter > Date.now()
            ? '\n<i>Совет: создайте таблицу <code>telegram_users</code> в Supabase, чтобы бот сохранял всех, кто нажимает /start (сейчас видны заказы, привязанные аккаунты и активные чаты).</i>'
            : '',
        ]
          .filter(Boolean)
          .join('\n'),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Ошибка рассылки';
      await sendTelegramMessage(chatId, `⚠️ ${escapeHtml(msg)}`);
    }
  }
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
      '• <b>Mini App</b> — полный магазин с ценами, размерами и оплатой по Единому QR-коду\n' +
      '• <b>Каталог</b> — быстрый просмотр моделей прямо в боте\n' +
      '• <b>Чек об оплате</b> — отправьте фото или PDF-чек сюда после оплаты по QR-коду\n' +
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
      '🧾 Не удалось определить заказ для этого чека.\n\nЧтобы отправить чек об оплате по Единому QR-коду:\n• Нажмите кнопку <b>«Отправить чек в Telegram»</b> на экране вашего заказа на сайте, либо\n• Отправьте фото/PDF чека снова, указав <b>ID заказа</b> в подписи к файлу.',
    locationText:
      '📍 <b>Магазин Marvarid Girls (Ташкент)</b>\n\n' +
      '• <b>Самовывоз:</b> Шайхантахурский район, рядом с Онкологической больницей\n' +
      '• <b>График:</b> Ежедневно 10:00 – 20:00\n' +
      '• <b>Доставка:</b> Яндекс Доставка по Ташкенту\n' +
      '• <b>Оплата:</b> Единый QR-код (любое банковское/платёжное приложение)\n\n' +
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
      '• <b>Mini App</b> — barcha liboslar, narxlar, o‘lchamlar va Yagona QR-kod orqali to‘lov\n' +
      '• <b>Katalog</b> — botning o‘zida modellarni ko‘rish\n' +
      '• <b>To‘lov cheki</b> — QR-kod orqali to‘lagandan so‘ng chek rasmi yoki PDF-faylni shu yerga yuboring\n' +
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
      '🧾 Ushbu chek qaysi buyurtmaga tegishli ekanini aniqlab bo‘lmadi.\n\nTo‘lov chekini yuborish uchun:\n• Saytdagi buyurtma oynasida <b>«Telegramga chek yuborish»</b> tugmasini bosing, yoki\n• Chek rasmi/PDF izohiga <b>buyurtma ID raqamini</b> yozib qayta yuboring.',
    locationText:
      '📍 <b>Marvarid Girls do‘koni (Toshkent)</b>\n\n' +
      '• <b>Olib ketish:</b> Shayxontohur tumani, Onkologiya shifoxonasi yonida\n' +
      '• <b>Ish vaqti:</b> Har kuni 10:00 – 20:00\n' +
      '• <b>Yetkazib berish:</b> Toshkent bo‘ylab Yandex Delivery\n' +
      '• <b>To‘lov:</b> Yagona QR-kod (istalgan bank/to‘lov ilovasi)\n\n' +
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
      '• <b>Mini App</b> — full storefront with photos, size guide & Unified QR Code checkout\n' +
      '• <b>Catalog</b> — browse categories & prices right inside this chat\n' +
      '• <b>Payment Receipt</b> — send your photo or PDF receipt here after paying via QR\n' +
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
      '🧾 Could not match this receipt to a pending order.\n\nTo submit your Unified QR payment receipt:\n• Tap <b>"Send receipt in Telegram"</b> on your order screen on the website, or\n• Send the photo/PDF receipt again with your <b>Order ID</b> in the caption.',
    locationText:
      '📍 <b>Marvarid Girls Store (Tashkent)</b>\n\n' +
      '• <b>Pickup:</b> Shaykhantahur district, near Oncology Hospital\n' +
      '• <b>Hours:</b> Daily 10:00 – 20:00\n' +
      '• <b>Delivery:</b> Yandex Delivery across Tashkent\n' +
      '• <b>Payments:</b> Unified QR Code (any banking/payment app)\n\n' +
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
    return;
  }

  if (data.startsWith('rcpt_bind:')) {
    const orderId = data.slice('rcpt_bind:'.length).trim();
    const pendingMedia = pendingReceiptMediaByUser.get(userId);
    if (!pendingMedia || Date.now() > pendingMedia.expiresAt) {
      pendingReceiptMediaByUser.delete(userId);
      await sendTelegramMessage(
        chatId,
        lang === 'uz'
          ? '⏱ Chek muddati tugagan. Iltimos, chek rasmini yoki PDF-faylni qaytadan yuboring.'
          : lang === 'en'
          ? '⏱ Receipt selection expired. Please send your receipt photo or PDF again.'
          : '⏱ Время выбора заказа истекло. Пожалуйста, отправьте фото или PDF чека ещё раз.',
      );
      return;
    }
    const targetOrder = await findOrderById(orderId);
    const ownerUid = targetOrder?.user_uid ?? null;
    if (
      !targetOrder ||
      !canTelegramUserAccessOrder(targetOrder, userId) ||
      (ownerUid !== `tg:${userId}` && targetOrder.customer_tg_user_id !== userId)
    ) {
      await sendTelegramMessage(chatId, BOT_TEXT[lang].photoIgnoredCustomer);
      return;
    }
    pendingReceiptMediaByUser.delete(userId);
    await clearTelegramInlineKeyboard(chatId, query.message?.message_id ?? 0);
    await processReceiptForOrder({
      orderId: targetOrder.id,
      fileId: pendingMedia.fileId,
      fileUniqueId: pendingMedia.fileUniqueId,
      fileType: pendingMedia.fileType,
      caption: pendingMedia.caption,
      chatId,
      from: query.from,
      lang,
    });
  }
}

async function handleCustomerPayDeepLink(
  chatId: number,
  from: TgUser,
  lang: BotLang,
  orderId: string,
): Promise<void> {
  const userId = from.id;
  const order = await findOrderById(orderId);
  if (!order) {
    await sendTelegramMessage(
      chatId,
      lang === 'uz'
        ? `❌ Buyurtma (<code>${escapeHtml(orderId)}</code>) topilmadi.`
        : lang === 'en'
        ? `❌ Order (<code>${escapeHtml(orderId)}</code>) was not found.`
        : `❌ Заказ <code>${escapeHtml(orderId)}</code> не найден.`,
      buildCustomerReplyKeyboard(lang),
    );
    return;
  }

  if (order.status === 'paid' || order.status === 'shipped') {
    await sendTelegramMessage(
      chatId,
      lang === 'uz'
        ? `✅ <b>#${escapeHtml(shortOrderId(order.id))}</b> buyurtmasi allaqachon to‘langan!`
        : lang === 'en'
        ? `✅ Order <b>#${escapeHtml(shortOrderId(order.id))}</b> is already paid!`
        : `✅ Заказ <b>#${escapeHtml(shortOrderId(order.id))}</b> уже оплачен!`,
      buildCustomerReplyKeyboard(lang),
    );
    return;
  }

  if (order.status === 'cancelled' || order.status === 'refunded') {
    await sendTelegramMessage(
      chatId,
      lang === 'uz'
        ? `❌ <b>#${escapeHtml(shortOrderId(order.id))}</b> buyurtmasi bekor qilingan.`
        : lang === 'en'
        ? `❌ Order <b>#${escapeHtml(shortOrderId(order.id))}</b> has been cancelled.`
        : `❌ Заказ <b>#${escapeHtml(shortOrderId(order.id))}</b> отменён.`,
      buildCustomerReplyKeyboard(lang),
    );
    return;
  }

  if (!canTelegramUserAccessOrder(order, userId)) {
    await sendTelegramMessage(
      chatId,
      lang === 'uz'
        ? '⛔️ Bu buyurtma boshqa foydalanuvchiga biriktirilgan.'
        : lang === 'en'
        ? '⛔️ This order belongs to another account.'
        : '⛔️ Этот заказ привязан к другому аккаунту.',
      buildCustomerReplyKeyboard(lang),
    );
    return;
  }

  // Bind customer Telegram chat to this order for payment verification updates
  pendingReceiptOrderByUser.set(userId, {
    orderId: order.id,
    expiresAt: Date.now() + PENDING_RECEIPT_ORDER_TTL_MS,
  });

  await persistOrderMetaSilently(order.id, {
    customer_tg_chat_id: chatId,
    customer_tg_user_id: userId,
    customer_tg_lang: lang,
  });

  // If the customer already sent a receipt photo/PDF moments before clicking the link, process it now
  const bufferedMedia = pendingReceiptMediaByUser.get(userId);
  if (bufferedMedia && Date.now() <= bufferedMedia.expiresAt) {
    pendingReceiptMediaByUser.delete(userId);
    await processReceiptForOrder({
      orderId: order.id,
      fileId: bufferedMedia.fileId,
      fileUniqueId: bufferedMedia.fileUniqueId,
      fileType: bufferedMedia.fileType,
      caption: bufferedMedia.caption,
      chatId,
      from,
      lang,
    });
    return;
  }

  await sendTelegramMessage(
    chatId,
    buildCustomerQrInstructionHtml(order, lang),
    buildCustomerReplyKeyboard(lang),
  );
}

async function handleCustomerReceiptSubmission(
  message: TgMessage,
  lang: BotLang,
): Promise<void> {
  if (!message.from) return;
  const chatId = message.chat.id;
  const userId = message.from.id;
  const caption = (message.caption ?? '').trim();

  let fileId = '';
  let fileUniqueId = '';
  let fileType: 'photo' | 'document' = 'photo';

  if (message.photo && message.photo.length > 0) {
    const best = largestPhoto(message.photo);
    if (!best) return;
    fileId = best.file_id;
    fileUniqueId = best.file_unique_id;
    fileType = 'photo';
  } else if (message.document) {
    const doc = message.document;
    const mime = (doc.mime_type ?? '').toLowerCase();
    const fname = (doc.file_name ?? '').toLowerCase();
    const isPdfOrImage =
      mime === 'application/pdf' ||
      mime.startsWith('image/') ||
      fname.endsWith('.pdf') ||
      /\.(png|jpe?g|webp|heic)$/i.test(fname);

    if (!isPdfOrImage) {
      await sendTelegramMessage(
        chatId,
        lang === 'uz'
          ? '📄 Iltimos, to‘lov chekini <b>rasm (skrinshot)</b> yoki <b>PDF fayl</b> ko‘rinishida yuboring.'
          : lang === 'en'
          ? '📄 Please send your payment receipt as an <b>image/screenshot</b> or a <b>PDF document</b>.'
          : '📄 Пожалуйста, отправьте чек об оплате в виде <b>фото (скриншота)</b> или <b>PDF-документа</b>.',
      );
      return;
    }

    if (typeof doc.file_size === 'number' && doc.file_size > 20 * 1024 * 1024) {
      await sendTelegramMessage(
        chatId,
        lang === 'uz'
          ? '⚠️ Fayl hajmi 20 MB dan oshmasligi kerak.'
          : lang === 'en'
          ? '⚠️ Receipt file must be under 20 MB.'
          : '⚠️ Файл чека слишком большой (максимум 20 МБ).',
      );
      return;
    }

    fileId = doc.file_id;
    fileUniqueId = doc.file_unique_id;
    fileType = 'document';
  } else {
    return;
  }

  // 1. Check for full UUID in receipt caption (strictly enforce order ownership)
  const uuidMatch = caption.match(
    /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i,
  );
  let targetOrder: OrderRow | null = null;
  if (uuidMatch) {
    const candidate = await findOrderById(uuidMatch[0]);
    if (candidate && canTelegramUserAccessOrder(candidate, userId)) {
      targetOrder = candidate;
    }
  }

  // 2. Check bound deep-link / recent order session for this Telegram user
  if (!targetOrder) {
    const bound = pendingReceiptOrderByUser.get(userId);
    if (bound && Date.now() <= bound.expiresAt) {
      const candidate = await findOrderById(bound.orderId);
      if (candidate && (candidate.status === 'pending' || candidate.status === 'processing')) {
        targetOrder = candidate;
      } else {
        pendingReceiptOrderByUser.delete(userId);
      }
    } else if (bound) {
      pendingReceiptOrderByUser.delete(userId);
    }
  }

  // 3. Look up open unpaid orders linked to this Telegram user (uid = tg:<userId> or customer_tg_user_id = userId)
  if (!targetOrder) {
    const openOrders = await findOpenOrdersForTelegramUser(userId);
    const prefixMatch = caption.match(/#?([0-9a-f]{8})\b/i);
    if (prefixMatch && openOrders.length > 0) {
      const prefixLower = prefixMatch[1].toLowerCase();
      const matched = openOrders.find((o) => o.id.toLowerCase().startsWith(prefixLower));
      if (matched) targetOrder = matched;
    }

    if (!targetOrder && openOrders.length === 1) {
      targetOrder = openOrders[0] ?? null;
    } else if (!targetOrder && openOrders.length > 1) {
      pendingReceiptMediaByUser.set(userId, {
        fileId,
        fileUniqueId,
        fileType,
        caption,
        expiresAt: Date.now() + 15 * 60 * 1000,
      });

      const rows = openOrders.slice(0, 6).map((ord) => [
        {
          text: `#${shortOrderId(ord.id)} — ${formatUzsTg(Number(ord.total_uzs))}`,
          callback_data: `rcpt_bind:${ord.id}`,
        },
      ]);
      await sendTelegramMessage(
        chatId,
        lang === 'uz'
          ? '🧾 Sizda bir nechta ochiq buyurtma bor. Qaysi buyurtma uchun chek yuborganingizni tanlang:'
          : lang === 'en'
          ? '🧾 You have multiple pending orders. Select which order this receipt is for:'
          : '🧾 У вас несколько открытых заказов. Выберите, к какому заказу относится этот чек:',
        { inline_keyboard: rows },
      );
      return;
    }
  }

  if (!targetOrder) {
    pendingReceiptMediaByUser.set(userId, {
      fileId,
      fileUniqueId,
      fileType,
      caption,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });
    await sendTelegramMessage(
      chatId,
      BOT_TEXT[lang].photoIgnoredCustomer,
      buildMiniAppReplyMarkup(null, lang),
    );
    return;
  }

  await processReceiptForOrder({
    orderId: targetOrder.id,
    fileId,
    fileUniqueId,
    fileType,
    caption,
    chatId,
    from: message.from,
    lang,
  });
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
    if (startArg.startsWith('pay_')) {
      const targetOrderId = startArg.slice('pay_'.length).trim();
      await handleCustomerPayDeepLink(chatId, message.from, lang, targetOrderId);
      return;
    }
    const deepLinkProductId = startArg.startsWith('product_')
      ? startArg.slice('product_'.length).trim()
      : null;

    await sendCustomerWelcome(chatId, lang, deepLinkProductId);
    return;
  }

  // Receipt upload via photo or PDF/image document (works Strictly via file_id, ZERO disk/R2 storage)
  if ((message.photo && message.photo.length > 0) || message.document) {
    await handleCustomerReceiptSubmission(message, lang);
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

async function handleOwnerPhotoCallback(query: TgCallbackQuery): Promise<void> {
  const chatId = query.message?.chat.id;
  if (!chatId || !isTelegramOwner(query.from.id)) {
    await answerCallbackQuery(query.id);
    return;
  }
  const cbData = (query.data ?? '').trim();
  if (cbData === 'owner_add_photos_done') {
    pendingOwnerPhotoTarget.delete(chatId);
    await answerCallbackQuery(query.id, 'Готово');
    await sendTelegramMessage(
      chatId,
      '✅ Добавление фото завершено. Можно публиковать товар в админке или отправить новый товар.',
    );
    return;
  }
  if (cbData.startsWith('owner_add_photos:')) {
    const productId = cbData.slice('owner_add_photos:'.length).trim();
    const { data: prod } = await supabase
      .from('products')
      .select('id,title,images')
      .eq('id', productId)
      .maybeSingle();
    if (!prod) {
      await answerCallbackQuery(query.id, 'Товар не найден', true);
      return;
    }
    const existingCount = Array.isArray((prod as { images?: unknown }).images)
      ? (prod as { images: unknown[] }).images.length
      : 0;
    const remaining = Math.max(0, MAX_IMAGES_PER_PRODUCT - existingCount);
    if (remaining <= 0) {
      await answerCallbackQuery(query.id, `Уже максимум (${MAX_IMAGES_PER_PRODUCT} фото)`, true);
      return;
    }
    const title = String((prod as { title?: string }).title ?? 'Товар');
    pendingOwnerPhotoTarget.set(chatId, {
      productId,
      title,
      expiresAt: Date.now() + 15 * 60 * 1000,
    });
    await answerCallbackQuery(query.id);
    await sendTelegramMessage(
      chatId,
      `📸 <b>Отправьте ещё фото для «${escapeHtml(title)}»</b> (можно до ${remaining} шт. по одному или альбомом).\nКогда закончите, нажмите «Готово» или отправьте /done.`,
      {
        inline_keyboard: [[{ text: '✅ Готово', callback_data: 'owner_add_photos_done' }]],
      },
    );
  }
}

/** Processes a single Telegram update (runs after we've already replied 200). */
async function handleTelegramUpdate(update: TgUpdate): Promise<void> {
  if (update.callback_query) {
    const cbChatId = update.callback_query.message?.chat.id ?? update.callback_query.from.id;
    trackTelegramSubscriber(update.callback_query.from, cbChatId);
    const cbData = (update.callback_query.data ?? '').trim();
    if (cbData.startsWith('qr_approve:') || cbData.startsWith('qr_reject:')) {
      await handleAdminReceiptCallback(update.callback_query);
      return;
    }
    if (cbData.startsWith('owner_broadcast')) {
      await handleOwnerBroadcastCallback(update.callback_query);
      return;
    }
    if (cbData.startsWith('owner_add_photos')) {
      await handleOwnerPhotoCallback(update.callback_query);
      return;
    }
    await handleTelegramCustomerCallback(update.callback_query);
    return;
  }

  const message = update.message;
  if (!message || !message.from) return;
  if (message.chat.type !== 'private') return;

  const userId = message.from.id;
  const chatId = message.chat.id;
  trackTelegramSubscriber(message.from, chatId);
  const rawText = (message.text ?? '').trim();

  // Owner preview toggle & secret upload unlock commands (/upload <secret> or /owner <secret>)
  if (rawText === '/customer' && (isConfiguredOwner(userId) || authorizedOwnerSessions.has(userId))) {
    ownerPreviewCustomerMode.add(userId);
    pendingSessions.delete(chatId);
    const lang = resolveCustomerLang(userId, message.from.language_code);
    await sendTelegramMessage(
      chatId,
      '👀 <b>Режим клиента включён.</b> Можно проверять каталог, AI и отправку чека.\nЧтобы вернуться к загрузке товаров на сайт, отправьте /owner',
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
    const now = Date.now();
    const failEntry = ownerSecretFailures.get(userId);
    if (failEntry && now <= failEntry.resetAt && failEntry.fails >= 5) {
      await sendTelegramMessage(
        chatId,
        '⏳ Слишком много неверных попыток. Повторите через 15 минут.',
      );
      return;
    }
    const providedSecret = secretCmdMatch[1].trim();
    if (config.telegramOwnerSecret && safeEqual(providedSecret, config.telegramOwnerSecret)) {
      ownerSecretFailures.delete(userId);
      ownerPreviewCustomerMode.delete(userId);
      authorizedOwnerSessions.set(userId, now + OWNER_SESSION_TTL_MS);
      await sendTelegramMessage(
        chatId,
        `🔐 <b>Владелец подтверждён!</b>\nОтправьте следующие фото и описание — они сразу попадут на сайт.\n\n${CAPTION_FORMAT_HELP}\n\n<i>Для возврата в режим покупателя отправьте /customer</i>`,
        { remove_keyboard: true },
      );
    } else {
      if (ownerSecretFailures.size > 2000) ownerSecretFailures.clear();
      if (!failEntry || now > failEntry.resetAt) {
        ownerSecretFailures.set(userId, { fails: 1, resetAt: now + 15 * 60 * 1000 });
      } else {
        failEntry.fails += 1;
      }
      await sendTelegramMessage(chatId, '⛔️ Неверный код доступа.');
    }
    return;
  }

  // Auto-detect owner (ADMIN_TELEGRAM_ID or unlocked via secret command)
  if (!isTelegramOwner(userId)) {
    await handleTelegramCustomerMessage(message);
    return;
  }

  // Allow owner to test /start pay_<orderId> deep links cleanly
  if (rawText.startsWith('/start pay_')) {
    const targetOrderId = rawText.slice('/start pay_'.length).trim();
    const lang = resolveCustomerLang(userId, message.from.language_code);
    await handleCustomerPayDeepLink(chatId, message.from, lang, targetOrderId);
    return;
  }

  if (message.document && (!message.photo || message.photo.length === 0)) {
    await sendTelegramMessage(
      chatId,
      '📸 Для добавления товара на сайт отправьте <b>фото</b> (не файл).\n<i>Чтобы протестировать отправку PDF-чека как покупатель, сначала включите режим /customer</i>',
    );
    return;
  }

  // --- Text messages & Q&A replies (Owner) -----------------------------------
  if (!message.photo || message.photo.length === 0) {
    const text = message.text ?? '';
    if (text.startsWith('/miniapp')) {
      const activeUrl = config.miniAppUrl || 'не задан (MINI_APP_URL)';
      await sendTelegramMessage(
        chatId,
        `🛍 <b>Настройка Mini App (кнопка «Открыть» в списке чатов)</b>\n\n` +
          `Текущий URL кнопки «Shop» внутри бота:\n<code>${escapeHtml(activeUrl)}</code>\n\n` +
          `Чтобы заработала кнопка <b>«Открыть»</b> прямо из списка чатов (на главном экране Telegram), укажите этот же URL в <b>@BotFather</b>:\n` +
          `1. Откройте @BotFather → <code>/mybots</code> → <code>@${escapeHtml(resolvedBotUsername || 'marvarid_gurlsbot')}</code>\n` +
          `2. <b>Bot Settings → Configure Mini App</b> (или <b>Edit Main Mini App</b>)\n` +
          `3. Вставьте точный адрес: <code>${escapeHtml(activeUrl)}</code>`,
      );
      return;
    }
    if (text.startsWith('/broadcast')) {
      const customText = text.replace(/^\/broadcast(?:@\w+)?\s*/i, '').trim();
      const messageText = customText || DEFAULT_UZ_RESTOCK_MESSAGE;
      if (messageText.length > BROADCAST_MAX_LENGTH) {
        await sendTelegramMessage(
          chatId,
          `⚠️ Сообщение слишком длинное (${messageText.length} символов). Максимум — ${BROADCAST_MAX_LENGTH}.`,
        );
        return;
      }
      const { chatIds, sources, diagnostics } = await collectBroadcastRecipients();
      if (chatIds.length === 0) {
        await sendTelegramMessage(
          chatId,
          'ℹ️ Пока нет сохранённых получателей для рассылки.\n' +
            `<i>Статус telegram_users: ${diagnostics.telegramUsersTableOk ? 'подключена (0 польз.)' : 'не создана'} | проверено заказов: ${diagnostics.ordersRowsScanned}</i>\n\n` +
            'Создайте таблицу <code>telegram_users</code> в Supabase (SQL в начале <code>backend/server.ts</code>), чтобы бот автоматически сохранял каждого пользователя после /start.',
        );
        return;
      }
      const token = crypto.randomBytes(8).toString('hex');
      if (pendingBroadcasts.size > 50) pendingBroadcasts.clear();
      pendingBroadcasts.set(token, { ownerChatId: chatId, text: messageText, createdAt: Date.now() });

      const tableHint = !diagnostics.telegramUsersTableOk
        ? '⚠️ Таблица <code>telegram_users</code> не создана в Supabase — видны только старые заказы.'
        : sources.telegramUsers === 0
        ? 'ℹ️ Таблица <code>telegram_users</code> подключена, но пуста (новые пользователи будут сохраняться после /start).'
        : '';

      await sendTelegramMessage(
        chatId,
        [
          `📣 <b>Подтверждение рассылки</b> (${chatIds.length} пол.)`,
          `<i>Источники: users=${sources.telegramUsers}, orders=${sources.orders} (из ${diagnostics.ordersRowsScanned} зак.), links=${sources.googleLinks}, active=${sources.memory}</i>`,
          tableHint,
          '',
          escapeHtml(messageText),
          '',
          customText
            ? 'Отправить это сообщение всем пользователям?'
            : '<i>Использован готовый узбекский текст о новом поступлении. Чтобы написать свой — отправьте</i> <code>/broadcast ваш текст</code>.',
        ]
          .filter((line) => line !== undefined)
          .join('\n'),
        {
          inline_keyboard: [
            [
              {
                text: `✅ Отправить (${chatIds.length})`,
                callback_data: `owner_broadcast_send:${token}`,
              },
              { text: '❌ Отмена', callback_data: `owner_broadcast_cancel:${token}` },
            ],
          ],
        },
      );
      return;
    }
    if (text.startsWith('/start') || text.startsWith('/help')) {
      pendingSessions.delete(chatId);
      await sendTelegramMessage(
        chatId,
        `👋 <b>Бот магазина Marvarid Girls (Владелец)</b>\n\n${CAPTION_FORMAT_HELP}\n\n` +
          `• <code>/broadcast</code> — рассылка всем пользователям (с готовым узбекским текстом или <code>/broadcast текст</code>)\n` +
          `• <code>/miniapp</code> — проверить URL для кнопки «Открыть» в @BotFather\n` +
          `• <code>/customer</code> — посмотреть бота глазами клиента или проверить оплату по QR`,
        { remove_keyboard: true },
      );
      return;
    }

    if (text.trim() === '/done' && pendingOwnerPhotoTarget.has(chatId)) {
      pendingOwnerPhotoTarget.delete(chatId);
      await sendTelegramMessage(chatId, '✅ Добавление фото завершено.');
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
// 9. PAYMENTS (Unified QR + Multi-Admin Receipt Verification)
// =============================================================================

type OrderStatus = 'pending' | 'processing' | 'paid' | 'shipped' | 'cancelled' | 'refunded';

interface AdminVerificationApproval {
  admin_id: string;
  admin_name: string;
  approved_at: string;
}

interface AdminVerificationMessageRef {
  chat_id: string;
  message_id: number;
}

interface AdminVerificationsState {
  required_admin_ids: string[];
  approvals: Record<string, AdminVerificationApproval>;
  rejected_by?: {
    admin_id: string;
    admin_name: string;
    rejected_at: string;
    reason?: string;
  } | null;
  admin_messages: Record<string, AdminVerificationMessageRef>;
  receipt_revision: number;
  last_file_unique_id?: string;
}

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
  customer_name?: string | null;
  phone?: string | null;
  delivery_method?: string | null;
  address?: string | null;
  promo_code?: string | null;
  discount_uzs?: number | null;
  items?: unknown;
  user_uid?: string | null;
  user_email?: string | null;
  receipt_file_id?: string | null;
  receipt_file_type?: string | null;
  receipt_caption?: string | null;
  customer_tg_chat_id?: number | null;
  customer_tg_user_id?: number | null;
  customer_tg_lang?: string | null;
  admin_verifications?: AdminVerificationsState | null;
  rejection_reason?: string | null;
  paid_at?: string | null;
  created_at?: string | null;
}

const ORDER_CORE_COLUMNS = new Set([
  'status',
  'payment_provider',
  'payment_transaction_id',
  'payment_create_time',
  'payment_perform_time',
  'payment_cancel_time',
  'payment_reason',
  'paid_at',
  'total_uzs',
]);

const ORDER_EXTENDED_RECEIPT_COLUMNS = new Set([
  'receipt_file_id',
  'receipt_file_type',
  'receipt_caption',
  'customer_tg_chat_id',
  'customer_tg_user_id',
  'customer_tg_lang',
  'admin_verifications',
  'rejection_reason',
]);

const PENDING_RECEIPT_ORDER_TTL_MS = 60 * 60 * 1000;
const pendingReceiptOrderByUser = new Map<number, { orderId: string; expiresAt: number }>();
const pendingReceiptMediaByUser = new Map<
  number,
  {
    fileId: string;
    fileUniqueId: string;
    fileType: 'photo' | 'document';
    caption: string;
    expiresAt: number;
  }
>();

/** In-memory resilience cache in case extended DB columns haven't been migrated via ALTER TABLE yet. */
const orderMetaFallbackCache = new Map<string, Partial<OrderRow>>();
let loggedMissingOrderColumnWarning = false;

/** Serializes concurrent operations (receipt submit, admin clicks, cancellation) per orderId. */
const orderActionLocks = new Map<string, Promise<unknown>>();
function withOrderLock<T>(orderId: string, fn: () => Promise<T>): Promise<T> {
  const prev = orderActionLocks.get(orderId) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  const cleanup = next.then(
    () => {
      if (orderActionLocks.get(orderId) === cleanup) {
        orderActionLocks.delete(orderId);
      }
    },
    () => {
      if (orderActionLocks.get(orderId) === cleanup) {
        orderActionLocks.delete(orderId);
      }
    },
  );
  orderActionLocks.set(orderId, cleanup);
  return next;
}

function shortOrderId(id: string): string {
  return id.length > 14 ? id.slice(0, 8).toUpperCase() : id;
}

function buildTelegramReceiptDeepLink(orderId: string): string | null {
  const uname = (resolvedBotUsername ?? config.telegramBotUsername ?? '').replace(/^@/, '').trim();
  if (!uname) return null;
  return `https://t.me/${uname}?start=pay_${encodeURIComponent(orderId)}`;
}

function mergeOrderWithFallbackCache(row: OrderRow): OrderRow {
  const extra = orderMetaFallbackCache.get(row.id);
  if (!extra) return row;
  return {
    ...extra,
    ...row,
    receipt_file_id: row.receipt_file_id ?? extra.receipt_file_id ?? null,
    receipt_file_type: row.receipt_file_type ?? extra.receipt_file_type ?? null,
    receipt_caption: row.receipt_caption ?? extra.receipt_caption ?? null,
    customer_tg_chat_id: row.customer_tg_chat_id ?? extra.customer_tg_chat_id ?? null,
    customer_tg_user_id: row.customer_tg_user_id ?? extra.customer_tg_user_id ?? null,
    customer_tg_lang: row.customer_tg_lang ?? extra.customer_tg_lang ?? null,
    admin_verifications: row.admin_verifications ?? extra.admin_verifications ?? null,
    rejection_reason: row.rejection_reason ?? extra.rejection_reason ?? null,
    customer_name: row.customer_name ?? extra.customer_name ?? null,
    phone: row.phone ?? extra.phone ?? null,
    delivery_method: row.delivery_method ?? extra.delivery_method ?? null,
    address: row.address ?? extra.address ?? null,
    promo_code: row.promo_code ?? extra.promo_code ?? null,
    discount_uzs: row.discount_uzs ?? extra.discount_uzs ?? null,
    items: row.items ?? extra.items ?? null,
    user_uid: row.user_uid ?? extra.user_uid ?? null,
    user_email: row.user_email ?? extra.user_email ?? null,
  };
}

function saveOrderFallbackMeta(orderId: string, patch: Record<string, unknown>): void {
  if (orderMetaFallbackCache.size > 2000) orderMetaFallbackCache.clear();
  const prev = orderMetaFallbackCache.get(orderId) ?? {};
  orderMetaFallbackCache.set(orderId, {
    ...prev,
    ...(patch as Partial<OrderRow>),
  });
}

function isMissingColumnError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const code = err.code ?? '';
  const msg = (err.message ?? '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('column') ||
    msg.includes('schema cache')
  );
}

function stripExtendedReceiptColumns(patch: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (!ORDER_EXTENDED_RECEIPT_COLUMNS.has(k)) {
      out[k] = v;
    }
  }
  return out;
}

function stripToCoreOrderColumns(patch: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) {
    if (ORDER_CORE_COLUMNS.has(k)) {
      out[k] = v;
    }
  }
  return out;
}

function warnMissingOrderColumnsOnce(detail: string): void {
  if (loggedMissingOrderColumnWarning) return;
  loggedMissingOrderColumnWarning = true;
  console.warn(
    `[supabase] Extended orders columns missing (${detail}). Using in-memory fallback for receipt metadata. Run the ALTER TABLE orders SQL from backend/server.ts comments.`,
  );
}

async function persistOrderMetaSilently(
  orderId: string,
  patch: Record<string, unknown>,
): Promise<void> {
  saveOrderFallbackMeta(orderId, patch);
  const { error } = await supabase.from('orders').update(patch).eq('id', orderId);
  if (error && isMissingColumnError(error)) {
    warnMissingOrderColumnsOnce(error.message);
    const coreOrLegacy = stripExtendedReceiptColumns(patch);
    if (Object.keys(coreOrLegacy).length > 0) {
      await supabase.from('orders').update(coreOrLegacy).eq('id', orderId);
    }
  }
}

function normalizeAdminVerifications(raw: unknown): AdminVerificationsState {
  if (!isRecord(raw)) {
    return {
      required_admin_ids: [...config.adminTelegramIds],
      approvals: {},
      rejected_by: null,
      admin_messages: {},
      receipt_revision: 0,
    };
  }

  const reqIds = Array.isArray(raw.required_admin_ids)
    ? raw.required_admin_ids.map(String).filter(Boolean)
    : [...config.adminTelegramIds];

  const approvals: Record<string, AdminVerificationApproval> = {};
  if (isRecord(raw.approvals)) {
    for (const [k, v] of Object.entries(raw.approvals)) {
      if (isRecord(v)) {
        approvals[k] = {
          admin_id: String(v.admin_id ?? k),
          admin_name: String(v.admin_name ?? `Admin ${k}`),
          approved_at: String(v.approved_at ?? ''),
        };
      }
    }
  }

  const adminMessages: Record<string, AdminVerificationMessageRef> = {};
  if (isRecord(raw.admin_messages)) {
    for (const [k, v] of Object.entries(raw.admin_messages)) {
      if (isRecord(v) && Number.isFinite(Number(v.message_id))) {
        adminMessages[k] = {
          chat_id: String(v.chat_id ?? k),
          message_id: Number(v.message_id),
        };
      }
    }
  }

  const rejectedBy = isRecord(raw.rejected_by)
    ? {
        admin_id: String(raw.rejected_by.admin_id ?? ''),
        admin_name: String(raw.rejected_by.admin_name ?? 'Admin'),
        rejected_at: String(raw.rejected_by.rejected_at ?? ''),
        reason:
          typeof raw.rejected_by.reason === 'string' ? raw.rejected_by.reason : undefined,
      }
    : null;

  return {
    required_admin_ids: reqIds.length > 0 ? reqIds : [...config.adminTelegramIds],
    approvals,
    rejected_by: rejectedBy,
    admin_messages: adminMessages,
    receipt_revision: Math.max(0, Math.floor(Number(raw.receipt_revision ?? 0) || 0)),
    last_file_unique_id:
      typeof raw.last_file_unique_id === 'string' ? raw.last_file_unique_id : undefined,
  };
}

const REQUIRED_ADMIN_APPROVALS = 1;

function getOrderVerificationProgress(order: Partial<OrderRow>): {
  approved_count: number;
  required_count: number;
  rejected: boolean;
  receipt_submitted: boolean;
} {
  const merged =
    order.id && orderMetaFallbackCache.has(order.id)
      ? ({ ...orderMetaFallbackCache.get(order.id), ...order } as Partial<OrderRow>)
      : order;
  const verif = normalizeAdminVerifications(merged.admin_verifications);
  const approvedCount = Object.keys(verif.approvals).length;
  return {
    approved_count: Math.min(approvedCount, REQUIRED_ADMIN_APPROVALS),
    required_count: REQUIRED_ADMIN_APPROVALS,
    rejected: Boolean(verif.rejected_by),
    receipt_submitted: Boolean(merged.receipt_file_id) || verif.receipt_revision > 0,
  };
}

function formatReadableAddressForTg(rawAddress?: string | null): string {
  if (!rawAddress || rawAddress.trim() === '') return '—';
  const marker = ' || MAP: ';
  const idx = rawAddress.indexOf(marker);
  if (idx === -1) return escapeHtml(rawAddress);
  const textPart = rawAddress.slice(0, idx).trim();
  const mapUrl = rawAddress.slice(idx + marker.length).trim();
  if (mapUrl.startsWith('https://')) {
    return `${escapeHtml(textPart)} (<a href="${escapeHtml(mapUrl)}">📍 карта</a>)`;
  }
  return escapeHtml(textPart || rawAddress);
}

function formatOrderItemsForTg(rawItems: unknown, maxLines = 12): string {
  if (!Array.isArray(rawItems) || rawItems.length === 0) return '• —';
  const valid = rawItems.filter(isRecord);
  const lines = valid.slice(0, maxLines).map((item) => {
    const title = escapeHtml(String(item.title ?? 'Товар').slice(0, 60));
    const size = escapeHtml(String(item.size ?? ''));
    const qty = Math.max(1, Number(item.quantity ?? 1) || 1);
    const unitPrice = Math.max(0, Number(item.priceUzs ?? 0) || 0);
    return `• ${title} (${size} × ${qty}) — ${formatUzsTg(unitPrice * qty)}`;
  });
  if (valid.length > maxLines) {
    lines.push(`• … и ещё ${valid.length - maxLines} поз.`);
  }
  return lines.join('\n');
}

function formatOrderSummaryHtml(order: OrderRow, headerHtml: string): string {
  const deliveryLabel =
    order.delivery_method === 'pickup' ? 'Самовывоз (Шайхантахур)' : 'Яндекс Доставка';
  const promoLine = order.promo_code
    ? `\n🎟 <b>Промокод:</b> ${escapeHtml(order.promo_code)} (−${formatUzsTg(Number(order.discount_uzs ?? 0))})`
    : '';
  const accountLabel = order.user_email
    ? escapeHtml(order.user_email)
    : order.user_uid
    ? escapeHtml(order.user_uid)
    : '—';

  return (
    `${headerHtml}\n` +
    `🆔 ID: <code>${escapeHtml(order.id)}</code>\n` +
    `👤 <b>Покупатель:</b> ${escapeHtml(order.customer_name ?? 'Покупатель')}\n` +
    `📞 <b>Телефон:</b> <code>${escapeHtml(order.phone ?? '—')}</code>\n` +
    `🚚 <b>Доставка:</b> ${deliveryLabel}\n` +
    `📍 <b>Адрес:</b> ${formatReadableAddressForTg(order.address)}\n` +
    `🔐 <b>Аккаунт:</b> ${accountLabel}${promoLine}\n` +
    `💳 <b>Оплата:</b> Единый QR-код (${escapeHtml(order.payment_provider ?? 'qr')})\n\n` +
    `🛍 <b>Состав заказа:</b>\n${formatOrderItemsForTg(order.items)}\n\n` +
    `💰 <b>Итого: ${formatUzsTg(Number(order.total_uzs))}</b>`
  );
}

function buildAdminReceiptCaptionHtml(
  order: OrderRow,
  verif: AdminVerificationsState,
  fromUser?: TgUser | null,
): string {
  const required = verif.required_admin_ids;
  const approvalList = Object.values(verif.approvals);
  const approvedCount = approvalList.length;
  const isAccepted = approvedCount >= REQUIRED_ADMIN_APPROVALS;

  const senderLabel = fromUser
    ? `${escapeHtml([fromUser.first_name, fromUser.last_name].filter(Boolean).join(' ') || 'Клиент')}${
        fromUser.username ? ` (@${escapeHtml(fromUser.username)})` : ''
      }`
    : order.customer_tg_user_id
    ? `TG ID ${order.customer_tg_user_id}`
    : 'Клиент';

  const statusLines = required.map((adminId) => {
    const app = verif.approvals[adminId];
    if (app) return `✅ ${escapeHtml(app.admin_name)} (${escapeHtml(adminId)})`;
    if (verif.rejected_by?.admin_id === adminId) {
      return `❌ ${escapeHtml(verif.rejected_by.admin_name)} (${escapeHtml(adminId)}) — отклонён`;
    }
    return isAccepted
      ? `➖ Админ <code>${escapeHtml(adminId)}</code>`
      : `⏳ Админ <code>${escapeHtml(adminId)}</code>`;
  });

  for (const extraApproval of approvalList) {
    if (!required.includes(extraApproval.admin_id)) {
      statusLines.push(
        `✅ ${escapeHtml(extraApproval.admin_name)} (${escapeHtml(extraApproval.admin_id)})`,
      );
    }
  }

  let headline = `🧾 <b>Чек оплаты (рев. #${verif.receipt_revision}) · Заказ #${escapeHtml(
    shortOrderId(order.id),
  )}</b>`;
  if (verif.rejected_by) {
    headline = `❌ <b>ЧЕК ОТКЛОНЁН (${escapeHtml(
      verif.rejected_by.admin_name,
    )}) · Заказ #${escapeHtml(shortOrderId(order.id))}</b>`;
  } else if (isAccepted) {
    const firstApprover = approvalList[0]?.admin_name ?? 'Admin';
    headline = `✅ <b>ОПЛАТА ПОДТВЕРЖДЕНА (${escapeHtml(firstApprover)}) · Заказ #${escapeHtml(
      shortOrderId(order.id),
    )}</b>`;
  }

  const captionNote = order.receipt_caption
    ? `\n💬 <i>Подпись к чеку:</i> ${escapeHtml(order.receipt_caption.slice(0, 140))}`
    : '';

  return (
    `${headline}\n` +
    `🆔 <code>${escapeHtml(order.id)}</code>\n` +
    `👤 <b>Клиент:</b> ${escapeHtml(order.customer_name ?? 'Покупатель')} · 📞 <code>${escapeHtml(
      order.phone ?? '—',
    )}</code>\n` +
    `📲 <b>Отправил чек:</b> ${senderLabel}${captionNote}\n` +
    `💰 <b>Сумма к оплате: ${formatUzsTg(Number(order.total_uzs))}</b>\n\n` +
    `🛍 ${formatOrderItemsForTg(order.items, 6).replace(/\n/g, '\n')}\n\n` +
    `🔐 <b>Проверка админами (${Math.min(approvedCount, REQUIRED_ADMIN_APPROVALS)}/${REQUIRED_ADMIN_APPROVALS} · достаточно 1 подтверждения):</b>\n` +
    statusLines.join('\n')
  );
}

function buildAdminVerificationMarkup(orderId: string, revision: number): Record<string, unknown> {
  return {
    inline_keyboard: [
      [
        { text: '✅ Подтвердить', callback_data: `qr_approve:${orderId}:${revision}` },
        { text: '❌ Отклонить', callback_data: `qr_reject:${orderId}:${revision}` },
      ],
    ],
  };
}

function buildCustomerQrInstructionHtml(order: OrderRow, lang: BotLang): string {
  const shortId = escapeHtml(shortOrderId(order.id));
  const totalStr = formatUzsTg(Number(order.total_uzs));
  const card = escapeHtml(config.unifiedQrCardNumber);

  if (lang === 'uz') {
    return (
      `💳 <b>Buyurtma #${shortId} · Yagona QR-kod orqali to‘lov</b>\n\n` +
      `💰 To‘lov summasi: <b>${totalStr}</b>\n` +
      `💳 QR biznes-karta: <code>${card}</code>\n` +
      `🆔 Buyurtma ID: <code>${escapeHtml(order.id)}</code>\n\n` +
      `Istalgan bank yoki to‘lov ilovasida (Click, Payme, Uzum, Paynet va b.) QR-kod orqali to‘lov qiling va <b>chek rasmini (skrinshot) yoki PDF-faylni shu chatga yuboring</b>.\n\n` +
      `⏳ Administrator chekni tasdiqlagach, buyurtma holati avtomatik «To‘langan»ga o‘zgaradi.`
    );
  }
  if (lang === 'en') {
    return (
      `💳 <b>Order #${shortId} · Unified QR Payment</b>\n\n` +
      `💰 Amount due: <b>${totalStr}</b>\n` +
      `💳 QR Business Card: <code>${card}</code>\n` +
      `🆔 Order ID: <code>${escapeHtml(order.id)}</code>\n\n` +
      `Pay via Unified QR Code in any banking or payment app, then <b>send your receipt screenshot or PDF file directly into this chat</b>.\n\n` +
      `⏳ Once a store admin confirms your receipt, your order will be marked as Paid automatically.`
    );
  }
  return (
    `💳 <b>Заказ #${shortId} · Оплата по Единому QR-коду</b>\n\n` +
    `💰 Сумма к оплате: <b>${totalStr}</b>\n` +
    `💳 Карта по QR: <code>${card}</code>\n` +
    `🆔 ID заказа: <code>${escapeHtml(order.id)}</code>\n\n` +
    `Оплатите по Единому QR-коду в любом банковском или платёжном приложении и <b>отправьте фото (скриншот) или PDF-файл чека прямо в этот чат</b>.\n\n` +
    `⏳ Заказ перейдёт в статус «Оплачен», как только администратор подтвердит чек.`
  );
}

async function notifyAdminsNewOrder(order: OrderRow): Promise<void> {
  const shortId = escapeHtml(shortOrderId(order.id));
  const msgHtml =
    `${formatOrderSummaryHtml(
      order,
      `🆕 <b>Новый заказ #${shortId}</b>`,
    )}\n\n⏳ <i>Оплата по Единому QR-коду — ожидается чек от покупателя.</i>`;

  const results = await Promise.allSettled(
    config.adminTelegramIds.map((adminId) => sendTelegramMessageWithResult(adminId, msgHtml)),
  );

  results.forEach((res, idx) => {
    const adminId = config.adminTelegramIds[idx];
    if (res.status === 'fulfilled' && !res.value.ok) {
      console.warn(`[orders] Could not notify admin ${adminId} about order ${order.id}: ${res.value.error}`);
    }
  });
}

async function notifyAdminsOrderCancelled(
  order: OrderRow,
  actorLabel: string,
): Promise<void> {
  const merged = mergeOrderWithFallbackCache(order);
  const verif = normalizeAdminVerifications(merged.admin_verifications);

  // Remove stale inline buttons on any existing receipt messages for this order
  const msgRefs = Object.values(verif.admin_messages);
  if (msgRefs.length > 0) {
    const updatedCaption =
      `🚫 <b>ЗАКАЗ ОТМЕНЁН (${escapeHtml(actorLabel)}) · #${escapeHtml(
        shortOrderId(order.id),
      )}</b>\n` +
      `🆔 <code>${escapeHtml(order.id)}</code>\n` +
      `💰 Сумма: ${formatUzsTg(Number(order.total_uzs))}`;
    await Promise.allSettled(
      msgRefs.map((ref) =>
        editTelegramMediaCaptionAndMarkup(ref.chat_id, ref.message_id, updatedCaption, {
          inline_keyboard: [],
        }),
      ),
    );
  }

  const notice =
    `🚫 <b>Заказ #${escapeHtml(shortOrderId(order.id))} отменён</b> (${escapeHtml(actorLabel)})\n` +
    `👤 ${escapeHtml(order.customer_name ?? 'Покупатель')} · 💰 ${formatUzsTg(
      Number(order.total_uzs),
    )}\n` +
    `📦 Товары возвращены на склад.`;

  await Promise.allSettled(
    config.adminTelegramIds.map((adminId) => sendTelegramMessageWithResult(adminId, notice)),
  );
}

async function findOpenOrdersForTelegramUser(tgUserId: number): Promise<OrderRow[]> {
  const uid = `tg:${tgUserId}`;
  const seen = new Map<string, OrderRow>();

  const { data: byUid } = await supabase
    .from('orders')
    .select('*')
    .eq('user_uid', uid)
    .in('status', ['pending', 'processing'])
    .order('created_at', { ascending: false })
    .limit(10);

  if (Array.isArray(byUid)) {
    for (const r of byUid as OrderRow[]) {
      seen.set(r.id, mergeOrderWithFallbackCache(r));
    }
  }

  // Also check fallback cache for orders bound via /start pay_<orderId>
  for (const [id, meta] of orderMetaFallbackCache.entries()) {
    if (meta.customer_tg_user_id === tgUserId && !seen.has(id)) {
      const row = await findOrderById(id);
      if (row && (row.status === 'pending' || row.status === 'processing')) {
        seen.set(id, row);
      }
    }
  }

  return [...seen.values()];
}

async function processReceiptForOrder(params: {
  orderId: string;
  fileId: string;
  fileUniqueId: string;
  fileType: 'photo' | 'document';
  caption: string;
  chatId: number;
  from: TgUser;
  lang: BotLang;
}): Promise<void> {
  await withOrderLock(params.orderId, async () => {
    const current = await findOrderById(params.orderId);
    if (!current) {
      await sendTelegramMessage(params.chatId, BOT_TEXT[params.lang].photoIgnoredCustomer);
      return;
    }

    const shortId = shortOrderId(current.id);
    if (current.status === 'paid' || current.status === 'shipped') {
      await sendTelegramMessage(
        params.chatId,
        params.lang === 'uz'
          ? `✅ <b>#${escapeHtml(shortId)}</b> buyurtmasi allaqachon to‘langan.`
          : params.lang === 'en'
          ? `✅ Order <b>#${escapeHtml(shortId)}</b> is already marked as Paid.`
          : `✅ Заказ <b>#${escapeHtml(shortId)}</b> уже оплачен.`,
      );
      return;
    }

    if (current.status === 'cancelled' || current.status === 'refunded') {
      await sendTelegramMessage(
        params.chatId,
        params.lang === 'uz'
          ? `❌ <b>#${escapeHtml(shortId)}</b> buyurtmasi bekor qilingan. Yangi buyurtma bering.`
          : params.lang === 'en'
          ? `❌ Order <b>#${escapeHtml(shortId)}</b> was cancelled. Please place a new order.`
          : `❌ Заказ <b>#${escapeHtml(shortId)}</b> отменён. Оформите новый заказ на сайте.`,
      );
      return;
    }

    const prevVerif = normalizeAdminVerifications(current.admin_verifications);

    // Guard against duplicate re-sending of the exact same Telegram media file
    if (
      prevVerif.last_file_unique_id &&
      prevVerif.last_file_unique_id === params.fileUniqueId
    ) {
      const doneCount = prevVerif.required_admin_ids.filter((id) =>
        Boolean(prevVerif.approvals[id]),
      ).length;
      await sendTelegramMessage(
        params.chatId,
        params.lang === 'uz'
          ? `ℹ️ Bu chek allaqachon qabul qilingan (${doneCount}/${prevVerif.required_admin_ids.length} tasdiqlash).`
          : params.lang === 'en'
          ? `ℹ️ This receipt was already received (${doneCount}/${prevVerif.required_admin_ids.length} approvals).`
          : `ℹ️ Этот чек уже получен и проверяется (${doneCount}/${prevVerif.required_admin_ids.length} подтверждений).`,
      );
      return;
    }

    // Clear inline buttons on old admin receipt messages if customer re-uploaded a new screenshot/PDF
    const previousMsgRefs = Object.values(prevVerif.admin_messages);
    if (previousMsgRefs.length > 0) {
      await Promise.allSettled(
        previousMsgRefs.map((ref) =>
          editTelegramMediaCaptionAndMarkup(
            ref.chat_id,
            ref.message_id,
            `🔄 <b>Заменён новым чеком</b> · Заказ #${escapeHtml(shortId)}`,
            { inline_keyboard: [] },
          ),
        ),
      );
    }

    const nextRevision = prevVerif.receipt_revision + 1;
    const nextVerif: AdminVerificationsState = {
      required_admin_ids: [...config.adminTelegramIds],
      approvals: {},
      rejected_by: null,
      admin_messages: {},
      receipt_revision: nextRevision,
      last_file_unique_id: params.fileUniqueId,
    };

    const patch: Record<string, unknown> = {
      status: 'processing',
      receipt_file_id: params.fileId,
      receipt_file_type: params.fileType,
      receipt_caption: params.caption || null,
      customer_tg_chat_id: params.chatId,
      customer_tg_user_id: params.from.id,
      customer_tg_lang: params.lang,
      admin_verifications: nextVerif,
      rejection_reason: null,
    };

    const updatedOrder = await updateOrderResilient(current.id, patch);
    const enrichedOrder: OrderRow = {
      ...current,
      ...updatedOrder,
      receipt_file_id: params.fileId,
      receipt_file_type: params.fileType,
      receipt_caption: params.caption || null,
      customer_tg_chat_id: params.chatId,
      customer_tg_user_id: params.from.id,
      customer_tg_lang: params.lang,
      admin_verifications: nextVerif,
    };

    const captionHtml = buildAdminReceiptCaptionHtml(enrichedOrder, nextVerif, params.from);
    const replyMarkup = buildAdminVerificationMarkup(current.id, nextRevision);

    // Strictly forward by file_id ONLY (NO file download, NO disk/R2/DB binary storage)
    const sendResults = await Promise.allSettled(
      nextVerif.required_admin_ids.map(async (adminId) => {
        const res = await sendReceiptMediaByFileId(
          adminId,
          params.fileId,
          params.fileType,
          captionHtml,
          replyMarkup,
        );
        return { adminId, res };
      }),
    );

    let deliveredCount = 0;
    for (const item of sendResults) {
      if (item.status === 'fulfilled' && item.value.res.ok && item.value.res.messageId) {
        deliveredCount += 1;
        nextVerif.admin_messages[item.value.adminId] = {
          chat_id: item.value.adminId,
          message_id: item.value.res.messageId,
        };
      }
    }

    await persistOrderMetaSilently(current.id, {
      admin_verifications: nextVerif,
    });

    if (deliveredCount === 0) {
      await sendTelegramMessage(
        params.chatId,
        params.lang === 'uz'
          ? '⚠️ Chek saqlandi, lekin adminlar bilan bog‘lanib bo‘lmadi. Iltimos, +998 33 571 11 12 raqamiga xabar bering.'
          : params.lang === 'en'
          ? '⚠️ Receipt saved, but admin chats are temporarily unreachable. Please contact +998 33 571 11 12.'
          : '⚠️ Чек получен, но не удалось доставить уведомление в чат администраторов. Свяжитесь с нами: +998 33 571 11 12.',
      );
      return;
    }

    await sendTelegramMessage(
      params.chatId,
      params.lang === 'uz'
        ? `✅ <b>Buyurtma #${escapeHtml(shortId)} uchun chek qabul qilindi!</b>\n\nChek administratorlarga (0/${REQUIRED_ADMIN_APPROVALS}) yuborildi. Tasdiqlangach sizga shu yerga xabar keladi.`
        : params.lang === 'en'
        ? `✅ <b>Receipt received for Order #${escapeHtml(shortId)}!</b>\n\nForwarded to store admins (0/${REQUIRED_ADMIN_APPROVALS} approved). You will be notified here once verified.`
        : `✅ <b>Чек по заказу #${escapeHtml(shortId)} принят!</b>\n\nОн отправлен администраторам (0/${REQUIRED_ADMIN_APPROVALS}). Как только администратор подтвердит оплату, мы сразу сообщим вам сюда.`,
    );
  });
}

async function handleAdminReceiptCallback(query: TgCallbackQuery): Promise<void> {
  const adminUserId = query.from.id;
  if (!isConfiguredOwner(adminUserId)) {
    await answerCallbackQuery(
      query.id,
      '⛔️ Только авторизованные администраторы могут подтверждать оплату.',
      true,
    );
    return;
  }

  const rawData = (query.data ?? '').trim();
  const isApprove = rawData.startsWith('qr_approve:');
  const isReject = rawData.startsWith('qr_reject:');
  if (!isApprove && !isReject) {
    await answerCallbackQuery(query.id);
    return;
  }

  const parts = rawData.split(':');
  const orderId = (parts[1] ?? '').trim();
  const parsedRev = Number(parts[2] ?? 0);
  if (!orderId || !Number.isSafeInteger(parsedRev) || parsedRev < 0) {
    await answerCallbackQuery(query.id, 'Некорректные данные заказа', true);
    return;
  }
  const targetRevision = parsedRev;

  const adminKey = String(adminUserId);
  const adminName =
    [query.from.first_name, query.from.last_name].filter(Boolean).join(' ').trim() ||
    (query.from.username ? `@${query.from.username}` : `Admin ${adminKey}`);

  await withOrderLock(orderId, async () => {
    const order = await findOrderById(orderId);
    if (!order) {
      if (query.message) {
        await clearTelegramInlineKeyboard(query.message.chat.id, query.message.message_id);
      }
      await answerCallbackQuery(query.id, '❌ Заказ не найден.', true);
      return;
    }

    const verif = normalizeAdminVerifications(order.admin_verifications);

    if (order.status === 'paid' || order.status === 'shipped') {
      if (query.message) {
        await clearTelegramInlineKeyboard(query.message.chat.id, query.message.message_id);
      }
      await answerCallbackQuery(query.id, '✅ Заказ уже подтверждён и оплачен.', true);
      return;
    }

    if (order.status === 'cancelled' || order.status === 'refunded') {
      if (query.message) {
        await clearTelegramInlineKeyboard(query.message.chat.id, query.message.message_id);
      }
      await answerCallbackQuery(query.id, '🚫 Заказ уже отменён.', true);
      return;
    }

    if (verif.receipt_revision > 0 && targetRevision !== verif.receipt_revision) {
      if (query.message) {
        await clearTelegramInlineKeyboard(query.message.chat.id, query.message.message_id);
      }
      await answerCallbackQuery(
        query.id,
        '⚠️ Покупатель отправил более новый чек. Проверьте последнее сообщение.',
        true,
      );
      return;
    }

    if (!verif.required_admin_ids.includes(adminKey)) {
      verif.required_admin_ids.push(adminKey);
    }

    const shortId = shortOrderId(order.id);
    const customerChatId =
      order.customer_tg_chat_id ??
      order.customer_tg_user_id ??
      (order.user_uid?.startsWith('tg:') ? Number(order.user_uid.slice(3)) : null);
    const customerLang: BotLang =
      order.customer_tg_lang === 'uz' || order.customer_tg_lang === 'en'
        ? order.customer_tg_lang
        : 'ru';

    if (isApprove) {
      if (verif.approvals[adminKey]) {
        await answerCallbackQuery(query.id, '✅ Вы уже подтвердили этот чек.', false);
        return;
      }

      verif.approvals[adminKey] = {
        admin_id: adminKey,
        admin_name: adminName,
        approved_at: new Date().toISOString(),
      };

      const approvedCount = Object.keys(verif.approvals).length;
      const isAccepted = approvedCount >= REQUIRED_ADMIN_APPROVALS;

      if (isAccepted) {
        const nowMs = Date.now();
        const nowIso = new Date(nowMs).toISOString();
        const updated = await transitionOrderFlexible(order.id, ['processing', 'pending'], {
          status: 'paid',
          paid_at: nowIso,
          payment_perform_time: nowMs,
          admin_verifications: verif,
        });

        if (!updated) {
          await answerCallbackQuery(query.id, '⚠️ Статус заказа уже изменился.', true);
          return;
        }

        await answerCallbackQuery(
          query.id,
          `🎉 Оплата подтверждена (${adminName})! Заказ #${shortId} принят.`,
          false,
        );

        const finalCaption = buildAdminReceiptCaptionHtml(updated, verif);
        await Promise.allSettled(
          Object.values(verif.admin_messages).map((ref) =>
            editTelegramMediaCaptionAndMarkup(ref.chat_id, ref.message_id, finalCaption, {
              inline_keyboard: [],
            }),
          ),
        );

        if (customerChatId && Number.isFinite(customerChatId)) {
          pendingReceiptOrderByUser.delete(customerChatId);
          await sendTelegramMessage(
            customerChatId,
            customerLang === 'uz'
              ? `🎉 <b>Buyurtma #${escapeHtml(shortId)} uchun to‘lov tasdiqlandi!</b>\n\nAdministrator chekni tasdiqladi (${escapeHtml(adminName)}). Tez orada buyurtmangizni yuboramiz!`
              : customerLang === 'en'
              ? `🎉 <b>Payment for Order #${escapeHtml(shortId)} is confirmed!</b>\n\nAdmin verified your receipt (${escapeHtml(adminName)}). We are preparing your order now!`
              : `🎉 <b>Оплата заказа #${escapeHtml(shortId)} подтверждена!</b>\n\nАдминистратор подтвердил ваш чек (${escapeHtml(adminName)}). Мы уже собираем ваш заказ!`,
          );
        }
        return;
      }

      await updateOrderResilient(order.id, {
        status: 'processing',
        admin_verifications: verif,
      });

      await answerCallbackQuery(
        query.id,
        `✅ Подтверждено (${approvedCount}/${REQUIRED_ADMIN_APPROVALS}).`,
        false,
      );

      const progressCaption = buildAdminReceiptCaptionHtml(order, verif);
      const markup = buildAdminVerificationMarkup(order.id, verif.receipt_revision || 1);
      await Promise.allSettled(
        Object.values(verif.admin_messages).map((ref) =>
          editTelegramMediaCaptionAndMarkup(ref.chat_id, ref.message_id, progressCaption, markup),
        ),
      );
      return;
    }

    // Reject path: cancel order, restore stock, clear buttons, notify all admins + customer
    const rejectReason = `Отклонён администратором ${adminName}`;
    verif.rejected_by = {
      admin_id: adminKey,
      admin_name: adminName,
      rejected_at: new Date().toISOString(),
      reason: rejectReason,
    };

    const cancelled = await transitionOrderFlexible(order.id, ['processing', 'pending'], {
      status: 'cancelled',
      payment_cancel_time: Date.now(),
      rejection_reason: rejectReason,
      admin_verifications: verif,
    });

    if (!cancelled) {
      await answerCallbackQuery(query.id, '⚠️ Статус заказа уже изменился.', true);
      return;
    }

    await restoreStockForOrderItems(cancelled.items ?? order.items);
    cachedCatalogSnapshot = null;

    await answerCallbackQuery(
      query.id,
      `❌ Чек отклонён. Заказ #${shortId} отменён, товары возвращены на склад.`,
      false,
    );

    const rejectedCaption = buildAdminReceiptCaptionHtml(cancelled, verif);
    await Promise.allSettled(
      Object.values(verif.admin_messages).map((ref) =>
        editTelegramMediaCaptionAndMarkup(ref.chat_id, ref.message_id, rejectedCaption, {
          inline_keyboard: [],
        }),
      ),
    );

    if (customerChatId && Number.isFinite(customerChatId)) {
      pendingReceiptOrderByUser.delete(customerChatId);
      await sendTelegramMessage(
        customerChatId,
        customerLang === 'uz'
          ? `❌ <b>Buyurtma #${escapeHtml(shortId)} bo‘yicha to‘lov cheki rad etildi.</b>\n\nBuyurtma bekor qilindi. Savollar bo‘lsa: +998 33 571 11 12 / +998 33 571 11 13.`
          : customerLang === 'en'
          ? `❌ <b>Payment receipt for Order #${escapeHtml(shortId)} was declined.</b>\n\nThe order has been cancelled. For help contact: +998 33 571 11 12.`
          : `❌ <b>Чек по заказу #${escapeHtml(shortId)} отклонён.</b>\n\nЗаказ отменён, товары возвращены на склад. Если произошла ошибка, свяжитесь с нами: +998 33 571 11 12 или оформите новый заказ.`,
      );
    }
  });
}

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

/** Fetches an order by id (including extended items/contact/verification columns); returns null if not found. */
async function findOrderById(orderId: string): Promise<OrderRow | null> {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('id', orderId)
    .maybeSingle();
  if (error) {
    if (error.code === '22P02') return null; // invalid uuid / bigint syntax
    throw new Error(`Supabase order lookup failed: ${error.message}`);
  }
  return data ? mergeOrderWithFallbackCache(data as OrderRow) : null;
}

async function updateOrderResilient(
  orderId: string,
  patch: Record<string, unknown>,
): Promise<OrderRow> {
  saveOrderFallbackMeta(orderId, patch);
  const { data, error } = await supabase
    .from('orders')
    .update(patch)
    .eq('id', orderId)
    .select('*')
    .single();

  if (!error && data) {
    return mergeOrderWithFallbackCache(data as OrderRow);
  }

  if (error && isMissingColumnError(error)) {
    warnMissingOrderColumnsOnce(error.message);
    const corePatch = stripToCoreOrderColumns(patch);
    const { data: fallbackData, error: fallbackErr } = await supabase
      .from('orders')
      .update(corePatch)
      .eq('id', orderId)
      .select('*')
      .single();
    if (fallbackErr || !fallbackData) {
      throw new Error(`Supabase order update failed: ${fallbackErr?.message ?? error.message}`);
    }
    return mergeOrderWithFallbackCache(fallbackData as OrderRow);
  }

  throw new Error(`Supabase order update failed: ${error?.message ?? 'Unknown error'}`);
}

async function transitionOrderFlexible(
  orderId: string,
  expectedStatuses: OrderStatus[],
  patch: Record<string, unknown>,
): Promise<OrderRow | null> {
  saveOrderFallbackMeta(orderId, patch);
  const { data, error } = await supabase
    .from('orders')
    .update(patch)
    .eq('id', orderId)
    .in('status', expectedStatuses)
    .select('*');

  if (!error) {
    const rows = data as unknown as OrderRow[] | null;
    return rows && rows.length > 0 ? mergeOrderWithFallbackCache(rows[0] as OrderRow) : null;
  }

  if (isMissingColumnError(error)) {
    warnMissingOrderColumnsOnce(error.message);
    const corePatch = stripToCoreOrderColumns(patch);
    const { data: fallbackData, error: fallbackErr } = await supabase
      .from('orders')
      .update(corePatch)
      .eq('id', orderId)
      .in('status', expectedStatuses)
      .select('*');
    if (fallbackErr) {
      throw new Error(`Supabase order update failed: ${fallbackErr.message}`);
    }
    const rows = fallbackData as unknown as OrderRow[] | null;
    return rows && rows.length > 0 ? mergeOrderWithFallbackCache(rows[0] as OrderRow) : null;
  }

  throw new Error(`Supabase order update failed: ${error.message}`);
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
  return transitionOrderFlexible(orderId, [expectedStatus], patch);
}

// =============================================================================
// 10. EXPRESS APP
// =============================================================================

const app = express();
app.set('trust proxy', 1); // Render sits behind a reverse proxy
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

// Baseline HTTP security headers
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  next();
});

// Prevent mobile/WebView HTTP caching on dynamic admin & auth endpoints
app.use(['/api/admin', '/api/auth', '/api/my'], (_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  next();
});

const ALLOWED_CORS_ORIGINS = new Set<string>();
if (config.allowedOrigin) {
  for (const item of config.allowedOrigin.split(',')) {
    const cleaned = item.trim().replace(/\/+$/, '');
    if (cleaned) ALLOWED_CORS_ORIGINS.add(cleaned);
  }
}
if (config.miniAppUrl) {
  try {
    ALLOWED_CORS_ORIGINS.add(new URL(config.miniAppUrl).origin);
  } catch {
    // ignore malformed MINI_APP_URL
  }
}
if (process.env.NODE_ENV !== 'production') {
  ALLOWED_CORS_ORIGINS.add('http://localhost:3000');
  ALLOWED_CORS_ORIGINS.add('http://127.0.0.1:3000');
}

// Strict CORS allowlist for configured frontend & Telegram Mini App origins
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Vary', 'Origin');
  const origin = req.header('origin');
  const normalizedReqOrigin = origin?.replace(/\/+$/, '');
  if (normalizedReqOrigin && ALLOWED_CORS_ORIGINS.has(normalizedReqOrigin)) {
    res.setHeader('Access-Control-Allow-Origin', normalizedReqOrigin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, x-admin-key, X-Telegram-Init-Data, X-Telegram-Google-Link',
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

const ORDER_ACCOUNT_WINDOW_MS = 10 * 60 * 1000;
const ORDER_ACCOUNT_MAX_PER_WINDOW = 4;
const ORDER_ACCOUNT_COOLDOWN_MS = 12 * 1000;
const MAX_ACTIVE_UNPAID_ORDERS_PER_USER = 3;
const orderAccountHits = new Map<
  string,
  { count: number; resetAt: number; lastOrderAt: number }
>();

// =============================================================================
// AUTHENTICATION HELPERS (Firebase Google ID Tokens & Telegram Mini App InitData)
// =============================================================================

interface VerifiedUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  provider: 'google' | 'telegram';
  googleLinked?: boolean;
  googleUid?: string;
}

interface TgGoogleLinkPayload {
  tgUid: string;
  googleUid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  iat: number;
  exp: number;
}

interface TgGoogleLinkSession {
  tgUid: string;
  tgUserId: number;
  expiresAt: number;
  completed?: {
    linkToken: string;
    googleUid: string;
    email: string;
    displayName: string;
    photoURL?: string;
  };
}

const TG_GOOGLE_LINK_TTL_SEC = 90 * 24 * 60 * 60;
const tgGoogleLinkSessions = new Map<string, TgGoogleLinkSession>();
const verifiedTgGoogleLinksByTgUid = new Map<
  string,
  {
    googleUid: string;
    email: string;
    displayName: string;
    photoURL?: string;
    linkToken: string;
    expiresAt: number;
  }
>();

interface StoredTgGoogleLink {
  googleUid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  linkToken: string;
  expiresAt: number;
}

let tgGoogleLinksTableUnavailable = false;

async function upsertTgGoogleLinkInSupabase(
  tgUid: string,
  record: StoredTgGoogleLink,
): Promise<void> {
  if (tgGoogleLinksTableUnavailable) return;
  try {
    const { error } = await supabase.from('telegram_google_links').upsert(
      {
        tg_uid: tgUid,
        google_uid: record.googleUid,
        email: record.email,
        display_name: record.displayName,
        photo_url: record.photoURL ?? null,
        link_token: record.linkToken,
        expires_at: new Date(record.expiresAt).toISOString(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'tg_uid' },
    );
    if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
      tgGoogleLinksTableUnavailable = true;
    }
  } catch {
    // Non-fatal fallback to signed token + memory map
  }
}

async function getTgGoogleLinkFromSupabase(tgUid: string): Promise<StoredTgGoogleLink | null> {
  if (tgGoogleLinksTableUnavailable) return null;
  try {
    const { data, error } = await supabase
      .from('telegram_google_links')
      .select('google_uid,email,display_name,photo_url,link_token,expires_at')
      .eq('tg_uid', tgUid)
      .maybeSingle();

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        tgGoogleLinksTableUnavailable = true;
      }
      return null;
    }
    if (!data || typeof data.email !== 'string' || typeof data.google_uid !== 'string') {
      return null;
    }
    const expiresAt = Date.parse(String(data.expires_at ?? ''));
    if (Number.isFinite(expiresAt) && expiresAt <= Date.now()) {
      return null;
    }
    const nowSec = Math.floor(Date.now() / 1000);
    const displayName =
      typeof data.display_name === 'string' && data.display_name.trim()
        ? data.display_name.trim()
        : data.email.split('@')[0] || 'Customer';
    const photoURL =
      typeof data.photo_url === 'string' && data.photo_url.startsWith('https://')
        ? data.photo_url
        : undefined;
    const validExp = Number.isFinite(expiresAt)
      ? expiresAt
      : Date.now() + TG_GOOGLE_LINK_TTL_SEC * 1000;
    const linkToken =
      typeof data.link_token === 'string' && verifyTgGoogleLinkToken(data.link_token, tgUid)
        ? data.link_token
        : signTgGoogleLinkToken({
            tgUid,
            googleUid: data.google_uid,
            email: data.email,
            displayName,
            ...(photoURL ? { photoURL } : {}),
            iat: nowSec,
            exp: Math.floor(validExp / 1000),
          });
    const record: StoredTgGoogleLink = {
      googleUid: data.google_uid,
      email: data.email,
      displayName,
      ...(photoURL ? { photoURL } : {}),
      linkToken,
      expiresAt: validExp,
    };
    verifiedTgGoogleLinksByTgUid.set(tgUid, record);
    return record;
  } catch {
    return null;
  }
}

async function deleteTgGoogleLinkFromSupabase(tgUid: string): Promise<void> {
  if (tgGoogleLinksTableUnavailable) return;
  try {
    const { error } = await supabase
      .from('telegram_google_links')
      .delete()
      .eq('tg_uid', tgUid);
    if (error && (error.code === '42P01' || error.code === 'PGRST205')) {
      tgGoogleLinksTableUnavailable = true;
    }
  } catch {
    // Non-fatal
  }
}

function getTgGoogleLinkSecret(): Buffer {
  return crypto
    .createHmac('sha256', 'marvarid-tg-google-link-key-v1')
    .update(config.telegramBotToken)
    .digest();
}

function signTgGoogleLinkToken(payload: TgGoogleLinkPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getTgGoogleLinkSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyTgGoogleLinkToken(token: string, expectedTgUid: string): TgGoogleLinkPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;
    const expectedSig = crypto
      .createHmac('sha256', getTgGoogleLinkSecret())
      .update(encoded)
      .digest('base64url');
    if (!safeEqual(sig, expectedSig)) return null;
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8'),
    ) as Partial<TgGoogleLinkPayload>;
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      !parsed ||
      typeof parsed.tgUid !== 'string' ||
      parsed.tgUid !== expectedTgUid ||
      typeof parsed.googleUid !== 'string' ||
      !parsed.googleUid ||
      typeof parsed.email !== 'string' ||
      !parsed.email.includes('@') ||
      typeof parsed.exp !== 'number' ||
      parsed.exp <= nowSec
    ) {
      return null;
    }
    return {
      tgUid: parsed.tgUid,
      googleUid: parsed.googleUid,
      email: parsed.email,
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : 'Customer',
      ...(typeof parsed.photoURL === 'string' ? { photoURL: parsed.photoURL } : {}),
      iat: Number(parsed.iat ?? nowSec),
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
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
      firebase?: { sign_in_provider?: string };
    };

    if (header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== config.firebaseProjectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${config.firebaseProjectId}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string') return null;
    if (
      payload.firebase?.sign_in_provider &&
      payload.firebase.sign_in_provider !== 'google.com'
    ) {
      return null;
    }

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
    if (tgUser) {
      const linkHeader = (req.header('x-telegram-google-link') ?? '').trim();
      const verifiedLink = linkHeader
        ? verifyTgGoogleLinkToken(linkHeader, tgUser.uid)
        : null;
      if (verifiedLink) {
        tgUser.googleLinked = true;
        tgUser.googleUid = verifiedLink.googleUid;
        tgUser.email = verifiedLink.email;
        tgUser.emailVerified = true;
        if (!verifiedTgGoogleLinksByTgUid.has(tgUser.uid)) {
          verifiedTgGoogleLinksByTgUid.set(tgUser.uid, {
            googleUid: verifiedLink.googleUid,
            email: verifiedLink.email,
            displayName: verifiedLink.displayName,
            ...(verifiedLink.photoURL ? { photoURL: verifiedLink.photoURL } : {}),
            linkToken: linkHeader,
            expiresAt: verifiedLink.exp * 1000,
          });
        }
      } else {
        const memLink = verifiedTgGoogleLinksByTgUid.get(tgUser.uid);
        if (memLink && memLink.expiresAt > Date.now()) {
          tgUser.googleLinked = true;
          tgUser.googleUid = memLink.googleUid;
          tgUser.email = memLink.email;
          tgUser.emailVerified = true;
        } else {
          const dbLink = await getTgGoogleLinkFromSupabase(tgUser.uid);
          if (dbLink) {
            tgUser.googleLinked = true;
            tgUser.googleUid = dbLink.googleUid;
            tgUser.email = dbLink.email;
            tgUser.emailVerified = true;
          }
        }
      }
      return tgUser;
    }
  }
  return null;
}

function isAdminEmailAddress(email?: string | null): boolean {
  if (!email) return false;
  return config.adminEmails.includes(email.trim().toLowerCase());
}

/** Admin auth guard: allows verified admin Google token (browser Bearer or Telegram-linked Google), or ADMIN_API_KEY, with brute-force lockout. */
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

    // 2. Check verified Firebase ID token OR verified Telegram+Google-linked session for authorized admin email
    const verifiedUser = await extractVerifiedUser(req);
    if (
      verifiedUser &&
      verifiedUser.email &&
      verifiedUser.emailVerified &&
      isAdminEmailAddress(verifiedUser.email)
    ) {
      failedAdminAuthMap.delete(ip);
      next();
      return;
    }

    // 3. Reject unauthorized requests
    if (failedAdminAuthMap.size > 5000) failedAdminAuthMap.clear();
    if (!lockout || now > lockout.resetAt) {
      failedAdminAuthMap.set(ip, { fails: 1, resetAt: now + 15 * 60 * 1000 });
    } else {
      lockout.fails += 1;
    }
    res.status(401).json({ ok: false, error: 'Unauthorized: admin authentication required' });
  })().catch(next);
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRODUCT_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;

interface PromoRow {
  id: string;
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  expires_at: string;
  active: boolean;
  description: string;
}

let cachedPromosSnapshot: { rows: PromoRow[]; expiresAt: number } | null = null;
const PROMO_CACHE_TTL_MS = 60_000;

function isPromoActiveAndUnexpired(expiresAt: unknown): boolean {
  if (typeof expiresAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
    return true;
  }
  const endOfDayMs = Date.parse(`${expiresAt}T23:59:59Z`);
  return !Number.isFinite(endOfDayMs) || endOfDayMs >= Date.now();
}

async function getCachedActivePromos(): Promise<PromoRow[]> {
  const now = Date.now();
  if (cachedPromosSnapshot && now < cachedPromosSnapshot.expiresAt) {
    return cachedPromosSnapshot.rows.filter((p) => p.active && isPromoActiveAndUnexpired(p.expires_at));
  }
  const { data, error } = await supabase
    .from('promo_codes')
    .select('id,code,type,value,expires_at,active,description')
    .eq('active', true)
    .order('created_at', { ascending: false });

  if (error || !Array.isArray(data)) {
    return [];
  }
  const rows = (data as PromoRow[]).filter((p) => p.active && isPromoActiveAndUnexpired(p.expires_at));
  cachedPromosSnapshot = { rows, expiresAt: now + PROMO_CACHE_TTL_MS };
  return rows;
}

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

/** Public active, unexpired promo codes (cached 60s). */
app.get(
  '/api/promos',
  asyncHandler(async (_req, res) => {
    const promos = await getCachedActivePromos();
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    res.status(200).json({ ok: true, promos });
  }),
);

/** Authenticated checkout: creates a pending order in Supabase tied to the verified user and deducts stock. */
app.post(
  '/api/orders',
  orderCreateLimiter,
  asyncHandler(async (req, res) => {
    const verifiedUser = await extractVerifiedUser(req);
    if (!verifiedUser) {
      res.status(401).json({
        ok: false,
        error: 'Для оформления заказа необходимо войти через Google-аккаунт (защита от ботов).',
      });
      return;
    }

    const hasVerifiedGoogle =
      verifiedUser.emailVerified &&
      Boolean(verifiedUser.email) &&
      (verifiedUser.provider === 'google' || verifiedUser.googleLinked === true);

    if (!hasVerifiedGoogle) {
      res.status(401).json({
        ok: false,
        error:
          'Для оформления заказа подтвердите Google-аккаунт (защита от ботов действует и на сайте, и в Telegram).',
      });
      return;
    }

    const rateKeys = [verifiedUser.uid];
    if (verifiedUser.googleUid && verifiedUser.googleUid !== verifiedUser.uid) {
      rateKeys.push(`g:${verifiedUser.googleUid}`);
    }

    // Per-account anti-bot cooldown & burst limit (covers both Telegram UID and linked Google UID)
    const nowMs = Date.now();
    for (const rk of rateKeys) {
      const acctEntry = orderAccountHits.get(rk);
      if (acctEntry && nowMs <= acctEntry.resetAt) {
        if (nowMs - acctEntry.lastOrderAt < ORDER_ACCOUNT_COOLDOWN_MS) {
          res.status(429).json({
            ok: false,
            error: 'Пожалуйста, подождите 10–15 секунд перед оформлением следующего заказа.',
          });
          return;
        }
        if (acctEntry.count >= ORDER_ACCOUNT_MAX_PER_WINDOW) {
          res.status(429).json({
            ok: false,
            error: 'Превышен лимит заказов за 10 минут. Попробуйте чуть позже.',
          });
          return;
        }
      }
    }

    const body = isRecord(req.body) ? req.body : {};
    const customerName = typeof body.customerName === 'string' ? body.customerName.trim().slice(0, 120) : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim().slice(0, 30) : '';
    const deliveryMethod = body.deliveryMethod === 'pickup' ? 'pickup' : 'courier';
    const address = typeof body.address === 'string' ? body.address.trim().slice(0, 300) : '';
    const paymentProvider = typeof body.paymentProvider === 'string' ? body.paymentProvider : 'qr';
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
        size: String(item.size ?? '').trim().slice(0, 32),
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

    // Anti-bot cap: prevent accumulating unpaid orders to drain inventory (per user_uid and per verified Google email)
    const { count: activeUnpaidByUid, error: activeCountErr } = await supabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('user_uid', verifiedUser.uid)
      .in('status', ['pending', 'processing']);

    if (
      !activeCountErr &&
      typeof activeUnpaidByUid === 'number' &&
      activeUnpaidByUid >= MAX_ACTIVE_UNPAID_ORDERS_PER_USER
    ) {
      res.status(429).json({
        ok: false,
        error:
          'У вас уже есть 3 неоплаченных заказа. Оплатите или отмените один из них в профиле перед новым заказом.',
      });
      return;
    }

    if (verifiedUser.email) {
      const { count: activeUnpaidByEmail, error: activeEmailErr } = await supabase
        .from('orders')
        .select('id', { count: 'exact', head: true })
        .eq('user_email', verifiedUser.email)
        .in('status', ['pending', 'processing']);

      if (
        !activeEmailErr &&
        typeof activeUnpaidByEmail === 'number' &&
        activeUnpaidByEmail >= MAX_ACTIVE_UNPAID_ORDERS_PER_USER
      ) {
        res.status(429).json({
          ok: false,
          error:
            'На этот Google-аккаунт уже оформлено 3 неоплаченных заказа. Оплатите или отмените один из них.',
        });
        return;
      }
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
      const ageSizesMap = isRecord(prod.age_sizes) ? prod.age_sizes : {};
      const matchedSizeKey = Object.prototype.hasOwnProperty.call(ageSizesMap, reqItem.size)
        ? reqItem.size
        : Object.keys(ageSizesMap).find(
            (k) => k.toLowerCase() === reqItem.size.toLowerCase(),
          ) ?? reqItem.size;
      const available = Number(ageSizesMap[matchedSizeKey] ?? 0);
      if (available < reqItem.quantity) {
        res.status(409).json({
          ok: false,
          error: `Insufficient stock for ${prod.title} (${matchedSizeKey})`,
        });
        return;
      }
      subtotalUzs += Number(prod.price_uzs) * reqItem.quantity;
      verifiedItems.push({
        productId: prod.id,
        title: prod.title,
        size: matchedSizeKey,
        quantity: reqItem.quantity,
        priceUzs: Number(prod.price_uzs),
      });
    }

    // Record validated order attempt in per-account anti-bot tracker
    if (orderAccountHits.size > 5000) orderAccountHits.clear();
    for (const rk of rateKeys) {
      const prevEntry = orderAccountHits.get(rk);
      if (!prevEntry || nowMs > prevEntry.resetAt) {
        orderAccountHits.set(rk, {
          count: 1,
          resetAt: nowMs + ORDER_ACCOUNT_WINDOW_MS,
          lastOrderAt: nowMs,
        });
      } else {
        prevEntry.count += 1;
        prevEntry.lastOrderAt = nowMs;
      }
    }

    // Promo calculation (strictly active + unexpired promos)
    let discountUzs = 0;
    if (promoCode) {
      const activePromos = await getCachedActivePromos();
      const matchedPromo = activePromos.find((p) => p.code.toUpperCase() === promoCode);
      if (matchedPromo) {
        discountUzs =
          matchedPromo.type === 'percent'
            ? Math.round((subtotalUzs * Number(matchedPromo.value)) / 100)
            : Math.min(Number(matchedPromo.value), subtotalUzs);
      }
    }

    // Delivery is via Yandex Delivery (paid by customer at Yandex rate) or free pickup
    const deliveryFeeUzs = 0;
    const totalUzs = Math.max(0, subtotalUzs - discountUzs + deliveryFeeUzs);
    const providerKey = paymentProvider.toLowerCase();
    const initialVerif: AdminVerificationsState = {
      required_admin_ids: [...config.adminTelegramIds],
      approvals: {},
      rejected_by: null,
      admin_messages: {},
      receipt_revision: 0,
    };

    const tgUserId =
      verifiedUser.provider === 'telegram' && verifiedUser.uid.startsWith('tg:')
        ? Number(verifiedUser.uid.slice(3)) || null
        : null;

    const legacyPayload = {
      total_uzs: totalUzs,
      status: 'pending',
      payment_provider: providerKey,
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
      ...(tgUserId ? { customer_tg_chat_id: tgUserId, customer_tg_user_id: tgUserId } : {}),
      admin_verifications: initialVerif,
    };

    let insertedOrder: Record<string, unknown> | null = null;
    const { data: orderData, error: orderErr } = await supabase
      .from('orders')
      .insert(fullPayload)
      .select('*')
      .single();

    if (orderErr) {
      // Fallback 1: without extended receipt/user columns if not migrated yet
      const { data: legacyData, error: legacyErr } = await supabase
        .from('orders')
        .insert({
          ...legacyPayload,
          user_uid: verifiedUser.uid,
          user_email: verifiedUser.email,
        })
        .select('*')
        .single();

      if (!legacyErr && legacyData) {
        insertedOrder = legacyData as Record<string, unknown>;
      } else {
        const { data: legacyDataNoUser, error: legacyNoUserErr } = await supabase
          .from('orders')
          .insert(legacyPayload)
          .select('*')
          .single();

        if (!legacyNoUserErr && legacyDataNoUser) {
          insertedOrder = legacyDataNoUser as Record<string, unknown>;
        } else {
          // Fallback 2: minimal initial SQL schema
          const { data: fallbackOrder, error: fallbackErr } = await supabase
            .from('orders')
            .insert({
              total_uzs: totalUzs,
              status: 'pending',
              payment_provider: providerKey,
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
    saveOrderFallbackMeta(orderId, {
      customer_name: customerName,
      phone,
      delivery_method: deliveryMethod,
      address,
      promo_code: promoCode ?? null,
      discount_uzs: discountUzs,
      items: verifiedItems,
      user_uid: verifiedUser.uid,
      user_email: verifiedUser.email,
      ...(tgUserId ? { customer_tg_chat_id: tgUserId, customer_tg_user_id: tgUserId } : {}),
      admin_verifications: initialVerif,
    });

    const fullOrderRow: OrderRow = mergeOrderWithFallbackCache({
      ...(insertedOrder as unknown as OrderRow),
      id: orderId,
      total_uzs: totalUzs,
      status: 'pending',
      payment_provider: providerKey,
      customer_name: customerName,
      phone,
      delivery_method: deliveryMethod,
      address,
      promo_code: promoCode ?? null,
      discount_uzs: discountUzs,
      items: verifiedItems,
      user_uid: verifiedUser.uid,
      user_email: verifiedUser.email,
      admin_verifications: initialVerif,
    });

    const telegramReceiptUrl = buildTelegramReceiptDeepLink(orderId);
    const verificationProgress = getOrderVerificationProgress(fullOrderRow);

    // Immediately notify ALL configured admins with complete order details
    void notifyAdminsNewOrder(fullOrderRow);

    // If created inside Telegram Mini App, auto-bind session & send QR payment prompt directly in bot DM
    if (tgUserId) {
      pendingReceiptOrderByUser.set(tgUserId, {
        orderId,
        expiresAt: Date.now() + PENDING_RECEIPT_ORDER_TTL_MS,
      });
      const tgLang = resolveCustomerLang(tgUserId);
      void sendTelegramMessage(
        tgUserId,
        buildCustomerQrInstructionHtml(fullOrderRow, tgLang),
        buildCustomerReplyKeyboard(tgLang),
      );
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
        telegram_receipt_url: telegramReceiptUrl,
        qr_card_number: config.unifiedQrCardNumber,
        verification_progress: verificationProgress,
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
    const enriched = ((data ?? []) as OrderRow[]).map((raw) => {
      const merged = mergeOrderWithFallbackCache(raw);
      return {
        ...merged,
        telegram_receipt_url: buildTelegramReceiptDeepLink(merged.id),
        qr_card_number: config.unifiedQrCardNumber,
        verification_progress: getOrderVerificationProgress(merged),
      };
    });
    res.status(200).json({ ok: true, orders: enriched });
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
    if (!UUID_RE.test(orderId)) {
      res.status(400).json({ ok: false, error: 'Invalid order ID' });
      return;
    }

    const result = await withOrderLock(orderId, async () => {
      const existing = await findOrderById(orderId);
      if (!existing) {
        return { status: 404 as const, error: 'Order not found' };
      }

      const ownsByUid = Boolean(existing.user_uid && existing.user_uid === verifiedUser.uid);
      const ownsByEmail = Boolean(
        !existing.user_uid &&
          verifiedUser.email &&
          existing.user_email &&
          existing.user_email.toLowerCase() === verifiedUser.email.toLowerCase(),
      );
      if (!ownsByUid && !ownsByEmail) {
        return { status: 403 as const, error: 'You cannot cancel another customer order' };
      }
      if (existing.status !== 'pending' && existing.status !== 'processing') {
        return { status: 409 as const, error: 'Only unpaid orders can be cancelled' };
      }

      const updated = await transitionOrderFlexible(orderId, ['pending', 'processing'], {
        status: 'cancelled',
        payment_cancel_time: Date.now(),
      });

      if (!updated) {
        return { status: 409 as const, error: 'Order could not be cancelled (status changed)' };
      }

      await restoreStockForOrderItems(existing.items);
      cachedCatalogSnapshot = null;

      void notifyAdminsOrderCancelled(updated, 'покупателем в личном кабинете');
      return { status: 200 as const, order: updated };
    });

    if (result.status !== 200) {
      res.status(result.status).json({ ok: false, error: result.error });
      return;
    }
    res.status(200).json({ ok: true, order: result.order });
  }),
);

/** Telegram Mini App Google Auth: start a one-time external browser link session. */
app.post(
  '/api/auth/tg-link-start',
  orderLookupLimiter,
  asyncHandler(async (req, res) => {
    const tgInitData = (req.header('x-telegram-init-data') ?? '').trim();
    const tgUser = tgInitData ? verifyTelegramWebAppInitData(tgInitData) : null;
    if (!tgUser) {
      res.status(401).json({ ok: false, error: 'Valid Telegram Mini App session required' });
      return;
    }

    const now = Date.now();
    if (tgGoogleLinkSessions.size > 2000) {
      for (const [k, s] of tgGoogleLinkSessions.entries()) {
        if (s.expiresAt <= now) tgGoogleLinkSessions.delete(k);
      }
      if (tgGoogleLinkSessions.size > 2000) tgGoogleLinkSessions.clear();
    }

    const code = crypto.randomBytes(24).toString('base64url');
    const expiresInSec = 600;
    tgGoogleLinkSessions.set(code, {
      tgUid: tgUser.uid,
      tgUserId: Number(tgUser.uid.slice(3)) || 0,
      expiresAt: now + expiresInSec * 1000,
    });

    res.status(200).json({ ok: true, code, expiresInSec });
  }),
);

/** External browser: complete Google sign-in and bind verified Google account to Telegram session. */
app.post(
  '/api/auth/tg-link-complete',
  orderLookupLimiter,
  asyncHandler(async (req, res) => {
    const authHeader = req.header('authorization') ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const fbUser = token ? await verifyFirebaseIdToken(token) : null;
    if (!fbUser || !fbUser.email || !fbUser.emailVerified) {
      res.status(401).json({
        ok: false,
        error: 'Please sign in with a verified Google account first.',
      });
      return;
    }

    const body = isRecord(req.body) ? req.body : {};
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    if (!code) {
      res.status(400).json({ ok: false, error: 'Missing linking code' });
      return;
    }

    const session = tgGoogleLinkSessions.get(code);
    if (!session) {
      res.status(404).json({ ok: false, error: 'Verification link not found or expired' });
      return;
    }
    if (Date.now() > session.expiresAt) {
      tgGoogleLinkSessions.delete(code);
      res.status(410).json({ ok: false, error: 'Verification link expired. Request a new one.' });
      return;
    }

    const rawDisplayName =
      typeof body.displayName === 'string' && body.displayName.trim()
        ? body.displayName.trim().slice(0, 120)
        : fbUser.email.split('@')[0] || 'Customer';
    const rawPhotoUrl =
      typeof body.photoURL === 'string' && body.photoURL.startsWith('https://')
        ? body.photoURL.trim().slice(0, 500)
        : undefined;

    const nowSec = Math.floor(Date.now() / 1000);
    const linkToken = signTgGoogleLinkToken({
      tgUid: session.tgUid,
      googleUid: fbUser.uid,
      email: fbUser.email,
      displayName: rawDisplayName,
      ...(rawPhotoUrl ? { photoURL: rawPhotoUrl } : {}),
      iat: nowSec,
      exp: nowSec + TG_GOOGLE_LINK_TTL_SEC,
    });

    session.completed = {
      linkToken,
      googleUid: fbUser.uid,
      email: fbUser.email,
      displayName: rawDisplayName,
      ...(rawPhotoUrl ? { photoURL: rawPhotoUrl } : {}),
    };

    if (verifiedTgGoogleLinksByTgUid.size > 10_000) verifiedTgGoogleLinksByTgUid.clear();
    const linkRecord: StoredTgGoogleLink = {
      ...session.completed,
      expiresAt: Date.now() + TG_GOOGLE_LINK_TTL_SEC * 1000,
    };
    verifiedTgGoogleLinksByTgUid.set(session.tgUid, linkRecord);
    void upsertTgGoogleLinkInSupabase(session.tgUid, linkRecord);

    res.status(200).json({
      ok: true,
      email: fbUser.email,
      displayName: rawDisplayName,
      ...(rawPhotoUrl ? { photoURL: rawPhotoUrl } : {}),
    });
  }),
);

/** Telegram Mini App: poll/check whether Google account linking is completed. */
app.get(
  '/api/auth/tg-link-status',
  orderLookupLimiter,
  asyncHandler(async (req, res) => {
    const tgInitData = (req.header('x-telegram-init-data') ?? '').trim();
    const tgUser = tgInitData ? verifyTelegramWebAppInitData(tgInitData) : null;
    if (!tgUser) {
      res.status(401).json({ ok: false, error: 'Valid Telegram Mini App session required' });
      return;
    }

    const code = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    if (code) {
      const session = tgGoogleLinkSessions.get(code);
      if (session && session.tgUid === tgUser.uid && session.completed) {
        res.status(200).json({
          ok: true,
          linked: true,
          isAdmin: isAdminEmailAddress(session.completed.email),
          ...session.completed,
        });
        return;
      }
    }

    const linkHeader = (req.header('x-telegram-google-link') ?? '').trim();
    const verifiedHeader = linkHeader ? verifyTgGoogleLinkToken(linkHeader, tgUser.uid) : null;
    if (verifiedHeader) {
      const rehydrated: StoredTgGoogleLink = {
        googleUid: verifiedHeader.googleUid,
        email: verifiedHeader.email,
        displayName: verifiedHeader.displayName,
        ...(verifiedHeader.photoURL ? { photoURL: verifiedHeader.photoURL } : {}),
        linkToken: linkHeader,
        expiresAt: verifiedHeader.exp * 1000,
      };
      verifiedTgGoogleLinksByTgUid.set(tgUser.uid, rehydrated);
      void upsertTgGoogleLinkInSupabase(tgUser.uid, rehydrated);

      res.status(200).json({
        ok: true,
        linked: true,
        isAdmin: isAdminEmailAddress(verifiedHeader.email),
        linkToken: linkHeader,
        googleUid: verifiedHeader.googleUid,
        email: verifiedHeader.email,
        displayName: verifiedHeader.displayName,
        ...(verifiedHeader.photoURL ? { photoURL: verifiedHeader.photoURL } : {}),
      });
      return;
    }

    const memLink = verifiedTgGoogleLinksByTgUid.get(tgUser.uid);
    if (memLink && memLink.expiresAt > Date.now()) {
      res.status(200).json({
        ok: true,
        linked: true,
        isAdmin: isAdminEmailAddress(memLink.email),
        linkToken: memLink.linkToken,
        googleUid: memLink.googleUid,
        email: memLink.email,
        displayName: memLink.displayName,
        ...(memLink.photoURL ? { photoURL: memLink.photoURL } : {}),
      });
      return;
    }

    const dbLink = await getTgGoogleLinkFromSupabase(tgUser.uid);
    if (dbLink) {
      res.status(200).json({
        ok: true,
        linked: true,
        isAdmin: isAdminEmailAddress(dbLink.email),
        linkToken: dbLink.linkToken,
        googleUid: dbLink.googleUid,
        email: dbLink.email,
        displayName: dbLink.displayName,
        ...(dbLink.photoURL ? { photoURL: dbLink.photoURL } : {}),
      });
      return;
    }

    res.status(200).json({ ok: true, linked: false, isAdmin: false });
  }),
);

/** Returns backend-verified auth & admin status for the current session (browser Firebase or Telegram-linked Google). */
app.get(
  '/api/auth/me',
  orderLookupLimiter,
  asyncHandler(async (req, res) => {
    const verifiedUser = await extractVerifiedUser(req);
    const isAdmin = Boolean(
      verifiedUser?.email &&
        verifiedUser.emailVerified &&
        isAdminEmailAddress(verifiedUser.email),
    );
    res.status(200).json({
      ok: true,
      authenticated: Boolean(verifiedUser),
      email: verifiedUser?.email ?? null,
      isAdmin,
    });
  }),
);

/** Telegram Mini App: unlink verified Google account from current Telegram session. */
app.post(
  '/api/auth/tg-link-unlink',
  orderLookupLimiter,
  asyncHandler(async (req, res) => {
    const tgInitData = (req.header('x-telegram-init-data') ?? '').trim();
    const tgUser = tgInitData ? verifyTelegramWebAppInitData(tgInitData) : null;
    if (!tgUser) {
      res.status(401).json({ ok: false, error: 'Valid Telegram Mini App session required' });
      return;
    }
    verifiedTgGoogleLinksByTgUid.delete(tgUser.uid);
    await deleteTgGoogleLinkFromSupabase(tgUser.uid);
    res.status(200).json({ ok: true });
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
    const focusedProduct = isRecord(body.product)
      ? {
          id: String(body.product.id ?? '').slice(0, 64),
          title: String(body.product.title ?? '').slice(0, 140),
          category: String(body.product.category ?? '').slice(0, 60),
          priceUzs: Number(body.product.priceUzs ?? 0) || 0,
          ageSizes: isRecord(body.product.ageSizes)
            ? Object.fromEntries(
                Object.entries(body.product.ageSizes)
                  .slice(0, 12)
                  .map(([k, v]) => [String(k).slice(0, 20), Math.max(0, Number(v ?? 0) || 0)]),
              )
            : {},
        }
      : null;
    const history = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .filter(isRecord)
          .map((h) => ({
            role: h.role === 'model' ? 'model' : 'user',
            text: String(h.text ?? '').slice(0, 300),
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
      ? body.catalog
          .slice(0, 30)
          .filter(isRecord)
          .map((c) => ({
            id: String(c.id ?? '').slice(0, 64),
            title: String(c.title ?? '').slice(0, 140),
            category: String(c.category ?? '').slice(0, 60),
            priceUzs: Number(c.priceUzs ?? 0) || 0,
            ageSizes: isRecord(c.ageSizes)
              ? Object.fromEntries(
                  Object.entries(c.ageSizes)
                    .slice(0, 12)
                    .map(([k, v]) => [String(k).slice(0, 20), Math.max(0, Number(v ?? 0) || 0)]),
                )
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

/** Public order payment status check (returns sanitized, non-sensitive status fields only). */
app.get(
  '/api/orders/:id',
  orderLookupLimiter,
  asyncHandler(async (req, res) => {
    const orderId = String(req.params.id ?? '').trim();
    if (!UUID_RE.test(orderId)) {
      res.status(404).json({ ok: false, error: 'Order not found' });
      return;
    }
    const order = await findOrderById(orderId);
    if (!order) {
      res.status(404).json({ ok: false, error: 'Order not found' });
      return;
    }
    const progress = getOrderVerificationProgress(order);
    res.status(200).json({
      ok: true,
      order: {
        id: order.id,
        status: order.status,
        payment_provider: order.payment_provider,
        total_uzs: order.total_uzs,
        receipt_submitted: progress.receipt_submitted,
        verification_progress: progress,
        telegram_receipt_url: buildTelegramReceiptDeepLink(order.id),
        qr_card_number: config.unifiedQrCardNumber,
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
    const productId = String(req.params.id ?? '').trim();
    if (!PRODUCT_ID_RE.test(productId)) {
      res.status(400).json({ ok: false, error: 'Invalid product ID' });
      return;
    }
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
      const sanitizedSizes: Record<string, number> = {};
      for (const [rawKey, rawVal] of Object.entries(body.ageSizes).slice(0, 20)) {
        const cleanKey = rawKey.trim().slice(0, 32);
        if (!cleanKey) continue;
        const numVal = Math.floor(Number(rawVal));
        sanitizedSizes[cleanKey] =
          Number.isFinite(numVal) && numVal >= 0 ? Math.min(numVal, 100_000) : 0;
      }
      if (Object.keys(sanitizedSizes).length > 0) {
        patch.age_sizes = sanitizedSizes;
      }
    }
    if (typeof body.title === 'string' && body.title.trim() !== '') {
      patch.title = body.title.trim().slice(0, 200);
    }
    if (typeof body.category === 'string' && body.category.trim() !== '') {
      patch.category = body.category.trim().slice(0, 100);
    }
    if (
      typeof body.priceUzs === 'number' &&
      Number.isSafeInteger(body.priceUzs) &&
      body.priceUzs > 0 &&
      body.priceUzs <= 100_000_000
    ) {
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
    if (!PRODUCT_ID_RE.test(productId)) {
      res.status(400).json({ ok: false, error: 'Invalid product ID' });
      return;
    }
    const body = isRecord(req.body) ? req.body : {};
    const sizeRaw = typeof body.size === 'string' ? body.size.trim().slice(0, 32) : '';

    if (!sizeRaw) {
      res.status(400).json({ ok: false, error: 'Valid size is required' });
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

    const result = await withOrderLock(`prod:${productId}`, async () => {
      const { data: existing, error: fetchErr } = await supabase
        .from('products')
        .select('id,title,price_uzs,age_sizes,category,images,status,created_at')
        .eq('id', productId)
        .maybeSingle();

      if (fetchErr) {
        throw new Error(`Supabase product lookup failed: ${fetchErr.message}`);
      }
      if (!existing) {
        return { status: 404 as const, body: { ok: false, error: 'Product not found' } };
      }

      const rawSizes =
        existing.age_sizes && typeof existing.age_sizes === 'object'
          ? (existing.age_sizes as Record<string, unknown>)
          : {};
      const currentSizes: Record<string, number> = {};
      for (const [k, v] of Object.entries(rawSizes)) {
        const cleanK = k.trim();
        if (!cleanK) continue;
        currentSizes[cleanK] = Math.max(0, Math.floor(Number(v ?? 0) || 0));
      }

      const availableQty = currentSizes[sizeRaw] ?? 0;
      if (availableQty < quantity) {
        return {
          status: 400 as const,
          body: {
            ok: false,
            error: `Not enough stock for size ${sizeRaw} (available: ${availableQty})`,
          },
        };
      }

      const basePrice = Math.max(0, Number(existing.price_uzs ?? 0) || 0);
      const requestedPrice = Number(body.unitPriceUzs);
      const unitPriceUzs =
        Number.isFinite(requestedPrice) &&
        requestedPrice >= 0 &&
        requestedPrice <= 100_000_000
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
        throw new Error(
          `Supabase product stock update failed: ${updateErr?.message ?? 'Unknown error'}`,
        );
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
          throw new Error(
            `Supabase offline order insert failed: ${fallbackErr?.message ?? orderErr?.message}`,
          );
        }
        insertedOrder = fallbackOrder as Record<string, unknown>;
      } else {
        insertedOrder = orderData as Record<string, unknown>;
      }

      cachedCatalogSnapshot = null;
      return { status: 200 as const, body: { ok: true, product: updatedProduct, order: insertedOrder } };
    });

    res.status(result.status).json(result.body);
  }),
);

/** Admin: permanently delete a product from Supabase AND remove its images from Cloudflare R2. */
app.delete(
  '/api/admin/products/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const productId = String(req.params.id ?? '').trim();
    if (!PRODUCT_ID_RE.test(productId)) {
      res.status(400).json({ ok: false, error: 'Invalid product ID' });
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
    const enriched = ((data ?? []) as OrderRow[]).map((raw) => {
      const merged = mergeOrderWithFallbackCache(raw);
      return {
        ...merged,
        verification_progress: getOrderVerificationProgress(merged),
      };
    });
    res.status(200).json({ ok: true, orders: enriched });
  }),
);

/** Admin: update order status (restores stock when transitioning to cancelled and syncs Telegram messages). */
app.patch(
  '/api/admin/orders/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const orderId = String(req.params.id ?? '').trim();
    if (!UUID_RE.test(orderId)) {
      res.status(400).json({ ok: false, error: 'Invalid order ID' });
      return;
    }
    const body = isRecord(req.body) ? req.body : {};
    const status = body.status;
    const allowed = ['pending', 'processing', 'paid', 'shipped', 'cancelled', 'refunded'];
    if (typeof status !== 'string' || !allowed.includes(status)) {
      res.status(400).json({ ok: false, error: 'Invalid order status' });
      return;
    }

    const result = await withOrderLock(orderId, async () => {
      const prev = await findOrderById(orderId);
      const patch: Record<string, unknown> = { status };
      if (status === 'paid' && prev?.status !== 'paid') {
        patch.paid_at = new Date().toISOString();
        patch.payment_perform_time = Date.now();
      }
      if (status === 'cancelled' && prev?.status !== 'cancelled') {
        patch.payment_cancel_time = Date.now();
      }

      const { data, error } = await supabase
        .from('orders')
        .update(patch)
        .eq('id', orderId)
        .select('*')
        .single();

      if (error || !data) {
        return { error: error?.message ?? 'Order update failed', order: null as OrderRow | null };
      }

      const updated = mergeOrderWithFallbackCache(data as OrderRow);
      if (
        status === 'cancelled' &&
        prev &&
        prev.status !== 'cancelled' &&
        prev.status !== 'refunded'
      ) {
        await restoreStockForOrderItems(prev.items);
        cachedCatalogSnapshot = null;
        void notifyAdminsOrderCancelled(updated, 'администратором в веб-панели');
      } else if (status === 'paid' && prev && prev.status !== 'paid') {
        const verif = normalizeAdminVerifications(updated.admin_verifications);
        const shortId = shortOrderId(updated.id);
        await Promise.allSettled(
          Object.values(verif.admin_messages).map((ref) =>
            editTelegramMediaCaptionAndMarkup(
              ref.chat_id,
              ref.message_id,
              `✅ <b>ПОДТВЕРЖДЕНО В ВЕБ-ПАНЕЛИ · Заказ #${escapeHtml(shortId)}</b>`,
              { inline_keyboard: [] },
            ),
          ),
        );
      }

      return { error: null, order: updated };
    });

    if (result.error || !result.order) {
      res.status(400).json({ ok: false, error: result.error ?? 'Order update failed' });
      return;
    }

    res.status(200).json({
      ok: true,
      order: {
        ...result.order,
        verification_progress: getOrderVerificationProgress(result.order),
      },
    });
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
      res.status(200).json({ ok: true, promos: [], storage: 'supabase_uninitialized' });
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
    const rawValue = Math.round(Number(body.value ?? 0));
    const expiresAt = typeof body.expiresAt === 'string' ? body.expiresAt.trim() : '2026-12-31';

    if (!/^[A-Z0-9_-]{3,32}$/.test(code)) {
      res.status(400).json({ ok: false, error: 'Promo code must be 3-32 uppercase characters (A-Z, 0-9, -, _)' });
      return;
    }
    if (!Number.isSafeInteger(rawValue)) {
      res.status(400).json({ ok: false, error: 'Invalid promo discount value' });
      return;
    }
    if (type === 'percent' && (rawValue < 1 || rawValue > 100)) {
      res.status(400).json({ ok: false, error: 'Percent discount must be between 1 and 100' });
      return;
    }
    if (type === 'fixed' && (rawValue < 1000 || rawValue > 10_000_000)) {
      res.status(400).json({ ok: false, error: 'Fixed discount must be between 1 000 and 10 000 000 UZS' });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
      res.status(400).json({ ok: false, error: 'Expiration date must use YYYY-MM-DD format' });
      return;
    }

    const description =
      typeof body.description === 'string' && body.description.trim() !== ''
        ? body.description.trim().slice(0, 200)
        : type === 'percent'
        ? `${rawValue}% off`
        : `${rawValue} UZS off`;

    const { data, error } = await supabase
      .from('promo_codes')
      .insert({
        code,
        type,
        value: rawValue,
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

    cachedPromosSnapshot = null;
    res.status(201).json({ ok: true, promo: data });
  }),
);

app.patch(
  '/api/admin/promos/:id',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const promoId = String(req.params.id ?? '').trim();
    if (!UUID_RE.test(promoId)) {
      res.status(400).json({ ok: false, error: 'Invalid promo ID' });
      return;
    }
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

    cachedPromosSnapshot = null;
    res.status(200).json({ ok: true, promo: data });
  }),
);

/** Admin: broadcast a plain-text announcement to all known Telegram bot users. */
app.post(
  '/api/admin/broadcast',
  requireAdmin,
  asyncHandler(async (req, res) => {
    const body = isRecord(req.body) ? req.body : {};
    const dryRun = body.dryRun === true;
    const rawMessage =
      typeof body.message === 'string' && body.message.trim() !== ''
        ? body.message.trim()
        : DEFAULT_UZ_RESTOCK_MESSAGE;

    if (rawMessage.length > BROADCAST_MAX_LENGTH) {
      res.status(400).json({
        ok: false,
        error: `Message must be ${BROADCAST_MAX_LENGTH} characters or fewer.`,
      });
      return;
    }

    if (dryRun) {
      const { chatIds, sources } = await collectBroadcastRecipients();
      res.status(200).json({
        ok: true,
        dryRun: true,
        recipientCount: chatIds.length,
        sources,
        message: rawMessage,
      });
      return;
    }

    try {
      const result = await executeTelegramBroadcast(rawMessage);
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      if (err instanceof UserFacingError) {
        res.status(409).json({ ok: false, error: err.message });
        return;
      }
      throw err;
    }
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
    const me = await tgCall<{ username?: string }>('getMe', {});
    if (me?.username) {
      resolvedBotUsername = me.username.replace(/^@/, '').trim();
    }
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

// Periodic in-memory TTL sweep to prevent unbounded map growth over long uptimes
setInterval(() => {
  const now = Date.now();
  for (const [k, s] of pendingSessions) {
    if (now - s.createdAt > SESSION_TTL_MS) pendingSessions.delete(k);
  }
  for (const [k, s] of pendingOwnerPhotoTarget) {
    if (now > s.expiresAt) pendingOwnerPhotoTarget.delete(k);
  }
  for (const [k, s] of pendingReceiptOrderByUser) {
    if (now > s.expiresAt) pendingReceiptOrderByUser.delete(k);
  }
  for (const [k, s] of pendingReceiptMediaByUser) {
    if (now > s.expiresAt) pendingReceiptMediaByUser.delete(k);
  }
  for (const [k, exp] of authorizedOwnerSessions) {
    if (now > exp) authorizedOwnerSessions.delete(k);
  }
  for (const [k, s] of ownerSecretFailures) {
    if (now > s.resetAt) ownerSecretFailures.delete(k);
  }
  for (const [k, s] of tgCustomerRateLimit) {
    if (now > s.resetAt) tgCustomerRateLimit.delete(k);
  }
  for (const [k, s] of failedAdminAuthMap) {
    if (now > s.resetAt) failedAdminAuthMap.delete(k);
  }
  for (const [k, s] of orderAccountHits) {
    if (now > s.resetAt) orderAccountHits.delete(k);
  }
  for (const [k, s] of tgGoogleLinkSessions) {
    if (now > s.expiresAt) tgGoogleLinkSessions.delete(k);
  }
  for (const [k, s] of verifiedTgGoogleLinksByTgUid) {
    if (now > s.expiresAt) verifiedTgGoogleLinksByTgUid.delete(k);
  }
  for (const [k, s] of pendingBroadcasts) {
    if (now - s.createdAt > PENDING_BROADCAST_TTL_MS) pendingBroadcasts.delete(k);
  }
  if (orderMetaFallbackCache.size > 1500) {
    orderMetaFallbackCache.clear();
  }
}, 10 * 60 * 1000).unref();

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

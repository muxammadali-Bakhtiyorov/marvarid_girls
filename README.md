# Marvarid Girls — Full-Stack E-Commerce & Telegram Mini App Ecosystem

> **Audience:** Engineers & AI coding assistants maintaining or extending the **Marvarid Girls** platform (trilingual storefront for girls' apparel ages 8–16 in Tashkent, Uzbekistan).  
> This document explains the entire multi-service architecture, authentication model, database schemas, Telegram workflows, recent engineering fixes, and safe modification recipes.

---

## Table of Contents

1. [System Architecture Overview](#1-system-architecture-overview)
2. [Repository Structure](#2-repository-structure)
3. [Core Ecosystem Flows](#3-core-ecosystem-flows)
   - [3.1 Product Ingestion Pipeline (Telegram Bot → R2 → Supabase → Admin)](#31-product-ingestion-pipeline-telegram-bot--r2--supabase--admin)
   - [3.2 Authentication & Admin Authorization (Web + Telegram Mini App)](#32-authentication--admin-authorization-web--telegram-mini-app)
   - [3.3 Checkout & Unified QR Receipt Verification](#33-checkout--unified-qr-receipt-verification)
   - [3.4 Hybrid AI Assistant (Pre-AI Rule Engine + Gemini Fallback)](#34-hybrid-ai-assistant-pre-ai-rule-engine--gemini-fallback)
4. [API Reference (`backend/server.ts`)](#4-api-reference-backendserverts)
5. [Data Stores & Schemas](#5-data-stores--schemas)
   - [5.1 Supabase PostgreSQL](#51-supabase-postgresql)
   - [5.2 Firebase Auth & Firestore](#52-firebase-auth--firestore)
   - [5.3 Cloudflare R2 Object Storage](#53-cloudflare-r2-object-storage)
6. [Environment Variables](#6-environment-variables)
7. [Local Development, Typechecking & Deployment](#7-local-development-typechecking--deployment)
8. [Recent Engineering Changes & Invariants (AI Handoff Log)](#8-recent-engineering-changes--invariants-ai-handoff-log)
9. [How to Change Common Things Safely](#9-how-to-change-common-things-safely)

---

## 1. System Architecture Overview

Marvarid Girls operates as a decoupled full-stack application that runs seamlessly both as a standard web storefront and inside Telegram as a **Telegram Mini App**:

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ CLIENT LAYER (Vercel / Browser / Telegram Mini App WebView)                │
│ • React 19 + TypeScript + Vite 8 + Tailwind CSS v4                         │
│ • Firebase Auth (Google Sign-In) + Firestore (saved contact/address PII)   │
│ • Telegram WebApp SDK (initData auth, CloudStorage backup, external link)  │
└───────────────┬────────────────────────────────────────┬───────────────────┘
                │ HTTPS JSON + Auth Headers              │ HTTPS (Firestore SDK)
                ▼                                        ▼
┌──────────────────────────────────────────┐   ┌─────────────────────────────┐
│ BACKEND API & BOT (Render)               │   │ FIREBASE                    │
│ • backend/server.ts (Express 4, Node.js) │   │ • Auth (Google ID tokens)   │
│ • Verifies Firebase JWT + TG initData    │   │ • Firestore (/users, /admins│
│ • Telegram Webhook (/api/telegram-webhook│   │   locked by firestore.rules)│
│ • Smart Caption Parser + Q&A State       │   └─────────────────────────────┘
│ • Sharp WebP Compression (≤70KB / 720px) │
│ • Rule-based FAQ Matcher + Gemini AI     │
└──────┬─────────────────────┬─────────────┘
       │                     │
       ▼                     ▼
┌───────────────────┐  ┌─────────────────────────┐
│ SUPABASE POSTGRES │  │ CLOUDFLARE R2 (S3 API)  │
│ • products        │  │ • Compressed .webp      │
│ • orders          │  │   product photos ONLY   │
│ • promo_codes     │  │ • ZERO customer receipts│
│ • telegram_google │  │   stored in R2/disk     │
│   _links (opt.)   │  └─────────────────────────┘
└───────────────────┘
```

### Important Runtime Distinction
There are **two Express entry points** in this repository:
1. **`/backend/server.ts`** — The **production backend** deployed on Render. It owns Supabase, Cloudflare R2, Telegram Bot webhook, order management, admin APIs, Telegram-Google account linking, and Gemini AI.
2. **`/server.ts`** — The **AI Studio / local dev preview server** (runs on port `3000` with Vite middleware in dev). It serves the React SPA and mirrors `/api/ai/ask` (pre-AI rule matcher + Gemini fallback) so the preview works standalone when `VITE_API_URL` is unset or when testing locally. **Whenever you update the pre-AI rule matcher, keep `server.ts` and `backend/server.ts` in sync.**

---

## 2. Repository Structure

| Path | Purpose |
| :--- | :--- |
| `index.html` | HTML entry point with SEO meta tags, OpenGraph/Twitter cards, `ClothingStore` JSON-LD structured data, Google Fonts, and Telegram WebApp SDK `<script>`. |
| `vercel.json` | Production SPA rewrite (`/(.*) -> /index.html`) and baseline HTTP security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`). |
| `public/` | Static root assets copied straight to `dist/`: `robots.txt`, `google04b4cdab11ffe2ef.html` (Search Console verification), `assets/payment-qr.webp`, `assets/payment-qr.pdf`. |
| `vite.config.ts` | Vite 8 config + custom `copy-unbundled-src-assets` plugin copying `/src/assets` into `dist/src/assets`, plus manual vendor chunking (`leaflet`, `firebase`, `lucide-react`, `react`). |
| `server.ts` | Local / AI Studio preview server (port `3000`), mounts `vite.middlewares` in dev and hosts `/api/ai/ask`. |
| `backend/server.ts` | Single-file production backend (Express + Supabase + Cloudflare R2 + Sharp + Telegram Bot Webhook + Gemini AI). Excluded from root `tsconfig.json`. |
| `backend/package.json` | Separate dependency manifest and build scripts for deploying `backend/` to Render. |
| `src/App.tsx` | Top-level application state, routing (`storefront`, `pdp`, `profile`, `admin`), auth hydration, Telegram-Google link polling/caching, admin auto-sync, and scroll-to-top management. |
| `src/index.css` | Tailwind CSS v4 (`@import "tailwindcss";`), custom font tokens (`Outfit`, `Plus Jakarta Sans`, `JetBrains Mono`), subtle animation classes, and `.mg-no-anchor`. |
| `src/types/store.ts` | Core TypeScript domain types (`Product`, `Order`, `PromoCode`, `AuthUserProfile`, `CartItem`, `AgeSizeKey`, etc.). |
| `src/i18n/translations.ts` | Complete trilingual dictionary (`ru`, `uz`, `en`) and localized product copy resolver (`getLocalizedProductText`). |
| `src/lib/firebase.ts` | Firebase app initialization, Google Sign-In (`signInWithPopup` with `signInWithRedirect` fallback), Firestore contact sync, and admin email/doc verification. |
| `src/utils/api.ts` | Backend HTTP client (`requestJson`), `cache: 'no-store'` enforcement, header injection (`Authorization`, `X-Telegram-Init-Data`, `X-Telegram-Google-Link`, `x-admin-key`), and local/Telegram link token cache. |
| `src/utils/telegram.ts` | Telegram WebApp SDK wrappers (`isTelegramMiniApp`, `getTelegramInitData`, `openTelegramExternalLink`, timeout-guarded `readTgCloudStorage` / `writeTgCloudStorage`). |
| `src/utils/format.ts` | UZS formatting, category normalization, safe URL sanitization, Google Maps / OSM coordinate parsing, and frontend strict caption parser. |
| `src/data/initialStoreData.ts` | Offline/demo fallback products, orders, and promos used when `VITE_API_URL` is blank and no same-origin API is mounted. |
| `src/components/` | UI views and modals (`StorefrontView`, `ProductDetailView`, `AdminDashboardView`, `ProfileView`, `CartDrawer`, `AssistantDrawer`, `Navbar`, `Footer`, `LocationPickerModal`, `SizeGuideModal`, `PaymentBadges`, `SafeImage`, `ErrorBoundary`). |
| `firestore.rules` | Strict default-deny Firestore rules enforcing owner-only PII access under `/users/{userId}` and read-only `/admins/{userId}`. |
| `firebase-blueprint.json` | Schema definition for Firestore `UserProfile` and `AdminMember` entities. |
| `security_spec.md` | Security invariants and adversarial test vectors for Firestore rules. |

---

## 3. Core Ecosystem Flows

### 3.1 Product Ingestion Pipeline (Telegram Bot → R2 → Supabase → Admin)

1. **Admin Detection in Telegram**:
   - Users listed in `ADMIN_TELEGRAM_ID` (comma-separated Telegram user IDs) or unlocked temporarily via `/owner <TELEGRAM_OWNER_SECRET>` / `/upload <secret>` are recognized as owners (`isTelegramOwner`).
   - Admins can toggle customer preview mode anytime with `/customer` and return with `/owner`.
2. **Photo & Album Buffering**:
   - Telegram sends albums (`media_group_id`) as separate webhook updates. `bufferAlbumPart` in `backend/server.ts` groups up to `10` images over `ALBUM_FLUSH_DELAY_MS` (`2000ms`), downloads them into memory, and processes them with `sharp` (`toLightweightWebp`: max width `720px`, stepped WebP quality `[76, 66, 56, 46, 36, 28]` until `<= 70KB`).
   - Compressed WebP objects are uploaded to Cloudflare R2 under `products/YYYY/MM/<uuid>.webp`.
3. **Smart Caption Parsing (`parseCaption` & `smartExtractFields`)**:
   - **Strict format**: `Title | PriceUZS | 8-9y:qty, 10-11y:qty | Category`
   - **Natural / Multilingual format**: Recognizes free-form text in **Uzbek, Russian, and English**:
     - Price labels: `narhi`, `narh`, `narxi`, `narx`, `bahosi`, `цена`, `стоимость`, `прайс`, `price` (including shorthand like `185к`, `180 ming`, `220 000 сўм`, or `narhi 250`).
     - Sizes: `8-9y`, `10-11y`, `12-13y`, `14-16y`, single ages mapped automatically (`6–9 -> 8-9y`, `10–11 -> 10-11y`, `12–13 -> 12-13y`, `14–18 -> 14-16y`), or bulk phrases (`все по 5`, `hammasidan 3 dona`, `barchasi 4`).
     - Categories inferred automatically (`Hoodies`, `Dresses`, `Denim`, `Sets`).
     - Any missing field prompts an interactive Q&A session (`pendingSessions` map, 15-minute TTL) inside Telegram.
4. **Shared Draft Visibility Across All Admins**:
   - Once complete, the product is inserted into Supabase `products` with `status: 'draft'`.
   - Every admin sees all drafts via `GET /api/admin/products` (no per-creator filtering).
   - Both server (`/api/admin/*`) and client (`fetch(..., { cache: 'no-store' })`) disable HTTP/WebView caching, and `App.tsx` automatically re-syncs admin data when entering `#admin`, returning to tab/Mini App focus, and every `20s` while open.
   - Admins can edit title/price/category/sizes, adjust stock (`+/-`), record offline boutique sales (`POST /api/admin/products/:id/sell-offline`), publish, archive, or delete products (deleting also purges images from Cloudflare R2).

---

### 3.2 Authentication & Admin Authorization (Web + Telegram Mini App)

The platform supports **Google Sign-In on the web** and **Verified Google Account Linking inside Telegram Mini App** (because Telegram's in-app WebView blocks standard Google OAuth popups).

#### Web Browser Flow
1. User clicks **Continue with Google** → `signInWithPopup` (fallback `signInWithRedirect`) via Firebase Auth (`src/lib/firebase.ts`).
2. `requestJson` (`src/utils/api.ts`) attaches `Authorization: Bearer <Firebase ID Token>`.
3. Backend (`verifyFirebaseIdToken` in `backend/server.ts`) verifies RS256 signature against Google's public x509 certs (`securetoken@system.gserviceaccount.com`), checks `aud`/`iss` against `FIREBASE_PROJECT_ID`, and confirms `email_verified`.
4. **Admin Check**: User is granted admin access if:
   - Their verified email is in `ADMIN_EMAILS` (backend) / `VITE_ADMIN_EMAILS` (frontend) / `DEFAULT_ADMIN_EMAIL`, **OR**
   - They hold a document at Firestore `/admins/{uid}`, **OR**
   - They provide `ADMIN_API_KEY` via `x-admin-key` (`needsAdminKey` fallback screen in `AdminDashboardView`).
   - `GET /api/auth/me` dynamically syncs backend `ADMIN_EMAILS` permission to the frontend.

#### Telegram Mini App Persistent Link Flow
1. On open inside Telegram (`isTelegramMiniApp()`), `requestJson` sends `X-Telegram-Init-Data` (HMAC-SHA256 signed by Telegram Bot API using `TELEGRAM_BOT_TOKEN`, validated within 24 hours).
2. Unlinked Telegram users can browse, but checkout (`POST /api/orders`) and Admin access require a verified Google link (anti-bot protection).
3. Tapping **Continue with Google** inside the Mini App calls `POST /api/auth/tg-link-start` → gets a 10-minute `code` → opens `${origin}/?tg_auth=<code>` in the device's **external system browser** (`openTelegramExternalLink`).
4. In the external browser, the user completes Google Sign-In and hits `POST /api/auth/tg-link-complete`, which mints a **90-day HMAC-SHA256 signed `linkToken`** (`TG_GOOGLE_LINK_TTL_SEC = 90 * 24 * 60 * 60`) using a **deterministic key derived from `TELEGRAM_BOT_TOKEN`**.
5. The Mini App polls `GET /api/auth/tg-link-status?code=...` and persists the `linkToken` + decoded profile in:
   - `localStorage` (`marvarid_tg_google_link_v1` & `marvarid_tg_google_profile_v1`)
   - `Telegram.WebApp.CloudStorage` (`marvarid_tg_google_link_v1`, with 5s read timeout guard)
   - Server-side `verifiedTgGoogleLinksByTgUid` memory cache **and** optional Supabase `telegram_google_links` table.
6. When exiting and reopening the Mini App (even after Render restarts or local WebView storage eviction):
   - Profile state restores immediately from local/CloudStorage cache.
   - `App.tsx` checks `CloudStorage` if `localStorage` was cleared and calls `GET /api/auth/tg-link-status` (with cold-start retries).
   - Even if `verifiedTgGoogleLinksByTgUid` was wiped by a Render restart, the deterministic HMAC `X-Telegram-Google-Link` header re-authenticates the user and automatically rehydrates the server's in-memory + Supabase records without forcing re-login.

---

### 3.3 Checkout & Unified QR Receipt Verification

1. **Stock & Order Creation (`POST /api/orders`)**:
   - Protected by per-IP rate limiting, per-account anti-bot cooldown (`12s`), burst cap (`4` orders / 10 min), and a cap of `3` active unpaid orders per user (`MAX_ACTIVE_UNPAID_ORDERS_PER_USER = 3`).
   - Validates prices and active promo codes strictly on the server (never trusts client-submitted totals).
   - Locks products (`withOrderLock`), checks stock, deducts quantities from `products.age_sizes` in Supabase, and inserts a `pending` order.
2. **Receipt Submission via Telegram Bot**:
   - Customer receives a deep link `https://t.me/<bot>?start=pay_<orderId>` (or opens the bot directly).
   - Customer sends a screenshot photo or PDF receipt.
   - **Privacy & Storage Invariant**: Receipts are **NEVER** downloaded to disk, saved to R2, or stored as binary blobs. Only Telegram's `file_id` and `file_unique_id` are stored, and the media is forwarded to admins strictly by `file_id`.
3. **1-Admin Approval Policy**:
   - `REQUIRED_ADMIN_APPROVALS = 1`.
   - Every Telegram admin listed in `ADMIN_TELEGRAM_ID` receives the receipt with **Approve (`qr_approve:<orderId>:<rev>`)** and **Reject (`qr_reject:<orderId>:<rev>`)** inline buttons.
   - As soon as **any single admin** taps Approve, the order transitions to `paid`, all admin messages are updated and their buttons cleared, and the customer is notified in their bot language (`uz`/`ru`/`en`).
   - Rejecting cancels the order, restores item quantities to `products.age_sizes`, clears buttons, and notifies all admins and the customer.

---

### 3.4 Hybrid AI Assistant (Pre-AI Rule Engine + Gemini Fallback)

Available both in the storefront drawer (`POST /api/ai/ask`) and directly inside the Telegram customer bot.
1. **Stage 1 — Pre-AI Deterministic Rule Matcher (`matchDeterministicFaq`)**:
   - Uses **OR synonym groups** (RU / UZ / EN), **AND attribute constraints** (`age/size`, `category`, `color`, `minPriceUzs`/`maxPriceUzs`), and **NOT exclusions** (e.g., `"не розовый"`, `"qora emas"`, `"without hoodies"`).
   - Scores candidate rules and catalog constraint matches (`RULE_CONFIDENCE_THRESHOLD = 0.72`, `RULE_AMBIGUITY_MARGIN = 0.14`).
   - Handles store address/hours/Yandex delivery, size guide, QR payment instructions, 14-day exchange/cancellation, and exact catalog filtering with **zero LLM tokens**.
2. **Stage 2 — Gemini Fallback (`askGeminiAssistant`)**:
   - Triggered when no rule clears the confidence threshold, two intents tie closely (ambiguous), or the user asks an open-ended styling/advice question.
   - Uses `@google/genai` (`GEMINI_MODEL = 'gemini-4-hydrogen'`) grounded strictly on the live published catalog (`<= 25` compact items) and store facts (`STORE_KNOWLEDGE_PROMPT`).

---

## 4. API Reference (`backend/server.ts`)

| Method & Path | Auth | Description |
| :--- | :--- | :--- |
| `GET /health` | Public | Health check (`{ ok: true, service: 'marvarid-girls-backend' }`). |
| `GET /api/products` | Public | Published products (`Cache-Control: public, max-age=30, stale-while-revalidate=120`). |
| `GET /api/promos` | Public | Active, unexpired promo codes (cached 60s). |
| `GET /api/orders/:id` | Public | Public order payment/verification progress lookup by UUID. |
| `POST /api/ai/ask` | Public (Rate-limited) | Storefront assistant endpoint (rule matcher + Gemini fallback). |
| `POST /api/orders` | Verified Google (Web or TG-Linked) | Server-validated order creation + stock deduction. |
| `GET /api/my/orders` | Verified User | Customer's own order history (matched by `user_uid`, `user_email`, or `customer_tg_user_id`). |
| `POST /api/my/orders/:id/cancel` | Verified Owner | Cancels unpaid (`pending`/`processing`) order and restores stock. |
| `POST /api/auth/tg-link-start` | Telegram `initData` | Starts 10-min external-browser Google linking session (`{ code }`). |
| `POST /api/auth/tg-link-complete` | Firebase Bearer Token | Completes linking and mints 90-day `linkToken`. |
| `GET /api/auth/tg-link-status` | Telegram `initData` | Returns link status, `isAdmin`, email, and rehydrates `linkToken`. |
| `GET /api/auth/me` | Optional Verified User | Returns `{ authenticated, email, isAdmin }` checked against `ADMIN_EMAILS`. |
| `POST /api/auth/tg-link-unlink` | Telegram `initData` | Clears server-side memory + Supabase TG-Google link. |
| `GET /api/admin/products` | `requireAdmin` | Lists **all** products (`draft`, `published`, `archived`), newest first. |
| `PATCH /api/admin/products/:id` | `requireAdmin` | Updates status, `ageSizes`, `title`, `category`, or `priceUzs`. |
| `POST /api/admin/products/:id/sell-offline` | `requireAdmin` | Records offline Cash/Card/Transfer sale, deducts stock, optionally archives at 0, creates `paid` order. |
| `DELETE /api/admin/products/:id` | `requireAdmin` | Deletes product from Supabase AND purges its images from Cloudflare R2. |
| `POST /api/admin/products/cleanup` | `requireAdmin` | Bulk-deletes `draft` and/or `archived` products and their R2 images. |
| `GET /api/admin/orders` | `requireAdmin` | Lists all orders with receipt verification progress. |
| `PATCH /api/admin/orders/:id` | `requireAdmin` | Updates order status (auto-restores stock on cancel, syncs Telegram admin captions on paid). |
| `GET /api/admin/promos` | `requireAdmin` | Lists all promo codes. |
| `POST /api/admin/promos` | `requireAdmin` | Creates a new promo code (`percent` or `fixed`). |
| `PATCH /api/admin/promos/:id` | `requireAdmin` | Toggles promo `active` boolean. |
| `POST /api/telegram-webhook` | `x-telegram-bot-api-secret-token` | Receives Telegram `message` and `callback_query` updates. |

> **Note:** `/api/admin/*`, `/api/auth/*`, and `/api/my/*` all return `Cache-Control: no-store, no-cache, must-revalidate, private` so mobile WebViews never cache stale drafts or auth status.

---

## 5. Data Stores & Schemas

### 5.1 Supabase PostgreSQL

Core tables defined in `backend/server.ts` (top header + runtime queries):

1. **`products`**
   - `id` (`uuid`, PK)
   - `title` (`text`)
   - `price_uzs` (`bigint`)
   - `age_sizes` (`jsonb`, e.g. `{"8-9y": 5, "10-11y": 3}`)
   - `category` (`text`)
   - `images` (`jsonb`, array of public R2 URLs)
   - `status` (`'draft' | 'published' | 'archived'`)
   - `created_at` (`timestamptz`)

2. **`orders`**
   - Core: `id` (`uuid`), `total_uzs` (`bigint`), `status` (`pending | processing | paid | shipped | cancelled | refunded`), `payment_provider`, `created_at`
   - Extended (with automatic fallback cache `orderMetaFallbackCache` if extended columns aren't migrated yet): `customer_name`, `phone`, `delivery_method`, `address`, `promo_code`, `discount_uzs`, `items` (`jsonb`), `user_uid`, `user_email`, `receipt_file_id`, `receipt_file_type`, `receipt_caption`, `customer_tg_chat_id`, `customer_tg_user_id`, `customer_tg_lang`, `admin_verifications` (`jsonb`), `rejection_reason`, `payment_transaction_id`, `payment_create_time`, `payment_perform_time`, `payment_cancel_time`, `payment_reason`, `paid_at`.

3. **`promo_codes`**
   - `id` (`uuid`), `code` (`text`), `type` (`'percent' | 'fixed'`), `value` (`numeric`), `expires_at` (`YYYY-MM-DD`), `active` (`boolean`), `description` (`text`), `created_at`.

4. **`telegram_google_links` (optional persistent session table)**
   - Used by `upsertTgGoogleLinkInSupabase` / `getTgGoogleLinkFromSupabase` / `deleteTgGoogleLinkFromSupabase` if created in Supabase; gracefully degrades (`tgGoogleLinksTableUnavailable = true`) if table does not exist, relying on signed 90-day `linkToken` + in-memory cache.
   - Recommended SQL if you want cross-restart DB persistence even if a client clears all local/CloudStorage:
     ```sql
     create table if not exists telegram_google_links (
       tg_uid text primary key,
       google_uid text not null,
       email text not null,
       display_name text,
       photo_url text,
       link_token text not null,
       expires_at timestamptz not null,
       updated_at timestamptz not null default now()
     );
     ```

### 5.2 Firebase Auth & Firestore

- **Config**: `firebase-applet-config.json` (project `seraphic-return-sq7xb`, named database `ai-studio-marvaridgirls-f8f12edf-f91e-4674-9d95-fd68e1a44aaa`).
- **Firestore Collections** (`firestore.rules` + `firebase-blueprint.json`):
  - `/users/{userId}` — Private customer contact/delivery preferences (`uid`, `email`, `displayName`, `photoURL`, `phone`, `defaultAddress`, `createdAt`, `updatedAt`). Owner or admin read/write only.
  - `/admins/{userId}` — Optional UID-based admin grants. Read-only (`get`) by matching UID; client writes forbidden (`false`). Manage in Firebase Console or via `ADMIN_EMAILS`.
  - **Rule Note**: Updating `firestore.rules` requires deploying rules to Firebase (`deploy_firebase` or Firebase CLI). Note `firestore.rules` line 38 also checks `request.auth.token.email == 'tashkentmuxammadali@gmail.com'`.

### 5.3 Cloudflare R2 Object Storage

- Accessed strictly via `backend/server.ts` using `@aws-sdk/client-s3` (`forcePathStyle: true`, `region: 'auto'`).
- Stores compressed product WebP images (`CacheControl: public, max-age=31536000, immutable`) served via `R2_PUBLIC_URL`.
- **Never** stores payment receipts.

---

## 6. Environment Variables

Variables are listed in `.env.example`:

### Frontend (Vercel / Vite Build-Time)
| Variable | Required | Description |
| :--- | :---: | :--- |
| `VITE_API_URL` | Yes (prod) | Public URL of Render backend (e.g., `https://api.yourdomain.com`). Leave empty to probe same-origin `/api/products`, falling back to demo data if absent. |
| `VITE_ADMIN_EMAILS` | Optional | Comma-separated emails that show admin UI links immediately on the client (backend still enforces real authorization). |
| `VITE_TELEGRAM_BOT_USERNAME` | Optional | Bot username (without `@`) used for fallback receipt deep links. |

### Backend (Render Runtime) & Preview Server
| Variable | Required | Description |
| :--- | :---: | :--- |
| `SUPABASE_URL` | Yes | Supabase project URL. |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Supabase service role key (server-side only; never expose to client). |
| `R2_ENDPOINT` | Yes | Private Cloudflare R2 S3 API endpoint. |
| `R2_ACCESS_KEY_ID` | Yes | Cloudflare R2 access key. |
| `R2_SECRET_ACCESS_KEY` | Yes | Cloudflare R2 secret key. |
| `R2_BUCKET_NAME` | Yes | R2 bucket name. |
| `R2_PUBLIC_URL` | Strongly Rec. | Public CDN/bucket URL (e.g., `https://pub-xxxx.r2.dev`). |
| `TELEGRAM_BOT_TOKEN` | Yes | Telegram Bot token (also derives HMAC secrets for WebApp `initData` & `tgGoogleLinkToken`). |
| `ADMIN_TELEGRAM_ID` | Yes | Comma-separated Telegram numeric user IDs of store admins. |
| `TELEGRAM_OWNER_SECRET` | Optional | Secret passphrase for `/owner <secret>` bot command (defaults to `ADMIN_API_KEY`). |
| `TELEGRAM_WEBHOOK_SECRET` | Strongly Rec. | Secret token verified against `x-telegram-bot-api-secret-token` header. |
| `ADMIN_EMAILS` | Strongly Rec. | Comma-separated Google emails allowed to access `/api/admin/*` (always includes `tashkentmuxammadali@gmail.com`). |
| `ADMIN_API_KEY` | Strongly Rec. | Static key fallback (`x-admin-key`) for unlocking Admin Dashboard. |
| `FIREBASE_PROJECT_ID` | Optional | Firebase project ID for JWT `aud`/`iss` validation (defaults to `seraphic-return-sq7xb`). |
| `ALLOWED_ORIGIN` | Strongly Rec. | Comma-separated allowed CORS origins (e.g. Vercel domain). |
| `MINI_APP_URL` | Strongly Rec. | HTTPS Mini App URL (also auto-added to CORS allowlist and Telegram menu button). |
| `TELEGRAM_BOT_USERNAME` | Optional | Bot username override (defaults to `marvarid_gurlsbot`, refreshed on boot via `getMe`). |
| `UNIFIED_QR_CARD_NUMBER` | Optional | Card number shown for Unified QR transfers. |
| `GEMINI_API_KEY` | Optional | Google Gemini API key for AI shopping assistant (`server.ts` & `backend/server.ts`). |
| `PAYME_*`, `CLICK_*`, `UZUM_*` | Reserved | Optional legacy/future gateway placeholders in `.env.example`. |

---

## 7. Local Development, Typechecking & Deployment

### Local / AI Studio Preview
```bash
npm install
npm run dev        # Runs server.ts on port 3000 with Vite middleware
```

### Verification Commands (Run Before Pushing)
1. **Frontend TypeScript Check & Build**:
   ```bash
   npm run lint     # tsc --noEmit (checks src/ and server.ts; excludes backend/)
   npm run build    # vite build -> dist/
   ```
2. **Backend TypeScript Check** (`backend/` is excluded in root `tsconfig.json`, so check it explicitly!):
   ```bash
   cd backend && npm install && npm run build
   ```
   *(Or from root when `backend/node_modules` isn't installed locally: `npx tsc --ignoreConfig --noEmit --target ES2022 --module nodenext --moduleResolution nodenext --esModuleInterop --strict --skipLibCheck backend/server.ts`.)*

### Hosting Setup
- **Frontend (Vercel)**: Root directory `.`, build command `npm run build`, output directory `dist`. Uses `vercel.json` for SPA routing and security headers.
- **Backend (Render)**: Root directory `backend`, build command `npm install && npm run build`, start command `npm start`.
- **Telegram Webhook Registration** (once per bot/domain):
  ```bash
  curl "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
    -d "url=https://YOUR_RENDER_DOMAIN/api/telegram-webhook" \
    -d "secret_token=$TELEGRAM_WEBHOOK_SECRET" \
    -d 'allowed_updates=["message","callback_query"]'
  ```

---

## 8. Recent Engineering Changes & Invariants (AI Handoff Log)

If you are an AI or engineer picking up this codebase, **preserve these recent fixes and invariants**:

1. **Security Headers without Breaking Third-Party Origins (`vercel.json`)**:
   - Baseline headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`) are enabled.
   - **Do NOT add a strict `Content-Security-Policy`** unless you explicitly whitelist Firebase (`*.googleapis.com`, `*.firebaseapp.com`), Supabase, Cloudflare R2 public URL, Render API URL, OpenStreetMap/Leaflet tiles, and Telegram (`telegram.org`).
2. **Pre-AI Chatbot Rule Matcher (`backend/server.ts` & `server.ts`)**:
   - Upgraded to support OR synonym groups, AND attribute constraints (`size`/`category`/`color`/`price`), NOT exclusions, Unicode boundaries (safe for Cyrillic & Uzbek apostrophes), and confidence/ambiguity thresholds before falling back to Gemini.
3. **1-Admin Receipt Approval (`backend/server.ts`)**:
   - `REQUIRED_ADMIN_APPROVALS = 1`. Any single admin in `ADMIN_TELEGRAM_ID` approving a receipt immediately marks the order `paid`.
4. **Shared Admin Draft Visibility (`backend/server.ts`, `src/utils/api.ts`, `src/App.tsx`, `src/components/AdminDashboardView.tsx`)**:
   - `/api/admin`, `/api/auth`, and `/api/my` send `Cache-Control: no-store` headers; `requestJson` passes `cache: 'no-store'`.
   - `AdminDashboardView` displays draft counts on the Draft filter tab, and `App.tsx` auto-syncs on route entry, focus/visibility/Telegram `activated`, and a 20s polling interval.
5. **Telegram Mini App Persistent Google Session (`backend/server.ts`, `src/utils/api.ts`, `src/utils/telegram.ts`, `src/App.tsx`)**:
   - `TG_GOOGLE_LINK_TTL_SEC = 90 days`, signed via deterministic HMAC from `TELEGRAM_BOT_TOKEN` (never a random startup secret), backed by `localStorage` + `Telegram.WebApp.CloudStorage` (5s timeout guard) + server memory + optional Supabase `telegram_google_links` table.
   - `App.tsx` checks `hadTokenBeforeCheck` before wiping `CloudStorage` on `linked: false` and retries cold-start status calls 3 times.
6. **Uzbek `narhi` Caption Parsing (`backend/server.ts`)**:
   - `smartExtractFields` uses Unicode-aware boundary matching (`(?<![\p{L}\p{N}_])...(?![\p{L}\p{N}_])`) so `narhi`, `narh`, `narxi`, `narx`, `нархи`, `нарх`, `bahosi`, `цена`, `price`, etc. are parsed as prices (never leaked into `title`).
7. **Mobile UX & Scroll-to-Top Fix (`src/App.tsx`, `src/index.css`, components)**:
   - `App.tsx` forces instant scroll-to-top in `useLayoutEffect` + `requestAnimationFrame` on route/product transitions, and wraps `<main>` in `.mg-no-anchor` (`overflow-anchor: none`) so mobile WebViews never jump to the footer when opening a PDP.
8. **SEO & Search Console Verification (`index.html`, `public/robots.txt`, `public/google04b4cdab11ffe2ef.html`, `src/App.tsx`)**:
   - Full `<title>`, meta description, keywords, `robots: index, follow`, OpenGraph/Twitter cards, dynamic `<link rel="canonical">` + `og:url` sync in `App.tsx`, `ClothingStore` JSON-LD in `index.html`, `/robots.txt`, and Google Search Console verification HTML `/public/google04b4cdab11ffe2ef.html`.

---

## 9. How to Change Common Things Safely

- **Grant or Revoke Web Admin Access**:
  - Add/remove the user's lowercase Gmail address in Render's `ADMIN_EMAILS` env var (and optionally Vercel's `VITE_ADMIN_EMAILS` for instant UI visibility). Backend `/api/auth/me` enforces the real check without needing a frontend rebuild. Alternatively, create a `/admins/<firebaseUid>` doc in Firestore.
- **Add or Remove Telegram Bot Admins**:
  - Update `ADMIN_TELEGRAM_ID` in Render (comma-separated Telegram numeric IDs, e.g. `123456,789012`). Admins added there can upload products, receive customer receipts, and approve/reject orders.
- **Add New Caption Keywords or Categories (`backend/server.ts`)**:
  - Price labels: edit `PRICE_LABEL_SRC` inside `smartExtractFields` (`~line 747`).
  - Category auto-detection: edit `inferCategoryFromText` (`~line 681`) and mirror UI category labels in `src/i18n/translations.ts` & `src/utils/format.ts` (`CATEGORY_MAP`).
- **Update Chatbot Store Knowledge or Rules**:
  - Edit both `backend/server.ts` (Sections `8B`: `STORE_KNOWLEDGE_PROMPT`, `FAQ_*_SYNONYM_GROUPS`, `buildBackendFaqRules`, `evaluateBackendCatalogConstraintRule`) **and** `server.ts` so preview and production match.
- **Change AI Model**:
  - Update `GEMINI_MODEL` in both `backend/server.ts` and `server.ts`. Keep `User-Agent: aistudio-build` in `httpOptions.headers`.
- **Modify UI Copy / Languages**:
  - Edit `src/i18n/translations.ts` (keep `ru`, `uz`, and `en` keys identical in shape; TypeScript `npm run lint` will catch missing keys).
- **Update Store Location, Phones, or Payment Card**:
  - Frontend map/links/phones: `src/utils/format.ts`, `src/components/Footer.tsx`, `src/components/CartDrawer.tsx`, `src/components/ProfileView.tsx`.
  - Backend bot/AI responses & QR card: `STORE_PHONES_DISPLAY`, `STORE_MAPS_URL`, `config.unifiedQrCardNumber` (`UNIFIED_QR_CARD_NUMBER` env var) in `backend/server.ts` (and `server.ts`), plus `index.html` JSON-LD.
- **Update Firestore Security Rules**:
  - Edit `firestore.rules`, keep invariants in `security_spec.md` & `firebase-blueprint.json` aligned, and deploy updated rules to Firebase.

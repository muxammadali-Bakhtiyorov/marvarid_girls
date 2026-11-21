# Security Summary

**Reviewed Files**: 14 (`backend/server.ts`, `server.ts`, `firestore.rules`, `package.json`, `vite.config.ts`, `index.html`, `src/App.tsx`, `src/types/store.ts`, `src/utils/format.ts`, `src/utils/api.ts`, `src/data/initialStoreData.ts`, `src/components/CartDrawer.tsx`, `src/components/ProfileView.tsx`, `src/components/LocationPickerModal.tsx`, `src/components/StorefrontView.tsx`, `src/i18n/translations.ts`)
**Issues Resolved**: 11

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| CORS Origin Handling | `backend/server.ts` | 4152 | When `ALLOWED_ORIGIN` was unset or did not match the request origin, CORS headers reflected arbitrary origins or fell back to wildcard `*`. | Medium | Fixed | Replaced with a strict `ALLOWED_CORS_ORIGINS` allowlist built from `ALLOWED_ORIGIN`, `MINI_APP_URL`, and non-production `localhost:3000`, with `Vary: Origin`. |
| Missing Order Cancellation Ownership Check | `backend/server.ts` | 5086 | `POST /api/my/orders/:id/cancel` allowed cancelling any order whose `user_uid` was `null` if the caller held any valid login token. | High | Fixed | Enforced `ownsByUid \|\| ownsByEmail` ownership verification and strict UUID format validation on `:id`. |
| Telegram Order & Receipt Binding Hijack | `backend/server.ts` | 1848 | Any Telegram user sending `/start pay_<orderId>` or a UUID in a receipt caption could bind someone else's Telegram order or overwrite receipt tracking. | High | Fixed | Added `canTelegramUserAccessOrder` checks across `handleCustomerPayDeepLink`, `handleCustomerReceiptSubmission`, and `rcpt_bind:` callbacks. |
| Receipt Callback Revision Bypass | `backend/server.ts` | 3837 | Admin receipt callbacks skipped revision matching if `targetRevision === 0`, allowing a forged or stale callback without a revision number to approve an order after a newer receipt arrived. | Medium | Fixed | Required valid non-negative integer `targetRevision` and enforced strict equality whenever `verif.receipt_revision > 0`. |
| Telegram Owner Secret Brute-Force | `backend/server.ts` | 2942 | The `/owner <secret>` command had no rate limit or failed-attempt lockout, allowing unlimited guessing attempts from any Telegram account. | Medium | Fixed | Added `ownerSecretFailures` tracking with a 5-attempt / 15-minute lockout per Telegram user ID. |
| Telegram File Path & Image Bomb Guard | `backend/server.ts` | 563 | `downloadTelegramFile` interpolated `file.file_path` without path-character validation or byte limits, and `sharp` ran without a maximum pixel ceiling. | Medium | Fixed | Validated `file_path` against safe path characters (rejecting `..` and leading `/`), capped downloads at 20 MB, and configured `limitInputPixels: 25_000_000` in `sharp`. |
| Expired Promo Acceptance & Input Bounds | `backend/server.ts` | 4562 | Promo lookup on `/api/promos` and `POST /api/orders` checked `active === true` without checking `expires_at`, and admin promo creation accepted unbounded discounts. | Medium | Fixed | Enforced `isPromoActiveAndUnexpired` in both backend checkout and `CartDrawer.tsx`, and added strict code/discount/date validation on `POST /api/admin/promos`. |
| Offline Sale Inventory Race Condition | `backend/server.ts` | 5566 | Concurrent offline sale requests on the same dress could read stale `age_sizes` stock and oversell inventory below zero. | Medium | Fixed | Serialized offline sales per product ID using `withOrderLock(\`prod:${productId}\`, ...)` and bounded `unitPriceUzs` and `PATCH /api/admin/products/:id` fields. |
| AI Endpoint & Client Payload Bounds | `backend/server.ts` | 5642 | `/api/ai/ask` forwarded unbounded `history` and `catalog` arrays from callers directly into AI prompt formatting. | Low | Fixed | Capped `history` to the last 6 messages (300 chars each), `fallbackCatalog` to 30 bounded entries, and product fields to safe character lengths in both `backend/server.ts` and `server.ts`. |
| Unsafe URL Scheme Handling | `src/utils/format.ts` | 28 | Links extracted from `address` strings, product images, and Telegram receipt links were not restricted to safe `http:`/`https:` schemes. | Medium | Fixed | Added `sanitizeSafeUrl` rejecting `javascript:`, `data:`, and protocol-relative `//` URLs, applied in `format.ts` and `api.ts`. |
| Firestore Profile URL Validation | `firestore.rules` | 64 | User profile writes validated `photoURL` length (`<= 500`) but did not verify that it began with `https://`. | Low | Fixed | Required `data.photoURL.matches('^https://.*')` in `isValidUserProfile` and deployed the updated rules. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts`, `backend/server.ts` | Private credentials (`GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `R2_SECRET_ACCESS_KEY`, `TELEGRAM_BOT_TOKEN`) are read exclusively from `process.env` on the server and never sent to the browser. |
| Authentication & Token Verification | `backend/server.ts` | Firebase RS256 ID tokens are cryptographically verified against Google X.509 certificates (`aud`, `iss`, `exp`), and Telegram Mini App `initData` uses HMAC-SHA256 verification with `auth_date` freshness checks. |
| Admin Access Control | `backend/server.ts`, `firestore.rules` | `/api/admin/*` routes enforce `requireAdmin` with brute-force IP lockout (`failedAdminAuthMap`), requiring either a timing-safe `ADMIN_API_KEY` or a verified Google admin email. |
| Database & Storage Access | `backend/server.ts` | Supabase client methods use parameterized query builders and strict ID/UUID validation; R2 object deletion is constrained to parsed key paths inside the store bucket. |
| Webhook & Double-Click Safety | `backend/server.ts` | Telegram webhook validates `X-Telegram-Bot-Api-Secret-Token` with `crypto.timingSafeEqual`, deduplicates `update_id`, and serializes receipt/status updates per order via `withOrderLock` and optimistic status transitions. |

---

## PoC Verification

### Unpermitted Cross-Origin Requests (CORS)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Permissive Cross-Origin Access |
| Impact | Medium |
| Affected File | `backend/server.ts:4152-4180` |
| Test Scenario | HTTP request sent with `Origin: https://evil.example` when `ALLOWED_ORIGIN` is unset or set to `https://marvaridgirls.uz`. |

#### How It Was Fixed
Built a normalized `ALLOWED_CORS_ORIGINS` set populated only from `ALLOWED_ORIGIN`, `MINI_APP_URL`, and `localhost:3000` in non-production environments, setting `Vary: Origin` and omitting `Access-Control-Allow-Origin` for unrecognized origins.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Browser sends request with `Origin: https://evil.example` to Express middleware (`backend/server.ts:4173`) | Origin parsed and stripped of trailing slashes |
| 2 | `ALLOWED_CORS_ORIGINS.has('https://evil.example')` evaluates at `backend/server.ts:4176` | Evaluates to `false` |
| 3 | Response omits `Access-Control-Allow-Origin` header | **Blocked by Browser Same-Origin Policy** |

#### Conclusion
**Fix Verified** - Untrusted third-party sites can no longer read authenticated API responses cross-origin even when `ALLOWED_ORIGIN` is omitted.

---

### Unauthorized Cancellation of Another Customer's Order

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Ownership Check on Order Cancellation |
| Impact | High |
| Affected File | `backend/server.ts:5074-5100` |
| Test Scenario | Authenticated Attacker A sends `POST /api/my/orders/<victim-order-uuid>/cancel` targeting an order where `user_uid` is `null` and `user_email` belongs to Victim B. |

#### How It Was Fixed
Validated `:id` as a strict UUID, and required either `existing.user_uid === verifiedUser.uid` or (when `user_uid` is null) case-insensitive equality between `existing.user_email` and `verifiedUser.email`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/my/orders/<victim-uuid>/cancel` passes Firebase/Telegram token check at `backend/server.ts:5074` | Caller identity resolved as Attacker A |
| 2 | Ownership check runs at `backend/server.ts:5086-5095` | `ownsByUid` is `false` and `ownsByEmail` is `false` |
| 3 | Handler returns `{ status: 403, error: 'You cannot cancel another customer order' }` | **Rejected with HTTP 403** |

#### Conclusion
**Fix Verified** - Customers can only cancel their own unpaid orders.

---

### Telegram Receipt & Deep-Link Order Hijacking

#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-User Order Binding via Telegram Deep Link or Caption |
| Impact | High |
| Affected File | `backend/server.ts:1848-1859, 2406, 2474, 2590` |
| Test Scenario | Attacker sends `/start pay_<victim-order-uuid>` or uploads a photo with `<victim-order-uuid>` in the caption for an order belonging to Telegram user `999888`. |

#### How It Was Fixed
Added `canTelegramUserAccessOrder(order, tgUserId)` rejecting orders already bound to another `customer_tg_user_id` or `tg:<otherId>` UID, enforced in `handleCustomerPayDeepLink`, `handleCustomerReceiptSubmission`, and `rcpt_bind:` callbacks.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Deep-link or receipt caption supplies `<victim-order-uuid>` (`backend/server.ts:2474` / `2590`) | Candidate order loaded from Supabase |
| 2 | `canTelegramUserAccessOrder(order, attackerTgId)` compares `customer_tg_user_id` and `tg:` UID (`backend/server.ts:1848-1859`) | Returns `false` |
| 3 | Deep-link aborts with an ownership error; caption receipt ignores `candidate` and never forwards to admins | **Blocked Before Binding** |

#### Conclusion
**Fix Verified** - Telegram users cannot hijack or attach receipts to another user's order.

---

### Stale or Forged Receipt Revision Approval

#### Summary
| Field | Value |
|---|---|
| Issue Type | Callback Authorization / Replay Guard Bypass |
| Impact | Medium |
| Affected File | `backend/server.ts:3757-3847` |
| Test Scenario | An admin taps or replays a callback payload `qr_approve:<orderId>:0` after a customer submitted receipt revision `2`. |

#### How It Was Fixed
Enforced integer parsing (`Number.isSafeInteger(parsedRev) && parsedRev >= 0`) and changed the revision check so any order with `verif.receipt_revision > 0` requires exact equality `targetRevision === verif.receipt_revision`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Callback `qr_approve:<orderId>:0` parsed at `backend/server.ts:3757-3765` | `targetRevision` set to `0` |
| 2 | Condition `verif.receipt_revision > 0 && targetRevision !== verif.receipt_revision` checked at `backend/server.ts:3837` | Evaluates to `true` (`2 !== 0`) |
| 3 | Inline keyboard cleared and callback answered with new-receipt warning | **Approval Blocked** |

#### Conclusion
**Fix Verified** - Outdated or revision-omitted approval callbacks cannot approve newer receipt uploads.

---

### `/owner <secret>` Brute-Force Lockout

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Brute-Force Protection on Bot Secret Command |
| Impact | Medium |
| Affected File | `backend/server.ts:2940-2970` |
| Test Scenario | A Telegram user sends 6 consecutive wrong `/owner wrongpass` commands to `@marvarid_gurlsbot`. |

#### How It Was Fixed
Tracked failed secret attempts per Telegram user ID in `ownerSecretFailures` with a 15-minute window and rejected all checks once `fails >= 5`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Attempts 1–5 fail `safeEqual` at `backend/server.ts:2951` | `ownerSecretFailures` increments `fails` to `5` |
| 2 | Attempt 6 hits the lockout guard at `backend/server.ts:2942-2949` | Lockout condition triggers prior to secret comparison |
| 3 | Bot replies with 15-minute cooldown message and returns | **Brute Force Blocked** |

#### Conclusion
**Fix Verified** - Automated password guessing against `/owner` is throttled after 5 failed attempts.

---

### Malformed Telegram File Path & Oversized Image Protection

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated File Path & Unbounded Image Decompression |
| Impact | Medium |
| Affected File | `backend/server.ts:563-595, 879` |
| Test Scenario | `getFile` returns a path containing `../../secret` or an image stream exceeding 20 MB / 25 megapixels. |

#### How It Was Fixed
Restricted `file.file_path` to `^[a-zA-Z0-9._\-\/]+$` without `..` or leading `/`, rejected responses exceeding 20 MB, and configured `sharp(..., { limitInputPixels: 25_000_000 })`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `downloadTelegramFile` inspects `file.file_path` at `backend/server.ts:570-576` | Rejects `..` or invalid characters before `fetch` |
| 2 | Download stream checks `content-length` and `buf.byteLength` against `20 * 1024 * 1024` (`backend/server.ts:586-592`) | Aborts oversized payloads |
| 3 | `toLightweightWebp` enforces `limitInputPixels: 25_000_000` (`backend/server.ts:879`) | **Oversized/Traversal Payloads Blocked** |

#### Conclusion
**Fix Verified** - File downloads and WebP conversions are path-constrained and bounded in memory and pixel dimensions.

---

### Expired Promo Codes & Unbounded Admin Promo Inputs

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Expiration Validation & Input Bounds |
| Impact | Medium |
| Affected File | `backend/server.ts:4562-4590, 5913-5945` and `src/components/CartDrawer.tsx:170-175` |
| Test Scenario | Customer applies an active promo with `expires_at: '2025-01-01'`, or admin payload submits `type: 'percent', value: 500`. |

#### How It Was Fixed
Added `isPromoActiveAndUnexpired` to backend promo caching and checkout, mirrored expiration checking in `CartDrawer.tsx`, and bounded admin promo code formats, discount values (`1–100%` or `1 000–10 000 000 UZS`), and `YYYY-MM-DD` expiration dates.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Promo row with `expires_at: '2025-01-01'` reaches `isPromoActiveAndUnexpired` (`backend/server.ts:4562-4568`) | `endOfDayMs < Date.now()`, returns `false` |
| 2 | Both `/api/promos` and `POST /api/orders` exclude expired promos | Discount evaluates to `0` |
| 3 | `POST /api/admin/promos` with `value: 500` hits `rawValue > 100` check (`backend/server.ts:5927`) | **Rejected with HTTP 400** |

#### Conclusion
**Fix Verified** - Expired promo codes cannot apply discounts and malformed admin promo inputs are rejected.

---

### Concurrent Offline Sale Stock Race

#### Summary
| Field | Value |
|---|---|
| Issue Type | Concurrent Inventory Over-Deduction |
| Impact | Medium |
| Affected File | `backend/server.ts:5566-5690` |
| Test Scenario | Two simultaneous `POST /api/admin/products/:id/sell-offline` calls for the last remaining item in size `10-11y`. |

#### How It Was Fixed
Wrapped the read-verify-deduct-order sequence inside `withOrderLock(\`prod:${productId}\`, ...)` and added upper bounds on `unitPriceUzs` and admin product edits.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request 1 and Request 2 arrive simultaneously at `backend/server.ts:5566` | Both queue on lock key `prod:<productId>` |
| 2 | Request 1 deducts the final unit (`availableQty` goes from `1` to `0`) | Request 1 completes and logs 1 offline sale |
| 3 | Request 2 runs after lock release and reads `availableQty = 0` (`backend/server.ts:5595`) | **Rejected with HTTP 400 (`Not enough stock`)** |

#### Conclusion
**Fix Verified** - Simultaneous offline sales cannot oversell remaining boutique stock.

---

### Unbounded AI Prompt Payloads

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unbounded Request Payload Amplification |
| Impact | Low |
| Affected File | `backend/server.ts:5642-5690` and `server.ts:138-180` |
| Test Scenario | Caller sends `/api/ai/ask` with 500 `history` turns and 1,000-item `catalog` objects. |

#### How It Was Fixed
Bounded `history` to the most recent 6 entries (300 chars each), `fallbackCatalog` to 30 products, and product strings/sizes to fixed caps before building the assistant prompt.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Oversized `history` and `catalog` arrive at `/api/ai/ask` (`backend/server.ts:5642`) | Handler begins payload normalization |
| 2 | `.slice(-6)` and `.slice(0, 30)` trim arrays; strings sliced to `60–300` chars | Oversized arrays discarded |
| 3 | Bounded objects passed to FAQ matcher and assistant | **Handled Within Limits** |

#### Conclusion
**Fix Verified** - Excessive client arrays cannot bloat backend memory or AI prompt tokens.

---

### Unsafe Link Schemes in Stored Addresses, Products, and Receipts

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe URL Scheme Rendering |
| Impact | Medium |
| Affected File | `src/utils/format.ts:28-64` and `src/utils/api.ts:159, 220` |
| Test Scenario | A product image field or parsed order address contains `javascript:alert(1)` or a protocol-relative `//evil.example`. |

#### How It Was Fixed
Added `sanitizeSafeUrl(raw, { allowRelative })` permitting only `http:` and `https:` URLs (plus single-slash relative asset paths when explicitly allowed) and applied it when mapping products, orders, and extracted map links.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `javascript:alert(1)` reaches `sanitizeSafeUrl` (`src/utils/format.ts:28`) | Parsed via `new URL(...)` |
| 2 | Protocol check rejects non-`http:`/`https:` scheme (`src/utils/format.ts:44`) | Returns `null` |
| 3 | UI component omits clickable link or falls back to safe placeholder | **Script Execution Prevented** |

#### Conclusion
**Fix Verified** - Non-HTTP(S) links cannot reach interactive `href` or `src` attributes.

---

### Unvalidated Profile Photo URL Scheme in Firestore Rules

#### Summary
| Field | Value |
|---|---|
| Issue Type | Permissive Client Write Schema |
| Impact | Low |
| Affected File | `firestore.rules:64` |
| Test Scenario | Authenticated client attempts to write `photoURL: "javascript:alert(1)"` into `/users/{uid}`. |

#### How It Was Fixed
Updated `isValidUserProfile` in `firestore.rules` to require `data.photoURL.matches('^https://.*')` and deployed the updated ruleset.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Client submits Firestore `set`/`update` on `/users/{uid}` with `photoURL: "javascript:alert(1)"` | Firestore rules evaluate `isValidUserProfile` |
| 2 | `data.photoURL.matches('^https://.*')` at `firestore.rules:64` evaluates | Returns `false` |
| 3 | Firestore rejects the document write | **Rejected by Security Rules** |

#### Conclusion
**Fix Verified** - Only HTTPS profile photo URLs can be stored in Firestore user profiles.

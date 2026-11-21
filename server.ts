import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';

const PORT = 3000;
const GEMINI_MODEL = 'gemini-4-hydrogen';

function buildAiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const aiHits = new Map<string, { count: number; resetAt: number }>();
function checkAiRateLimit(ip: string): boolean {
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const maxHits = 30;
  const entry = aiHits.get(ip);
  if (!entry || now > entry.resetAt) {
    if (aiHits.size > 2000) aiHits.clear();
    aiHits.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= maxHits;
}

const STORE_PHONES = '+998 33 571 11 12 | +998 33 571 11 13';
const STORE_TG = 'https://t.me/marvarid_girls';
const STORE_IG = 'https://instagram.com/marvarid_girls';
const STORE_MAP = 'https://www.google.com/maps?q=41.347091,69.199376&ll=41.347091,69.199376&z=16';

function matchDeterministicPreviewFaq(params: {
  question: string;
  lang: 'ru' | 'uz' | 'en';
  focusedProduct: Record<string, unknown> | null;
}): string | null {
  const q = params.question.trim().toLowerCase();
  if (!q) return null;
  const pick = (uz: string, ru: string, en: string) =>
    params.lang === 'uz' ? uz : params.lang === 'en' ? en : ru;

  const words = q.split(/\s+/).filter(Boolean).length;
  if (
    words <= 4 &&
    /\b(?:assalom|salom|привет|здравствуй|салом|hello|hi|rahmat|спасибо|thanks)\b/i.test(q)
  ) {
    return /\b(?:rahmat|спасибо|thanks)\b/i.test(q)
      ? pick('Arzimaydi! 🌸', 'Всегда рады помочь! 🌸', 'You’re welcome! 🌸')
      : pick(
          'Assalomu alaykum! 🌸 Narx, o‘lcham, manzil yoki aloqa bo‘yicha savolingizni yozing!',
          'Assalomu alaykum! 🌸 Спрашивайте о размерах, ценах, адресе или доставке!',
          'Assalomu alaykum! 🌸 Ask about sizes, prices, location, or contacts!',
        );
  }

  const hasGarment = /(?:koylak|ko'ylak|xudi|hoodie|dress|плать|худи|джинс|jinsi|komplekt|комплект|narx|qancha|сколько|стоит|цена|bormi|chiqtimi|есть ли|how much|price)/i.test(q);
  if (
    /(?:telefon|raqam|nomer|bog'lan|boglan|aloqa|телефон|номер|контакт|позвон|связ|phone|call|contact|tg|канал|kanal|t\.me|channel|соцсет)/i.test(q) ||
    (/(?:insta|instagram|инст)/i.test(q) && !hasGarment)
  ) {
    return pick(
      `📞 Aloqa: ${STORE_PHONES}\n📣 Telegram: ${STORE_TG}\n📸 Instagram: @marvarid_girls (${STORE_IG})`,
      `📞 Контакты: ${STORE_PHONES}\n📣 Telegram: ${STORE_TG}\n📸 Instagram: @marvarid_girls (${STORE_IG})`,
      `📞 Phones: ${STORE_PHONES}\n📣 Telegram: ${STORE_TG}\n📸 Instagram: @marvarid_girls (${STORE_IG})`,
    );
  }

  if (/(?:manzil|qayer|lokatsiy|xarita|olib ket|yetkaz|dostavk|yandex|yandeks|ish vaqt|адрес|где\b|локац|карт|самовывоз|доставк|яндекс|график|location|address|where\b|maps|pickup|delivery|hours)/i.test(q)) {
    return pick(
      `📍 Manzil: Shayxontohur tumani, Onkologiya shifoxonasi yonida.\n🗺 ${STORE_MAP}\n🕒 10:00 – 20:00 | Yandex Delivery | Tel: ${STORE_PHONES}`,
      `📍 Самовывоз: Шайхантахурский р-н, рядом с Онкологической больницей.\n🗺 ${STORE_MAP}\n🕒 10:00 – 20:00 | Яндекс Доставка | Тел: ${STORE_PHONES}`,
      `📍 Pickup: Shaykhantahur district, near Oncology Hospital.\n🗺 ${STORE_MAP}\n🕒 10:00 – 20:00 | Yandex Delivery | Phone: ${STORE_PHONES}`,
    );
  }

  const asksSize = /(?:таблиц|размер|подойд|сидит|маломер|большемер|рост\b|груд|тали|бедр|jadval|o'lcham|olcham|razmer|sig'ad|sigad|to'g'ri kel|togri kel|mos kel|bo'y|boy\b|fit|fitting|size chart|size guide|measure|height)/i.test(q);
  const asksPrice = /(?:сколько|стоит|цена|нарх|narx|qancha|how much|price|cost|bormi|есть ли)/i.test(q);
  if (asksSize && (!asksPrice || /(?:таблиц|jadval|chart|guide|сидит|подойд|fit|bo'y|рост|sm|cm|см)/i.test(q))) {
    return pick(
      '📏 O‘lchamlar jadvali (8–16 yosh):\n• 8–9y: 128–134 sm\n• 10–11y: 140–146 sm\n• 12–13y: 152–158 sm\n• 14–16y: 164–170 sm\n💡 Ikki o‘lcham orasida bo‘lsa kattaroq o‘lcham oling.',
      '📏 Таблица размеров (8–16 лет):\n• 8–9y: рост 128–134 см | грудь 66–69 | талия 58–60 | бёдра 70–73 см\n• 10–11y: рост 140–146 см | грудь 72–75 | талия 62–64 | бёдра 76–79 см\n• 12–13y: рост 152–158 см | грудь 78–82 | талия 65–68 | бёдра 82–86 см\n• 14–16y: рост 164–170 см | грудь 84–88 | талия 68–72 | бёдра 88–92 см',
      '📏 Size Guide (8–16y):\n• 8–9y: 128–134 cm\n• 10–11y: 140–146 cm\n• 12–13y: 152–158 cm\n• 14–16y: 164–170 cm',
    );
  }

  if (/(?:payme|click|uzum|qr|оплат|карт|чек|to'lov|tolov|karta|chek|payment|pay\b|receipt)/i.test(q)) {
    return pick(
      '💳 To‘lov barcha bank va to‘lov ilovalari uchun Yagona QR-kod (karta 8888 0124 6579 5503) orqali amalga oshiriladi. Buyurtmadan so‘ng chekni Telegram botga yuboring!',
      '💳 Оплата работает по Единому QR-коду (бизнес-карта 8888 0124 6579 5503) через любое банковское или платёжное приложение. После оплаты отправьте чек в Telegram-бот!',
      '💳 Payment works via our Unified QR Code (business card 8888 0124 6579 5503) in any banking or payment app. After paying, send your receipt to our Telegram bot!',
    );
  }

  if (/(?:возврат|обмен|отмен|qaytar|almashtir|bekor|return|exchange|cancel)/i.test(q)) {
    return pick(
      `🔄 14 kun ichida o‘lchamni almashtirish mumkin. Tel: ${STORE_PHONES}`,
      `🔄 Обмен размера в течение 14 дней. Тел: ${STORE_PHONES}`,
      `🔄 14-day size exchange available. Phone: ${STORE_PHONES}`,
    );
  }

  if (params.focusedProduct && asksPrice) {
    const title = String(params.focusedProduct.title ?? 'Item');
    const price = Number(params.focusedProduct.priceUzs ?? 0);
    return `${title} — ${price.toLocaleString('en-US').replace(/,/g, ' ')} UZS`;
  }

  return null;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true, service: 'marvarid-girls-preview' });
  });

  app.post('/api/ai/ask', async (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAiRateLimit(ip)) {
      res.status(429).json({ ok: false, error: 'Too many requests. Please wait a moment.' });
      return;
    }

    const body = (req.body ?? {}) as {
      question?: unknown;
      lang?: unknown;
      product?: Record<string, unknown> | null;
      history?: Array<{ role?: string; text?: string }>;
      catalog?: Array<{
        id?: string;
        title?: string;
        category?: string;
        priceUzs?: number;
        ageSizes?: Record<string, number>;
      }>;
    };

    const question = typeof body.question === 'string' ? body.question.trim().slice(0, 1000) : '';
    const lang = body.lang === 'uz' || body.lang === 'en' ? body.lang : 'ru';
    if (!question) {
      res.status(400).json({ ok: false, error: 'Question is required' });
      return;
    }

    const quickAnswer = matchDeterministicPreviewFaq({
      question,
      lang,
      focusedProduct: body.product ?? null,
    });
    if (quickAnswer) {
      res.status(200).json({ ok: true, answer: quickAnswer });
      return;
    }

    const ai = buildAiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const catalogLines = Array.isArray(body.catalog)
      ? body.catalog.slice(0, 25).map((item) => {
          const sizes = item.ageSizes && typeof item.ageSizes === 'object'
            ? Object.entries(item.ageSizes)
                .slice(0, 12)
                .filter(([, v]) => Number(v) > 0)
                .map(([k, v]) => `${String(k).slice(0, 16)}:${Math.floor(Number(v))}`)
                .join(',')
            : '0';
          return `${String(item.title ?? 'Item').slice(0, 80)}|${String(item.category ?? '').slice(0, 40)}|${Math.max(
            0,
            Math.round(Number(item.priceUzs ?? 0) || 0),
          )}|${sizes}`;
        })
      : [];

    const focusedProduct = body.product && typeof body.product === 'object'
      ? `\nFocused: ${JSON.stringify({
          title: String(body.product.title ?? '').slice(0, 120),
          priceUzs: Math.max(0, Math.round(Number(body.product.priceUzs ?? 0) || 0)),
          ageSizes: body.product.ageSizes ?? {},
          fabric: String(body.product.fabric ?? '').slice(0, 160),
        })}`
      : '';

    const historyText = Array.isArray(body.history)
      ? body.history
          .slice(-4)
          .map((h) => `${h.role === 'user' ? 'U' : 'A'}: ${String(h.text ?? '').slice(0, 220)}`)
          .join('\n')
      : '';

    const systemInstruction = `Marvarid Girls assistant (Tashkent, girls 8-16). Reply in "${lang}". Only cite prices/stock from Catalog.
Contacts: ${STORE_PHONES} | TG: ${STORE_TG} | IG: @marvarid_girls | Map: ${STORE_MAP}
Catalog:
${catalogLines.join('\n') || 'Empty'}${focusedProduct}`;

    try {
      const prompt = historyText ? `${historyText}\nU: ${question}` : question;
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction,
          maxOutputTokens: 260,
        },
      });

      const answer = response.text?.trim() || 'Sorry, I could not generate a response.';
      res.status(200).json({ ok: true, answer });
    } catch (err) {
      console.error('[ai/ask] Gemini error:', err);
      res.status(502).json({ ok: false, error: 'AI service temporarily unavailable.' });
    }
  });

  app.all('/api/*', (_req: Request, res: Response) => {
    res.status(404).json({ ok: false, error: 'API route not found on preview server' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[preview-server] Running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();

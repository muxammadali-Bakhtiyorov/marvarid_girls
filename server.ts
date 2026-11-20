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

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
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

    const ai = buildAiClient();
    if (!ai) {
      res.status(503).json({
        ok: false,
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
      return;
    }

    const catalogLines = Array.isArray(body.catalog)
      ? body.catalog.slice(0, 40).map((item) => {
          const sizes = item.ageSizes
            ? Object.entries(item.ageSizes)
                .map(([k, v]) => `${k}:${v}`)
                .join(', ')
            : 'ask';
          return `- ${item.title ?? 'Item'} (${item.category ?? 'General'}) | ${Number(
            item.priceUzs ?? 0,
          ).toLocaleString('en-US')} UZS | Sizes: ${sizes}`;
        })
      : [];

    const focusedProduct = body.product
      ? `\nCurrently viewed product: ${JSON.stringify({
          title: body.product.title,
          category: body.product.category,
          priceUzs: body.product.priceUzs,
          ageSizes: body.product.ageSizes,
          fabric: body.product.fabric,
          care: body.product.care,
          description: body.product.description,
        })}`
      : '';

    const historyText = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map((h) => `${h.role === 'user' ? 'Customer' : 'Assistant'}: ${String(h.text ?? '').slice(0, 400)}`)
          .join('\n')
      : '';

    const systemInstruction = `You are the helpful customer assistant for Marvarid Girls (a trendy clothing store in Tashkent, Uzbekistan for girls aged 8-16).
Reply in language code "${lang}" ("ru" = Russian, "uz" = Uzbek Latin, "en" = English) unless the customer writes in another language, in which case match their language.
Keep answers concise, friendly, and accurate. Never invent stock numbers or prices not shown in the catalog.

Store facts:
- Age sizes & height chart:
  * 8-9y: height 128-137 cm
  * 10-11y: height 138-149 cm
  * 12-13y: height 150-160 cm
  * 14-16y: height 161-170 cm
  Tip: For hoodies, outerwear, or between heights, suggest sizing up.
- Payments accepted: Payme, Click, Uzum. Users sign in with Google (or use the Telegram Mini App) to checkout and track orders.
- Unpaid orders (status "pending" or "processing") can be cancelled directly in "My Profile & Orders", which restores stock automatically.
- Delivery: Yandex Delivery across Tashkent (paid at Yandex rate), OR free local pickup in Shaykhantahur district near the Oncology Hospital (Google Maps: https://www.google.com/maps?q=41.347091,69.199376&ll=41.347091,69.199376&z=16).
- Promo codes customers can try if asked: SCHOOL15 (15% off), MARVARID50 (50 000 UZS off orders over 200 000 UZS).
- 14-day size exchange on unworn items with tags.

Live catalog snapshot:
${catalogLines.join('\n') || 'Catalog items not attached.'}${focusedProduct}`;

    try {
      const prompt = historyText ? `${historyText}\nCustomer: ${question}` : question;
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction,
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

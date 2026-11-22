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

type BotLang = 'ru' | 'uz' | 'en';
type AgeSizeBucket = '8-9y' | '10-11y' | '12-13y' | '14-16y';
type RuleCategoryKey = 'Dresses' | 'Hoodies' | 'Denim' | 'Sets' | 'Jackets' | 'Skirts';
type ColorBucket = 'pink' | 'lilac' | 'blue' | 'yellow' | 'mint' | 'white' | 'black' | 'beige';

interface PreviewCatalogItem {
  id?: string;
  title?: string;
  category?: string;
  priceUzs?: number;
  ageSizes?: Record<string, number>;
}

type SynonymGroup = readonly RegExp[];

interface RuleIntentDefinition {
  id: string;
  requiredSynonymGroups: readonly SynonymGroup[];
  optionalSynonymGroups?: readonly SynonymGroup[];
  excludedPatterns?: readonly RegExp[];
  maxWords?: number;
  requiresFocusedProduct?: boolean;
  baseConfidence: number;
  buildAnswer: (lang: BotLang, focusedProduct: Record<string, unknown> | null) => string | null;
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
  confidence: number;
}

const RULE_CONFIDENCE_THRESHOLD = 0.72;
const RULE_AMBIGUITY_MARGIN = 0.14;

const CATEGORY_SYNONYM_GROUPS: Record<RuleCategoryKey, readonly RegExp[]> = {
  Dresses: [/плать/i, /сарафан/i, /koylak/i, /ko'ylak/i, /ko‘ylak/i, /\bdress(?:es)?\b/i, /\bsundress\b/i],
  Hoodies: [/худи/i, /толстовк/i, /свитшот/i, /кофт/i, /\bxudi\b/i, /\bhoodie/i, /\bsweatshirt/i],
  Denim: [/джинс/i, /брюк/i, /карго/i, /\bjinsi\b/i, /\bshim\b/i, /\bdenim\b/i, /\bjeans\b/i, /\bcargo\b/i],
  Sets: [/комплект/i, /костюм/i, /набор/i, /двойк/i, /komplekt/i, /kostyum/i, /\bsets?\b/i, /\boutfit/i],
  Jackets: [/куртк/i, /бомбер/i, /ветровк/i, /жилет/i, /kurtka/i, /bomber/i, /\bjacket/i, /\bvarsity\b/i],
  Skirts: [/юбк/i, /yubka/i, /\bskirt/i],
};

const COLOR_SYNONYM_GROUPS: Record<ColorBucket, readonly RegExp[]> = {
  pink: [/розов/i, /пудр/i, /малин/i, /клубнич/i, /pushti/i, /\bpink\b/i, /\bberry\b/i, /\brose\b/i],
  lilac: [/сирен/i, /лавандов/i, /фиолет/i, /лилов/i, /binafsha/i, /siyohrang/i, /\blilac\b/i, /\blavender\b/i, /\bpurple\b/i],
  blue: [/син(?:ий|яя|ее|ие)?/i, /голуб/i, /индиго/i, /ko'k/i, /ko‘k/i, /\bkok\b/i, /havorang/i, /\bblue\b/i, /\bindigo\b/i],
  yellow: [/желт/i, /жёлт/i, /лимон/i, /солнеч/i, /sariq/i, /\byellow\b/i, /\bsunshine\b/i],
  mint: [/зелен/i, /зелён/i, /мят/i, /yashil/i, /yalpiz/i, /\bmint\b/i, /\bgreen\b/i],
  white: [/бел(?:ый|ая|ое|ые)?/i, /кремов/i, /молоч/i, /\boq\b/i, /qaymoq/i, /\bwhite\b/i, /\bcream\b/i, /\bivory\b/i],
  black: [/черн/i, /чёрн/i, /\bqora\b/i, /\bblack\b/i],
  beige: [/беж/i, /песоч/i, /кофе/i, /och\s+jigarrang/i, /\bbeige\b/i, /\bsand\b/i],
};

function matchesSynonymGroup(text: string, group: SynonymGroup): boolean {
  return group.some((pattern) => pattern.test(text));
}

function mapAgeOrHeightToSize(age?: number | null, heightCm?: number | null): AgeSizeBucket | null {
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

function parsePriceAmount(rawDigits: string, unitRaw?: string): number {
  const num = Number(rawDigits.replace(/[\s.,_]/g, ''));
  if (!Number.isFinite(num) || num <= 0) return 0;
  const unit = (unitRaw ?? '').toLowerCase();
  if (/^(?:k|к|тыс|ming|thousand)$/.test(unit) || (num < 1000 && unit !== '')) {
    return Math.round(num * 1000);
  }
  return num < 1000 ? Math.round(num * 1000) : Math.round(num);
}

function extractQueryConstraints(q: string): ExtractedQueryConstraints {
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
    for (const [color, patterns] of Object.entries(COLOR_SYNONYM_GROUPS) as Array<
      [ColorBucket, readonly RegExp[]]
    >) {
      if (patterns.some((p) => p.test(token))) {
        if (!excludedColors.includes(color)) excludedColors.push(color);
        mappedNegation = true;
      }
    }
    for (const [cat, patterns] of Object.entries(CATEGORY_SYNONYM_GROUPS) as Array<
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
  for (const [cat, patterns] of Object.entries(CATEGORY_SYNONYM_GROUPS) as Array<
    [RuleCategoryKey, readonly RegExp[]]
  >) {
    if (!excludedCategories.includes(cat) && matchesSynonymGroup(q, patterns)) {
      category = cat;
      break;
    }
  }

  let color: ColorBucket | null = null;
  for (const [c, patterns] of Object.entries(COLOR_SYNONYM_GROUPS) as Array<
    [ColorBucket, readonly RegExp[]]
  >) {
    if (!excludedColors.includes(c) && matchesSynonymGroup(q, patterns)) {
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
    sizeKey = mapAgeOrHeightToSize(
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
    const parsed = parsePriceAmount(rawVal, unitVal);
    if (parsed >= 20_000) maxPriceUzs = parsed;
  }
  const minMatch = q.match(
    /(?:от|дороже|выше|from|over|min|above)\s*(\d[\d\s.,]{0,10})\s*(k|к|тыс|ming|сум|so'm|som|uzs)?(?![a-zа-яёўқғҳ0-9])|(\d[\d\s.,]{0,10})\s*(k|к|тыс|ming)?\s*(?:dan\s+boshlab|dan\s+yuqori)(?![a-zа-яёўқғҳ0-9])/i,
  );
  if (minMatch) {
    const rawVal = minMatch[1] ?? minMatch[3] ?? '';
    const unitVal = minMatch[2] ?? minMatch[4];
    const parsed = parsePriceAmount(rawVal, unitVal);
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

function itemMatchesColor(itemText: string, color: ColorBucket): boolean {
  return COLOR_SYNONYM_GROUPS[color].some((pattern) => pattern.test(itemText));
}

function itemMatchesCategory(categoryText: string, titleText: string, cat: RuleCategoryKey): boolean {
  const normalized = categoryText.trim().toLowerCase();
  if (normalized === cat.toLowerCase()) return true;
  return CATEGORY_SYNONYM_GROUPS[cat].some((pattern) => pattern.test(`${categoryText} ${titleText}`));
}

function evaluateCatalogConstraintRule(params: {
  q: string;
  lang: BotLang;
  catalog: PreviewCatalogItem[];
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

  if (totalConstraints === 0) return null;
  if (constraints.isOpenEndedAdvice) return null;

  const matches = catalog.filter((item) => {
    const title = String(item.title ?? '');
    const category = String(item.category ?? '');
    const combinedText = `${title} ${category}`.toLowerCase();
    const price = Number(item.priceUzs ?? 0);
    const sizes = item.ageSizes ?? {};

    // AND logic across required attributes
    if (constraints.category && !itemMatchesCategory(category, title, constraints.category)) {
      return false;
    }
    if (constraints.color && !itemMatchesColor(combinedText, constraints.color)) {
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
    if (constraints.excludedCategories.some((exCat) => itemMatchesCategory(category, title, exCat))) {
      return false;
    }
    if (constraints.excludedColors.some((exCol) => itemMatchesColor(combinedText, exCol))) {
      return false;
    }
    if (constraints.excludedTerms.some((term) => combinedText.includes(term))) {
      return false;
    }
    return true;
  });

  // Compute confidence: multi-attribute AND/NOT queries or clear stock/price queries score higher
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
    return `• ${item.title ?? 'Item'} — ${priceStr}${availableSizes ? ` · ${availableSizes}` : ''}`;
  });

  const header = pick(
    `Topilgan modellar (${matches.length}):`,
    `Найдено по вашему запросу (${matches.length}):`,
    `Matching items in stock (${matches.length}):`,
  );

  return {
    ruleId: 'catalog_filter',
    confidence,
    answer: `${header}\n${lines.join('\n')}`,
  };
}

function buildPreviewFaqRules(): readonly RuleIntentDefinition[] {
  const hasGarmentExcluded: readonly RegExp[] = [
    /плать|худи|джинс|комплект|юбк|куртк|koylak|ko'ylak|xudi|jinsi|komplekt|dress|hoodie|skirt|jacket/i,
  ];
  const priceWordsExcluded: readonly RegExp[] = [
    /сколько|стоит|цена|нарх|narx|qancha|how much|price|cost/i,
  ];
  const cancelRefundExcluded: readonly RegExp[] = [
    /возврат|обмен|отмен|qaytar|almashtir|bekor|return|exchange|refund|cancel/i,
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
      buildAnswer: (lang) =>
        lang === 'uz'
          ? 'Arzimaydi! 🌸 Yana savollar bo‘lsa bemalol yozing!'
          : lang === 'en'
          ? 'You’re welcome! 🌸 Feel free to ask anytime!'
          : 'Всегда рады помочь! 🌸 Обращайтесь в любое время!',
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
      buildAnswer: (lang) =>
        lang === 'uz'
          ? 'Assalomu alaykum! 🌸 Narx, o‘lcham, manzil yoki aloqa bo‘yicha savolingizni yozing!'
          : lang === 'en'
          ? 'Assalomu alaykum! 🌸 Ask about sizes, prices, location, or contacts!'
          : 'Assalomu alaykum! 🌸 Спрашивайте о размерах, ценах, адресе или доставке!',
    },
    {
      id: 'contacts',
      requiredSynonymGroups: [
        [
          /телефон|номер|контакт|позвон|связ|канал|соцсет|telefon|raqam|nomer|bog'lan|boglan|aloqa|kanal|phone|call|contact|channel/i,
          /(?<![a-zа-яёўқғҳ0-9])(?:tg|t\.me|insta|instagram|инст[а-яё]*)(?![a-zа-яёўқғҳ0-9])/i,
        ],
      ],
      optionalSynonymGroups: [[/telegram|телеграм|номер|manager|менеджер/i]],
      excludedPatterns: [
        ...hasGarmentExcluded,
        ...priceWordsExcluded,
        /есть ли|chiqtimi|keldimi/i,
      ],
      baseConfidence: 0.88,
      buildAnswer: (lang) =>
        lang === 'uz'
          ? `📞 Aloqa: ${STORE_PHONES}\n📣 Telegram: ${STORE_TG}\n📸 Instagram: @marvarid_girls (${STORE_IG})`
          : lang === 'en'
          ? `📞 Phones: ${STORE_PHONES}\n📣 Telegram: ${STORE_TG}\n📸 Instagram: @marvarid_girls (${STORE_IG})`
          : `📞 Контакты: ${STORE_PHONES}\n📣 Telegram: ${STORE_TG}\n📸 Instagram: @marvarid_girls (${STORE_IG})`,
    },
    {
      id: 'location_delivery',
      requiredSynonymGroups: [
        [
          /манзил|manzil|qayer|qayda|lokatsiy|xarita|olib ket|yetkaz|dostavk|yandeks|yandex|ish vaqt|адрес|где(?![а-яё])|локац|карт|самовывоз|доставк|яндекс|график|режим|location|address|where\b|maps|pickup|delivery|hours/i,
        ],
      ],
      optionalSynonymGroups: [[/ташкент|toshkent|шайхант|шайхонт|онколог|время|со скольких|до скольких/i]],
      excludedPatterns: [/как\s+оплат|to'lov\s+qanday|payment\s+method/i],
      baseConfidence: 0.88,
      buildAnswer: (lang) =>
        lang === 'uz'
          ? `📍 Manzil: Shayxontohur tumani, Onkologiya shifoxonasi yonida.\n🗺 ${STORE_MAP}\n🕒 10:00 – 20:00 | Yandex Delivery | Tel: ${STORE_PHONES}`
          : lang === 'en'
          ? `📍 Pickup: Shaykhantahur district, near Oncology Hospital.\n🗺 ${STORE_MAP}\n🕒 10:00 – 20:00 | Yandex Delivery | Phone: ${STORE_PHONES}`
          : `📍 Самовывоз: Шайхантахурский р-н, рядом с Онкологической больницей.\n🗺 ${STORE_MAP}\n🕒 10:00 – 20:00 | Яндекс Доставка | Тел: ${STORE_PHONES}`,
    },
    {
      id: 'size_guide',
      requiredSynonymGroups: [
        [
          /таблиц|размер|подойд|сидит|маломер|большемер|рост(?![а-яё])|груд|тали|бедр|jadval|o'lcham|olcham|razmer|sig'ad|sigad|to'g'ri kel|togri kel|mos kel|bo'y|boy(?![a-z])|fit|fitting|size chart|size guide|measure|height/i,
        ],
      ],
      optionalSynonymGroups: [[/см|sm|cm|8-9|10-11|12-13|14-16/i]],
      excludedPatterns: priceWordsExcluded,
      baseConfidence: 0.85,
      buildAnswer: (lang) =>
        lang === 'uz'
          ? '📏 O‘lchamlar jadvali (8–16 yosh):\n• 8–9y: 128–134 sm\n• 10–11y: 140–146 sm\n• 12–13y: 152–158 sm\n• 14–16y: 164–170 sm\n💡 Ikki o‘lcham orasida bo‘lsa kattaroq o‘lcham oling.'
          : lang === 'en'
          ? '📏 Size Guide (8–16y):\n• 8–9y: 128–134 cm\n• 10–11y: 140–146 cm\n• 12–13y: 152–158 cm\n• 14–16y: 164–170 cm'
          : '📏 Таблица размеров (8–16 лет):\n• 8–9y: рост 128–134 см | грудь 66–69 | талия 58–60 | бёдра 70–73 см\n• 10–11y: рост 140–146 см | грудь 72–75 | талия 62–64 | бёдра 76–79 см\n• 12–13y: рост 152–158 см | грудь 78–82 | талия 65–68 | бёдра 82–86 см\n• 14–16y: рост 164–170 см | грудь 84–88 | талия 68–72 | бёдра 88–92 см',
    },
    {
      id: 'payment',
      requiredSynonymGroups: [
        [/payme|click|uzum|qr|оплат|карт|чек|to'lov|tolov|karta|chek|payment|pay\b|receipt/i],
      ],
      optionalSynonymGroups: [[/как|qanday|how|номер|счет|karta/i]],
      excludedPatterns: cancelRefundExcluded,
      baseConfidence: 0.87,
      buildAnswer: (lang) =>
        lang === 'uz'
          ? '💳 To‘lov barcha bank va to‘lov ilovalari uchun Yagona QR-kod (karta 8888 0124 6579 5503) orqali amalga oshiriladi. Buyurtmadan so‘ng chekni Telegram botga yuboring!'
          : lang === 'en'
          ? '💳 Payment works via our Unified QR Code (business card 8888 0124 6579 5503) in any banking or payment app. After paying, send your receipt to our Telegram bot!'
          : '💳 Оплата работает по Единому QR-коду (бизнес-карта 8888 0124 6579 5503) через любое банковское или платёжное приложение. После оплаты отправьте чек в Telegram-бот!',
    },
    {
      id: 'exchange_cancel',
      requiredSynonymGroups: [
        [/возврат|обмен|помен|отмен|qaytar|almashtir|bekor|return|exchange|refund|cancel/i],
      ],
      optionalSynonymGroups: [[/заказ|товар|размер|buyurtma|order|14/i]],
      baseConfidence: 0.88,
      buildAnswer: (lang) =>
        lang === 'uz'
          ? `🔄 14 kun ichida o‘lchamni almashtirish mumkin. Tel: ${STORE_PHONES}`
          : lang === 'en'
          ? `🔄 14-day size exchange available. Phone: ${STORE_PHONES}`
          : `🔄 Обмен размера в течение 14 дней. Тел: ${STORE_PHONES}`,
    },
    {
      id: 'focused_product_price',
      requiredSynonymGroups: [
        [/сколько|стоит|цена|нарх|narx|qancha|how much|price|cost|в наличии|есть ли|bormi/i],
      ],
      requiresFocusedProduct: true,
      baseConfidence: 0.9,
      buildAnswer: (_lang, focusedProduct) => {
        if (!focusedProduct) return null;
        const title = String(focusedProduct.title ?? 'Item');
        const price = Number(focusedProduct.priceUzs ?? 0);
        return `${title} — ${price.toLocaleString('en-US').replace(/,/g, ' ')} UZS`;
      },
    },
  ];
}

const PREVIEW_FAQ_RULES = buildPreviewFaqRules();

function matchDeterministicPreviewFaq(params: {
  question: string;
  lang: BotLang;
  focusedProduct: Record<string, unknown> | null;
  catalog?: PreviewCatalogItem[];
}): string | null {
  const q = params.question.trim().toLowerCase();
  if (!q) return null;

  const words = q.split(/\s+/).filter(Boolean);
  const constraints = extractQueryConstraints(q);
  const candidates: RuleEvaluationResult[] = [];

  for (const rule of PREVIEW_FAQ_RULES) {
    if (rule.requiresFocusedProduct && !params.focusedProduct) continue;
    if (rule.maxWords && words.length > rule.maxWords) continue;

    // OR logic inside each group, AND logic across all requiredSynonymGroups
    const allRequiredMatched = rule.requiredSynonymGroups.every((group) =>
      matchesSynonymGroup(q, group),
    );
    if (!allRequiredMatched) continue;

    // NOT logic for excluded patterns
    const hasExcluded =
      rule.excludedPatterns?.some((pattern) => pattern.test(q)) ?? false;
    if (hasExcluded) {
      // Allow size_guide ONLY if explicit chart/height words reinforce it
      const hasExplicitChartSignal =
        rule.id === 'size_guide' &&
        /(?:таблиц|jadval|chart|guide|сидит|подойд|fit|bo'y|рост|см|cm|sm)/i.test(q);
      if (!hasExplicitChartSignal) continue;
    }

    let confidence = rule.baseConfidence;
    if (rule.optionalSynonymGroups) {
      const bonusHits = rule.optionalSynonymGroups.filter((g) => matchesSynonymGroup(q, g)).length;
      confidence += Math.min(0.08, bonusHits * 0.04);
    }
    if (constraints.isOpenEndedAdvice) {
      confidence -= 0.25;
    }
    if (words.length > 14) {
      confidence -= 0.14;
    }

    const answer = rule.buildAnswer(params.lang, params.focusedProduct);
    if (!answer) continue;

    candidates.push({
      ruleId: rule.id,
      answer,
      confidence: Math.max(0, Math.min(1, confidence)),
    });
  }

  const catalogMatch = evaluateCatalogConstraintRule({
    q,
    lang: params.lang,
    catalog: params.catalog ?? [],
    constraints,
  });
  if (catalogMatch) {
    candidates.push(catalogMatch);
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.confidence - a.confidence);
  const top = candidates[0];
  const runnerUp = candidates[1];

  // Fall back to Gemini if confidence is low or two distinct intents are ambiguously close
  if (top.confidence < RULE_CONFIDENCE_THRESHOLD) {
    return null;
  }
  if (runnerUp && top.confidence - runnerUp.confidence < RULE_AMBIGUITY_MARGIN) {
    return null;
  }

  return top.answer;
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
      catalog?: PreviewCatalogItem[];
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
      catalog: Array.isArray(body.catalog) ? body.catalog : [],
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

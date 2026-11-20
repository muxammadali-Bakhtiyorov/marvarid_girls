import type { AgeSizeSpec, Order, Product, PromoCode } from '../types/store';

export const HERO_LOOKBOOK_IMAGE = '/src/assets/images/hero_marvarid_lookbook_1795025117248.webp';

export const AGE_SIZE_SPECS: AgeSizeSpec[] = [
  { key: '8-9y', ageLabel: '8–9 years', heightCm: '128–134 cm', chestCm: '66–69 cm', waistCm: '58–60 cm', hipsCm: '70–73 cm' },
  { key: '10-11y', ageLabel: '10–11 years', heightCm: '140–146 cm', chestCm: '72–75 cm', waistCm: '62–64 cm', hipsCm: '76–79 cm' },
  { key: '12-13y', ageLabel: '12–13 years', heightCm: '152–158 cm', chestCm: '78–82 cm', waistCm: '65–68 cm', hipsCm: '82–86 cm' },
  { key: '14-16y', ageLabel: '14–16 years', heightCm: '164–170 cm', chestCm: '84–88 cm', waistCm: '68–72 cm', hipsCm: '88–92 cm' },
];

export const INITIAL_PRODUCTS: Product[] = [
  {
    id: 'prod-101',
    title: 'Berry Fleece Hoodie & Jogger Set',
    category: 'Sets',
    priceUzs: 345000,
    originalPriceUzs: 410000,
    status: 'published',
    source: 'telegram_bot',
    telegramMeta: {
      uploadedBy: '@dilnoza_buyer',
      uploadedAt: 'Today, 09:40',
      captionRaw: 'Berry Fleece Hoodie & Jogger Set | 345000 | 8-9y:8, 10-11y:12, 12-13y:4, 14-16y:6 | Sets',
    },
    images: [
      '/src/assets/images/product_berry_hoodie_set_1795025116571.webp',
      '/src/assets/images/hero_marvarid_lookbook_1795025117248.webp',
    ],
    description:
      'Brushed heavyweight cotton fleece hoodie paired with matching cuffed joggers. Relaxed drop-shoulder cut built for school mornings, dance practice, and weekend hangouts.',
    fabric: '85% Combed Cotton, 15% Recycled Polyester (320gsm)',
    care: 'Machine wash cold at 30°C inside out. Tumble dry low.',
    ageSizes: { '8-9y': 8, '10-11y': 12, '12-13y': 4, '14-16y': 6 },
  },
  {
    id: 'prod-102',
    title: 'Campus Collar Pleated Dress',
    category: 'Dresses',
    priceUzs: 290000,
    originalPriceUzs: null,
    status: 'published',
    source: 'telegram_bot',
    telegramMeta: {
      uploadedBy: '@malika_merch',
      uploadedAt: 'Yesterday, 17:15',
      captionRaw: 'Campus Collar Pleated Dress | 290000 | 8-9y:10, 10-11y:7, 12-13y:9, 14-16y:2 | Dresses',
    },
    images: [
      '/src/assets/images/product_pleated_dress_1795025117138.webp',
      '/src/assets/images/hero_marvarid_lookbook_1795025117248.webp',
    ],
    description:
      'Crisp contrast-collar navy dress with knife pleats, removable waist belt, and soft cotton lining for breathable comfort all day.',
    fabric: '68% Cotton Poplin, 29% Viscose, 3% Elastane',
    care: 'Gentle wash at 30°C. Hang dry to hold crisp pleats.',
    ageSizes: { '8-9y': 10, '10-11y': 7, '12-13y': 9, '14-16y': 2 },
  },
  {
    id: 'prod-103',
    title: 'Wide-Leg Utility Cargo Denim',
    category: 'Denim',
    priceUzs: 365000,
    originalPriceUzs: 430000,
    status: 'published',
    source: 'telegram_bot',
    telegramMeta: {
      uploadedBy: '@dilnoza_buyer',
      uploadedAt: 'Yesterday, 14:20',
      captionRaw: 'Wide-Leg Utility Cargo Denim | 365000 | 8-9y:5, 10-11y:11, 12-13y:8, 14-16y:0 | Denim',
    },
    images: [
      '/src/assets/images/product_cargo_denim_1795025119053.webp',
      '/src/assets/images/hero_marvarid_lookbook_1795025117248.webp',
    ],
    description:
      'Light-wash relaxed wide-leg cargo jeans with deep side pockets and an internal adjustable elastic waist tab so they fit comfortably as she grows.',
    fabric: '100% Soft-Wash Cotton Denim (11oz)',
    care: 'Wash separately at 30°C. Line dry in shade.',
    ageSizes: { '8-9y': 5, '10-11y': 11, '12-13y': 8, '14-16y': 0 },
  },
  {
    id: 'prod-104',
    title: 'Lilac Color-Block Varsity Bomber',
    category: 'Hoodies',
    priceUzs: 395000,
    originalPriceUzs: 460000,
    status: 'published',
    source: 'manual',
    images: [
      '/src/assets/images/product_varsity_jacket_1795025119272.webp',
      '/src/assets/images/hero_marvarid_lookbook_1795025117248.webp',
    ],
    description:
      'Lightweight lilac and cream varsity jacket with striped rib-knit cuffs, snap-button front, and soft brushed lining built for spring and autumn layering.',
    fabric: '78% Cotton Twill, 22% Polyester',
    care: 'Machine wash cold gentle cycle. Do not iron directly on embroidery.',
    ageSizes: { '8-9y': 4, '10-11y': 9, '12-13y': 6, '14-16y': 5 },
  },
  {
    id: 'prod-105',
    title: 'Sunshine Stripe Knit & Chino Set',
    category: 'Sets',
    priceUzs: 315000,
    originalPriceUzs: null,
    status: 'published',
    source: 'telegram_bot',
    telegramMeta: {
      uploadedBy: '@malika_merch',
      uploadedAt: '2 days ago',
      captionRaw: 'Sunshine Stripe Knit & Chino Set | 315000 | 8-9y:11, 10-11y:9, 12-13y:6, 14-16y:4 | Sets',
    },
    images: [
      '/src/assets/images/product_sunshine_knit_set_1795025138443.webp',
      '/src/assets/images/hero_marvarid_lookbook_1795025117248.webp',
    ],
    description:
      'Butter-yellow striped button cardigan paired with cream wide-leg cotton trousers. Breathable, cheerful, and easy to mix and match with existing wardrobe basics.',
    fabric: '100% Combed Cotton Knit & Twill',
    care: 'Gentle cold wash. Dry flat to keep cardigan shape.',
    ageSizes: { '8-9y': 11, '10-11y': 9, '12-13y': 6, '14-16y': 4 },
  },
  {
    id: 'prod-106',
    title: 'Lilac Tiered Flutter Cotton Dress',
    category: 'Dresses',
    priceUzs: 255000,
    originalPriceUzs: 310000,
    status: 'published',
    source: 'telegram_bot',
    telegramMeta: {
      uploadedBy: '@dilnoza_buyer',
      uploadedAt: '3 days ago',
      captionRaw: 'Lilac Tiered Flutter Cotton Dress | 255000 | 8-9y:12, 10-11y:8, 12-13y:3, 14-16y:7 | Dresses',
    },
    images: [
      '/src/assets/images/product_lilac_sundress_1795025137222.webp',
      '/src/assets/images/product_pleated_dress_1795025117138.webp',
    ],
    description:
      'Airy tiered cotton poplin midi dress with flutter sleeves and soft gathering—effortless for birthdays, family outings, and warm Tashkent afternoons.',
    fabric: '100% Breathable Organic Cotton Poplin',
    care: 'Machine wash at 30°C. Warm iron on reverse.',
    ageSizes: { '8-9y': 12, '10-11y': 8, '12-13y': 3, '14-16y': 7 },
  },
  {
    id: 'prod-107',
    title: 'Chill Oversized Berry Zip Hoodie',
    category: 'Hoodies',
    priceUzs: 245000,
    originalPriceUzs: null,
    status: 'draft',
    source: 'telegram_bot',
    telegramMeta: {
      uploadedBy: '@dilnoza_buyer',
      uploadedAt: '14 mins ago',
      captionRaw: 'Chill Oversized Berry Zip Hoodie | 245000 | 8-9y:6, 10-11y:10, 12-13y:8, 14-16y:5 | Hoodies',
    },
    images: ['/src/assets/images/product_berry_hoodie_set_1795025116571.webp'],
    description:
      'Freshly uploaded via Telegram Bot. Soft brushed berry fleece hoodie with kangaroo pocket and double-lined hood.',
    fabric: '88% Cotton, 12% Polyester Fleece',
    care: 'Machine wash cold at 30°C.',
    ageSizes: { '8-9y': 6, '10-11y': 10, '12-13y': 8, '14-16y': 5 },
  },
  {
    id: 'prod-108',
    title: 'Sky Wash Relaxed Street Jeans',
    category: 'Denim',
    priceUzs: 295000,
    originalPriceUzs: null,
    status: 'draft',
    source: 'telegram_bot',
    telegramMeta: {
      uploadedBy: '@malika_merch',
      uploadedAt: '42 mins ago',
      captionRaw: 'Sky Wash Relaxed Street Jeans | 295000 | 10-11y:7, 12-13y:9, 14-16y:4 | Denim',
    },
    images: ['/src/assets/images/product_cargo_denim_1795025119053.webp'],
    description:
      'Freshly uploaded via Telegram Bot. Mid-rise relaxed straight-leg denim washed for immediate softness.',
    fabric: '100% Cotton Denim',
    care: 'Machine wash inside out at 30°C.',
    ageSizes: { '8-9y': 0, '10-11y': 7, '12-13y': 9, '14-16y': 4 },
  },
];

export const INITIAL_PROMOS: PromoCode[] = [
  {
    id: 'promo-1',
    code: 'SCHOOL15',
    type: 'percent',
    value: 15,
    expiresAt: '2026-12-31',
    active: true,
    description: '15% off Back to School essentials',
  },
  {
    id: 'promo-2',
    code: 'MARVARID50',
    type: 'fixed',
    value: 50000,
    expiresAt: '2026-12-15',
    active: true,
    description: '50 000 UZS off any order over 200 000 UZS',
  },
];

export const INITIAL_ORDERS: Order[] = [
  {
    id: 'MRV-8421',
    customerName: 'Nilufar Karimova',
    phone: '+998 90 445 12 89',
    deliveryMethod: 'courier',
    address: 'Mirzo Ulugbek District, Buyuk Ipak Yuli 42, Apt 18',
    paymentProvider: 'Payme',
    status: 'paid',
    totalUzs: 660000,
    discountUzs: 0,
    createdAt: '2026-11-18 09:15',
    items: [
      {
        productId: 'prod-101',
        title: 'Berry Fleece Hoodie & Jogger Set',
        size: '12-13y',
        quantity: 1,
        priceUzs: 345000,
      },
      {
        productId: 'prod-102',
        title: 'Campus Collar Pleated Dress',
        size: '10-11y',
        quantity: 1,
        priceUzs: 290000,
      },
    ],
  },
  {
    id: 'MRV-8419',
    customerName: 'Zarina Rakhimova',
    phone: '+998 93 812 00 41',
    deliveryMethod: 'pickup',
    address: 'Шайхантахурский р-н, рядом с онкологической больницей',
    paymentProvider: 'Click',
    status: 'shipped',
    totalUzs: 365000,
    discountUzs: 0,
    createdAt: '2026-11-17 18:42',
    items: [
      {
        productId: 'prod-103',
        title: 'Wide-Leg Utility Cargo Denim',
        size: '12-13y',
        quantity: 1,
        priceUzs: 365000,
      },
    ],
  },
  {
    id: 'MRV-8415',
    customerName: 'Madina Yusupova',
    phone: '+998 97 701 33 19',
    deliveryMethod: 'courier',
    address: 'Chilonzor 9, House 14, Apt 5',
    paymentProvider: 'Uzum',
    status: 'pending',
    totalUzs: 241750,
    discountUzs: 38250,
    promoCode: 'SCHOOL15',
    createdAt: '2026-11-17 15:10',
    items: [
      {
        productId: 'prod-106',
        title: 'Lilac Tiered Flutter Cotton Dress',
        size: '8-9y',
        quantity: 1,
        priceUzs: 255000,
      },
    ],
  },
];

import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Archive,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Send,
  Tag,
  Truck,
} from 'lucide-react';
import { getLocalizedProductText, TRANSLATIONS, type Language } from '../i18n/translations';
import type {
  AgeSizeKey,
  Order,
  OrderStatus,
  Product,
  ProductCategory,
  ProductStatus,
  PromoCode,
} from '../types/store';
import { formatUZS, getTotalStock, normalizeCategoryKey, parseTelegramCaption } from '../utils/format';
import { SafeImage } from './SafeImage';

interface AdminDashboardViewProps {
  lang: Language;
  products: Product[];
  orders: Order[];
  promos: PromoCode[];
  isLiveMode?: boolean;
  isSyncing?: boolean;
  needsAdminKey?: boolean;
  adminKeyError?: string;
  onUnlockAdminKey?: (key: string) => void;
  onRefreshAdmin?: () => void;
  onUpdateProductStatus: (productId: string, status: ProductStatus) => void;
  onAdjustStock: (productId: string, size: AgeSizeKey, delta: number) => void;
  onAddTelegramDraft: (product: Product) => void;
  onUpdateOrderStatus: (orderId: string, status: OrderStatus) => void;
  onCreatePromo: (promo: PromoCode) => void;
  onTogglePromo: (promoId: string) => void;
  onViewProductInStore: (productId: string) => void;
}

type AdminTab = 'products' | 'orders' | 'promos';

const ALL_SIZE_KEYS: AgeSizeKey[] = ['8-9y', '10-11y', '12-13y', '14-16y'];

export function AdminDashboardView({
  lang,
  products,
  orders,
  promos,
  isLiveMode = false,
  isSyncing = false,
  needsAdminKey = false,
  adminKeyError = '',
  onUnlockAdminKey,
  onRefreshAdmin,
  onUpdateProductStatus,
  onAdjustStock,
  onAddTelegramDraft,
  onUpdateOrderStatus,
  onCreatePromo,
  onTogglePromo,
  onViewProductInStore,
}: AdminDashboardViewProps) {
  const t = TRANSLATIONS[lang];
  const [activeTab, setActiveTab] = useState<AdminTab>('products');
  const [productSearch, setProductSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProductStatus | 'all'>('all');
  const [orderFilter, setOrderFilter] = useState<OrderStatus | 'all'>('all');

  const [adminKeyInput, setAdminKeyInput] = useState('');
  const [showTgForm, setShowTgForm] = useState(false);
  const [tgCaption, setTgCaption] = useState(
    'Mint Cropped Fleece Hoodie | 260000 | 8-9y:6, 10-11y:8, 12-13y:5 | Hoodies',
  );
  const [tgError, setTgError] = useState('');

  const [promoCode, setPromoCode] = useState('');
  const [promoType, setPromoType] = useState<'percent' | 'fixed'>('percent');
  const [promoValue, setPromoValue] = useState('');
  const [promoExpires, setPromoExpires] = useState('2026-12-31');

  const categoryLabel = (cat: ProductCategory): string => {
    const normalized = normalizeCategoryKey(cat);
    switch (normalized) {
      case 'Hoodies':
        return t.nav.hoodies;
      case 'Dresses':
        return t.nav.dresses;
      case 'Denim':
        return t.nav.denim;
      case 'Sets':
        return t.nav.sets;
      default:
        return cat;
    }
  };

  const analytics = useMemo(() => {
    const paidOrShipped = orders.filter((o) => o.status === 'paid' || o.status === 'shipped');
    const revenue = paidOrShipped.reduce((sum, o) => sum + o.totalUzs, 0);
    const totalOrders = orders.length;
    const aov = paidOrShipped.length > 0 ? Math.round(revenue / paidOrShipped.length) : 0;
    const draftCount = products.filter((p) => p.status === 'draft').length;
    const publishedCount = products.filter((p) => p.status === 'published').length;
    return { revenue, totalOrders, aov, draftCount, publishedCount };
  }, [orders, products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (productSearch.trim() !== '') {
        const q = productSearch.toLowerCase();
        const localized = getLocalizedProductText(p.id, lang, {
          title: p.title,
          description: p.description,
          fabric: p.fabric,
          care: p.care,
        });
        return (
          p.title.toLowerCase().includes(q) ||
          localized.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          (p.telegramMeta?.uploadedBy.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [products, statusFilter, productSearch, lang]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => (orderFilter === 'all' ? true : o.status === orderFilter));
  }, [orders, orderFilter]);

  const handleSimulateTelegramUpload = (e: FormEvent) => {
    e.preventDefault();
    try {
      const parsed = parseTelegramCaption(tgCaption);
      const imageByCategory: Record<string, string> = {
        Hoodies: '/src/assets/images/product_varsity_jacket_1795025119272.jpg',
        Dresses: '/src/assets/images/product_lilac_sundress_1795025137222.jpg',
        Denim: '/src/assets/images/product_cargo_denim_1795025119053.jpg',
        Sets: '/src/assets/images/product_sunshine_knit_set_1795025138443.jpg',
      };

      const newDraft: Product = {
        id: `prod-${Date.now()}`,
        title: parsed.title,
        category: parsed.category,
        priceUzs: parsed.priceUzs,
        originalPriceUzs: null,
        status: 'draft',
        source: 'telegram_bot',
        telegramMeta: {
          uploadedBy: '@admin_telegram',
          uploadedAt: 'Just now',
          captionRaw: tgCaption.trim(),
        },
        images: [
          imageByCategory[parsed.category] ??
            '/src/assets/images/product_berry_hoodie_set_1795025116571.jpg',
        ],
        description: 'Uploaded via Telegram Bot as WebP to Cloudflare R2.',
        fabric: '100% Breathable Cotton Blend',
        care: 'Machine wash cold at 30°C.',
        ageSizes: parsed.ageSizes,
      };
      onAddTelegramDraft(newDraft);
      setTgError('');
      setShowTgForm(false);
    } catch (err) {
      setTgError(err instanceof Error ? err.message : 'Invalid caption format');
    }
  };

  const handleCreatePromoSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanCode = promoCode.trim().toUpperCase();
    const numVal = Number(promoValue);
    if (!cleanCode || !Number.isFinite(numVal) || numVal <= 0) return;

    onCreatePromo({
      id: `promo-${Date.now()}`,
      code: cleanCode,
      type: promoType,
      value: numVal,
      expiresAt: promoExpires,
      active: true,
      description:
        promoType === 'percent'
          ? `−${numVal}%`
          : `−${formatUZS(numVal, lang)}`,
    });
    setPromoCode('');
    setPromoValue('');
  };

  const statusLabel = (st: ProductStatus | 'all') => {
    if (st === 'all') return t.admin.statusAll;
    if (st === 'draft') return t.admin.statusDraft;
    if (st === 'published') return t.admin.statusPublished;
    return t.admin.statusArchived;
  };

  const orderStatusLabel = (st: OrderStatus | 'all') => {
    if (st === 'all') return t.admin.orderAll;
    if (st === 'pending') return t.admin.orderPending;
    if (st === 'paid') return t.admin.orderPaid;
    return t.admin.orderShipped;
  };

  return (
    <div className="bg-zinc-50/50 min-h-[calc(100vh-4rem)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Top Bar */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-zinc-500">
              <span>{t.admin.kicker}</span>
              <span aria-hidden="true">·</span>
              <span className={isLiveMode ? 'text-emerald-700 font-semibold' : 'text-zinc-500'}>
                {isLiveMode ? t.admin.syncLiveBadge : t.admin.syncDemoBadge}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-950 tracking-tight">
              {t.admin.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
            {isLiveMode && onRefreshAdmin && (
              <button
                type="button"
                disabled={isSyncing}
                onClick={onRefreshAdmin}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl border border-zinc-200 bg-white hover:border-zinc-900 text-xs font-semibold text-zinc-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? t.admin.syncingBtn : t.admin.refreshBtn}</span>
              </button>
            )}

            <div className="flex items-center gap-1 p-1 bg-zinc-200/70 rounded-xl flex-1 md:flex-initial overflow-x-auto no-scrollbar">
              {[
                { id: 'products' as const, label: t.admin.tabProducts(products.length) },
                { id: 'orders' as const, label: t.admin.tabOrders(orders.length) },
                { id: 'promos' as const, label: t.admin.tabPromos(promos.length) },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2 min-h-[38px] rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-white text-zinc-950 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-950'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {needsAdminKey && onUnlockAdminKey ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (adminKeyInput.trim()) {
                onUnlockAdminKey(adminKeyInput.trim());
              }
            }}
            className="max-w-md mx-auto bg-white border border-zinc-200 rounded-2xl p-6 space-y-4 my-8"
          >
            <div className="flex items-center gap-2.5">
              <KeyRound className="w-5 h-5 text-rose-600" />
              <h2 className="font-display text-lg font-bold text-zinc-950">
                {t.admin.adminKeyTitle}
              </h2>
            </div>
            <p className="text-xs text-zinc-600 leading-relaxed">{t.admin.adminKeyDesc}</p>
            <input
              type="password"
              required
              value={adminKeyInput}
              onChange={(e) => setAdminKeyInput(e.target.value)}
              placeholder={t.admin.adminKeyPlaceholder}
              className="w-full px-3 py-2.5 rounded-lg border border-zinc-200 font-mono text-sm focus:border-zinc-900 focus:outline-none"
            />
            {adminKeyError && <p className="text-xs font-medium text-rose-600">{adminKeyError}</p>}
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-zinc-900 hover:bg-rose-600 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {t.admin.adminKeySubmit}
            </button>
          </form>
        ) : (
          <>

        {/* Analytics Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-1">
            <div className="text-xs font-medium text-zinc-500">{t.admin.revenueLabel}</div>
            <div className="text-2xl font-bold text-zinc-950 tabular-nums">
              {formatUZS(analytics.revenue, lang)}
            </div>
            <div className="text-xs text-zinc-500">{t.admin.revenueSub}</div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-1">
            <div className="text-xs font-medium text-zinc-500">{t.admin.ordersLabel}</div>
            <div className="text-2xl font-bold text-zinc-950 tabular-nums">
              {analytics.totalOrders}
            </div>
            <div className="text-xs text-zinc-500">
              {t.admin.ordersSub(orders.filter((o) => o.status === 'pending').length)}
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-1">
            <div className="text-xs font-medium text-zinc-500">{t.admin.aovLabel}</div>
            <div className="text-2xl font-bold text-zinc-950 tabular-nums">
              {formatUZS(analytics.aov, lang)}
            </div>
            <div className="text-xs text-zinc-500">{t.admin.aovSub}</div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl p-5 space-y-1">
            <div className="text-xs font-medium text-zinc-500">{t.admin.catalogLabel}</div>
            <div className="text-2xl font-bold text-zinc-950 tabular-nums">
              {t.admin.catalogLive(analytics.publishedCount)}
            </div>
            <div className="text-xs text-amber-700 font-medium tabular-nums">
              {t.admin.catalogDrafts(analytics.draftCount)}
            </div>
          </div>
        </div>

        {/* TAB 1: PRODUCTS TABLE */}
        {activeTab === 'products' && (
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder={t.admin.filterProductsPlaceholder}
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-zinc-200 text-xs focus:border-zinc-900 focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg overflow-x-auto no-scrollbar">
                  {(['all', 'draft', 'published', 'archived'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        statusFilter === st
                          ? 'bg-white text-zinc-950 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-950'
                      }`}
                    >
                      {statusLabel(st)}
                    </button>
                  ))}
                </div>
              </div>

              {!isLiveMode && (
                <button
                  type="button"
                  onClick={() => setShowTgForm((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-900 hover:bg-rose-600 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t.admin.simulateTelegram}</span>
                </button>
              )}
            </div>

            {showTgForm && (
              <form
                onSubmit={handleSimulateTelegramUpload}
                className="p-4 sm:p-5 bg-zinc-50 border-b border-zinc-200 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label htmlFor="tg-caption-input" className="text-xs font-semibold text-zinc-800">
                    {t.admin.captionFormatLabel}{' '}
                    <span className="font-mono font-normal text-zinc-600">
                      Title | PriceUZS | 8-9y:qty, 10-11y:qty | Category
                    </span>
                  </label>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="tg-caption-input"
                    type="text"
                    value={tgCaption}
                    onChange={(e) => setTgCaption(e.target.value)}
                    className="flex-1 px-3 py-2 rounded-lg border border-zinc-300 bg-white font-mono text-xs focus:border-zinc-900 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.admin.createDraftBtn}
                  </button>
                </div>
                {tgError && <p className="text-xs text-rose-600 font-medium">{tgError}</p>}
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600 font-semibold">
                  <tr>
                    <th className="py-3 px-4">{t.admin.colProduct}</th>
                    <th className="py-3 px-4">{t.admin.colSource}</th>
                    <th className="py-3 px-4 text-right">{t.admin.colPrice}</th>
                    <th className="py-3 px-4">{t.admin.colSizesStock}</th>
                    <th className="py-3 px-4">{t.admin.colStatusToggle}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {filteredProducts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-zinc-500">
                        {t.admin.noProductsMatch}
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map((prod) => {
                      const totalStock = getTotalStock(prod.ageSizes);
                      const localized = getLocalizedProductText(prod.id, lang, {
                        title: prod.title,
                        description: prod.description,
                        fabric: prod.fabric,
                        care: prod.care,
                      });
                      return (
                        <tr key={prod.id} className="hover:bg-zinc-50/70 align-middle">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3 min-w-[220px]">
                              <div className="w-11 aspect-[3/4] rounded-md overflow-hidden bg-zinc-100 border border-zinc-200 shrink-0">
                                <SafeImage
                                  src={prod.images[0]}
                                  alt={localized.title}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onViewProductInStore(prod.id)}
                                  className="font-semibold text-zinc-950 hover:text-rose-600 text-left line-clamp-1 cursor-pointer"
                                >
                                  {localized.title}
                                </button>
                                <div className="text-zinc-500 mt-0.5">
                                  {categoryLabel(prod.category)} ·{' '}
                                  <span className="tabular-nums">{t.admin.pcsTotal(totalStock)}</span>
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap text-zinc-600">
                            {prod.source === 'telegram_bot' ? (
                              <div>
                                <div className="font-medium text-zinc-900">
                                  {t.admin.telegramBot}
                                </div>
                                <div className="text-zinc-500">
                                  {prod.telegramMeta?.uploadedBy} · {prod.telegramMeta?.uploadedAt}
                                </div>
                              </div>
                            ) : (
                              <span>{t.admin.adminManual}</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-right font-mono font-semibold text-zinc-950 tabular-nums whitespace-nowrap">
                            {formatUZS(prod.priceUzs, lang)}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap gap-1.5 min-w-[240px]">
                              {ALL_SIZE_KEYS.map((sz) => {
                                const qty = prod.ageSizes[sz] ?? 0;
                                return (
                                  <div
                                    key={sz}
                                    className="inline-flex items-center gap-1 border border-zinc-200 rounded-md px-1.5 py-0.5 bg-white font-mono text-[11px] tabular-nums"
                                  >
                                    <span className="text-zinc-500">{sz}:</span>
                                    <button
                                      type="button"
                                      onClick={() => onAdjustStock(prod.id, sz, -1)}
                                      aria-label={`Decrease ${sz}`}
                                      className="px-1 text-zinc-500 hover:text-rose-600 cursor-pointer"
                                    >
                                      −
                                    </button>
                                    <span className="font-semibold text-zinc-950 w-4 text-center">
                                      {qty}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => onAdjustStock(prod.id, sz, 1)}
                                      aria-label={`Increase ${sz}`}
                                      className="px-1 text-zinc-500 hover:text-emerald-700 cursor-pointer"
                                    >
                                      +
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
                              <button
                                type="button"
                                onClick={() => onUpdateProductStatus(prod.id, 'draft')}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                                  prod.status === 'draft'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'text-zinc-500 hover:text-zinc-900'
                                }`}
                              >
                                <Clock className="w-3 h-3" />
                                <span>{t.admin.statusDraft}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdateProductStatus(prod.id, 'published')}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                                  prod.status === 'published'
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-zinc-500 hover:text-zinc-900'
                                }`}
                              >
                                <Eye className="w-3 h-3" />
                                <span>{t.admin.statusPublished}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => onUpdateProductStatus(prod.id, 'archived')}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                                  prod.status === 'archived'
                                    ? 'bg-zinc-800 text-white'
                                    : 'text-zinc-500 hover:text-zinc-900'
                                }`}
                              >
                                <Archive className="w-3 h-3" />
                                <span>{t.admin.statusArchived}</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: ORDERS TRACKER */}
        {activeTab === 'orders' && (
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-4">
              <div className="font-display text-base font-bold text-zinc-950">
                {t.admin.ordersTrackerTitle}
              </div>

              <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
                {(['all', 'pending', 'paid', 'shipped'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderFilter(st)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      orderFilter === st
                        ? 'bg-white text-zinc-950 shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    {orderStatusLabel(st)}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 border-b border-zinc-200 text-zinc-600 font-semibold">
                  <tr>
                    <th className="py-3 px-4">{t.admin.colOrderId}</th>
                    <th className="py-3 px-4">{t.admin.colCustomerDelivery}</th>
                    <th className="py-3 px-4">{t.admin.colItems}</th>
                    <th className="py-3 px-4">{t.admin.colPayment}</th>
                    <th className="py-3 px-4 text-right">{t.admin.colTotal}</th>
                    <th className="py-3 px-4">{t.admin.colStatus}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-zinc-500">
                        {t.admin.noOrdersMatch}
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((order) => (
                      <tr key={order.id} className="hover:bg-zinc-50/70 align-middle">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-mono font-semibold text-zinc-950">{order.id}</div>
                          <div className="text-zinc-500 tabular-nums mt-0.5">{order.createdAt}</div>
                        </td>

                        <td className="py-3.5 px-4 min-w-[210px]">
                          <div className="font-semibold text-zinc-950">{order.customerName}</div>
                          <div className="font-mono text-zinc-500">{order.phone}</div>
                          <div className="text-zinc-500 truncate max-w-[240px] mt-0.5">
                            {order.address}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 min-w-[200px]">
                          <ul className="space-y-1">
                            {order.items.map((item, idx) => {
                              const localizedItem = getLocalizedProductText(
                                item.productId,
                                lang,
                                {
                                  title: item.title,
                                  description: '',
                                  fabric: '',
                                  care: '',
                                },
                              );
                              return (
                                <li key={`${order.id}-item-${idx}`} className="text-zinc-700">
                                  <span className="font-medium text-zinc-950">
                                    {localizedItem.title}
                                  </span>{' '}
                                  <span className="font-mono text-zinc-500">
                                    ({item.size} × {item.quantity})
                                  </span>
                                </li>
                              );
                            })}
                          </ul>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-semibold text-zinc-900">{order.paymentProvider}</div>
                          {order.promoCode && (
                            <div className="text-emerald-700 font-mono text-[11px]">
                              {order.promoCode}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-zinc-950 tabular-nums whitespace-nowrap">
                          {formatUZS(order.totalUzs, lang)}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
                            <button
                              type="button"
                              onClick={() => onUpdateOrderStatus(order.id, 'pending')}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                                order.status === 'pending'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'text-zinc-500 hover:text-zinc-900'
                              }`}
                            >
                              <Clock className="w-3 h-3" />
                              <span>{t.admin.orderPending}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateOrderStatus(order.id, 'paid')}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                                order.status === 'paid'
                                  ? 'bg-emerald-600 text-white'
                                  : 'text-zinc-500 hover:text-zinc-900'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{t.admin.orderPaid}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onUpdateOrderStatus(order.id, 'shipped')}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                                order.status === 'shipped'
                                  ? 'bg-zinc-900 text-white'
                                  : 'text-zinc-500 hover:text-zinc-900'
                              }`}
                            >
                              <Truck className="w-3 h-3" />
                              <span>{t.admin.orderShipped}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: PROMO CODE BUILDER */}
        {activeTab === 'promos' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleCreatePromoSubmit}
              className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-6 space-y-4"
            >
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  {t.admin.createPromoTitle}
                </h2>
                <p className="text-xs text-zinc-500">
                  {t.admin.createPromoDesc}
                </p>
              </div>

              <div>
                <label htmlFor="builder-code" className="block text-xs font-semibold text-zinc-700 mb-1">
                  {t.admin.promoCodeLabel}
                </label>
                <input
                  id="builder-code"
                  type="text"
                  required
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="SPRING20"
                  className="w-full px-3 py-2.5 rounded-lg border border-zinc-200 font-mono text-sm uppercase focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="builder-type" className="block text-xs font-semibold text-zinc-700 mb-1">
                    {t.admin.discountTypeLabel}
                  </label>
                  <select
                    id="builder-type"
                    value={promoType}
                    onChange={(e) => setPromoType(e.target.value as 'percent' | 'fixed')}
                    className="w-full px-3 py-2.5 rounded-lg border border-zinc-200 text-sm bg-white focus:border-zinc-900 focus:outline-none"
                  >
                    <option value="percent">{t.admin.typePercent}</option>
                    <option value="fixed">{t.admin.typeFixed}</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="builder-val" className="block text-xs font-semibold text-zinc-700 mb-1">
                    {t.admin.valueLabel}
                  </label>
                  <input
                    id="builder-val"
                    type="number"
                    min="1"
                    required
                    value={promoValue}
                    onChange={(e) => setPromoValue(e.target.value)}
                    placeholder={promoType === 'percent' ? '20' : '50000'}
                    className="w-full px-3 py-2.5 rounded-lg border border-zinc-200 font-mono text-sm focus:border-zinc-900 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="builder-exp" className="block text-xs font-semibold text-zinc-700 mb-1">
                  {t.admin.expiresLabel}
                </label>
                <input
                  id="builder-exp"
                  type="date"
                  value={promoExpires}
                  onChange={(e) => setPromoExpires(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-zinc-200 font-mono text-sm focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t.admin.activatePromoBtn}</span>
              </button>
            </form>

            <div className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl overflow-hidden">
              <div className="p-5 border-b border-zinc-200 flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-zinc-950">
                  {t.admin.existingPromosTitle}
                </h2>
                <span className="text-xs text-zinc-500 tabular-nums">
                  {t.admin.activeCount(promos.filter((p) => p.active).length)}
                </span>
              </div>

              <div className="divide-y divide-zinc-200">
                {promos.map((promo) => {
                  const localizedDesc = t.promoDescriptions[promo.id] ?? promo.description;
                  return (
                    <div
                      key={promo.id}
                      className="p-5 flex items-center justify-between gap-4 hover:bg-zinc-50/70"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2.5">
                          <Tag className="w-4 h-4 text-rose-600" />
                          <span className="font-mono text-sm font-bold text-zinc-950">
                            {promo.code}
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              promo.active ? 'text-emerald-700' : 'text-zinc-400'
                            }`}
                          >
                            {promo.active ? t.admin.activeTag : t.admin.pausedTag}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-600">
                          {localizedDesc} · {t.admin.expiresWord}{' '}
                          <span className="font-mono tabular-nums">{promo.expiresAt}</span>
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onTogglePromo(promo.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 hover:border-zinc-900 text-xs font-semibold text-zinc-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                      >
                        {promo.active ? (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>{t.admin.pauseBtn}</span>
                          </>
                        ) : (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>{t.admin.enableBtn}</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}

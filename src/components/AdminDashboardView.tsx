import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Archive,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  Store,
  Tag,
  Trash2,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import { getLocalizedProductText, TRANSLATIONS, type Language } from '../i18n/translations';
import type {
  AgeSizeKey,
  OfflinePaymentMethod,
  Order,
  OrderStatus,
  Product,
  ProductCategory,
  ProductStatus,
  PromoCode,
} from '../types/store';
import {
  formatUZS,
  getTotalStock,
  normalizeCategoryKey,
  parseTelegramCaption,
  splitAddressAndMapsUrl,
} from '../utils/format';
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
  onSignInGoogle?: () => void;
  onRefreshAdmin?: () => void;
  onUpdateProductStatus: (productId: string, status: ProductStatus) => void;
  onUpdateProductDetails: (
    productId: string,
    patch: {
      title: string;
      category: string;
      priceUzs: number;
      ageSizes: Record<AgeSizeKey, number>;
    },
  ) => Promise<void>;
  onAdjustStock: (productId: string, size: AgeSizeKey, delta: number) => void;
  onAddTelegramDraft: (product: Product) => void;
  onDeleteProduct: (productId: string) => Promise<void> | void;
  onCleanupProducts: (statuses: Array<'draft' | 'archived'>) => Promise<void> | void;
  onSellOffline: (
    productId: string,
    payload: {
      size: AgeSizeKey;
      quantity: number;
      unitPriceUzs: number;
      paymentMethod: OfflinePaymentMethod;
      note?: string;
      archiveIfEmpty: boolean;
    },
  ) => Promise<void>;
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
  onSignInGoogle,
  onRefreshAdmin,
  onUpdateProductStatus,
  onUpdateProductDetails,
  onAdjustStock,
  onAddTelegramDraft,
  onDeleteProduct,
  onCleanupProducts,
  onSellOffline,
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

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [cleanupTarget, setCleanupTarget] = useState<'draft' | 'archived' | null>(null);
  const [isCleaningUp, setIsCleaningUp] = useState(false);

  // Offline Sale modal state
  const [offlineSaleProduct, setOfflineSaleProduct] = useState<Product | null>(null);
  const [offlineSize, setOfflineSize] = useState<AgeSizeKey>('10-11y');
  const [offlineQty, setOfflineQty] = useState(1);
  const [offlineUnitPrice, setOfflineUnitPrice] = useState('');
  const [offlinePayment, setOfflinePayment] = useState<OfflinePaymentMethod>('Cash');
  const [offlineNote, setOfflineNote] = useState('');
  const [offlineArchiveZero, setOfflineArchiveZero] = useState(true);
  const [offlineError, setOfflineError] = useState('');
  const [isRecordingOffline, setIsRecordingOffline] = useState(false);

  // Edit Product modal state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState('Dresses');
  const [editPrice, setEditPrice] = useState('');
  const [editSizes, setEditSizes] = useState<Array<{ name: string; qty: number }>>([]);
  const [editError, setEditError] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);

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
    const offlinePaid = paidOrShipped.filter(
      (o) =>
        o.paymentProvider === 'Cash' ||
        o.paymentProvider === 'Card' ||
        o.paymentProvider === 'Transfer',
    );
    const offlineRevenue = offlinePaid.reduce((sum, o) => sum + o.totalUzs, 0);
    const onlineRevenue = Math.max(0, revenue - offlineRevenue);
    const totalOrders = orders.length;
    const aov = paidOrShipped.length > 0 ? Math.round(revenue / paidOrShipped.length) : 0;
    const draftCount = products.filter((p) => p.status === 'draft').length;
    const archivedCount = products.filter((p) => p.status === 'archived').length;
    const publishedCount = products.filter((p) => p.status === 'published').length;
    return {
      revenue,
      onlineRevenue,
      offlineRevenue,
      totalOrders,
      aov,
      draftCount,
      archivedCount,
      publishedCount,
    };
  }, [orders, products]);

  const openOfflineSaleModal = (product: Product) => {
    const prodSizeKeys = Object.keys(product.ageSizes);
    const candidateKeys = prodSizeKeys.length > 0 ? prodSizeKeys : ALL_SIZE_KEYS;
    const firstInStock =
      candidateKeys.find((sz) => (product.ageSizes[sz] ?? 0) > 0) ?? candidateKeys[0] ?? '10-11y';
    setOfflineSaleProduct(product);
    setOfflineSize(firstInStock);
    setOfflineQty(1);
    setOfflineUnitPrice(String(product.priceUzs));
    setOfflinePayment('Cash');
    setOfflineNote('');
    setOfflineArchiveZero(true);
    setOfflineError('');
  };

  const openEditProductModal = (product: Product) => {
    const entries = Object.entries(product.ageSizes);
    const initialSizes =
      entries.length > 0
        ? entries.map(([name, qty]) => ({ name, qty: Math.max(0, Math.floor(Number(qty) || 0)) }))
        : ALL_SIZE_KEYS.map((name) => ({ name, qty: 0 }));
    setEditingProduct(product);
    setEditTitle(product.title);
    setEditCategory(product.category || 'Dresses');
    setEditPrice(String(product.priceUzs));
    setEditSizes(initialSizes);
    setEditError('');
  };

  const handleSaveEditProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProduct || isSavingEdit) return;

    const cleanTitle = editTitle.trim();
    if (!cleanTitle) {
      setEditError(t.admin.titleRequiredError);
      return;
    }

    const cleanSizes: Record<string, number> = {};
    for (const row of editSizes) {
      const name = row.name.trim().slice(0, 32);
      if (!name) continue;
      if (Object.prototype.hasOwnProperty.call(cleanSizes, name)) {
        setEditError(t.admin.sizeDuplicateError);
        return;
      }
      cleanSizes[name] = Math.max(0, Math.floor(Number(row.qty) || 0));
    }

    if (Object.keys(cleanSizes).length === 0) {
      setEditError(t.admin.sizeRequiredError);
      return;
    }

    const parsedPrice = Math.round(Number(editPrice));
    const finalPrice =
      Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : editingProduct.priceUzs;

    setEditError('');
    setIsSavingEdit(true);
    try {
      await onUpdateProductDetails(editingProduct.id, {
        title: cleanTitle,
        category: editCategory.trim() || editingProduct.category,
        priceUzs: finalPrice,
        ageSizes: cleanSizes,
      });
      setEditingProduct(null);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to save changes');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmOfflineSale = async (e: FormEvent) => {
    e.preventDefault();
    if (!offlineSaleProduct || isRecordingOffline) return;

    const maxQty = offlineSaleProduct.ageSizes[offlineSize] ?? 0;
    if (maxQty <= 0) {
      setOfflineError(t.admin.offlineNoStockHint);
      return;
    }

    const cleanQty = Math.min(maxQty, Math.max(1, Math.floor(offlineQty)));
    const parsedPrice = Number(offlineUnitPrice);
    const unitPriceUzs =
      Number.isFinite(parsedPrice) && parsedPrice >= 0
        ? Math.round(parsedPrice)
        : offlineSaleProduct.priceUzs;

    setOfflineError('');
    setIsRecordingOffline(true);
    try {
      await onSellOffline(offlineSaleProduct.id, {
        size: offlineSize,
        quantity: cleanQty,
        unitPriceUzs,
        paymentMethod: offlinePayment,
        note: offlineNote.trim() || undefined,
        archiveIfEmpty: offlineArchiveZero,
      });
      setOfflineSaleProduct(null);
    } catch (err) {
      setOfflineError(err instanceof Error ? err.message : 'Failed to record sale');
    } finally {
      setIsRecordingOffline(false);
    }
  };

  const handleConfirmDelete = async (productId: string) => {
    if (deletingId) return;
    setDeletingId(productId);
    try {
      await onDeleteProduct(productId);
    } finally {
      setDeletingId(null);
      setConfirmDeleteId(null);
    }
  };

  const handleConfirmCleanup = async () => {
    if (!cleanupTarget || isCleaningUp) return;
    setIsCleaningUp(true);
    try {
      await onCleanupProducts([cleanupTarget]);
    } finally {
      setIsCleaningUp(false);
      setCleanupTarget(null);
    }
  };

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
        Hoodies: '/src/assets/images/product_varsity_jacket_1795025119272.webp',
        Dresses: '/src/assets/images/product_lilac_sundress_1795025137222.webp',
        Denim: '/src/assets/images/product_cargo_denim_1795025119053.webp',
        Sets: '/src/assets/images/product_sunshine_knit_set_1795025138443.webp',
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
            '/src/assets/images/product_berry_hoodie_set_1795025116571.webp',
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
    if (st === 'pending' || st === 'processing') return t.admin.orderPending;
    if (st === 'paid') return t.admin.orderPaid;
    if (st === 'shipped') return t.admin.orderShipped;
    return t.admin.orderCancelled;
  };

  return (
    <div className="bg-zinc-50/50 min-h-[calc(100vh-4rem)]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8">
        {/* Top Bar */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-medium text-zinc-500">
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

            {isLiveMode && onRefreshAdmin && (
              <button
                type="button"
                disabled={isSyncing}
                onClick={onRefreshAdmin}
                aria-label={t.admin.refreshBtn}
                className="lg:hidden inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[38px] rounded-xl border border-zinc-200 bg-white hover:border-zinc-900 text-xs font-semibold text-zinc-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">
                  {isSyncing ? t.admin.syncingBtn : t.admin.refreshBtn}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 w-full lg:w-auto">
            {isLiveMode && onRefreshAdmin && (
              <button
                type="button"
                disabled={isSyncing}
                onClick={onRefreshAdmin}
                className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-xl border border-zinc-200 bg-white hover:border-zinc-900 text-xs font-semibold text-zinc-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? t.admin.syncingBtn : t.admin.refreshBtn}</span>
              </button>
            )}

            <div className="grid grid-cols-3 lg:inline-flex items-center gap-1 p-1 bg-zinc-200/70 rounded-xl w-full lg:w-auto">
              {[
                { id: 'products' as const, label: t.admin.tabProducts(products.length) },
                { id: 'orders' as const, label: t.admin.tabOrders(orders.length) },
                { id: 'promos' as const, label: t.admin.tabPromos(promos.length) },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-2 sm:px-4 py-2 min-h-[38px] rounded-lg text-[11px] sm:text-xs font-semibold text-center truncate transition-colors cursor-pointer ${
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
            {onSignInGoogle && (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="w-full py-2.5 rounded-xl border border-zinc-200 hover:border-zinc-900 text-zinc-800 text-xs font-semibold transition-colors cursor-pointer"
              >
                {t.auth.continueWithGoogle}
              </button>
            )}
          </form>
        ) : (
          <>

        {/* Analytics Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white border border-zinc-200 rounded-xl p-3.5 sm:p-5 space-y-1">
            <div className="text-[11px] sm:text-xs font-medium text-zinc-500">
              {t.admin.revenueLabel}
            </div>
            <div className="text-base sm:text-2xl font-bold text-zinc-950 tabular-nums leading-tight">
              {formatUZS(analytics.revenue, lang)}
            </div>
            <div className="text-[11px] sm:text-xs text-zinc-500 tabular-nums">
              {analytics.offlineRevenue > 0
                ? t.admin.revenueBreakdown(
                    formatUZS(analytics.onlineRevenue, lang),
                    formatUZS(analytics.offlineRevenue, lang),
                  )
                : t.admin.revenueSub}
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl p-3.5 sm:p-5 space-y-1">
            <div className="text-[11px] sm:text-xs font-medium text-zinc-500">
              {t.admin.ordersLabel}
            </div>
            <div className="text-base sm:text-2xl font-bold text-zinc-950 tabular-nums leading-tight">
              {analytics.totalOrders}
            </div>
            <div className="text-[11px] sm:text-xs text-zinc-500">
              {t.admin.ordersSub(orders.filter((o) => o.status === 'pending').length)}
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl p-3.5 sm:p-5 space-y-1">
            <div className="text-[11px] sm:text-xs font-medium text-zinc-500">
              {t.admin.aovLabel}
            </div>
            <div className="text-base sm:text-2xl font-bold text-zinc-950 tabular-nums leading-tight">
              {formatUZS(analytics.aov, lang)}
            </div>
            <div className="text-[11px] sm:text-xs text-zinc-500">{t.admin.aovSub}</div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl p-3.5 sm:p-5 space-y-1">
            <div className="text-[11px] sm:text-xs font-medium text-zinc-500">
              {t.admin.catalogLabel}
            </div>
            <div className="text-base sm:text-2xl font-bold text-zinc-950 tabular-nums leading-tight">
              {t.admin.catalogLive(analytics.publishedCount)}
            </div>
            <div className="text-[11px] sm:text-xs text-amber-700 font-medium tabular-nums">
              {t.admin.catalogDrafts(analytics.draftCount)}
            </div>
          </div>
        </div>

        {/* TAB 1: PRODUCTS */}
        {activeTab === 'products' && (
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full lg:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder={t.admin.filterProductsPlaceholder}
                    className="w-full pl-9 pr-3 py-2.5 sm:py-2 rounded-lg border border-zinc-200 text-xs focus:border-zinc-900 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-zinc-100 rounded-lg w-full sm:w-auto">
                  {(['all', 'draft', 'published', 'archived'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-3 py-2 sm:py-1.5 rounded-md text-xs font-medium text-center whitespace-nowrap cursor-pointer transition-colors ${
                        statusFilter === st
                          ? 'bg-white text-zinc-950 shadow-xs'
                          : 'text-zinc-600 hover:text-zinc-950'
                      }`}
                    >
                      {statusLabel(st)}
                      {st === 'draft' && analytics.draftCount > 0 ? ` (${analytics.draftCount})` : ''}
                    </button>
                  ))}
                </div>
              </div>

              {!isLiveMode && (
                <button
                  type="button"
                  onClick={() => setShowTgForm((prev) => !prev)}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 rounded-lg bg-zinc-900 hover:bg-rose-600 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{t.admin.simulateTelegram}</span>
                </button>
              )}
            </div>

            {(analytics.draftCount > 0 || analytics.archivedCount > 0) && (
              <div className="px-4 sm:px-5 py-3 bg-zinc-50/80 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                {cleanupTarget ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 w-full">
                    <span className="text-xs font-semibold text-rose-700">
                      {t.admin.cleanupConfirmText(
                        cleanupTarget === 'draft'
                          ? analytics.draftCount
                          : analytics.archivedCount,
                      )}
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isCleaningUp}
                        onClick={() => void handleConfirmCleanup()}
                        className="flex-1 sm:flex-initial px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                      >
                        {isCleaningUp ? t.admin.deletingBtn : t.admin.cleanupConfirmBtn}
                      </button>
                      <button
                        type="button"
                        disabled={isCleaningUp}
                        onClick={() => setCleanupTarget(null)}
                        className="px-3.5 py-2 rounded-lg border border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900 text-xs font-semibold cursor-pointer"
                      >
                        {t.admin.cancelBtn}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <span className="text-xs text-zinc-500">{t.admin.cleanupStorageHint}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      {analytics.draftCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setCleanupTarget('draft')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t.admin.cleanupDraftsBtn(analytics.draftCount)}</span>
                        </button>
                      )}
                      {analytics.archivedCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setCleanupTarget('archived')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 bg-white hover:border-rose-400 hover:text-rose-700 text-zinc-700 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{t.admin.cleanupArchivedBtn(analytics.archivedCount)}</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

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

            {/* Mobile Products Card List (< md) */}
            <div className="md:hidden divide-y divide-zinc-200">
              {filteredProducts.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs text-zinc-500">
                  {t.admin.noProductsMatch}
                </div>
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
                    <div key={`${prod.id}-mobile`} className="p-4 space-y-3.5">
                      <div className="flex items-start gap-3">
                        <div className="w-16 aspect-[3/4] rounded-lg overflow-hidden bg-zinc-100 border border-zinc-200 shrink-0">
                          <SafeImage
                            src={prod.images[0]}
                            alt={localized.title}
                            className="w-full h-full object-cover"
                          />
                        </div>

                        <div className="flex-1 min-w-0 space-y-1">
                          <button
                            type="button"
                            onClick={() => onViewProductInStore(prod.id)}
                            className="text-sm font-semibold text-zinc-950 hover:text-rose-600 text-left line-clamp-2 leading-snug cursor-pointer"
                          >
                            {localized.title}
                          </button>

                          <div className="text-xs text-zinc-500">
                            {categoryLabel(prod.category)} ·{' '}
                            <span className="tabular-nums">{t.admin.pcsTotal(totalStock)}</span>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="text-sm font-mono font-bold text-zinc-950 tabular-nums">
                              {formatUZS(prod.priceUzs, lang)}
                            </span>
                            <span className="text-[11px] text-zinc-500 truncate">
                              {prod.source === 'telegram_bot'
                                ? t.admin.telegramBot
                                : t.admin.adminManual}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        {(Object.keys(prod.ageSizes).length > 0
                          ? Object.keys(prod.ageSizes)
                          : ALL_SIZE_KEYS
                        ).map((sz) => {
                          const qty = prod.ageSizes[sz] ?? 0;
                          return (
                            <div
                              key={`${prod.id}-${sz}-mobile`}
                              className="flex items-center justify-between border border-zinc-200 rounded-lg px-2.5 py-1.5 bg-zinc-50/70 font-mono text-xs tabular-nums"
                            >
                              <span className="text-zinc-600 font-medium truncate mr-1">{sz}</span>
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onAdjustStock(prod.id, sz, -1)}
                                  aria-label={`Decrease ${sz}`}
                                  className="w-6 h-6 inline-flex items-center justify-center rounded border border-zinc-200 bg-white text-zinc-700 hover:text-rose-600 cursor-pointer"
                                >
                                  −
                                </button>
                                <span className="font-bold text-zinc-950 w-4 text-center">
                                  {qty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onAdjustStock(prod.id, sz, 1)}
                                  aria-label={`Increase ${sz}`}
                                  className="w-6 h-6 inline-flex items-center justify-center rounded border border-zinc-200 bg-white text-zinc-700 hover:text-emerald-700 cursor-pointer"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-3 gap-1 p-1 bg-zinc-100 rounded-lg">
                        <button
                          type="button"
                          onClick={() => onUpdateProductStatus(prod.id, 'draft')}
                          className={`inline-flex items-center justify-center gap-1 px-1.5 py-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                            prod.status === 'draft'
                              ? 'bg-amber-100 text-amber-800'
                              : 'text-zinc-500 hover:text-zinc-900'
                          }`}
                        >
                          <Clock className="w-3 h-3 shrink-0" />
                          <span className="truncate">{t.admin.statusDraft}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateProductStatus(prod.id, 'published')}
                          className={`inline-flex items-center justify-center gap-1 px-1.5 py-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                            prod.status === 'published'
                              ? 'bg-emerald-600 text-white'
                              : 'text-zinc-500 hover:text-zinc-900'
                          }`}
                        >
                          <Eye className="w-3 h-3 shrink-0" />
                          <span className="truncate">{t.admin.statusPublished}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onUpdateProductStatus(prod.id, 'archived')}
                          className={`inline-flex items-center justify-center gap-1 px-1.5 py-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                            prod.status === 'archived'
                              ? 'bg-zinc-800 text-white'
                              : 'text-zinc-500 hover:text-zinc-900'
                          }`}
                        >
                          <Archive className="w-3 h-3 shrink-0" />
                          <span className="truncate">{t.admin.statusArchived}</span>
                        </button>
                      </div>

                      {confirmDeleteId === prod.id ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={deletingId === prod.id}
                            onClick={() => void handleConfirmDelete(prod.id)}
                            className="flex-1 py-2 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                          >
                            {deletingId === prod.id
                              ? t.admin.deletingBtn
                              : t.admin.confirmDeleteBtn}
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === prod.id}
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-3.5 py-2 rounded-lg border border-zinc-200 text-zinc-700 text-xs font-semibold cursor-pointer"
                          >
                            {t.admin.cancelBtn}
                          </button>
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => openEditProductModal(prod)}
                            className="py-2 px-2.5 rounded-lg border border-zinc-200 hover:border-zinc-900 hover:bg-zinc-50 text-zinc-800 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{t.admin.editBtn}</span>
                          </button>
                          <button
                            type="button"
                            disabled={totalStock <= 0}
                            onClick={() => openOfflineSaleModal(prod)}
                            className={`py-2 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-1 transition-all active:scale-[0.98] ${
                              totalStock > 0
                                ? 'border-emerald-200 bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-700 cursor-pointer'
                                : 'border-zinc-200 bg-zinc-50 text-zinc-400 cursor-not-allowed'
                            }`}
                          >
                            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{t.admin.sellOfflineBtn}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(prod.id)}
                            className="py-2 px-2.5 rounded-lg border border-zinc-200 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700 text-zinc-600 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{t.admin.deleteBtn}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Desktop Products Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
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
                              {(Object.keys(prod.ageSizes).length > 0
                                ? Object.keys(prod.ageSizes)
                                : ALL_SIZE_KEYS
                              ).map((sz) => {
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
                            <div className="flex items-center gap-2">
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

                              {confirmDeleteId === prod.id ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={deletingId === prod.id}
                                    onClick={() => void handleConfirmDelete(prod.id)}
                                    className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    {deletingId === prod.id
                                      ? t.admin.deletingBtn
                                      : t.admin.confirmDeleteBtn}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={deletingId === prod.id}
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1.5 rounded-lg border border-zinc-200 text-zinc-600 hover:text-zinc-950 text-[11px] font-semibold cursor-pointer"
                                  >
                                    {t.admin.cancelBtn}
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditProductModal(prod)}
                                    title={t.admin.editBtn}
                                    aria-label={`${t.admin.editBtn} ${localized.title}`}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 hover:border-zinc-900 hover:bg-zinc-50 text-zinc-700 text-[11px] font-semibold transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                    <span>{t.admin.editBtn}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={totalStock <= 0}
                                    onClick={() => openOfflineSaleModal(prod)}
                                    title={t.admin.sellOfflineBtn}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-all active:scale-95 ${
                                      totalStock > 0
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white cursor-pointer'
                                        : 'border-zinc-200 bg-zinc-50 text-zinc-300 cursor-not-allowed'
                                    }`}
                                  >
                                    <ShoppingBag className="w-3 h-3" />
                                    <span>{t.admin.sellOfflineBtn}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(prod.id)}
                                    title={t.admin.deleteBtn}
                                    aria-label={`${t.admin.deleteBtn} ${localized.title}`}
                                    className="p-1.5 rounded-lg border border-zinc-200 text-zinc-400 hover:text-rose-600 hover:border-rose-300 hover:bg-rose-50 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              )}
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
            <div className="p-4 sm:p-5 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="font-display text-base font-bold text-zinc-950">
                {t.admin.ordersTrackerTitle}
              </div>

              <div className="grid grid-cols-2 sm:inline-flex items-center gap-1 p-1 bg-zinc-100 rounded-lg w-full sm:w-auto">
                {(['all', 'pending', 'paid', 'shipped', 'cancelled'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderFilter(st)}
                    className={`px-3 py-2 sm:py-1.5 rounded-md text-xs font-medium text-center whitespace-nowrap cursor-pointer transition-colors ${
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

            {/* Mobile Orders Card List (< md) */}
            <div className="md:hidden divide-y divide-zinc-200">
              {filteredOrders.length === 0 ? (
                <div className="py-10 px-4 text-center text-xs text-zinc-500">
                  {t.admin.noOrdersMatch}
                </div>
              ) : (
                filteredOrders.map((order) => (
                  <div key={`${order.id}-mobile`} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-zinc-950 truncate">
                          #{order.id.length > 14 ? order.id.slice(0, 8) : order.id}
                        </div>
                        <div className="text-[11px] text-zinc-500 tabular-nums mt-0.5">
                          {order.createdAt}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-mono font-bold text-rose-600 tabular-nums">
                          {formatUZS(order.totalUzs, lang)}
                        </div>
                        <div className="text-[11px] font-semibold text-zinc-700">
                          {order.paymentProvider === 'QR'
                            ? t.admin.qrPaymentLabel
                            : order.paymentProvider}
                          {order.promoCode ? ` · ${order.promoCode}` : ''}
                        </div>
                        {(order.status === 'pending' || order.status === 'processing') && (
                          <div className="text-[10px] font-semibold text-amber-700 mt-0.5">
                            {order.verificationProgress?.receiptSubmitted
                              ? t.admin.receiptBadgeChecking(
                                  order.verificationProgress.approvedCount,
                                  order.verificationProgress.requiredCount,
                                )
                              : t.admin.receiptBadgeWaiting}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="bg-zinc-50 rounded-lg p-3 space-y-1 text-xs">
                      <div className="font-semibold text-zinc-950">{order.customerName}</div>
                      <div className="font-mono text-zinc-600">{order.phone}</div>
                      {(() => {
                        const parsed = splitAddressAndMapsUrl(order.address);
                        return parsed.mapsUrl ? (
                          <div className="space-y-0.5">
                            <div className="text-zinc-600 break-words">{parsed.displayAddress}</div>
                            <a
                              href={parsed.mapsUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-700 font-semibold"
                            >
                              <span>{t.mapPicker.openPinnedMap}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        ) : (
                          <div className="text-zinc-600 break-words">{order.address}</div>
                        );
                      })()}
                    </div>

                    <ul className="space-y-1 text-xs">
                      {order.items.map((item, idx) => {
                        const localizedItem = getLocalizedProductText(item.productId, lang, {
                          title: item.title,
                          description: '',
                          fabric: '',
                          care: '',
                        });
                        return (
                          <li key={`${order.id}-m-item-${idx}`} className="text-zinc-700">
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

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-zinc-100 rounded-lg">
                      <button
                        type="button"
                        onClick={() => onUpdateOrderStatus(order.id, 'pending')}
                        className={`inline-flex items-center justify-center gap-1 px-1.5 py-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                          order.status === 'pending' || order.status === 'processing'
                            ? 'bg-amber-100 text-amber-800'
                            : 'text-zinc-500 hover:text-zinc-900'
                        }`}
                      >
                        <Clock className="w-3 h-3 shrink-0" />
                        <span className="truncate">{t.admin.orderPending}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateOrderStatus(order.id, 'paid')}
                        className={`inline-flex items-center justify-center gap-1 px-1.5 py-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                          order.status === 'paid'
                            ? 'bg-emerald-600 text-white'
                            : 'text-zinc-500 hover:text-zinc-900'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        <span className="truncate">{t.admin.orderPaid}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateOrderStatus(order.id, 'shipped')}
                        className={`inline-flex items-center justify-center gap-1 px-1.5 py-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                          order.status === 'shipped'
                            ? 'bg-zinc-900 text-white'
                            : 'text-zinc-500 hover:text-zinc-900'
                        }`}
                      >
                        <Truck className="w-3 h-3 shrink-0" />
                        <span className="truncate">{t.admin.orderShipped}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateOrderStatus(order.id, 'cancelled')}
                        className={`inline-flex items-center justify-center gap-1 px-1.5 py-2 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                          order.status === 'cancelled'
                            ? 'bg-rose-600 text-white'
                            : 'text-zinc-500 hover:text-rose-600'
                        }`}
                      >
                        <XCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{t.admin.cancelOrderBtn}</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Orders Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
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
                          {(() => {
                            const parsed = splitAddressAndMapsUrl(order.address);
                            return parsed.mapsUrl ? (
                              <div className="mt-0.5 space-y-0.5 max-w-[240px]">
                                <div className="text-zinc-500 truncate">{parsed.displayAddress}</div>
                                <a
                                  href={parsed.mapsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 hover:text-rose-700"
                                >
                                  <span>{t.mapPicker.openPinnedMap}</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              </div>
                            ) : (
                              <div className="text-zinc-500 truncate max-w-[240px] mt-0.5">
                                {order.address}
                              </div>
                            );
                          })()}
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
                          <div className="font-semibold text-zinc-900">
                            {order.paymentProvider === 'QR'
                              ? t.admin.qrPaymentLabel
                              : order.paymentProvider}
                          </div>
                          {(order.status === 'pending' || order.status === 'processing') && (
                            <div className="text-[11px] font-semibold text-amber-700 mt-0.5">
                              {order.verificationProgress?.receiptSubmitted
                                ? t.admin.receiptBadgeChecking(
                                    order.verificationProgress.approvedCount,
                                    order.verificationProgress.requiredCount,
                                  )
                                : t.admin.receiptBadgeWaiting}
                            </div>
                          )}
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
                                order.status === 'pending' || order.status === 'processing'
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
                            <button
                              type="button"
                              onClick={() => onUpdateOrderStatus(order.id, 'cancelled')}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                                order.status === 'cancelled'
                                  ? 'bg-rose-600 text-white'
                                  : 'text-zinc-500 hover:text-rose-600'
                              }`}
                            >
                              <XCircle className="w-3 h-3" />
                              <span>{t.admin.cancelOrderBtn}</span>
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
              className="lg:col-span-5 bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 space-y-4"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              <div className="p-4 sm:p-5 border-b border-zinc-200 flex items-center justify-between">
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
                      className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 hover:bg-zinc-50/70"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Tag className="w-4 h-4 text-rose-600 shrink-0" />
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
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-200 hover:border-zinc-900 text-xs font-semibold text-zinc-800 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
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

      {/* Offline Sale Modal */}
      {offlineSaleProduct && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-xs mg-backdrop-enter"
          onClick={() => !isRecordingOffline && setOfflineSaleProduct(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="offline-sale-title"
        >
          <form
            onSubmit={handleConfirmOfflineSale}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-zinc-200 max-w-md w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto mg-modal-enter"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                  <Store className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 id="offline-sale-title" className="font-display text-lg font-bold text-zinc-950">
                    {t.admin.offlineModalTitle}
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5 leading-snug">
                    {t.admin.offlineModalSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isRecordingOffline}
                onClick={() => setOfflineSaleProduct(null)}
                aria-label={t.admin.cancelBtn}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Product Summary */}
            <div className="flex items-center gap-3 p-3 rounded-xl bg-zinc-50 border border-zinc-200">
              <div className="w-12 aspect-[3/4] rounded-lg overflow-hidden bg-zinc-100 border border-zinc-200 shrink-0">
                <SafeImage
                  src={offlineSaleProduct.images[0]}
                  alt={offlineSaleProduct.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-zinc-950 truncate">
                  {offlineSaleProduct.title}
                </div>
                <div className="text-xs text-zinc-500 font-mono tabular-nums mt-0.5">
                  {formatUZS(offlineSaleProduct.priceUzs, lang)}
                </div>
              </div>
            </div>

            {/* Size Selection */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-700">
                {t.admin.offlineSizeLabel}
              </label>
              <div className="grid grid-cols-4 gap-2">
                {(Object.keys(offlineSaleProduct.ageSizes).length > 0
                  ? Object.keys(offlineSaleProduct.ageSizes)
                  : ALL_SIZE_KEYS
                ).map((sz) => {
                  const avail = offlineSaleProduct.ageSizes[sz] ?? 0;
                  const active = offlineSize === sz;
                  return (
                    <button
                      key={sz}
                      type="button"
                      disabled={avail <= 0}
                      onClick={() => {
                        setOfflineSize(sz);
                        setOfflineQty((prev) => Math.min(avail, Math.max(1, prev)));
                      }}
                      className={`py-2 px-1.5 rounded-xl border text-center transition-all ${
                        avail <= 0
                          ? 'border-zinc-200 bg-zinc-50 text-zinc-300 cursor-not-allowed'
                          : active
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600 cursor-pointer'
                          : 'border-zinc-200 bg-white text-zinc-800 hover:border-zinc-400 cursor-pointer'
                      }`}
                    >
                      <div className="font-mono text-xs font-bold">{sz}</div>
                      <div className="text-[10px] tabular-nums opacity-80">{avail}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Qty + Price */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1">
                  {t.admin.offlineQtyLabel}
                </label>
                <div className="flex items-center justify-between border border-zinc-200 rounded-xl px-2.5 py-2 bg-white">
                  <button
                    type="button"
                    onClick={() => setOfflineQty((q) => Math.max(1, q - 1))}
                    className="w-7 h-7 rounded-lg bg-zinc-100 hover:bg-zinc-200 font-bold text-sm cursor-pointer"
                  >
                    −
                  </button>
                  <span className="font-mono text-sm font-bold tabular-nums">{offlineQty}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const maxAvail = offlineSaleProduct.ageSizes[offlineSize] ?? 1;
                      setOfflineQty((q) => Math.min(maxAvail, q + 1));
                    }}
                    className="w-7 h-7 rounded-lg bg-zinc-100 hover:bg-zinc-200 font-bold text-sm cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="offline-unit-price"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  {t.admin.offlinePriceLabel}
                </label>
                <input
                  id="offline-unit-price"
                  type="number"
                  min={0}
                  step={1000}
                  required
                  value={offlineUnitPrice}
                  onChange={(e) => setOfflineUnitPrice(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 font-mono text-sm focus:border-zinc-900 focus:outline-none"
                />
              </div>
            </div>

            {/* Payment Method */}
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-zinc-700">
                {t.admin.offlinePaymentLabel}
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'Cash', label: t.admin.offlineCash },
                    { id: 'Card', label: t.admin.offlineCard },
                    { id: 'Transfer', label: t.admin.offlineTransfer },
                  ] as const
                ).map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setOfflinePayment(pm.id)}
                    className={`py-2 px-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      offlinePayment === pm.id
                        ? 'border-zinc-900 bg-zinc-900 text-white'
                        : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Note + Auto Archive */}
            <div className="space-y-2.5">
              <div>
                <label
                  htmlFor="offline-note"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  {t.admin.offlineNoteLabel}
                </label>
                <input
                  id="offline-note"
                  type="text"
                  value={offlineNote}
                  onChange={(e) => setOfflineNote(e.target.value)}
                  placeholder={t.admin.offlineNotePlaceholder}
                  className="w-full px-3 py-2 rounded-xl border border-zinc-200 text-sm focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-zinc-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={offlineArchiveZero}
                  onChange={(e) => setOfflineArchiveZero(e.target.checked)}
                  className="rounded border-zinc-300 text-emerald-600 focus:ring-emerald-600"
                />
                <span>{t.admin.offlineArchiveZeroLabel}</span>
              </label>
            </div>

            {offlineError && (
              <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {offlineError}
              </p>
            )}

            <div className="pt-2 border-t border-zinc-100 flex items-center justify-between gap-3">
              <div className="text-xs text-zinc-500">
                <div>{t.admin.offlineTotalLabel}</div>
                <div className="text-base font-mono font-bold text-zinc-950 tabular-nums">
                  {formatUZS(
                    (Number.isFinite(Number(offlineUnitPrice))
                      ? Math.max(0, Math.round(Number(offlineUnitPrice)))
                      : offlineSaleProduct.priceUzs) * offlineQty,
                    lang,
                  )}
                </div>
              </div>
              <button
                type="submit"
                disabled={isRecordingOffline || (offlineSaleProduct.ageSizes[offlineSize] ?? 0) <= 0}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition-all active:scale-[0.98] cursor-pointer"
              >
                {t.admin.offlineConfirmBtn(
                  formatUZS(
                    (Number.isFinite(Number(offlineUnitPrice))
                      ? Math.max(0, Math.round(Number(offlineUnitPrice)))
                      : offlineSaleProduct.priceUzs) * offlineQty,
                    lang,
                  ),
                )}
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Edit Product Modal */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-xs mg-backdrop-enter"
          onClick={() => !isSavingEdit && setEditingProduct(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-product-title"
        >
          <form
            onSubmit={handleSaveEditProduct}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-zinc-200 max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto mg-modal-enter"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-zinc-100 text-zinc-900 border border-zinc-200 shrink-0">
                  <Pencil className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h2 id="edit-product-title" className="font-display text-lg font-bold text-zinc-950">
                    {t.admin.editModalTitle}
                  </h2>
                  <p className="text-xs text-zinc-500 mt-0.5 leading-snug">
                    {t.admin.editModalSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => setEditingProduct(null)}
                aria-label={t.admin.cancelBtn}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="edit-prod-title"
                  className="block text-xs font-semibold text-zinc-700 mb-1"
                >
                  {t.admin.editTitleLabel}
                </label>
                <input
                  id="edit-prod-title"
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 text-sm focus:border-zinc-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="edit-prod-category"
                    className="block text-xs font-semibold text-zinc-700 mb-1"
                  >
                    {t.admin.editCategoryLabel}
                  </label>
                  <select
                    id="edit-prod-category"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 bg-white text-sm focus:border-zinc-900 focus:outline-none"
                  >
                    {['Dresses', 'Hoodies', 'Denim', 'Sets'].map((cat) => (
                      <option key={cat} value={cat}>
                        {categoryLabel(cat)}
                      </option>
                    ))}
                    {!['Dresses', 'Hoodies', 'Denim', 'Sets'].includes(editCategory) && (
                      <option value={editCategory}>{editCategory}</option>
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-prod-price"
                    className="block text-xs font-semibold text-zinc-700 mb-1"
                  >
                    {t.admin.editPriceLabel}
                  </label>
                  <input
                    id="edit-prod-price"
                    type="number"
                    min={1000}
                    step={1000}
                    required
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-zinc-200 font-mono text-sm focus:border-zinc-900 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-700">
                    {t.admin.editSizesLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditSizes((prev) => [...prev, { name: '', qty: 1 }])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 hover:border-zinc-900 text-[11px] font-semibold text-zinc-800 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{t.admin.addSizeBtn}</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {editSizes.map((row, idx) => (
                    <div key={`edit-sz-${idx}`} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={row.name}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditSizes((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, name: val } : item)),
                          );
                        }}
                        placeholder={t.admin.editSizeNamePlaceholder}
                        className="flex-1 px-3 py-2 rounded-lg border border-zinc-200 font-mono text-xs focus:border-zinc-900 focus:outline-none"
                      />
                      <input
                        type="number"
                        min={0}
                        value={row.qty}
                        onChange={(e) => {
                          const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                          setEditSizes((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, qty: val } : item)),
                          );
                        }}
                        className="w-20 px-2.5 py-2 rounded-lg border border-zinc-200 font-mono text-xs text-center focus:border-zinc-900 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={editSizes.length <= 1}
                        onClick={() =>
                          setEditSizes((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label={t.admin.deleteBtn}
                        className="p-2 rounded-lg border border-zinc-200 text-zinc-400 hover:text-rose-600 hover:border-rose-300 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {editError && (
              <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {editError}
              </p>
            )}

            <div className="pt-2 border-t border-zinc-100 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isSavingEdit}
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2.5 rounded-xl border border-zinc-200 text-zinc-700 text-xs font-semibold hover:border-zinc-400 cursor-pointer"
              >
                {t.admin.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={isSavingEdit}
                className="px-5 py-2.5 rounded-xl bg-zinc-900 hover:bg-rose-600 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
              >
                {isSavingEdit ? t.admin.savingProductBtn : t.admin.saveProductBtn}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

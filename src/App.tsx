/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { CartDrawer } from './components/CartDrawer';
import { Footer } from './components/Footer';
import { Navbar, type ActiveRoute } from './components/Navbar';
import { ProductDetailView } from './components/ProductDetailView';
import { SizeGuideModal } from './components/SizeGuideModal';
import { StorefrontView } from './components/StorefrontView';
import { INITIAL_ORDERS, INITIAL_PRODUCTS, INITIAL_PROMOS } from './data/initialStoreData';
import { getLocalizedProductText, TRANSLATIONS, type Language } from './i18n/translations';
import type {
  AgeSizeKey,
  CartItem,
  CategoryFilter,
  DeliveryMethod,
  Order,
  OrderStatus,
  PaymentProvider,
  Product,
  ProductStatus,
  PromoCode,
} from './types/store';
import {
  AdminAuthError,
  CONFIGURED_API_URL,
  cleanupAdminProducts,
  createAdminPromo,
  createOrderApi,
  deleteAdminProduct,
  fetchActivePromos,
  fetchAdminOrders,
  fetchAdminProducts,
  fetchAdminPromos,
  fetchOrderStatusApi,
  fetchPublishedProducts,
  probeSameOriginProducts,
  toggleAdminPromo,
  updateAdminOrderStatus,
  updateAdminProduct,
} from './utils/api';
import { normalizeCategoryKey } from './utils/format';

interface ToastState {
  message: string;
  tone: 'success' | 'error';
}

const LANG_STORAGE_KEY = 'marvarid_lang';
const ADMIN_KEY_STORAGE_KEY = 'marvarid_admin_key';

function getInitialLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === 'ru' || saved === 'uz' || saved === 'en') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'ru';
}

function getInitialAdminKey(): string {
  try {
    return window.sessionStorage.getItem(ADMIN_KEY_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export default function App() {
  const [lang, setLang] = useState<Language>(getInitialLanguage);
  const [activeRoute, setActiveRoute] = useState<ActiveRoute>('storefront');
  const [selectedProductId, setSelectedProductId] = useState<string>(INITIAL_PRODUCTS[0].id);

  // Filters
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('All');
  const [selectedAge, setSelectedAge] = useState<AgeSizeKey | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Backend integration state
  const [apiBaseUrl, setApiBaseUrl] = useState<string | null>(() =>
    CONFIGURED_API_URL !== '' ? CONFIGURED_API_URL : null,
  );
  const [isCatalogLoading, setIsCatalogLoading] = useState<boolean>(CONFIGURED_API_URL !== '');
  const [isAdminSyncing, setIsAdminSyncing] = useState(false);
  const [adminKey, setAdminKey] = useState<string>(getInitialAdminKey);
  const [needsAdminKey, setNeedsAdminKey] = useState(false);
  const [adminKeyError, setAdminKeyError] = useState('');

  // Store state
  const [products, setProducts] = useState<Product[]>(() =>
    CONFIGURED_API_URL !== '' ? [] : INITIAL_PRODUCTS,
  );
  const [orders, setOrders] = useState<Order[]>(() =>
    CONFIGURED_API_URL !== '' ? [] : INITIAL_ORDERS,
  );
  const [promos, setPromos] = useState<PromoCode[]>(INITIAL_PROMOS);
  const [cart, setCart] = useState<CartItem[]>(() =>
    CONFIGURED_API_URL !== ''
      ? []
      : [{ productId: INITIAL_PRODUCTS[0].id, size: '10-11y', quantity: 1 }],
  );

  // Drawers & Modals
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const t = TRANSLATIONS[lang];
  const isLiveMode = apiBaseUrl !== null;

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  const showToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 3200);
  }, []);

  // Load initial catalog from Render/Supabase (explicit VITE_API_URL or same-origin Render host)
  useEffect(() => {
    let cancelled = false;

    async function bootstrapCatalog() {
      if (CONFIGURED_API_URL !== '') {
        setIsCatalogLoading(true);
        try {
          const [liveProducts, livePromos] = await Promise.all([
            fetchPublishedProducts(CONFIGURED_API_URL),
            fetchActivePromos(CONFIGURED_API_URL),
          ]);
          if (cancelled) return;
          setProducts(liveProducts);
          if (livePromos.length > 0) setPromos(livePromos);
          if (liveProducts[0]) setSelectedProductId(liveProducts[0].id);
        } catch (err) {
          if (!cancelled) {
            const msg = err instanceof Error ? err.message : 'Backend unavailable';
            showToast(TRANSLATIONS[lang].toasts.syncError(msg), 'error');
          }
        } finally {
          if (!cancelled) setIsCatalogLoading(false);
        }
        return;
      }

      // If VITE_API_URL is blank, probe same-origin /api/products (supports single-host Render deploy)
      const sameOriginProducts = await probeSameOriginProducts();
      if (cancelled || !sameOriginProducts) return;

      setApiBaseUrl('');
      setProducts(sameOriginProducts);
      setOrders([]);
      setCart([]);
      if (sameOriginProducts[0]) setSelectedProductId(sameOriginProducts[0].id);

      try {
        const livePromos = await fetchActivePromos('');
        if (!cancelled && livePromos.length > 0) setPromos(livePromos);
      } catch {
        // ignore promo fallback error
      }
    }

    void bootstrapCatalog();
    return () => {
      cancelled = true;
    };
  }, [showToast]); // run once on mount; lang intentionally omitted to avoid refetching on language switch

  const syncAdminData = useCallback(
    async (baseUrl: string, keyToUse: string, notifySuccess = false) => {
      setIsAdminSyncing(true);
      try {
        const [adminProducts, adminOrders, adminPromos] = await Promise.all([
          fetchAdminProducts(baseUrl, keyToUse),
          fetchAdminOrders(baseUrl, keyToUse),
          fetchAdminPromos(baseUrl, keyToUse),
        ]);
        setProducts(adminProducts);
        setOrders(adminOrders);
        setPromos(adminPromos);
        setNeedsAdminKey(false);
        setAdminKeyError('');
        if (notifySuccess) {
          showToast(TRANSLATIONS[lang].toasts.synced);
        }
      } catch (err) {
        if (err instanceof AdminAuthError) {
          setNeedsAdminKey(true);
          if (keyToUse) {
            setAdminKeyError(TRANSLATIONS[lang].admin.adminKeyInvalid);
          }
        } else {
          const msg = err instanceof Error ? err.message : 'Sync failed';
          showToast(TRANSLATIONS[lang].toasts.syncError(msg), 'error');
        }
      } finally {
        setIsAdminSyncing(false);
      }
    },
    [lang, showToast],
  );

  // Sync admin data whenever entering Admin route in live mode
  useEffect(() => {
    if (activeRoute === 'admin' && apiBaseUrl !== null) {
      void syncAdminData(apiBaseUrl, adminKey);
    }
  }, [activeRoute, apiBaseUrl, adminKey, syncAdminData]);

  const handleUnlockAdminKey = (key: string) => {
    setAdminKey(key);
    try {
      window.sessionStorage.setItem(ADMIN_KEY_STORAGE_KEY, key);
    } catch {
      // ignore storage errors
    }
    if (apiBaseUrl !== null) {
      void syncAdminData(apiBaseUrl, key, true);
    }
  };

  // Published products matching storefront filters (searchable in any language)
  const storefrontProducts = useMemo(() => {
    return products.filter((product) => {
      if (product.status !== 'published') return false;

      if (selectedCategory === 'Sale') {
        if (!product.originalPriceUzs || product.originalPriceUzs <= product.priceUzs) {
          return false;
        }
      } else if (
        selectedCategory !== 'All' &&
        normalizeCategoryKey(product.category) !== selectedCategory
      ) {
        return false;
      }

      if (selectedAge !== 'All' && (product.ageSizes[selectedAge] ?? 0) <= 0) {
        return false;
      }

      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const localized = getLocalizedProductText(product.id, lang, {
          title: product.title,
          description: product.description,
          fabric: product.fabric,
          care: product.care,
        });
        const matchesTitle =
          product.title.toLowerCase().includes(q) || localized.title.toLowerCase().includes(q);
        const matchesCat = product.category.toLowerCase().includes(q);
        if (!matchesTitle && !matchesCat) return false;
      }

      return true;
    });
  }, [products, selectedCategory, selectedAge, searchQuery, lang]);

  const activeProduct =
    products.find((p) => p.id === selectedProductId) ??
    products.find((p) => p.status === 'published') ??
    products[0];

  const relatedProducts = useMemo(() => {
    if (!activeProduct) return [];
    return products.filter((p) => p.status === 'published' && p.id !== activeProduct.id);
  }, [products, activeProduct]);

  const bagCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  // Navigation handlers
  const handleNavigateStorefront = (category?: CategoryFilter) => {
    if (category) setSelectedCategory(category);
    setActiveRoute('storefront');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenProduct = (productId: string) => {
    setSelectedProductId(productId);
    setActiveRoute('pdp');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateAdmin = () => {
    setActiveRoute('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Cart handlers
  const handleAddToBag = (productId: string, size: AgeSizeKey) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    const stock = product.ageSizes[size] ?? 0;
    if (stock <= 0) {
      showToast(t.toasts.outOfStock(size), 'error');
      return;
    }

    const localized = getLocalizedProductText(product.id, lang, {
      title: product.title,
      description: product.description,
      fabric: product.fabric,
      care: product.care,
    });

    setCart((prev) => {
      const existing = prev.find((i) => i.productId === productId && i.size === size);
      if (existing) {
        if (existing.quantity >= stock) {
          showToast(t.toasts.maxStock(stock, size), 'error');
          return prev;
        }
        return prev.map((i) =>
          i.productId === productId && i.size === size
            ? { ...i, quantity: i.quantity + 1 }
            : i,
        );
      }
      return [...prev, { productId, size, quantity: 1 }];
    });

    showToast(t.toasts.addedToBag(localized.title, size));
    setIsBagOpen(true);
  };

  const handleUpdateQty = (productId: string, size: AgeSizeKey, delta: number) => {
    const product = products.find((p) => p.id === productId);
    const maxStock = product?.ageSizes[size] ?? 99;

    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId === productId && item.size === size) {
            const nextQty = Math.min(maxStock, item.quantity + delta);
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter((item): item is CartItem => item !== null),
    );
  };

  const handleRemoveItem = (productId: string, size: AgeSizeKey) => {
    setCart((prev) =>
      prev.filter((item) => !(item.productId === productId && item.size === size)),
    );
  };

  const handlePlaceOrder = async (payload: {
    customerName: string;
    phone: string;
    deliveryMethod: DeliveryMethod;
    address: string;
    paymentProvider: PaymentProvider;
    promoCode?: string;
    discountUzs: number;
    totalUzs: number;
  }): Promise<Order> => {
    if (apiBaseUrl !== null) {
      const createdOrder = await createOrderApi(apiBaseUrl, {
        customerName: payload.customerName,
        phone: payload.phone,
        deliveryMethod: payload.deliveryMethod,
        address: payload.address,
        paymentProvider: payload.paymentProvider,
        promoCode: payload.promoCode,
        items: cart,
      });

      setProducts((prev) =>
        prev.map((product) => {
          const matchingItems = createdOrder.items.filter((oi) => oi.productId === product.id);
          if (matchingItems.length === 0) return product;
          const nextSizes = { ...product.ageSizes };
          for (const item of matchingItems) {
            nextSizes[item.size] = Math.max(0, (nextSizes[item.size] ?? 0) - item.quantity);
          }
          return { ...product, ageSizes: nextSizes };
        }),
      );

      setOrders((prev) => [createdOrder, ...prev]);
      setCart([]);
      showToast(t.toasts.orderCreated(createdOrder.id.slice(0, 8)));
      return createdOrder;
    }

    const now = new Date();
    const timestamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate(),
    ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes(),
    ).padStart(2, '0')}`;

    const orderItems = cart
      .map((item) => {
        const product = products.find((p) => p.id === item.productId);
        if (!product) return null;
        return {
          productId: product.id,
          title: product.title,
          size: item.size,
          quantity: item.quantity,
          priceUzs: product.priceUzs,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    const newOrder: Order = {
      id: `MRV-${Math.floor(8500 + Math.random() * 1400)}`,
      customerName: payload.customerName,
      phone: payload.phone,
      deliveryMethod: payload.deliveryMethod,
      address: payload.address,
      paymentProvider: payload.paymentProvider,
      status: 'pending',
      totalUzs: payload.totalUzs,
      discountUzs: payload.discountUzs,
      promoCode: payload.promoCode,
      createdAt: timestamp,
      items: orderItems,
    };

    setProducts((prev) =>
      prev.map((product) => {
        const matchingItems = orderItems.filter((oi) => oi.productId === product.id);
        if (matchingItems.length === 0) return product;
        const nextSizes = { ...product.ageSizes };
        for (const item of matchingItems) {
          nextSizes[item.size] = Math.max(0, (nextSizes[item.size] ?? 0) - item.quantity);
        }
        return { ...product, ageSizes: nextSizes };
      }),
    );

    setOrders((prev) => [newOrder, ...prev]);
    setCart([]);
    showToast(t.toasts.orderCreated(newOrder.id));
    return newOrder;
  };

  // Admin handlers
  const handleUpdateProductStatus = async (productId: string, status: ProductStatus) => {
    const previous = products.find((p) => p.id === productId);
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, status } : p)),
    );

    if (apiBaseUrl !== null) {
      try {
        const updated = await updateAdminProduct(apiBaseUrl, productId, { status }, adminKey);
        setProducts((prev) => prev.map((p) => (p.id === productId ? updated : p)));
      } catch (err) {
        if (previous) {
          setProducts((prev) => prev.map((p) => (p.id === productId ? previous : p)));
        }
        showToast(t.toasts.syncError(err instanceof Error ? err.message : 'Update failed'), 'error');
        return;
      }
    }

    const localizedStatus =
      status === 'draft'
        ? t.admin.statusDraft
        : status === 'published'
        ? t.admin.statusPublished
        : t.admin.statusArchived;
    showToast(t.toasts.statusUpdated(localizedStatus));
  };

  const handleAdjustStock = async (productId: string, size: AgeSizeKey, delta: number) => {
    const target = products.find((p) => p.id === productId);
    if (!target) return;

    const current = target.ageSizes[size] ?? 0;
    const nextSizes: Record<AgeSizeKey, number> = {
      ...target.ageSizes,
      [size]: Math.max(0, current + delta),
    };

    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, ageSizes: nextSizes } : p)),
    );

    if (apiBaseUrl !== null) {
      try {
        const updated = await updateAdminProduct(
          apiBaseUrl,
          productId,
          { ageSizes: nextSizes },
          adminKey,
        );
        setProducts((prev) => prev.map((p) => (p.id === productId ? updated : p)));
      } catch (err) {
        setProducts((prev) => prev.map((p) => (p.id === productId ? target : p)));
        showToast(t.toasts.syncError(err instanceof Error ? err.message : 'Stock update failed'), 'error');
      }
    }
  };

  const handleAddTelegramDraft = (product: Product) => {
    setProducts((prev) => [product, ...prev]);
    showToast(t.toasts.draftAdded(product.title));
  };

  const handleDeleteProduct = async (productId: string) => {
    if (apiBaseUrl !== null) {
      try {
        const res = await deleteAdminProduct(apiBaseUrl, productId, adminKey);
        setProducts((prev) => prev.filter((p) => p.id !== productId));
        setCart((prev) => prev.filter((item) => item.productId !== productId));
        showToast(t.toasts.productDeleted(res.deletedImagesCount));
      } catch (err) {
        showToast(
          t.toasts.syncError(err instanceof Error ? err.message : 'Delete failed'),
          'error',
        );
      }
      return;
    }

    setProducts((prev) => prev.filter((p) => p.id !== productId));
    setCart((prev) => prev.filter((item) => item.productId !== productId));
    showToast(t.toasts.productDeleted(0));
  };

  const handleCleanupProducts = async (statuses: Array<'draft' | 'archived'>) => {
    if (apiBaseUrl !== null) {
      try {
        const res = await cleanupAdminProducts(apiBaseUrl, statuses, adminKey);
        const deletedSet = new Set(res.deletedIds);
        setProducts((prev) => prev.filter((p) => !deletedSet.has(p.id)));
        setCart((prev) => prev.filter((item) => !deletedSet.has(item.productId)));
        showToast(t.toasts.cleanupDeleted(res.deletedCount, res.deletedImagesCount));
      } catch (err) {
        showToast(
          t.toasts.syncError(err instanceof Error ? err.message : 'Cleanup failed'),
          'error',
        );
      }
      return;
    }

    const targets = products.filter((p) =>
      statuses.includes(p.status as 'draft' | 'archived'),
    );
    const deletedSet = new Set(targets.map((p) => p.id));
    setProducts((prev) => prev.filter((p) => !deletedSet.has(p.id)));
    setCart((prev) => prev.filter((item) => !deletedSet.has(item.productId)));
    showToast(t.toasts.cleanupDeleted(targets.length, 0));
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    const previous = orders.find((o) => o.id === orderId);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status } : o)),
    );

    if (apiBaseUrl !== null) {
      try {
        const updated = await updateAdminOrderStatus(apiBaseUrl, orderId, status, adminKey);
        setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      } catch (err) {
        if (previous) {
          setOrders((prev) => prev.map((o) => (o.id === orderId ? previous : o)));
        }
        showToast(t.toasts.syncError(err instanceof Error ? err.message : 'Order update failed'), 'error');
        return;
      }
    }

    const localizedStatus =
      status === 'pending'
        ? t.admin.orderPending
        : status === 'paid'
        ? t.admin.orderPaid
        : t.admin.orderShipped;
    showToast(t.toasts.orderStatusUpdated(orderId.slice(0, 8), localizedStatus));
  };

  const handleCreatePromo = async (promo: PromoCode) => {
    if (apiBaseUrl !== null) {
      try {
        const created = await createAdminPromo(
          apiBaseUrl,
          {
            code: promo.code,
            type: promo.type,
            value: promo.value,
            expiresAt: promo.expiresAt,
            description: promo.description,
          },
          adminKey,
        );
        setPromos((prev) => [created, ...prev]);
        showToast(t.toasts.promoActivated(created.code));
      } catch (err) {
        showToast(t.toasts.syncError(err instanceof Error ? err.message : 'Promo failed'), 'error');
      }
      return;
    }

    setPromos((prev) => [promo, ...prev]);
    showToast(t.toasts.promoActivated(promo.code));
  };

  const handleTogglePromo = async (promoId: string) => {
    const target = promos.find((p) => p.id === promoId);
    if (!target) return;
    const nextActive = !target.active;

    setPromos((prev) =>
      prev.map((p) => (p.id === promoId ? { ...p, active: nextActive } : p)),
    );

    if (apiBaseUrl !== null) {
      try {
        const updated = await toggleAdminPromo(apiBaseUrl, promoId, nextActive, adminKey);
        setPromos((prev) => prev.map((p) => (p.id === promoId ? updated : p)));
      } catch (err) {
        setPromos((prev) => prev.map((p) => (p.id === promoId ? target : p)));
        showToast(t.toasts.syncError(err instanceof Error ? err.message : 'Promo toggle failed'), 'error');
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-zinc-900">
      <Navbar
        lang={lang}
        activeRoute={activeRoute}
        activeCategory={selectedCategory}
        bagCount={bagCount}
        onChangeLang={setLang}
        onNavigateStorefront={handleNavigateStorefront}
        onNavigateAdmin={handleNavigateAdmin}
        onOpenBag={() => setIsBagOpen(true)}
      />

      <main className="flex-1">
        {activeRoute === 'storefront' && (
          <StorefrontView
            lang={lang}
            products={storefrontProducts}
            selectedCategory={selectedCategory}
            selectedAge={selectedAge}
            searchQuery={searchQuery}
            isLoading={isCatalogLoading}
            isLiveMode={isLiveMode}
            onSelectCategory={setSelectedCategory}
            onSelectAge={setSelectedAge}
            onSearchChange={setSearchQuery}
            onOpenProduct={handleOpenProduct}
            onQuickAdd={handleAddToBag}
            onOpenSizeGuide={() => setIsSizeGuideOpen(true)}
          />
        )}

        {activeRoute === 'pdp' && activeProduct && (
          <ProductDetailView
            lang={lang}
            product={activeProduct}
            relatedProducts={relatedProducts}
            onBack={() => handleNavigateStorefront()}
            onAddToBag={handleAddToBag}
            onOpenSizeGuide={() => setIsSizeGuideOpen(true)}
            onSelectProduct={handleOpenProduct}
          />
        )}

        {activeRoute === 'admin' && (
          <AdminDashboardView
            lang={lang}
            products={products}
            orders={orders}
            promos={promos}
            isLiveMode={isLiveMode}
            isSyncing={isAdminSyncing}
            needsAdminKey={needsAdminKey}
            adminKeyError={adminKeyError}
            onUnlockAdminKey={handleUnlockAdminKey}
            onRefreshAdmin={() => {
              if (apiBaseUrl !== null) {
                void syncAdminData(apiBaseUrl, adminKey, true);
              }
            }}
            onUpdateProductStatus={(id, status) => {
              void handleUpdateProductStatus(id, status);
            }}
            onAdjustStock={(id, size, delta) => {
              void handleAdjustStock(id, size, delta);
            }}
            onAddTelegramDraft={handleAddTelegramDraft}
            onDeleteProduct={handleDeleteProduct}
            onCleanupProducts={handleCleanupProducts}
            onUpdateOrderStatus={(id, status) => {
              void handleUpdateOrderStatus(id, status);
            }}
            onCreatePromo={(promo) => {
              void handleCreatePromo(promo);
            }}
            onTogglePromo={(id) => {
              void handleTogglePromo(id);
            }}
            onViewProductInStore={handleOpenProduct}
          />
        )}
      </main>

      <Footer
        lang={lang}
        onSelectAge={(age) => {
          setSelectedAge(age);
          handleNavigateStorefront('All');
        }}
        onSelectCategory={(cat) => handleNavigateStorefront(cat)}
        onOpenSizeGuide={() => setIsSizeGuideOpen(true)}
        onOpenAdmin={handleNavigateAdmin}
      />

      <CartDrawer
        lang={lang}
        isOpen={isBagOpen}
        cart={cart}
        products={products}
        promos={promos}
        onClose={() => setIsBagOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onCheckOrderStatus={
          apiBaseUrl !== null
            ? async (orderId: string) => {
                const updated = await fetchOrderStatusApi(apiBaseUrl, orderId);
                setOrders((prev) =>
                  prev.map((o) => (o.id === orderId ? { ...o, status: updated.status } : o)),
                );
                return updated;
              }
            : undefined
        }
        onPlaceOrder={handlePlaceOrder}
      />

      <SizeGuideModal
        lang={lang}
        isOpen={isSizeGuideOpen}
        onClose={() => setIsSizeGuideOpen(false)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[60] max-w-sm"
        >
          <div
            className={`px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
              toast.tone === 'error'
                ? 'bg-rose-600 text-white border-rose-500'
                : 'bg-zinc-900 text-white border-zinc-800'
            }`}
          >
            {toast.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}

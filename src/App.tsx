/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useState } from 'react';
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

interface ToastState {
  message: string;
  tone: 'success' | 'error';
}

const LANG_STORAGE_KEY = 'marvarid_lang';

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

export default function App() {
  const [lang, setLang] = useState<Language>(getInitialLanguage);
  const [activeRoute, setActiveRoute] = useState<ActiveRoute>('storefront');
  const [selectedProductId, setSelectedProductId] = useState<string>(INITIAL_PRODUCTS[0].id);

  // Filters
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('All');
  const [selectedAge, setSelectedAge] = useState<AgeSizeKey | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Store state
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);
  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);
  const [promos, setPromos] = useState<PromoCode[]>(INITIAL_PROMOS);
  const [cart, setCart] = useState<CartItem[]>([
    { productId: INITIAL_PRODUCTS[0].id, size: '10-11y', quantity: 1 },
  ]);

  // Drawers & Modals
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  const showToast = (message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 3000);
  };

  // Published products matching storefront filters (searchable in any language)
  const storefrontProducts = useMemo(() => {
    return products.filter((product) => {
      if (product.status !== 'published') return false;

      if (selectedCategory === 'Sale') {
        if (!product.originalPriceUzs || product.originalPriceUzs <= product.priceUzs) {
          return false;
        }
      } else if (selectedCategory !== 'All' && product.category !== selectedCategory) {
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

  const handlePlaceOrder = (payload: {
    customerName: string;
    phone: string;
    deliveryMethod: DeliveryMethod;
    address: string;
    paymentProvider: PaymentProvider;
    promoCode?: string;
    discountUzs: number;
    totalUzs: number;
  }): Order => {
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
  const handleUpdateProductStatus = (productId: string, status: ProductStatus) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, status } : p)),
    );
    const localizedStatus =
      status === 'draft'
        ? t.admin.statusDraft
        : status === 'published'
        ? t.admin.statusPublished
        : t.admin.statusArchived;
    showToast(t.toasts.statusUpdated(localizedStatus));
  };

  const handleAdjustStock = (productId: string, size: AgeSizeKey, delta: number) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== productId) return p;
        const current = p.ageSizes[size] ?? 0;
        return {
          ...p,
          ageSizes: {
            ...p.ageSizes,
            [size]: Math.max(0, current + delta),
          },
        };
      }),
    );
  };

  const handleAddTelegramDraft = (product: Product) => {
    setProducts((prev) => [product, ...prev]);
    showToast(t.toasts.draftAdded(product.title));
  };

  const handleUpdateOrderStatus = (orderId: string, status: OrderStatus) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status } : o)),
    );
    const localizedStatus =
      status === 'pending'
        ? t.admin.orderPending
        : status === 'paid'
        ? t.admin.orderPaid
        : t.admin.orderShipped;
    showToast(t.toasts.orderStatusUpdated(orderId, localizedStatus));
  };

  const handleCreatePromo = (promo: PromoCode) => {
    setPromos((prev) => [promo, ...prev]);
    showToast(t.toasts.promoActivated(promo.code));
  };

  const handleTogglePromo = (promoId: string) => {
    setPromos((prev) =>
      prev.map((p) => (p.id === promoId ? { ...p, active: !p.active } : p)),
    );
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
            onUpdateProductStatus={handleUpdateProductStatus}
            onAdjustStock={handleAdjustStock}
            onAddTelegramDraft={handleAddTelegramDraft}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onCreatePromo={handleCreatePromo}
            onTogglePromo={handleTogglePromo}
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

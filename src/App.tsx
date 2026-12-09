/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import type { User } from 'firebase/auth';
import { Footer } from './components/Footer';
import { Navbar, type ActiveRoute } from './components/Navbar';
import { ProductDetailView } from './components/ProductDetailView';
import { StorefrontView } from './components/StorefrontView';
import { INITIAL_ORDERS, INITIAL_PRODUCTS, INITIAL_PROMOS } from './data/initialStoreData';

const AdminDashboardView = lazy(() =>
  import('./components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView })),
);
const AssistantDrawer = lazy(() =>
  import('./components/AssistantDrawer').then((m) => ({ default: m.AssistantDrawer })),
);
const CartDrawer = lazy(() =>
  import('./components/CartDrawer').then((m) => ({ default: m.CartDrawer })),
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView })),
);
const SizeGuideModal = lazy(() =>
  import('./components/SizeGuideModal').then((m) => ({ default: m.SizeGuideModal })),
);
import { getLocalizedProductText, TRANSLATIONS, type Language } from './i18n/translations';
import {
  auth,
  checkIsAdminInFirestore,
  isEmailAdmin,
  resolveGoogleRedirectResult,
  saveUserContactDoc,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuthState,
  syncUserProfileDoc,
} from './lib/firebase';
import type {
  AgeSizeKey,
  AuthUserProfile,
  CartItem,
  CategoryFilter,
  DeliveryMethod,
  OfflinePaymentMethod,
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
  cancelMyOrderApi,
  cleanupAdminProducts,
  completeTelegramGoogleLinkApi,
  createAdminPromo,
  createOrderApi,
  decodeTgGoogleLinkTokenPayload,
  deleteAdminProduct,
  fetchActivePromos,
  fetchAdminOrders,
  fetchAdminProducts,
  fetchAdminPromos,
  fetchAuthMeApi,
  fetchMyOrdersApi,
  fetchOrderStatusApi,
  fetchPublishedProducts,
  getCachedTgGoogleProfile,
  getStoredTgGoogleLinkToken,
  getTelegramGoogleLinkStatusApi,
  probeSameOriginProducts,
  sellOfflineAdminProduct,
  setCachedTgGoogleProfile,
  setStoredTgGoogleLinkToken,
  startTelegramGoogleLinkApi,
  toggleAdminPromo,
  unlinkTelegramGoogleApi,
  updateAdminOrderStatus,
  updateAdminProduct,
} from './utils/api';
import { formatUZS, getTotalStock, normalizeCategoryKey } from './utils/format';
import {
  getTelegramStartParam,
  getTelegramUser,
  getTelegramWebApp,
  initTelegramWebApp,
  isTelegramMiniApp,
  openTelegramExternalLink,
  readTgCloudStorage,
  writeTgCloudStorage,
} from './utils/telegram';

interface ToastState {
  message: string;
  tone: 'success' | 'error';
}

const LANG_STORAGE_KEY = 'marvarid_lang';
const ADMIN_KEY_STORAGE_KEY = 'marvarid_admin_key';
const CONTACT_CACHE_KEY = 'marvarid_user_contact';
const PRODUCTS_CACHE_KEY = 'marvarid_cached_products_v1';
const TG_LINK_CLOUD_KEY = 'marvarid_tg_google_link_v1';

function getInitialTgAuthCode(): string | null {
  if (typeof window === 'undefined') return null;
  const code = new URLSearchParams(window.location.search).get('tg_auth');
  return code && code.trim() ? code.trim() : null;
}

function getCachedLiveProducts(): Product[] {
  try {
    const raw = window.localStorage.getItem(PRODUCTS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as Product[]) : [];
  } catch {
    return [];
  }
}

function setCachedLiveProducts(items: Product[]): void {
  try {
    window.localStorage.setItem(PRODUCTS_CACHE_KEY, JSON.stringify(items.slice(0, 60)));
  } catch {
    // ignore storage quota errors
  }
}

function getInitialLanguage(): Language {
  try {
    if (typeof window !== 'undefined') {
      const paramLang = new URLSearchParams(window.location.search).get('lang');
      if (paramLang === 'ru' || paramLang === 'uz' || paramLang === 'en') {
        window.localStorage.setItem(LANG_STORAGE_KEY, paramLang);
        return paramLang;
      }
    }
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

function getCachedContact(): { displayName?: string; phone?: string; defaultAddress?: string } {
  try {
    const raw = window.localStorage.getItem(CONTACT_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return {
      displayName: typeof parsed.displayName === 'string' ? parsed.displayName : undefined,
      phone: typeof parsed.phone === 'string' ? parsed.phone : undefined,
      defaultAddress: typeof parsed.defaultAddress === 'string' ? parsed.defaultAddress : undefined,
    };
  } catch {
    return {};
  }
}

function setCachedContact(contact: {
  displayName: string;
  phone: string;
  defaultAddress: string;
}): void {
  try {
    window.localStorage.setItem(CONTACT_CACHE_KEY, JSON.stringify(contact));
  } catch {
    // ignore storage errors
  }
}

function getInitialRoute(): ActiveRoute {
  if (typeof window === 'undefined') return 'storefront';
  const params = new URLSearchParams(window.location.search);
  if (window.location.hash === '#admin' || params.get('admin') === '1') {
    return 'admin';
  }
  if (params.get('profile') === '1' || window.location.hash === '#profile') {
    return 'profile';
  }
  return 'storefront';
}

function getInitialDeepLinkProductId(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const queryProduct = params.get('product');
  if (queryProduct) return queryProduct.trim();
  const tgStart = getTelegramStartParam();
  if (tgStart.startsWith('product_')) {
    return tgStart.slice('product_'.length).trim();
  }
  return null;
}

function getInitialCategory(): CategoryFilter {
  if (typeof window === 'undefined') return 'All';
  const raw = new URLSearchParams(window.location.search).get('category')?.trim();
  if (
    raw === 'All' ||
    raw === 'Hoodies' ||
    raw === 'Dresses' ||
    raw === 'Denim' ||
    raw === 'Sets' ||
    raw === 'Sale'
  ) {
    return raw;
  }
  return 'All';
}

function getInitialSearchQuery(): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get('q')?.trim() ?? '';
}

export default function App() {
  const [lang, setLang] = useState<Language>(getInitialLanguage);
  const [activeRoute, setActiveRoute] = useState<ActiveRoute>(getInitialRoute);
  const [selectedProductId, setSelectedProductId] = useState<string>(INITIAL_PRODUCTS[0].id);
  const [pendingDeepLinkProductId, setPendingDeepLinkProductId] = useState<string | null>(
    getInitialDeepLinkProductId,
  );

  // Auth state (Firebase Google Auth or Telegram Mini App verified + Google-linked session)
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<AuthUserProfile | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [pendingTgAuth, setPendingTgAuth] = useState<{ code: string; url: string } | null>(null);
  const [tgAuthCode] = useState<string | null>(getInitialTgAuthCode);
  const [tgAuthCompleted, setTgAuthCompleted] = useState(false);
  const [tgAuthError, setTgAuthError] = useState('');
  const [isCompletingTgAuth, setIsCompletingTgAuth] = useState(false);

  // Filters
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>(getInitialCategory);
  const [selectedAge, setSelectedAge] = useState<AgeSizeKey | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState<string>(getInitialSearchQuery);

  // Backend integration state
  const [apiBaseUrl, setApiBaseUrl] = useState<string | null>(() =>
    CONFIGURED_API_URL !== '' ? CONFIGURED_API_URL : null,
  );
  const [isCatalogLoading, setIsCatalogLoading] = useState<boolean>(
    () => CONFIGURED_API_URL !== '' && getCachedLiveProducts().length === 0,
  );
  const [isAdminSyncing, setIsAdminSyncing] = useState(false);
  const [adminKey, setAdminKey] = useState<string>(getInitialAdminKey);
  const [needsAdminKey, setNeedsAdminKey] = useState(false);
  const [adminKeyError, setAdminKeyError] = useState('');

  // Store state
  const [products, setProducts] = useState<Product[]>(() =>
    CONFIGURED_API_URL !== '' ? getCachedLiveProducts() : INITIAL_PRODUCTS,
  );
  const [orders, setOrders] = useState<Order[]>(() =>
    CONFIGURED_API_URL !== '' ? [] : INITIAL_ORDERS,
  );
  const [myOrders, setMyOrders] = useState<Order[]>([]);
  const [isLoadingMyOrders, setIsLoadingMyOrders] = useState(false);
  const [promos, setPromos] = useState<PromoCode[]>(INITIAL_PROMOS);
  const [cart, setCart] = useState<CartItem[]>(() =>
    CONFIGURED_API_URL !== ''
      ? []
      : [{ productId: INITIAL_PRODUCTS[0].id, size: '10-11y', quantity: 1 }],
  );

  // Drawers & Modals
  const [isBagOpen, setIsBagOpen] = useState(false);
  const [isSizeGuideOpen, setIsSizeGuideOpen] = useState(false);
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [assistantProduct, setAssistantProduct] = useState<Product | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const t = TRANSLATIONS[lang];
  const isLiveMode = apiBaseUrl !== null;

  const preconnectedOriginsRef = useRef<Set<string>>(new Set());

  // Preconnect once to external R2/CDN origin when live products arrive
  useEffect(() => {
    if (products.length === 0) return;
    const firstExternal = products
      .filter((p) => p.status === 'published')
      .slice(0, 3)
      .map((p) => p.images[0])
      .find((u): u is string => Boolean(u && u.startsWith('https://')));

    if (firstExternal) {
      try {
        const origin = new URL(firstExternal).origin;
        if (!preconnectedOriginsRef.current.has(origin)) {
          preconnectedOriginsRef.current.add(origin);
          if (!document.head.querySelector(`link[rel="preconnect"][href="${origin}"]`)) {
            const link = document.createElement('link');
            link.rel = 'preconnect';
            link.href = origin;
            link.crossOrigin = 'anonymous';
            document.head.appendChild(link);
          }
        }
      } catch {
        // ignore invalid URL
      }
    }
  }, [products]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  // Dynamic SEO metadata + Product/ItemList JSON-LD is synced below after activeProduct is resolved.

  const showToast = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 3200);
  }, []);

  // Initialize Telegram WebApp SDK + subscribe to Firebase Auth
  useEffect(() => {
    initTelegramWebApp();
    void resolveGoogleRedirectResult().catch(() => {});

    if (isTelegramMiniApp()) {
      const tgUser = getTelegramUser();
      if (tgUser) {
        const tgUid = `tg:${tgUser.id}`;
        const cached = getCachedContact();
        const cachedTgGoogle = getCachedTgGoogleProfile(tgUid);
        const fullName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim();
        setUserProfile({
          uid: tgUid,
          displayName:
            cached.displayName ||
            cachedTgGoogle?.displayName ||
            fullName ||
            tgUser.username ||
            'Telegram Customer',
          email: cachedTgGoogle?.email ?? '',
          photoURL: cachedTgGoogle?.photoURL,
          phone: cached.phone || '',
          defaultAddress: cached.defaultAddress || '',
          isAdmin: cachedTgGoogle
            ? Boolean(cachedTgGoogle.isAdmin || isEmailAdmin(cachedTgGoogle.email, true))
            : false,
          provider: 'telegram',
          googleLinked: Boolean(cachedTgGoogle),
          googleUid: cachedTgGoogle?.googleUid,
        });
      }
    }

    const unsubscribe = subscribeAuthState(async (fbUser) => {
      setFirebaseUser(fbUser);
      if (!fbUser) {
        // Restore Telegram profile if inside Mini App, otherwise signed out
        if (isTelegramMiniApp()) {
          const tgUser = getTelegramUser();
          if (tgUser) {
            const tgUid = `tg:${tgUser.id}`;
            const cached = getCachedContact();
            const cachedTgGoogle = getCachedTgGoogleProfile(tgUid);
            const fullName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim();
            setUserProfile((prev) => {
              const linked =
                prev?.provider === 'telegram' && prev.googleLinked
                  ? true
                  : Boolean(cachedTgGoogle);
              const linkedEmail =
                prev?.provider === 'telegram' && prev.googleLinked
                  ? prev.email
                  : cachedTgGoogle?.email ?? '';
              return {
                uid: tgUid,
                displayName:
                  cached.displayName ||
                  cachedTgGoogle?.displayName ||
                  fullName ||
                  tgUser.username ||
                  'Telegram Customer',
                email: linkedEmail,
                photoURL:
                  prev?.provider === 'telegram' && prev.googleLinked
                    ? prev.photoURL
                    : cachedTgGoogle?.photoURL,
                phone: cached.phone || '',
                defaultAddress: cached.defaultAddress || '',
                isAdmin:
                  prev?.provider === 'telegram' && prev.googleLinked
                    ? prev.isAdmin
                    : cachedTgGoogle
                    ? Boolean(cachedTgGoogle.isAdmin || isEmailAdmin(cachedTgGoogle.email, true))
                    : false,
                provider: 'telegram',
                googleLinked: linked,
                googleUid:
                  prev?.provider === 'telegram' && prev.googleUid
                    ? prev.googleUid
                    : cachedTgGoogle?.googleUid,
              };
            });
            return;
          }
        }
        setUserProfile(null);
        setMyOrders([]);
        return;
      }

      const cached = getCachedContact();
      const [contact, isAdmin] = await Promise.all([
        syncUserProfileDoc(fbUser),
        checkIsAdminInFirestore(fbUser),
      ]);

      setUserProfile({
        uid: fbUser.uid,
        displayName: contact.displayName || cached.displayName || fbUser.displayName || 'Customer',
        email: fbUser.email ?? '',
        photoURL: fbUser.photoURL ?? undefined,
        phone: contact.phone || cached.phone || '',
        defaultAddress: contact.defaultAddress || cached.defaultAddress || '',
        isAdmin,
        provider: 'google',
      });
    });

    return () => unsubscribe();
  }, []);

  // Restore saved Telegram-Google verification link when inside Telegram Mini App
  useEffect(() => {
    if (!isTelegramMiniApp() || apiBaseUrl === null) return;
    let cancelled = false;
    let running = false;

    async function hydrateTelegramGoogleLink() {
      if (running) return;
      running = true;
      try {
        const tgUser = getTelegramUser();
        const tgUid = tgUser ? `tg:${tgUser.id}` : undefined;

        const localToken = getStoredTgGoogleLinkToken();
        const localPayload = localToken
          ? decodeTgGoogleLinkTokenPayload(localToken, tgUid)
          : null;

        // Always consult CloudStorage if localStorage was wiped or missing a valid token
        if (!localPayload) {
          const cloudToken = await readTgCloudStorage(TG_LINK_CLOUD_KEY);
          if (cloudToken && !cancelled) {
            const cloudPayload = decodeTgGoogleLinkTokenPayload(cloudToken, tgUid);
            if (cloudPayload) {
              setStoredTgGoogleLinkToken(cloudToken);
              setCachedTgGoogleProfile({
                ...cloudPayload,
                isAdmin: isEmailAdmin(cloudPayload.email, true),
              });
              setUserProfile((prev) =>
                prev
                  ? {
                      ...prev,
                      email: cloudPayload.email,
                      googleLinked: true,
                      googleUid: cloudPayload.googleUid,
                      photoURL: cloudPayload.photoURL ?? prev.photoURL,
                      isAdmin: prev.isAdmin || isEmailAdmin(cloudPayload.email, true),
                    }
                  : prev,
              );
            }
          }
        }

        const hadTokenBeforeCheck = Boolean(getStoredTgGoogleLinkToken());
        const status = await getTelegramGoogleLinkStatusApi(apiBaseUrl ?? '');
        if (cancelled) return;

        if (status.linked && status.email) {
          const finalToken = status.linkToken ?? getStoredTgGoogleLinkToken();
          if (finalToken) {
            setStoredTgGoogleLinkToken(finalToken);
            void writeTgCloudStorage(TG_LINK_CLOUD_KEY, finalToken);
          }
          const grantedAdmin = Boolean(status.isAdmin || isEmailAdmin(status.email, true));
          const decoded = finalToken ? decodeTgGoogleLinkTokenPayload(finalToken, tgUid) : null;
          setCachedTgGoogleProfile({
            tgUid: tgUid ?? decoded?.tgUid ?? '',
            googleUid: status.googleUid ?? decoded?.googleUid ?? '',
            email: status.email,
            displayName: status.displayName ?? decoded?.displayName,
            photoURL: status.photoURL ?? decoded?.photoURL,
            isAdmin: grantedAdmin,
            exp: decoded?.exp ?? Math.floor(Date.now() / 1000) + 90 * 24 * 60 * 60,
          });
          setUserProfile((prev) =>
            prev
              ? {
                  ...prev,
                  email: status.email ?? prev.email,
                  googleLinked: true,
                  googleUid: status.googleUid ?? prev.googleUid,
                  photoURL: status.photoURL ?? prev.photoURL,
                  isAdmin: grantedAdmin,
                }
              : prev,
          );
        } else if (hadTokenBeforeCheck) {
          // Server explicitly rejected our sent link token (expired/invalid) -> clear stale cache
          setStoredTgGoogleLinkToken(null);
          setCachedTgGoogleProfile(null);
          void writeTgCloudStorage(TG_LINK_CLOUD_KEY, '');
        }
      } catch {
        // Keep any valid locally cached link during transient cold-start/network errors
      } finally {
        running = false;
      }
    }

    void hydrateTelegramGoogleLink();

    const onResume = () => {
      if (document.visibilityState === 'visible') {
        void hydrateTelegramGoogleLink();
      }
    };
    window.addEventListener('focus', onResume);
    document.addEventListener('visibilitychange', onResume);
    const wa = getTelegramWebApp();
    wa?.onEvent?.('activated', onResume);

    return () => {
      cancelled = true;
      window.removeEventListener('focus', onResume);
      document.removeEventListener('visibilitychange', onResume);
      wa?.offEvent?.('activated', onResume);
    };
  }, [apiBaseUrl]);

  // Sync admin status from backend ADMIN_EMAILS when signed in / linked with Google
  useEffect(() => {
    if (
      apiBaseUrl === null ||
      !userProfile ||
      !userProfile.email ||
      userProfile.isAdmin ||
      (userProfile.provider !== 'google' && !userProfile.googleLinked)
    ) {
      return;
    }
    let cancelled = false;
    void fetchAuthMeApi(apiBaseUrl)
      .then((me) => {
        if (cancelled || !me.isAdmin) return;
        setUserProfile((prev) => (prev ? { ...prev, isAdmin: true } : prev));
      })
      .catch(() => {
        // ignore silent admin check errors
      });
    return () => {
      cancelled = true;
    };
  }, [apiBaseUrl, userProfile?.uid, userProfile?.email, userProfile?.googleLinked, userProfile?.isAdmin, userProfile?.provider]);

  // Poll backend while waiting for Telegram Mini App user to finish Google sign-in in browser
  useEffect(() => {
    if (!pendingTgAuth || apiBaseUrl === null) return;
    let cancelled = false;
    const activeAuth = pendingTgAuth;
    const targetApiBase = apiBaseUrl;

    const checkLinked = async () => {
      try {
        const status = await getTelegramGoogleLinkStatusApi(targetApiBase, activeAuth.code);
        if (cancelled || !status.linked || !status.email) return;
        if (status.linkToken) {
          setStoredTgGoogleLinkToken(status.linkToken);
          void writeTgCloudStorage(TG_LINK_CLOUD_KEY, status.linkToken);
        }
        const grantedAdmin = Boolean(status.isAdmin || isEmailAdmin(status.email, true));
        const decoded = status.linkToken
          ? decodeTgGoogleLinkTokenPayload(status.linkToken)
          : null;
        if (decoded || status.googleUid) {
          setCachedTgGoogleProfile({
            tgUid: decoded?.tgUid ?? '',
            googleUid: status.googleUid ?? decoded?.googleUid ?? '',
            email: status.email,
            displayName: status.displayName ?? decoded?.displayName,
            photoURL: status.photoURL ?? decoded?.photoURL,
            isAdmin: grantedAdmin,
            exp: decoded?.exp ?? Math.floor(Date.now() / 1000) + 30 * 24 * 60 * 60,
          });
        }
        setUserProfile((prev) =>
          prev
            ? {
                ...prev,
                email: status.email ?? prev.email,
                googleLinked: true,
                googleUid: status.googleUid ?? prev.googleUid,
                photoURL: status.photoURL ?? prev.photoURL,
                isAdmin: grantedAdmin,
              }
            : prev,
        );
        setPendingTgAuth(null);
        showToast(TRANSLATIONS[lang].auth.tgLinkedToast);
      } catch {
        // keep polling silently
      }
    };

    void checkLinked();
    const interval = window.setInterval(() => void checkLinked(), 2000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkLinked();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    const wa = getTelegramWebApp();
    wa?.onEvent?.('activated', onFocusOrVisible);

    const expiryTimer = window.setTimeout(() => {
      if (!cancelled) setPendingTgAuth(null);
    }, 5 * 60 * 1000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.clearTimeout(expiryTimer);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      wa?.offEvent?.('activated', onFocusOrVisible);
    };
  }, [pendingTgAuth, apiBaseUrl, lang, showToast]);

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
          setCachedLiveProducts(liveProducts);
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

  // Resolve deep-linked product (?product=<id> or Telegram startapp=product_<id>)
  useEffect(() => {
    if (!pendingDeepLinkProductId || products.length === 0) return;
    const target = products.find((p) => p.id === pendingDeepLinkProductId);
    if (target) {
      setSelectedProductId(target.id);
      setActiveRoute('pdp');
      setPendingDeepLinkProductId(null);
    }
  }, [pendingDeepLinkProductId, products]);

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

  // Sync admin data whenever entering Admin route in live mode, on resume, and periodically
  useEffect(() => {
    if (activeRoute !== 'admin' || apiBaseUrl === null) return;
    const targetApiBase = apiBaseUrl;
    void syncAdminData(targetApiBase, adminKey);

    const onAdminFocus = () => {
      if (document.visibilityState === 'visible') {
        void syncAdminData(targetApiBase, adminKey);
      }
    };
    window.addEventListener('focus', onAdminFocus);
    document.addEventListener('visibilitychange', onAdminFocus);
    const wa = getTelegramWebApp();
    wa?.onEvent?.('activated', onAdminFocus);

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !needsAdminKey) {
        void syncAdminData(targetApiBase, adminKey);
      }
    }, 20_000);

    return () => {
      window.clearInterval(pollTimer);
      window.removeEventListener('focus', onAdminFocus);
      document.removeEventListener('visibilitychange', onAdminFocus);
      wa?.offEvent?.('activated', onAdminFocus);
    };
  }, [
    activeRoute,
    apiBaseUrl,
    adminKey,
    needsAdminKey,
    userProfile?.uid,
    userProfile?.isAdmin,
    userProfile?.googleLinked,
    userProfile?.email,
    syncAdminData,
  ]);

  const refreshMyOrders = useCallback(async () => {
    if (!userProfile) {
      setMyOrders([]);
      return;
    }
    if (apiBaseUrl === null) {
      setMyOrders(orders.filter((o) => o.userUid === userProfile.uid));
      return;
    }
    setIsLoadingMyOrders(true);
    try {
      const list = await fetchMyOrdersApi(apiBaseUrl);
      setMyOrders(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load orders';
      showToast(TRANSLATIONS[lang].toasts.syncError(msg), 'error');
    } finally {
      setIsLoadingMyOrders(false);
    }
  }, [userProfile, apiBaseUrl, orders, lang, showToast]);

  // Load customer's orders when entering Profile route
  useEffect(() => {
    if (activeRoute === 'profile' && userProfile) {
      void refreshMyOrders();
    }
  }, [activeRoute, userProfile, refreshMyOrders]);

  const handleSignInGoogle = async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    try {
      if (isTelegramMiniApp()) {
        if (apiBaseUrl === null) {
          showToast(t.auth.signInFailed, 'error');
          return;
        }
        const { code } = await startTelegramGoogleLinkApi(apiBaseUrl);
        const authUrl = `${window.location.origin}/?tg_auth=${encodeURIComponent(code)}`;
        setPendingTgAuth({ code, url: authUrl });
        openTelegramExternalLink(authUrl);
        return;
      }
      await signInWithGoogle();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const msg = err instanceof Error ? err.message : '';
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        msg.includes('popup-closed-by-user')
      ) {
        return;
      }
      showToast(t.auth.signInFailed, 'error');
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleUnlinkTelegramGoogle = async () => {
    try {
      if (apiBaseUrl !== null) {
        await unlinkTelegramGoogleApi(apiBaseUrl);
      }
    } catch {
      // still clear local credentials
    }
    setStoredTgGoogleLinkToken(null);
    void writeTgCloudStorage(TG_LINK_CLOUD_KEY, '');
    setPendingTgAuth(null);
    setUserProfile((prev) =>
      prev && prev.provider === 'telegram'
        ? { ...prev, email: '', googleLinked: false, googleUid: undefined, isAdmin: false }
        : prev,
    );
    if (activeRoute === 'admin') {
      setActiveRoute('storefront');
    }
  };

  const handleCompleteExternalTgAuth = async (switchAccount = false) => {
    if (!tgAuthCode || isCompletingTgAuth) return;
    setIsCompletingTgAuth(true);
    setTgAuthError('');
    try {
      let activeUser = auth.currentUser ?? firebaseUser;
      if (switchAccount || !activeUser || !activeUser.emailVerified) {
        activeUser = await signInWithGoogle();
      }
      if (!activeUser) return;
      const base = apiBaseUrl ?? CONFIGURED_API_URL;
      await completeTelegramGoogleLinkApi(base, {
        code: tgAuthCode,
        displayName: activeUser.displayName ?? undefined,
        photoURL: activeUser.photoURL ?? undefined,
      });
      setTgAuthCompleted(true);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      const msg = err instanceof Error ? err.message : '';
      setTgAuthError(
        msg.toLowerCase().includes('expired') || msg.includes('404') || msg.includes('410')
          ? t.auth.tgAuthExpired
          : msg || t.auth.signInFailed,
      );
    } finally {
      setIsCompletingTgAuth(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutGoogle();
      if (activeRoute === 'admin') {
        setActiveRoute('storefront');
      }
    } catch {
      // ignore sign-out error
    }
  };

  const handleSaveContact = async (contact: {
    displayName: string;
    phone: string;
    defaultAddress: string;
  }) => {
    setCachedContact(contact);
    setUserProfile((prev) =>
      prev
        ? {
            ...prev,
            displayName: contact.displayName || prev.displayName,
            phone: contact.phone,
            defaultAddress: contact.defaultAddress,
          }
        : prev,
    );
    const activeFbUser = auth.currentUser ?? firebaseUser;
    if (activeFbUser) {
      await saveUserContactDoc(activeFbUser, contact);
    }
    showToast(t.profile.profileSaved);
  };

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

  // Keep canonical, title, meta description, OG tags, and Product JSON-LD synced for Google Search
  useEffect(() => {
    const origin = window.location.origin;
    const baseStoreUrl = `${origin}/`;
    const isPdp = activeRoute === 'pdp' && Boolean(activeProduct);
    const canonicalUrl = isPdp && activeProduct
      ? `${origin}/?product=${encodeURIComponent(activeProduct.id)}`
      : baseStoreUrl;

    let canonicalLink = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.href = canonicalUrl;

    const toAbsoluteUrl = (img?: string): string => {
      if (!img) return `${origin}/src/assets/images/hero_marvarid_lookbook_1795025117248.webp`;
      if (img.startsWith('https://') || img.startsWith('http://')) return img;
      return `${origin}${img.startsWith('/') ? '' : '/'}${img}`;
    };

    const defaultTitles: Record<Language, string> = {
      ru: 'Marvarid Girls — Одежда для девочек 8–16 лет в Ташкенте',
      uz: "Marvarid Girls — Toshkentda 8–16 yoshli qizlar kiyimlari do'koni",
      en: 'Marvarid Girls — Everyday Girls Clothing (Ages 8–16) in Tashkent',
    };
    const defaultDescriptions: Record<Language, string> = {
      ru: 'Магазин стильной повседневной одежды для девочек 8–16 лет в Ташкенте: платья, худи, джинсы и комплекты. Доставка по Узбекистану, оплата Payme, Click и Uzum.',
      uz: "Toshkent va O'zbekiston bo'ylab 8–16 yoshli qizlar uchun zamonaviy kundalik kiyimlar: ko'ylaklar, xudi, jinsilar va to'plamlar. Tez yetkazib berish.",
      en: 'Trendy everyday clothing store for girls aged 8–16 in Tashkent and across Uzbekistan: dresses, hoodies, denim, and matching sets.',
    };

    let pageTitle = defaultTitles[lang];
    let pageDescription = defaultDescriptions[lang];
    let ogImage = `${origin}/src/assets/images/hero_marvarid_lookbook_1795025117248.webp`;

    if (isPdp && activeProduct) {
      const localized = getLocalizedProductText(activeProduct.id, lang, {
        title: activeProduct.title,
        description: activeProduct.description,
        fabric: activeProduct.fabric,
        care: activeProduct.care,
      });
      pageTitle = `${localized.title} — Marvarid Girls`;
      pageDescription = `${localized.description} ${formatUZS(activeProduct.priceUzs, lang)}`.slice(0, 160);
      ogImage = toAbsoluteUrl(activeProduct.images[0]);
    }

    document.title = pageTitle;
    const setMeta = (selector: string, content: string) => {
      const el = document.head.querySelector<HTMLMetaElement>(selector);
      if (el) el.content = content;
    };
    setMeta('meta[name="description"]', pageDescription);
    setMeta('meta[property="og:url"]', canonicalUrl);
    setMeta('meta[property="og:title"]', pageTitle);
    setMeta('meta[property="og:description"]', pageDescription);
    setMeta('meta[property="og:image"]', ogImage);
    setMeta('meta[name="twitter:title"]', pageTitle);
    setMeta('meta[name="twitter:description"]', pageDescription);
    setMeta('meta[name="twitter:image"]', ogImage);

    // Build dynamic Product / ItemList JSON-LD for Google Search Console Rich Results
    const published = products.filter((p) => p.status === 'published');
    const buildProductSchema = (prod: Product) => {
      const loc = getLocalizedProductText(prod.id, lang, {
        title: prod.title,
        description: prod.description,
        fabric: prod.fabric,
        care: prod.care,
      });
      const inStock = getTotalStock(prod.ageSizes) > 0;
      return {
        '@type': 'Product',
        name: loc.title,
        description: loc.description,
        image: prod.images.map(toAbsoluteUrl),
        sku: prod.id,
        category: prod.category,
        brand: {
          '@type': 'Brand',
          name: 'Marvarid Girls',
        },
        offers: {
          '@type': 'Offer',
          url: `${origin}/?product=${encodeURIComponent(prod.id)}`,
          priceCurrency: 'UZS',
          price: String(Math.round(prod.priceUzs)),
          availability: inStock
            ? 'https://schema.org/InStock'
            : 'https://schema.org/OutOfStock',
          itemCondition: 'https://schema.org/NewCondition',
          seller: {
            '@type': 'ClothingStore',
            name: 'Marvarid Girls',
          },
        },
      };
    };

    const jsonLdPayload =
      isPdp && activeProduct
        ? {
            '@context': 'https://schema.org',
            '@graph': [
              buildProductSchema(activeProduct),
              {
                '@type': 'BreadcrumbList',
                itemListElement: [
                  {
                    '@type': 'ListItem',
                    position: 1,
                    name: 'Marvarid Girls',
                    item: baseStoreUrl,
                  },
                  {
                    '@type': 'ListItem',
                    position: 2,
                    name: activeProduct.category,
                    item: `${origin}/?category=${encodeURIComponent(activeProduct.category)}`,
                  },
                  {
                    '@type': 'ListItem',
                    position: 3,
                    name: activeProduct.title,
                    item: canonicalUrl,
                  },
                ],
              },
            ],
          }
        : published.length > 0
        ? {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: 'Marvarid Girls — Каталог одежды для девочек 8–16 лет',
            numberOfItems: Math.min(published.length, 12),
            itemListElement: published.slice(0, 12).map((prod, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              url: `${origin}/?product=${encodeURIComponent(prod.id)}`,
              item: buildProductSchema(prod),
            })),
          }
        : null;

    let scriptEl = document.head.querySelector<HTMLScriptElement>('#mg-dynamic-jsonld');
    if (jsonLdPayload) {
      if (!scriptEl) {
        scriptEl = document.createElement('script');
        scriptEl.id = 'mg-dynamic-jsonld';
        scriptEl.type = 'application/ld+json';
        document.head.appendChild(scriptEl);
      }
      scriptEl.textContent = JSON.stringify(jsonLdPayload);
    } else if (scriptEl) {
      scriptEl.remove();
    }
  }, [activeRoute, activeProduct, lang, products]);

  const bagCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const scrollToTopInstant = useCallback(() => {
    if (typeof window === 'undefined') return;
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, []);

  // Guarantee top-of-page scroll position after route or product changes (prevents mobile WebView footer anchoring)
  useLayoutEffect(() => {
    scrollToTopInstant();
    const rafId = window.requestAnimationFrame(() => {
      scrollToTopInstant();
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [activeRoute, selectedProductId, scrollToTopInstant]);

  // Navigation handlers
  const handleNavigateStorefront = (category?: CategoryFilter) => {
    if (category) setSelectedCategory(category);
    setActiveRoute('storefront');
    scrollToTopInstant();
  };

  const handleOpenProduct = (productId: string) => {
    setSelectedProductId(productId);
    setActiveRoute('pdp');
    scrollToTopInstant();
  };

  const handleNavigateProfile = () => {
    setActiveRoute('profile');
    scrollToTopInstant();
  };

  const handleNavigateAdmin = () => {
    if (!userProfile?.isAdmin && apiBaseUrl === null && !adminKey) {
      setNeedsAdminKey(true);
    }
    setActiveRoute('admin');
    scrollToTopInstant();
  };

  const handleOpenAssistant = (product?: Product | null) => {
    setAssistantProduct(product ?? null);
    setIsAssistantOpen(true);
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

  const restoreStockForOrder = useCallback((order: Order) => {
    if (!order.items || order.items.length === 0) return;
    setProducts((prev) =>
      prev.map((product) => {
        const matchingItems = order.items.filter((oi) => oi.productId === product.id);
        if (matchingItems.length === 0) return product;
        const nextSizes = { ...product.ageSizes };
        for (const item of matchingItems) {
          nextSizes[item.size] = (nextSizes[item.size] ?? 0) + item.quantity;
        }
        return { ...product, ageSizes: nextSizes };
      }),
    );
  }, []);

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
    const isGoogleVerified = Boolean(
      userProfile &&
        userProfile.email &&
        (userProfile.provider === 'google' || userProfile.googleLinked),
    );
    if (!isGoogleVerified) {
      showToast(t.auth.signInRequiredOrder, 'error');
      throw new Error(t.auth.signInRequiredOrder);
    }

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
      setMyOrders((prev) => [createdOrder, ...prev]);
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
      userUid: userProfile?.uid,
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
      qrCardNumber: '8888 0124 6579 5503',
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
    setMyOrders((prev) => [newOrder, ...prev]);
    setCart([]);
    showToast(t.toasts.orderCreated(newOrder.id));
    return newOrder;
  };

  const handleCancelMyOrder = async (orderId: string) => {
    const target = myOrders.find((o) => o.id === orderId) ?? orders.find((o) => o.id === orderId);
    if (!target || (target.status !== 'pending' && target.status !== 'processing')) {
      return;
    }

    if (apiBaseUrl !== null) {
      try {
        const updated = await cancelMyOrderApi(apiBaseUrl, orderId);
        setMyOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
        setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
        restoreStockForOrder(target);
        showToast(t.profile.orderCancelledToast(orderId.slice(0, 8)));
      } catch (err) {
        showToast(
          t.toasts.syncError(err instanceof Error ? err.message : 'Cancel failed'),
          'error',
        );
      }
      return;
    }

    setMyOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: 'cancelled' } : o)),
    );
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: 'cancelled' } : o)),
    );
    restoreStockForOrder(target);
    showToast(t.profile.orderCancelledToast(orderId));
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

  const handleUpdateProductDetails = async (
    productId: string,
    patch: {
      title: string;
      category: string;
      priceUzs: number;
      ageSizes: Record<AgeSizeKey, number>;
    },
  ) => {
    const previous = products.find((p) => p.id === productId);
    if (!previous) return;

    const optimistic: Product = {
      ...previous,
      title: patch.title,
      category: patch.category,
      priceUzs: patch.priceUzs,
      ageSizes: patch.ageSizes,
    };
    setProducts((prev) => prev.map((p) => (p.id === productId ? optimistic : p)));

    if (apiBaseUrl !== null) {
      try {
        const updated = await updateAdminProduct(
          apiBaseUrl,
          productId,
          {
            title: patch.title,
            category: patch.category,
            priceUzs: patch.priceUzs,
            ageSizes: patch.ageSizes,
          },
          adminKey,
        );
        setProducts((prev) => prev.map((p) => (p.id === productId ? updated : p)));
      } catch (err) {
        setProducts((prev) => prev.map((p) => (p.id === productId ? previous : p)));
        showToast(
          t.toasts.syncError(err instanceof Error ? err.message : 'Product update failed'),
          'error',
        );
        throw err;
      }
    }

    showToast(t.toasts.productUpdated(patch.title));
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

  const handleSellOfflineProduct = async (
    productId: string,
    payload: {
      size: AgeSizeKey;
      quantity: number;
      unitPriceUzs: number;
      paymentMethod: OfflinePaymentMethod;
      note?: string;
      archiveIfEmpty: boolean;
    },
  ) => {
    const target = products.find((p) => p.id === productId);
    if (!target) return;

    const totalSaleUzs = payload.unitPriceUzs * payload.quantity;
    if (apiBaseUrl !== null) {
      const res = await sellOfflineAdminProduct(apiBaseUrl, productId, payload, adminKey);
      setProducts((prev) => prev.map((p) => (p.id === productId ? res.product : p)));
      setOrders((prev) => [res.order, ...prev]);
      showToast(
        t.toasts.offlineSaleRecorded(
          target.title,
          payload.size,
          formatUZS(totalSaleUzs, lang),
        ),
      );
      return;
    }

    const currentQty = target.ageSizes[payload.size] ?? 0;
    const nextSizes: Record<AgeSizeKey, number> = {
      ...target.ageSizes,
      [payload.size]: Math.max(0, currentQty - payload.quantity),
    };
    const nextStatus: ProductStatus =
      payload.archiveIfEmpty && getTotalStock(nextSizes) === 0 ? 'archived' : target.status;

    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId ? { ...p, ageSizes: nextSizes, status: nextStatus } : p,
      ),
    );

    const now = new Date();
    const timestamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate(),
    ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes(),
    ).padStart(2, '0')}`;

    const offlineOrder: Order = {
      id: `OFF-${Math.floor(1000 + Math.random() * 8999)}`,
      customerName: t.admin.offlineCustomerDefault(payload.note),
      phone: '—',
      deliveryMethod: 'pickup',
      address: t.admin.offlineStoreBadge,
      paymentProvider: payload.paymentMethod,
      status: 'paid',
      totalUzs: totalSaleUzs,
      discountUzs: Math.max(0, (target.priceUzs - payload.unitPriceUzs) * payload.quantity),
      createdAt: timestamp,
      items: [
        {
          productId: target.id,
          title: target.title,
          size: payload.size,
          quantity: payload.quantity,
          priceUzs: payload.unitPriceUzs,
        },
      ],
    };

    setOrders((prev) => [offlineOrder, ...prev]);
    showToast(
      t.toasts.offlineSaleRecorded(
        target.title,
        payload.size,
        formatUZS(totalSaleUzs, lang),
      ),
    );
  };

  const handleUpdateOrderStatus = async (orderId: string, status: OrderStatus) => {
    const previous = orders.find((o) => o.id === orderId);
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status } : o)),
    );
    setMyOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status } : o)),
    );

    if (apiBaseUrl !== null) {
      try {
        const updated = await updateAdminOrderStatus(apiBaseUrl, orderId, status, adminKey);
        setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
        setMyOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
        if (
          status === 'cancelled' &&
          previous &&
          previous.status !== 'cancelled' &&
          previous.status !== 'refunded'
        ) {
          restoreStockForOrder(previous);
        }
      } catch (err) {
        if (previous) {
          setOrders((prev) => prev.map((o) => (o.id === orderId ? previous : o)));
          setMyOrders((prev) => prev.map((o) => (o.id === orderId ? previous : o)));
        }
        showToast(t.toasts.syncError(err instanceof Error ? err.message : 'Order update failed'), 'error');
        return;
      }
    } else if (
      status === 'cancelled' &&
      previous &&
      previous.status !== 'cancelled' &&
      previous.status !== 'refunded'
    ) {
      restoreStockForOrder(previous);
    }

    const localizedStatus =
      status === 'pending' || status === 'processing'
        ? t.admin.orderPending
        : status === 'paid'
        ? t.admin.orderPaid
        : status === 'shipped'
        ? t.admin.orderShipped
        : t.admin.orderCancelled;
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

  const demoNeedsAdminAuth = apiBaseUrl === null && !userProfile?.isAdmin && adminKey.trim() === '';

  if (tgAuthCode) {
    return (
      <div className="min-h-screen bg-zinc-50 text-zinc-900 flex flex-col items-center justify-center px-4 py-10">
        <div className="max-w-md w-full bg-white border border-zinc-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5 text-center">
          <div className="text-xs font-semibold uppercase tracking-widest text-rose-600">
            Marvarid Girls
          </div>
          {tgAuthCompleted ? (
            <>
              <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-extrabold text-zinc-950">
                  {t.auth.tgAuthSuccessTitle}
                </h1>
                <p className="text-sm text-zinc-600 leading-relaxed">{t.auth.tgAuthSuccessDesc}</p>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <h1 className="font-display text-2xl font-extrabold text-zinc-950">
                  {t.auth.tgAuthScreenTitle}
                </h1>
                <p className="text-sm text-zinc-600 leading-relaxed">{t.auth.tgAuthScreenDesc}</p>
              </div>

              {tgAuthError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {tgAuthError}
                </div>
              )}

              {firebaseUser?.email && firebaseUser.emailVerified ? (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={isCompletingTgAuth}
                    onClick={() => void handleCompleteExternalTgAuth(false)}
                    className="w-full py-3 px-5 min-h-[46px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {isCompletingTgAuth
                      ? t.auth.signingIn
                      : t.auth.tgAuthConfirmAs(firebaseUser.email)}
                  </button>
                  <button
                    type="button"
                    disabled={isCompletingTgAuth}
                    onClick={() => void handleCompleteExternalTgAuth(true)}
                    className="w-full py-2.5 px-4 rounded-xl border border-zinc-200 hover:border-zinc-900 text-xs font-semibold text-zinc-700 transition-colors cursor-pointer"
                  >
                    {t.auth.tgAuthSwitchAccount}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isCompletingTgAuth}
                  onClick={() => void handleCompleteExternalTgAuth(true)}
                  className="w-full py-3 px-5 min-h-[46px] rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {isCompletingTgAuth ? t.auth.signingIn : t.auth.continueWithGoogle}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-zinc-900">
      <Navbar
        lang={lang}
        activeRoute={activeRoute}
        activeCategory={selectedCategory}
        bagCount={bagCount}
        user={userProfile}
        onChangeLang={setLang}
        onNavigateStorefront={handleNavigateStorefront}
        onNavigateProfile={handleNavigateProfile}
        onNavigateAdmin={handleNavigateAdmin}
        onOpenBag={() => setIsBagOpen(true)}
        onOpenAssistant={() => handleOpenAssistant(null)}
      />

      <main className="flex-1 mg-no-anchor">
        <div key={`${activeRoute}-${activeRoute === 'pdp' ? selectedProductId : ''}`} className="mg-view-enter mg-no-anchor">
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
            onAskAi={(prod) => handleOpenAssistant(prod)}
          />
        )}

        {activeRoute === 'profile' && (
          <Suspense fallback={<div className="py-24 text-center text-xs text-zinc-400">...</div>}>
            <ProfileView
              lang={lang}
              user={userProfile}
              orders={myOrders}
              isLoadingOrders={isLoadingMyOrders}
              isSigningIn={isSigningIn}
              pendingTgAuthUrl={pendingTgAuth?.url ?? null}
              onSignInGoogle={handleSignInGoogle}
              onSignOut={handleSignOut}
              onUnlinkTelegramGoogle={handleUnlinkTelegramGoogle}
              onSaveContact={handleSaveContact}
              onCancelOrder={handleCancelMyOrder}
              onRefreshOrders={refreshMyOrders}
              onBrowseStore={() => handleNavigateStorefront('All')}
              onOpenAdmin={userProfile?.isAdmin ? handleNavigateAdmin : undefined}
            />
          </Suspense>
        )}

        {activeRoute === 'admin' && (
          <Suspense fallback={<div className="py-24 text-center text-xs text-zinc-400">...</div>}>
            <AdminDashboardView
              lang={lang}
              products={products}
              orders={orders}
              promos={promos}
              isLiveMode={isLiveMode}
              isSyncing={isAdminSyncing}
              needsAdminKey={apiBaseUrl !== null ? needsAdminKey : demoNeedsAdminAuth}
              adminKeyError={adminKeyError}
              onUnlockAdminKey={handleUnlockAdminKey}
              onSignInGoogle={handleSignInGoogle}
              onRefreshAdmin={() => {
                if (apiBaseUrl !== null) {
                  void syncAdminData(apiBaseUrl, adminKey, true);
                }
              }}
              onUpdateProductStatus={(id, status) => {
                void handleUpdateProductStatus(id, status);
              }}
              onUpdateProductDetails={handleUpdateProductDetails}
              onAdjustStock={(id, size, delta) => {
                void handleAdjustStock(id, size, delta);
              }}
              onAddTelegramDraft={handleAddTelegramDraft}
              onDeleteProduct={handleDeleteProduct}
              onCleanupProducts={handleCleanupProducts}
              onSellOffline={handleSellOfflineProduct}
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
          </Suspense>
        )}
        </div>
      </main>

      <Footer
        lang={lang}
        isAdmin={Boolean(userProfile?.isAdmin)}
        onSelectAge={(age) => {
          setSelectedAge(age);
          handleNavigateStorefront('All');
        }}
        onSelectCategory={(cat) => handleNavigateStorefront(cat)}
        onOpenSizeGuide={() => setIsSizeGuideOpen(true)}
        onOpenProfile={handleNavigateProfile}
        onOpenAssistant={() => handleOpenAssistant(null)}
        onOpenAdmin={handleNavigateAdmin}
      />

      <Suspense fallback={null}>
        {isBagOpen && (
          <CartDrawer
            lang={lang}
            isOpen={isBagOpen}
            cart={cart}
            products={products}
            promos={promos}
            user={userProfile}
            isSigningIn={isSigningIn}
            pendingTgAuthUrl={pendingTgAuth?.url ?? null}
            onSignInGoogle={handleSignInGoogle}
            onSaveContact={handleSaveContact}
            onOpenAssistant={() => {
              setIsBagOpen(false);
              handleOpenAssistant(null);
            }}
            onClose={() => setIsBagOpen(false)}
            onUpdateQty={handleUpdateQty}
            onRemoveItem={handleRemoveItem}
            onCheckOrderStatus={
              apiBaseUrl !== null
                ? async (orderId: string) => {
                    const updated = await fetchOrderStatusApi(apiBaseUrl, orderId);
                    const mergeStatusFields = (o: Order): Order =>
                      o.id === orderId
                        ? {
                            ...o,
                            status: updated.status,
                            verificationProgress: updated.verificationProgress,
                            telegramReceiptUrl: updated.telegramReceiptUrl,
                            qrCardNumber: updated.qrCardNumber,
                            rejectionReason: updated.rejectionReason,
                          }
                        : o;
                    setOrders((prev) => prev.map(mergeStatusFields));
                    setMyOrders((prev) => prev.map(mergeStatusFields));
                    return updated;
                  }
                : undefined
            }
            onPlaceOrder={handlePlaceOrder}
          />
        )}

        {isAssistantOpen && (
          <AssistantDrawer
            lang={lang}
            isOpen={isAssistantOpen}
            apiBaseUrl={apiBaseUrl}
            products={products}
            contextProduct={assistantProduct}
            onClearContextProduct={() => setAssistantProduct(null)}
            onClose={() => setIsAssistantOpen(false)}
          />
        )}

        {isSizeGuideOpen && (
          <SizeGuideModal
            lang={lang}
            isOpen={isSizeGuideOpen}
            onClose={() => setIsSizeGuideOpen(false)}
          />
        )}
      </Suspense>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 inset-x-4 sm:inset-x-auto sm:bottom-5 sm:right-5 z-[60] sm:max-w-sm mg-toast-enter pointer-events-none"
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

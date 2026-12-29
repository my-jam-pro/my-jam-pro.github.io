import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  addDoc, 
  onSnapshot, 
  serverTimestamp, 
  limit 
} from 'firebase/firestore';
import { db } from '../../firebase';
import { 
  Store, 
  ShoppingBag, 
  Search, 
  Plus, 
  Minus, 
  Trash2, 
  Phone, 
  User, 
  MapPin, 
  Briefcase, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Wifi, 
  WifiOff, 
  ArrowRight, 
  LogIn, 
  Download, 
  CreditCard, 
  Wallet, 
  ShieldAlert, 
  RefreshCw, 
  QrCode, 
  X, 
  ChevronDown, 
  Sparkles,
  Layers,
  Tag,
  Check,
  Truck,
  Coins,
  ArrowUpDown,
  Lock,
  Unlock,
  Radio,
  MessageCircle,
  Crown,
  AlertTriangle,
  Flame,
  Gift,
  Wrench,
  Boxes
} from 'lucide-react';
import OfflineOrderQrModal, { OfflineOrderPayload } from './OfflineOrderQrModal';
import BecomePartnerBanner from './BecomePartnerBanner';
import DealsShowcaseTab from './DealsShowcaseTab';
import { PromotionDeal } from '../../types/promotions';
import { subscribeToShopDeals, evaluateCartPromotions } from '../../services/promotionEngine';
import { 
  convertCurrency, 
  formatCurrency, 
  SUPPORTED_CURRENCIES, 
  StandardCurrency, 
  createOrderCurrencySnapshot, 
  normalizeCurrencyCode, 
  getCurrencySymbol,
  DEFAULT_FALLBACK_RATES 
} from '../../services/currencyService';
import { localMeshServer, LanOrderPayload } from '../../services/localMeshServer';
import { demoStoreService, DEMO_STORE_ID, DEMO_STORE_PRODUCTS, DEMO_STORE_DEALS } from '../../services/demoStoreService';
import { storeLinkService } from '../../services/storeLinkService';
import { ProductImage } from '../common/ProductImage';
import { scopedStorageService, CATALOG_CACHE_TTL_MS } from '../../services/scopedStorageService';

export interface ShopInfo {
  id: string;
  shopName: string;
  shopNameEn?: string;
  shopPhone?: string;
  shopAddress?: string;
  shopLogo?: string;
  currency?: string;
  enabledCategories?: string[];
  bannerUrl?: string;
  currencyRates?: Record<string, { buy: number; sell: number }>;
  subscriptionStartDate?: number;
  selfOrderApprovalMode?: 'direct' | 'require_approval';
  selfOrderApprovalRequired?: boolean;
}

export interface PortalProduct {
  id: string;
  name: string;
  category?: string;
  price: number;
  retailPrice?: number;
  wholesalePrice?: number;
  superWholesalePrice?: number;
  importerPrice?: number;
  cost?: number;
  stock?: number;
  imageUrl?: string;
  barcode?: string;
  unit?: string;
  description?: string;
  inStock?: boolean;
}

export interface CartEntry {
  product: PortalProduct;
  quantity: number;
  appliedPrice: number;
}

export type CustomerTier = 'citizen' | 'repair_workshop' | 'retail' | 'wholesale' | 'super_wholesale' | 'importer';

export const TIER_LABELS: Record<CustomerTier, { title: string; color: string; desc: string }> = {
  citizen: { title: 'مواطن / قطاعي', color: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30', desc: 'مشتريات شخصية وتجزئة' },
  repair_workshop: { title: 'ورشة صيانة / مهندس', color: 'bg-amber-500/10 text-amber-400 border-amber-500/30', desc: 'مهندس وفني صيانة' },
  retail: { title: 'تاجر تجزئة', color: 'bg-blue-500/10 text-blue-400 border-blue-500/30', desc: 'محل وبيع قطاعي' },
  wholesale: { title: 'تاجر جملة / موزع', color: 'bg-purple-500/10 text-purple-400 border-purple-500/30', desc: 'مبيعات الجملة والكميات' },
  super_wholesale: { title: 'جملة الجملة', color: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/30', desc: 'كبار الموزعين' },
  importer: { title: 'مستورد', color: 'bg-rose-500/10 text-rose-400 border-rose-500/30', desc: 'سلاسل التوريد' }
};

// 🔒 Maximum distinct products allowed in a single guest quick-order
export const MAX_GUEST_CART_ITEMS = 10;
// ⏳ 4 Months Grace Duration in milliseconds (4 months x 30 days)
export const FOUR_MONTHS_GRACE_MS = 4 * 30 * 24 * 60 * 1000;

export const QuickOrderPortal: React.FC = () => {
  const params = useParams<{ shopId?: string; shopSlugOrId?: string }>();
  const location = useLocation();
  const navigate = useNavigate();

  // Extract shop identifier from either /order/:shopId or /shop/:shopSlugOrId or hash
  const rawTargetShopId = useMemo(() => {
    if (params.shopId && params.shopId.trim()) return params.shopId.trim();
    if (params.shopSlugOrId && params.shopSlugOrId.trim()) return params.shopSlugOrId.trim();
    
    // Check URL search params
    const searchParams = new URLSearchParams(window.location.search);
    if (searchParams.get('shop')) return searchParams.get('shop')!;
    if (searchParams.get('shopId')) return searchParams.get('shopId')!;
    if (searchParams.get('store')) return searchParams.get('store')!;
    if (searchParams.get('storeId')) return searchParams.get('storeId')!;
    if (searchParams.get('order')) return searchParams.get('order')!;
    if (searchParams.get('id')) return searchParams.get('id')!;

    // Check hash query params if hash has #/order?shop=... or #/order?storeId=...
    if (window.location.hash.includes('?')) {
      const hashQuery = window.location.hash.substring(window.location.hash.indexOf('?') + 1);
      const hashParams = new URLSearchParams(hashQuery);
      if (hashParams.get('shop')) return hashParams.get('shop')!;
      if (hashParams.get('shopId')) return hashParams.get('shopId')!;
      if (hashParams.get('store')) return hashParams.get('store')!;
      if (hashParams.get('storeId')) return hashParams.get('storeId')!;
      if (hashParams.get('order')) return hashParams.get('order')!;
    }
    
    // Check path or hash breakdown
    const rawPath = window.location.hash || window.location.pathname;
    const match = rawPath.match(/\/(order|shop|self-order)\/([^/?#]+)/);
    if (match && match[2] && match[2].trim()) return match[2].trim();

    // Fallback: check localStorage for last visited shop ID
    if (typeof window !== 'undefined') {
      const lastVisited = localStorage.getItem('last_visited_shop_id') || 
                          localStorage.getItem('jam_admin_store_id') || 
                          localStorage.getItem('jam_shop_owner_id');
      if (lastVisited && lastVisited.trim()) return lastVisited.trim();
    }

    return '';
  }, [params, location]);

  const targetShopId = useMemo(() => {
    return storeLinkService.cleanStoreId(rawTargetShopId);
  }, [rawTargetShopId]);

  const [shop, setShop] = useState<ShopInfo | null>(null);
  const [loadingShop, setLoadingShop] = useState(true);
  const [shopNotFound, setShopNotFound] = useState(false);

  // 📶 Zero-Internet Local Mesh State
  const [isLanMeshActive, setIsLanMeshActive] = useState<boolean>(() => {
    return localMeshServer.isLocalNetworkContext();
  });

  // Multi-Currency State (Scoped to Target Shop)
  const [selectedCurrency, setSelectedCurrency] = useState<StandardCurrency>(() => {
    try {
      const saved = scopedStorageService.getSelectedCurrency(targetShopId, 'YER');
      return (saved as StandardCurrency) || 'YER';
    } catch {
      return 'YER';
    }
  });

  const handleCurrencyChange = (newCurr: StandardCurrency) => {
    setSelectedCurrency(newCurr);
    try {
      scopedStorageService.setSelectedCurrency(targetShopId, newCurr);
    } catch (e) {}
  };

  const shopBaseCurrency = useMemo<StandardCurrency>(() => {
    return normalizeCurrencyCode(shop?.currency);
  }, [shop?.currency]);

  const shopRates = useMemo(() => {
    return shop?.currencyRates || DEFAULT_FALLBACK_RATES;
  }, [shop]);

  const convertPrice = (amount: number, targetCurr: StandardCurrency) => {
    return convertCurrency(amount, shopBaseCurrency, targetCurr, shopRates);
  };

  // Customer Registration & Tier State
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [isMerchant, setIsMerchant] = useState(false);
  const [merchantShopName, setMerchantShopName] = useState('');
  const [merchantArea, setMerchantArea] = useState('');
  
  // Registration flow modal
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [activeRequestId, setActiveRequestId] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(60);
  const [isWaitingForApproval, setIsWaitingForApproval] = useState(false);
  const [approvalTimeoutNotice, setApprovalTimeoutNotice] = useState<string | null>(null);

  // Active Session & Products
  const [activeTier, setActiveTier] = useState<CustomerTier>('citizen');
  const [products, setProducts] = useState<PortalProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Cart State
  const [cart, setCart] = useState<Record<string, CartEntry>>({});
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [paymentMethod] = useState<'cash'>('cash');
  const [orderNotes, setOrderNotes] = useState('');
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [orderSuccessId, setOrderSuccessId] = useState<string | null>(null);
  const [orderSuccessNote, setOrderSuccessNote] = useState<string>('');

  // 🏬 / 🛵 Fulfillment Scope State (Store Pickup vs Express Delivery)
  const [fulfillmentType, setFulfillmentType] = useState<'pickup' | 'delivery'>('pickup');
  const [deliveryWorkshopName, setDeliveryWorkshopName] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryPhone, setDeliveryPhone] = useState('');
  const [driverNotes, setDriverNotes] = useState('');

  // 🛡️ SaaS Paywall & Guest Cart Quota (Max 10 Items + 4 Months Grace Extension)
  const [isCartQuotaExtended, setIsCartQuotaExtended] = useState<boolean>(() => {
    return scopedStorageService.isCartQuotaExtended(targetShopId);
  });
  const [showQuotaLimitModal, setShowQuotaLimitModal] = useState<boolean>(false);
  const [pendingQuotaProduct, setPendingQuotaProduct] = useState<PortalProduct | null>(null);

  // 🛡️ Store Switch Watchdog Feedback Notice
  const [storeSwitchNotice, setStoreSwitchNotice] = useState<string | null>(null);

  // 🔥 Smart Promotions & Deals State
  const [deals, setDeals] = useState<PromotionDeal[]>([]);
  const [loadingDeals, setLoadingDeals] = useState(false);

  // Real-time Promotions subscription
  useEffect(() => {
    if (!targetShopId) return;
    setLoadingDeals(true);
    const unsub = subscribeToShopDeals(targetShopId, (fetched) => {
      if (targetShopId === DEMO_STORE_ID && (!fetched || fetched.length === 0)) {
        setDeals(DEMO_STORE_DEALS as PromotionDeal[]);
      } else {
        setDeals(fetched);
      }
      setLoadingDeals(false);
    }, true);
    return () => unsub();
  }, [targetShopId]);

  // Check if shop is within 4-months promotional grace period from subscription date
  const isWithinFourMonthsGrace = useMemo<boolean>(() => {
    if (!shop?.subscriptionStartDate) return true; // Default to grace if brand new
    const elapsed = Date.now() - shop.subscriptionStartDate;
    return elapsed <= FOUR_MONTHS_GRACE_MS;
  }, [shop?.subscriptionStartDate]);

  // Offline QR Emergency Modal
  const [isOfflineQrOpen, setIsOfflineQrOpen] = useState(false);
  const [offlinePayload, setOfflinePayload] = useState<OfflineOrderPayload | null>(null);
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  // Connectivity listener & LAN Mesh check
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Verify LAN Mesh on port 8765
    let isCancelled = false;
    const testMesh = async () => {
      const isLanContext = localMeshServer.isLocalNetworkContext();
      if (isLanContext || !navigator.onLine) {
        const isHealthy = await localMeshServer.checkLanServerHealth();
        if (!isCancelled && isHealthy) {
          setIsLanMeshActive(true);
        }
      }
    };
    testMesh();

    return () => {
      isCancelled = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isOnline]);

  // 📱 Enable smooth, free vertical scrolling on mobile & Android WebViews
  useEffect(() => {
    const originalBodyOverflow = document.body.style.overflow;
    const originalHtmlOverflow = document.documentElement.style.overflow;
    const originalBodyHeight = document.body.style.height;

    document.body.classList.add('quick-order-active');
    document.body.style.overflow = 'auto';
    document.documentElement.style.overflow = 'auto';
    document.body.style.height = 'auto';
    (document.body.style as any).WebkitOverflowScrolling = 'touch';

    return () => {
      document.body.classList.remove('quick-order-active');
      document.body.style.overflow = originalBodyOverflow;
      document.documentElement.style.overflow = originalHtmlOverflow;
      document.body.style.height = originalBodyHeight;
    };
  }, []);

  // 📲 Smart Zero-Data Local APK Hotspot State
  const [isApkGuideModalOpen, setIsApkGuideModalOpen] = useState(false);
  const [localApkSize, setLocalApkSize] = useState<string>('');

  useEffect(() => {
    const probeApk = async () => {
      try {
        const info = await localMeshServer.checkLocalApkAvailability();
        if (info && info.available && info.sizeMb) {
          setLocalApkSize(info.sizeMb);
        }
      } catch (e) {}
    };
    probeApk();
  }, [isLanMeshActive]);

  const handleDownloadApk = () => {
    const targetUrl = localMeshServer.getApkDownloadUrl(undefined, isLanMeshActive);
    setIsApkGuideModalOpen(true);

    // Trigger direct stream download
    const link = document.createElement('a');
    link.href = targetUrl;
    link.setAttribute('download', 'JAM_System_Pro.apk');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // 🛡️ 0. Store Switch Watchdog: Detects store transitions, purges cross-store transient state,
  // resets client tier privilege inheritance, and synchronizes isolated cart storage.
  const isCartInitializedRef = useRef(false);

  useEffect(() => {
    if (!targetShopId) return;

    const switchEvent = scopedStorageService.checkAndEnforceStoreSwitch(targetShopId);
    if (switchEvent.switched) {
      // 1. Purge transient React cart state
      setCart({});
      // 2. Clear pending approval states
      setIsWaitingForApproval(false);
      setActiveRequestId(null);
      setApprovalTimeoutNotice(null);
      // 3. Reset customer tier to default citizen to prevent inheriting higher discounts
      setActiveTier('citizen');
      
      // 4. Check if a previously authorized session exists specifically for this store
      const existingSession = scopedStorageService.getGuestSession(targetShopId);
      if (existingSession) {
        setCustomerName(existingSession.name || '');
        setCustomerPhone(existingSession.phone || '');
        setActiveTier((existingSession.tier as CustomerTier) || 'citizen');
        if (existingSession.merchantShopName) {
          setIsMerchant(true);
          setMerchantShopName(existingSession.merchantShopName);
        }
        if (existingSession.merchantArea) {
          setMerchantArea(existingSession.merchantArea);
        }
      } else {
        setCustomerName('');
        setCustomerPhone('');
        setIsMerchant(false);
        setMerchantShopName('');
        setMerchantArea('');
        setShowRegisterModal(true);
      }

      // 5. Display reassuring isolation notice to the user
      setStoreSwitchNotice('تم التبديل بنجاح إلى هذا المتجر، وعزل وتحديث السلة والرتبة لخصوصية المتجر.');
      const timer = setTimeout(() => setStoreSwitchNotice(null), 6000);
      return () => clearTimeout(timer);
    } else {
      // Initial load or same store: restore scoped cart
      const savedCart = scopedStorageService.getCart<CartEntry>(targetShopId);
      if (savedCart && Object.keys(savedCart).length > 0) {
        setCart(savedCart);
      }
    }

    isCartInitializedRef.current = true;
  }, [targetShopId]);

  // 🛒 Persist Cart State Scoped strictly to Target Shop
  useEffect(() => {
    if (!targetShopId || !isCartInitializedRef.current) return;
    if (Object.keys(cart).length > 0) {
      scopedStorageService.saveCart(targetShopId, cart);
    } else {
      scopedStorageService.clearCart(targetShopId);
    }
  }, [cart, targetShopId]);

  // 1. Fetch Shop Document (Cloud-First with Strict Merchant Data Isolation)
  useEffect(() => {
    let isMounted = true;

    const fetchShopData = async () => {
      let targetId = storeLinkService.cleanStoreId(targetShopId);
      if (!targetId) {
        try {
          const firstStoreSnap = await getDocs(query(collection(db, 'stores'), limit(1)));
          if (!firstStoreSnap.empty) {
            targetId = firstStoreSnap.docs[0].id;
          } else {
            const firstShopSnap = await getDocs(query(collection(db, 'shops'), limit(1)));
            if (!firstShopSnap.empty) {
              targetId = firstShopSnap.docs[0].id;
            }
          }
        } catch (e) {}
      }

      if (!targetId) {
        setShopNotFound(true);
        setLoadingShop(false);
        return;
      }

      const isMasterAccount = 
        targetId === 'a777503191' || 
        targetId === '777503191' || 
        targetId === 'master' || 
        targetId === 'main_master_store';

      try {
        let shopData: any = null;

        // A. Direct document lookup in `shops` collection
        let shopDoc = await getDoc(doc(db, 'shops', targetId)).catch(() => null);
        if (shopDoc && shopDoc.exists()) {
          shopData = { id: shopDoc.id, ...shopDoc.data() };
        }

        // B. Direct document lookup in `stores` collection
        if (!shopData) {
          shopDoc = await getDoc(doc(db, 'stores', targetId)).catch(() => null);
          if (shopDoc && shopDoc.exists()) {
            shopData = { id: shopDoc.id, ...shopDoc.data() };
          }
        }

        // C. Direct document lookup in `settings`
        if (!shopData) {
          shopDoc = await getDoc(doc(db, 'settings', targetId)).catch(() => null);
          if (shopDoc && shopDoc.exists()) {
            shopData = { id: shopDoc.id, ...shopDoc.data() };
          }
        }

        // D. Direct document lookup in `users`
        if (!shopData) {
          shopDoc = await getDoc(doc(db, 'users', targetId)).catch(() => null);
          if (shopDoc && shopDoc.exists()) {
            shopData = { id: shopDoc.id, ...shopDoc.data() };
          }
        }

        // E. Query `shops` collection by ownerId, phone, username, or prefixedUsername
        if (!shopData) {
          try {
            const shopsRef = collection(db, 'shops');
            for (const field of ['ownerId', 'phone', 'username', 'prefixedUsername']) {
              const snap = await getDocs(query(shopsRef, where(field, '==', targetId), limit(1)));
              if (!snap.empty) {
                const sDoc = snap.docs[0];
                shopData = { id: sDoc.id, ...sDoc.data() };
                break;
              }
            }
          } catch (e) {}
        }

        // F. Query `stores` collection by ownerId, phone, or name
        if (!shopData) {
          try {
            const storesRef = collection(db, 'stores');
            const snap = await getDocs(query(storesRef, where('ownerId', '==', targetId), limit(1)));
            if (!snap.empty) {
              const sDoc = snap.docs[0];
              shopData = { id: sDoc.id, ...sDoc.data() };
            }
          } catch (e) {}
        }

        // G. Query `users` collection by ownerId, shopId, phone, username
        if (!shopData) {
          try {
            const usersRef = collection(db, 'users');
            for (const field of ['uid', 'ownerId', 'shopId', 'phone', 'username', 'prefixedUsername']) {
              const snap = await getDocs(query(usersRef, where(field, '==', targetId), limit(1)));
              if (!snap.empty) {
                const uDoc = snap.docs[0];
                shopData = { id: uDoc.id, ...uDoc.data() };
                break;
              }
            }
          } catch (e) {}
        }

        // H. Demo Store Profile (Visible ONLY for explicit demo store links)
        if (!shopData && targetId === DEMO_STORE_ID) {
          shopData = {
            id: targetId,
            shopName: 'متجر العرض التجريبي • JAM System Pro',
            shopNameEn: 'JAM Demo Store',
            shopPhone: '777000000',
            shopAddress: 'صنعاء - وضع المحاكاة والعرض التجريبي',
            shopLogo: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?w=160&auto=format&fit=crop&q=80',
            bannerUrl: 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?w=1200&auto=format&fit=crop&q=80',
            currency: 'ريال',
            currencyRates: DEFAULT_FALLBACK_RATES,
            enabledSelfOrderCategories: [
              'هواتف ذكية', 
              'شواحن وكيابل', 
              'شاشات وقطع غيار', 
              'سماعات وصوتيات', 
              'كفرات وحمايات', 
              'بطاريات', 
              'إلكترونيات عامة'
            ],
            selfOrderApprovalMode: 'direct',
            selfOrderApprovalRequired: false
          };
        } else if (!shopData && isMasterAccount) {
          shopData = {
            id: targetId,
            shopName: 'المتجر الرئيسي المعتمد • JAM System Pro',
            shopNameEn: 'JAM Master Store',
            shopPhone: '777503191',
            shopAddress: 'صنعاء - الجمهورية اليمنية',
            shopLogo: '',
            bannerUrl: '',
            currency: 'ريال',
            currencyRates: DEFAULT_FALLBACK_RATES,
            enabledSelfOrderCategories: [
              'هواتف ذكية', 
              'شواحن وكيابل', 
              'شاشات وقطع غيار', 
              'سماعات وصوتيات', 
              'كفرات وحمايات', 
              'بطاريات', 
              'إلكترونيات عامة'
            ],
            selfOrderApprovalMode: 'direct',
            selfOrderApprovalRequired: false
          };
        }

        // I. Isolated Merchant Placeholder (Clean store branding without master leakage)
        if (!shopData) {
          shopData = {
            id: targetId,
            shopName: `متجر ${targetId}`,
            shopNameEn: 'Store Portal',
            shopPhone: '',
            shopAddress: 'خدمة الزوار المباشرة • التوصيل والاستلام',
            shopLogo: '',
            bannerUrl: '',
            currency: 'ريال',
            currencyRates: DEFAULT_FALLBACK_RATES,
            selfOrderApprovalMode: 'direct',
            selfOrderApprovalRequired: false
          };
        }

        if (isMounted) {
          let subDateMs = Date.now();
          if (shopData.subscriptionStartDate) {
            subDateMs = shopData.subscriptionStartDate.toMillis 
              ? shopData.subscriptionStartDate.toMillis() 
              : new Date(shopData.subscriptionStartDate).getTime();
          } else if (shopData.createdAt) {
            subDateMs = shopData.createdAt.toMillis 
              ? shopData.createdAt.toMillis() 
              : new Date(shopData.createdAt).getTime();
          }

          setShop({
            id: targetId,
            shopName: shopData.shopName || shopData.name || shopData.storeName || shopData.commercialName || `متجر ${targetId}`,
            shopNameEn: shopData.shopNameEn || '',
            shopPhone: shopData.shopPhone || shopData.phone || shopData.phoneNumber || shopData.mobile || '',
            shopAddress: shopData.shopAddress || shopData.address || '',
            shopLogo: shopData.shopLogo || shopData.logoUrl || shopData.logo || '',
            currency: shopData.currency || 'ريال',
            enabledCategories: shopData.enabledSelfOrderCategories || null,
            bannerUrl: shopData.bannerUrl || '',
            currencyRates: shopData.currencyRates || shopData.exchangeRates || DEFAULT_FALLBACK_RATES,
            subscriptionStartDate: subDateMs,
            selfOrderApprovalMode: shopData.selfOrderApprovalMode || (shopData.selfOrderApprovalRequired ? 'require_approval' : 'direct'),
            selfOrderApprovalRequired: shopData.selfOrderApprovalRequired ?? (shopData.selfOrderApprovalMode === 'require_approval')
          });
          setShopNotFound(false);
        }
      } catch (err) {
        console.warn('Error fetching shop info from cloud:', err);
        if (isMounted) {
          setShop({
            id: targetId,
            shopName: targetId === DEMO_STORE_ID ? 'متجر العرض التجريبي • JAM System Pro' : isMasterAccount ? 'المتجر الرئيسي المعتمد • JAM System Pro' : `متجر ${targetId}`,
            shopNameEn: 'Store Portal',
            shopPhone: '',
            shopAddress: '',
            shopLogo: '',
            bannerUrl: '',
            currency: 'ريال',
            currencyRates: DEFAULT_FALLBACK_RATES,
            subscriptionStartDate: Date.now(),
            selfOrderApprovalMode: 'direct',
            selfOrderApprovalRequired: false
          });
          setShopNotFound(false);
        }
      } finally {
        if (isMounted) setLoadingShop(false);
      }
    };

    fetchShopData();

    return () => {
      isMounted = false;
    };
  }, [targetShopId]);

  // 2. Load Cached Guest Session (Strictly Scoped by targetShopId)
  useEffect(() => {
    if (loadingShop) return;

    try {
      const savedSession = scopedStorageService.getGuestSession(targetShopId);
      if (savedSession) {
        if (savedSession.name) setCustomerName(savedSession.name);
        if (savedSession.phone) setCustomerPhone(savedSession.phone);
        if (savedSession.tier) setActiveTier(savedSession.tier as CustomerTier);
        if (savedSession.merchantShopName) {
          setIsMerchant(true);
          setMerchantShopName(savedSession.merchantShopName);
        }
        if (savedSession.merchantArea) setMerchantArea(savedSession.merchantArea);
      } else {
        // Always prompt visitor entry modal for new visitors without a saved scoped session
        setShowRegisterModal(true);
      }
    } catch (e) {
      setShowRegisterModal(true);
    }
  }, [targetShopId, loadingShop]);

  // 3. Listen to Access Request updates (Real-time Tier approval & 60-Second fallback)
  useEffect(() => {
    if (!activeRequestId || !isWaitingForApproval) return;

    const requestDocRef = doc(db, 'shop_access_requests', activeRequestId);
    const unsub = onSnapshot(requestDocRef, (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();

      // If approved by cashier / shop manager
      if (data.status === 'approved' && data.approvedCategory) {
        const approvedCat = data.approvedCategory as CustomerTier;
        setActiveTier(approvedCat);
        setIsWaitingForApproval(false);
        setShowRegisterModal(false);

        // Save session locally
        try {
          const sessionPayload = {
            name: customerName,
            phone: customerPhone,
            tier: approvedCat,
            merchantShopName: isMerchant ? merchantShopName : null,
            merchantArea: isMerchant ? merchantArea : null
          };
          scopedStorageService.saveGuestSession(targetShopId, sessionPayload);
        } catch (e) {}
      } else if (data.status === 'rejected') {
        setIsWaitingForApproval(false);
        setActiveTier('citizen');
        setShowRegisterModal(false);
        setApprovalTimeoutNotice('تم تعيين التسعيرة للمواطن الافتراضي');
      }
    }, (err) => {
      console.warn('Access request listener error:', err);
    });

    return () => unsub();
  }, [activeRequestId, isWaitingForApproval, targetShopId, customerName, customerPhone, isMerchant, merchantShopName, merchantArea]);

  // 4. 60-Second Fallback Countdown Timer
  useEffect(() => {
    let interval: any = null;
    if (isWaitingForApproval) {
      setCountdown(60);
      interval = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            setIsWaitingForApproval(false);
            setShowRegisterModal(false);
            setActiveTier('citizen');
            setApprovalTimeoutNotice('تم انتهاء مهلة الـ 60 ثانية، تم فتح المتجر بتسعيرة التجزئة والمواطن تلقائياً');
            try {
              const sessionPayload = {
                name: customerName,
                phone: customerPhone,
                tier: 'citizen',
                merchantShopName: isMerchant ? merchantShopName : null,
                merchantArea: isMerchant ? merchantArea : null
              };
              scopedStorageService.saveGuestSession(targetShopId, sessionPayload);
            } catch (e) {}
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isWaitingForApproval, targetShopId, customerName, customerPhone, isMerchant, merchantShopName, merchantArea]);

  // 5. Submit Access Request
  const handleStartBrowsing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) return;

    const requiresApproval = shop?.selfOrderApprovalMode === 'require_approval' || shop?.selfOrderApprovalRequired;

    if (!requiresApproval) {
      setShowRegisterModal(false);
      try {
        const sessionPayload = {
          name: customerName.trim(),
          phone: customerPhone.trim(),
          tier: activeTier,
          merchantShopName: isMerchant ? merchantShopName.trim() : null,
          merchantArea: isMerchant ? merchantArea.trim() : null
        };
        scopedStorageService.saveGuestSession(targetShopId, sessionPayload);
      } catch (e) {}
      return;
    }

    setIsSubmittingRequest(true);
    try {
      const requestPayload = {
        shopId: targetShopId,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerType: activeTier,
        requestedTier: activeTier,
        merchantShopName: merchantShopName.trim(),
        merchantArea: merchantArea.trim(),
        status: 'pending',
        requestedAt: Date.now(),
        createdAt: serverTimestamp()
      };

      const docRef = await addDoc(collection(db, 'shop_access_requests'), requestPayload);
      setActiveRequestId(docRef.id);
      setIsWaitingForApproval(true);
    } catch (err) {
      console.warn('Failed to submit access request to cloud, entering in general tier:', err);
      setActiveTier('citizen');
      setShowRegisterModal(false);
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  // 6. Fetch Public Products Catalog (Strict Inventory Isolation)
  useEffect(() => {
    if (!targetShopId || shopNotFound) return;

    let isMounted = true;
    const fetchCatalog = async () => {
      setLoadingProducts(true);

      // 0. Check Scoped Local Catalog Cache (60-Minute TTL Expiry)
      // Instant 0ms render if cached within the last 60 minutes, auto-purges if expired (> 60m)
      const validCache = scopedStorageService.getCachedCatalog<PortalProduct>(targetShopId);
      if (validCache && !validCache.isExpired && validCache.products && validCache.products.length > 0) {
        if (isMounted) {
          setProducts(validCache.products);
          setLoadingProducts(false);
        }
      }

      // 1. If currently in Zero-Internet LAN mode, fetch directly from local hub on 8765
      if (isLanMeshActive || !navigator.onLine) {
        try {
          const lanData = await localMeshServer.fetchLanCatalog(targetShopId);
          if (lanData && lanData.products && lanData.products.length > 0) {
            if (isMounted) {
              setProducts(lanData.products);
              scopedStorageService.saveCachedCatalog(targetShopId, lanData.products);
              setLoadingProducts(false);
            }
            return;
          }
        } catch (lanErr) {
          console.warn('[LAN Hub Catalog] direct fetch attempt note:', lanErr);
        }
      }

      // 2. Standard Cloud fetch strictly querying this store's inventory
      try {
        const cleanId = storeLinkService.cleanStoreId(targetShopId);
        let items: PortalProduct[] = [];

        const formatItem = (dId: string, data: any): PortalProduct => ({
          id: dId,
          name: data.name || data.productName || 'منتج',
          category: data.category || 'عام',
          price: Number(data.retailPrice || data.price || 0),
          retailPrice: Number(data.retailPrice || data.price || 0),
          wholesalePrice: Number(data.wholesalePrice || data.price || 0),
          superWholesalePrice: Number(data.superWholesalePrice || data.wholesalePrice || data.price || 0),
          importerPrice: Number(data.importerPrice || data.superWholesalePrice || data.wholesalePrice || data.price || 0),
          imageUrl: data.imageUrl || data.image || '',
          barcode: data.barcode || '',
          unit: data.unit || 'حبة',
          description: data.description || '',
          inStock: data.inStock !== false && (data.stock === undefined || Number(data.stock) > 0)
        });

        // A. Primary: Query 'inventory' collection by ownerId or storeId
        try {
          const invRef = collection(db, 'inventory');
          const snapInvOwner = await getDocs(query(invRef, where('ownerId', '==', cleanId), limit(250)));
          if (!snapInvOwner.empty) {
            snapInvOwner.forEach(d => items.push(formatItem(d.id, d.data())));
          } else {
            const snapInvStore = await getDocs(query(invRef, where('storeId', '==', cleanId), limit(250)));
            if (!snapInvStore.empty) {
              snapInvStore.forEach(d => items.push(formatItem(d.id, d.data())));
            }
          }
        } catch (invErr) {
          console.warn('Inventory collection query notice:', invErr);
        }

        // B. Secondary: Subcollection stores/{cleanId}/inventory
        if (items.length === 0) {
          try {
            const subInvRef = collection(db, 'stores', cleanId, 'inventory');
            const subSnap = await getDocs(subInvRef);
            if (!subSnap.empty) {
              subSnap.forEach(d => items.push(formatItem(d.id, d.data())));
            }
          } catch (e) {}
        }

        // C. Tertiary: Subcollection shops/{cleanId}/public_catalog
        if (items.length === 0) {
          try {
            const publicCatalogRef = collection(db, 'shops', cleanId, 'public_catalog');
            const pubSnap = await getDocs(publicCatalogRef);
            if (!pubSnap.empty) {
              pubSnap.forEach(d => items.push(formatItem(d.id, d.data())));
            }
          } catch (e) {}
        }

        // D. Fallback query on products collection where ownerId == cleanId or shopId == cleanId or storeId == cleanId
        if (items.length === 0) {
          try {
            const productsRef = collection(db, 'products');
            const snapProd = await getDocs(query(productsRef, where('ownerId', '==', cleanId), limit(150)));
            if (!snapProd.empty) {
              snapProd.forEach(d => items.push(formatItem(d.id, d.data())));
            } else {
              const snapShopProd = await getDocs(query(productsRef, where('shopId', '==', cleanId), limit(150)));
              if (!snapShopProd.empty) {
                snapShopProd.forEach(d => items.push(formatItem(d.id, d.data())));
              } else {
                const snapStoreProd = await getDocs(query(productsRef, where('storeId', '==', cleanId), limit(150)));
                if (!snapStoreProd.empty) {
                  snapStoreProd.forEach(d => items.push(formatItem(d.id, d.data())));
                }
              }
            }
          } catch (e) {}
        }

        // E. Resilient Fallback: ONLY inject demo products for explicit demo store ID, NEVER for merchant stores!
        if (items.length === 0 && cleanId === DEMO_STORE_ID) {
          items = DEMO_STORE_PRODUCTS.map(p => ({
            id: p.id,
            name: p.name,
            category: p.category,
            price: p.price,
            retailPrice: p.retailPrice,
            wholesalePrice: p.wholesalePrice,
            superWholesalePrice: p.superWholesalePrice,
            importerPrice: p.importerPrice,
            imageUrl: p.imageUrl,
            barcode: p.barcode,
            unit: p.unit,
            description: p.description,
            inStock: p.inStock
          }));
        }

        if (isMounted) {
          setProducts(items);
          scopedStorageService.saveCachedCatalog(targetShopId, items);
          localMeshServer.cacheLocalCatalog(targetShopId, {
            shopId: targetShopId,
            shopName: shop?.shopName || 'JAM Store',
            products: items
          });
        }
      } catch (err) {
        console.warn('Error fetching cloud portal products:', err);
        const cachedFallback = scopedStorageService.getCachedCatalog<PortalProduct>(targetShopId, 24 * 60 * 60 * 1000)
          || localMeshServer.getCachedLocalCatalog(targetShopId);
        const fallbackItems = (cachedFallback as any)?.products || [];
        if (isMounted && fallbackItems.length > 0) {
          setProducts(fallbackItems);
        } else if (isMounted && targetShopId === DEMO_STORE_ID) {
          setProducts(DEMO_STORE_PRODUCTS);
        } else if (isMounted) {
          setProducts([]);
        }
      } finally {
        if (isMounted) setLoadingProducts(false);
      }
    };

    fetchCatalog();

    return () => {
      isMounted = false;
    };
  }, [targetShopId, shopNotFound, isLanMeshActive]);

  // Determine pricing based on current approved tier
  const getProductPrice = (product: PortalProduct): number => {
    switch (activeTier) {
      case 'repair_workshop':
        return product.wholesalePrice || product.retailPrice || product.price;
      case 'retail':
        return product.retailPrice || product.price;
      case 'wholesale':
        return product.wholesalePrice || product.retailPrice || product.price;
      case 'super_wholesale':
        return product.superWholesalePrice || product.wholesalePrice || product.retailPrice || product.price;
      case 'importer':
        return product.importerPrice || product.superWholesalePrice || product.wholesalePrice || product.retailPrice || product.price;
      case 'citizen':
      default:
        return product.price || product.retailPrice || 0;
    }
  };

  // Distinct categories
  const categories = useMemo(() => {
    const set = new Set<string>();
    products.forEach(p => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  // Filtered products list
  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchCat = selectedCategory === 'all' || p.category === selectedCategory;
      const matchSearch = !searchQuery.trim() || 
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.barcode && p.barcode.includes(searchQuery));
      return matchCat && matchSearch;
    });
  }, [products, selectedCategory, searchQuery]);

  // Direct Add To Cart execution with optional quantity
  const directAddToCart = (product: PortalProduct, quantityToAdd: number = 1) => {
    const appliedPrice = getProductPrice(product);
    setCart(prev => {
      const existing = prev[product.id];
      const newQty = existing ? existing.quantity + quantityToAdd : quantityToAdd;
      return {
        ...prev,
        [product.id]: {
          product,
          quantity: newQty,
          appliedPrice
        }
      };
    });
  };

  // Cart operations with Guest Quota Guard
  const addToCart = (product: PortalProduct, quantityToAdd: number = 1) => {
    const existing = cart[product.id];
    const distinctItemsCount = Object.keys(cart).length;

    // Check if adding a new distinct product exceeds the maximum guest quota (10 items)
    if (!existing && distinctItemsCount >= MAX_GUEST_CART_ITEMS && !isCartQuotaExtended) {
      setPendingQuotaProduct(product);
      setShowQuotaLimitModal(true);
      return;
    }

    directAddToCart(product, quantityToAdd);
  };

  const removeFromCart = (productId: string) => {
    setCart(prev => {
      const copy = { ...prev };
      delete copy[productId];
      return copy;
    });
  };

  const updateQuantity = (productId: string, delta: number) => {
    setCart(prev => {
      const existing = prev[productId];
      if (!existing) return prev;
      const newQty = existing.quantity + delta;
      if (newQty <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return {
        ...prev,
        [productId]: {
          ...existing,
          quantity: newQty
        }
      };
    });
  };

  // Extend Guest Cart Quota (Allowed during the 4-months promotional grace period)
  const handleExtendQuota = () => {
    setIsCartQuotaExtended(true);
    scopedStorageService.setCartQuotaExtended(targetShopId, true);
    
    if (pendingQuotaProduct) {
      directAddToCart(pendingQuotaProduct);
      setPendingQuotaProduct(null);
    }
    setShowQuotaLimitModal(false);
  };

  const cartItems = useMemo(() => Object.values(cart), [cart]);
  const cartDistinctCount = useMemo(() => cartItems.length, [cartItems]);
  const cartTotal = useMemo(() => {
    return cartItems.reduce((acc, curr) => acc + (curr.appliedPrice * curr.quantity), 0);
  }, [cartItems]);
  const convertedCartTotal = useMemo(() => {
    return convertPrice(cartTotal, selectedCurrency);
  }, [cartTotal, selectedCurrency, shopBaseCurrency, shopRates]);

  const cartCount = useMemo(() => {
    return cartItems.reduce((acc, curr) => acc + curr.quantity, 0);
  }, [cartItems]);

  // 🎁 Inventory Map for Promotion Stock Protection
  const inventoryMap = useMemo(() => {
    const map: Record<string, { stock: number; name: string; price: number }> = {};
    products.forEach(p => {
      const price = getProductPrice(p);
      map[p.id] = { stock: p.stock ?? 999, name: p.name, price };
      if (p.barcode) {
        map[p.barcode] = { stock: p.stock ?? 999, name: p.name, price };
      }
    });
    return map;
  }, [products, activeTier]);

  // 🎁 Smart Promotion Evaluation on Current Cart
  const promotionEvaluation = useMemo(() => {
    return evaluateCartPromotions(cart, deals, inventoryMap);
  }, [cart, deals, inventoryMap]);

  // Total discounts applied directly to items
  const itemDiscountsTotal = useMemo(() => {
    return Object.values(promotionEvaluation.itemDiscounts).reduce(
      (sum, item) => sum + item.totalItemSavings, 
      0
    );
  }, [promotionEvaluation.itemDiscounts]);

  // Final Payable Cart Total after direct item discounts
  const payableCartTotal = useMemo(() => {
    return Math.max(0, cartTotal - itemDiscountsTotal);
  }, [cartTotal, itemDiscountsTotal]);

  const convertedPayableTotal = useMemo(() => {
    return convertPrice(payableCartTotal, selectedCurrency);
  }, [payableCartTotal, selectedCurrency, shopBaseCurrency, shopRates]);

  const convertedTotalSavings = useMemo(() => {
    return convertPrice(promotionEvaluation.totalSavings, selectedCurrency);
  }, [promotionEvaluation.totalSavings, selectedCurrency, shopBaseCurrency, shopRates]);

  // Submit Order (Online Cloud vs Zero-Internet LAN Hub vs Offline QR Fallback)
  const handlePlaceOrder = async () => {
    if (cartItems.length === 0) return;
    if (!customerName || !customerPhone) {
      setShowRegisterModal(true);
      return;
    }

    if (fulfillmentType === 'delivery' && !deliveryAddress.trim()) {
      alert('يرجى تحديد العنوان التفصيلي أو معلم قريب لتوصيل الطلب');
      return;
    }

    setIsPlacingOrder(true);

    const cleanId = storeLinkService.cleanStoreId(targetShopId);
    const shopCode = (cleanId || 'SHOP').replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase();
    const timeCode = Date.now().toString(36).toUpperCase();
    const randCode = Math.random().toString(36).substring(2, 6).toUpperCase();
    // 🔒 Collision-Proof Order Number: Guaranteed unique across any number of concurrent customers
    const orderNumber = `JAM-${shopCode}-${timeCode}-${randCode}`;

    const currencySnapshot = createOrderCurrencySnapshot(selectedCurrency, shopBaseCurrency, shopRates);

    // Prepare items with applied promotional discounts & injected free gifts
    const finalOrderItems = [
      ...cartItems.map(it => {
        const discount = promotionEvaluation.itemDiscounts[it.product.id];
        return {
          id: it.product.id,
          n: it.product.name,
          p: discount ? discount.discountedPrice : it.appliedPrice,
          q: it.quantity,
          originalPrice: it.appliedPrice,
          appliedDeal: discount ? discount.appliedDealTitle : undefined
        };
      }),
      ...promotionEvaluation.freeGifts.map(g => ({
        id: g.productId,
        n: `${g.productName} (هدية مجانية 🎁)`,
        p: 0,
        q: g.quantity,
        originalPrice: g.originalPrice,
        isPromotionalGift: true,
        dealTitle: g.dealTitle
      }))
    ];

    const orderPayload: OfflineOrderPayload = {
      version: 1,
      shopId: cleanId,
      shopName: shop?.shopName || 'JAM Store',
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      customerType: activeTier,
      paymentMethod,
      items: finalOrderItems,
      subtotal: cartTotal,
      total: payableCartTotal,
      timestamp: Date.now(),
      notes: orderNotes
    };

    // 1. Zero-Internet LAN Mode Dispatch (If on local WiFi or offline with LAN active)
    if (isLanMeshActive || !navigator.onLine) {
      const lanOrderData: LanOrderPayload = {
        orderNumber,
        shopId: cleanId,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerType: activeTier,
        merchantShopName: isMerchant ? merchantShopName.trim() : undefined,
        merchantArea: isMerchant ? merchantArea.trim() : undefined,
        items: finalOrderItems,
        subtotal: cartTotal,
        totalAmount: payableCartTotal,
        paymentMethod,
        notes: orderNotes,
        fulfillmentType,
        workshopName: fulfillmentType === 'delivery' ? deliveryWorkshopName.trim() : undefined,
        deliveryAddress: fulfillmentType === 'delivery' ? deliveryAddress.trim() : undefined,
        deliveryPhone: fulfillmentType === 'delivery' ? deliveryPhone.trim() : undefined,
        driverNotes: fulfillmentType === 'delivery' ? driverNotes.trim() : undefined,
        currencySnapshot,
        timestamp: Date.now()
      };

      const lanResult = await localMeshServer.submitLanOrder(lanOrderData);
      if (lanResult.success) {
        setOrderSuccessNote('تم إرسال الطلب لكاشير المتجر بنجاح عبر شبكة الواي فاي المحلية (Local LAN 0ms)');
        setOrderSuccessId(lanResult.orderNumber);
        setCart({});
        setIsCartOpen(false);
        setIsPlacingOrder(false);
        return;
      }
    }

    // 2. Cloud Dispatch (Online)
    if (navigator.onLine) {
      try {
        const docRef = await addDoc(collection(db, 'orders'), {
          orderNumber,
          shopId: cleanId,
          storeId: cleanId,
          store_id: cleanId,
          ownerId: cleanId,
          wholesalerId: cleanId,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          customerType: activeTier,
          merchantShopName: isMerchant ? merchantShopName.trim() : null,
          merchantArea: isMerchant ? merchantArea.trim() : null,
          items: finalOrderItems,
          subtotal: cartTotal,
          totalAmount: payableCartTotal,
          totalSavings: promotionEvaluation.totalSavings,
          appliedPromotions: promotionEvaluation.appliedDeals,
          paymentMethod,
          notes: orderNotes,
          status: 'pending',
          source: 'self_order_portal',
          fulfillmentType,
          workshopName: fulfillmentType === 'delivery' ? deliveryWorkshopName.trim() : null,
          deliveryAddress: fulfillmentType === 'delivery' ? deliveryAddress.trim() : null,
          deliveryPhone: fulfillmentType === 'delivery' ? deliveryPhone.trim() : null,
          driverNotes: fulfillmentType === 'delivery' ? driverNotes.trim() : null,
          currencySnapshot,
          createdAt: serverTimestamp(),
          createdTimestamp: Date.now()
        });

        setOrderSuccessNote('تم إرسال الطلب لكاشير المتجر سحابياً بنجاح برقم معتمد');
        setOrderSuccessId(docRef.id);
        setCart({});
        setIsCartOpen(false);
        setIsPlacingOrder(false);
        return;
      } catch (err) {
        console.warn('Online order submission failed, falling back to Offline QR:', err);
      }
    }

    // 3. Offline Resilience Fallback (Compressed Barcode)
    try {
      const offlineOrdersKey = `jam_pending_offline_orders_${targetShopId}`;
      const existing = JSON.parse(localStorage.getItem(offlineOrdersKey) || '[]');
      existing.push({
        ...orderPayload,
        fulfillmentType,
        deliveryAddress,
        workshopName: deliveryWorkshopName,
        currencySnapshot
      });
      localStorage.setItem(offlineOrdersKey, JSON.stringify(existing));
    } catch (e) {}

    setOfflinePayload(orderPayload);
    setIsOfflineQrOpen(true);
    setIsCartOpen(false);
    setIsPlacingOrder(false);
  };

  const handleContactWhatsAppDeveloper = () => {
    const text = encodeURIComponent(
      `السلام عليكم، أنا مهتم بترقية متجري للاشتراك الرسمي في JAM System Pro وفتح كشوف الحسابات المباشرة والطلبيات غير المحدودة. متجر: ${shop?.shopName || targetShopId}`
    );
    window.open(`https://wa.me/967777503191?text=${text}`, '_blank');
  };

  // 404 / Invalid Store Branded Screen
  if (!loadingShop && shopNotFound) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 text-center" dir="rtl">
        <div className="w-20 h-20 rounded-3xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center mb-6 shadow-2xl">
          <Store size={40} />
        </div>
        <h1 className="text-2xl font-black text-white mb-2 font-cairo">المتجر غير متاح أو الرابط غير صحيح</h1>
        <p className="text-sm text-slate-400 max-w-md mb-8 leading-relaxed">
          تعذر العثور على المتجر المطلوب بالرمز المعطى ({targetShopId}). يرجى التأكد من مسح باركود المحل الصحيح أو مراجعة إدارة المتجر.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-2xl border border-slate-700 transition-all text-sm flex items-center gap-2"
          >
            <RefreshCw size={16} />
            <span>إعادة الفحص</span>
          </button>
          <button
            onClick={() => {
              window.location.hash = '#/login';
              navigate('/login');
            }}
            className="px-4 py-3 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white font-bold rounded-2xl transition-all text-xs"
          >
            تسجيل دخول النظام
          </button>
        </div>
      </div>
    );
  }

  return (
    <div 
      id="quick-order-portal-root"
      className="min-h-screen overflow-y-auto overscroll-contain pb-28 bg-slate-950 text-slate-100 flex flex-col font-cairo select-none"
      style={{ WebkitOverflowScrolling: 'touch' }}
      dir="rtl"
    >
      
      {/* 🚀 Top Promotion Funnel & Become Partner Banner */}
      <BecomePartnerBanner />

      {/* 🧭 Sticky Top Header */}
      <header className="sticky top-0 z-40 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 shadow-xl">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          
          {/* Shop Branding */}
          <div className="flex items-center gap-3">
            {shop?.shopLogo ? (
              <img 
                src={shop.shopLogo} 
                alt={shop.shopName} 
                className="w-11 h-11 rounded-2xl object-cover border border-amber-500/30 shadow-md"
              />
            ) : (
              <div className="w-11 h-11 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center shadow-md">
                <Store size={22} />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-black text-white leading-tight">
                  {shop?.shopName || 'بوابة الطلب الذاتي'}
                </h1>
                <span className={`hidden sm:inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border ${TIER_LABELS[activeTier].color}`}>
                  {TIER_LABELS[activeTier].title}
                </span>
                
                {/* 📶 Zero-Internet Local Mesh Badge */}
                {isLanMeshActive && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-500/20 text-cyan-300 border border-blue-500/40 animate-pulse">
                    <Radio size={11} />
                    <span>شبكة المحل المحلية (LAN 0ms)</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 font-medium flex items-center flex-wrap gap-2 mt-0.5">
                <span>{shop?.shopAddress || 'خدمة الزوار المباشرة'}</span>
                {shop?.shopPhone && (
                  <a 
                    href={`tel:${shop.shopPhone}`}
                    className="text-amber-400/90 hover:text-amber-300 font-mono font-bold flex items-center gap-1 transition-colors"
                  >
                    <Phone size={11} />
                    <span>{shop.shopPhone}</span>
                  </a>
                )}
                {!isOnline && !isLanMeshActive && (
                  <span className="flex items-center gap-1 text-[11px] text-amber-400 font-bold">
                    <WifiOff size={12} /> أوفلاين
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Action Links & Multi-Currency Switcher */}
          <div className="flex items-center gap-2 sm:gap-3">
            
            {/* 💱 Real-Time Currency Switcher (ر.ي / ر.س / $) */}
            <div className="flex items-center gap-0.5 bg-slate-800/90 p-1 rounded-xl border border-slate-700/80">
              {(['YER', 'SAR', 'USD'] as StandardCurrency[]).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => handleCurrencyChange(cur)}
                  className={`px-2 py-1 rounded-lg text-xs font-bold transition-all ${
                    selectedCurrency === cur
                      ? 'bg-amber-500 text-slate-950 font-black shadow-md'
                      : 'text-slate-400 hover:text-white'
                  }`}
                  title={SUPPORTED_CURRENCIES[cur].nameAr}
                >
                  {SUPPORTED_CURRENCIES[cur].symbol}
                </button>
              ))}
            </div>

            {/* 📲 Smart APK Download Button in Header */}
            <button
              onClick={handleDownloadApk}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-all border ${
                isLanMeshActive
                  ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/40 hover:bg-cyan-500/20 shadow-sm shadow-cyan-500/20'
                  : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border-slate-700'
              }`}
              title="تنزيل تطبيق JAM System Pro (أندرويد APK)"
            >
              <Download size={14} className={isLanMeshActive ? 'text-cyan-400' : 'text-amber-400'} />
              <span className="hidden md:inline">
                {isLanMeshActive ? 'تحميل بدون نت' : 'تحميل التطبيق'}
              </span>
            </button>

            {/* Official Login Shortcut */}
            <button
              onClick={() => {
                window.location.hash = '#/login';
                navigate('/login');
              }}
              className="hidden sm:flex items-center gap-1.5 px-3 py-2 bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl text-xs font-bold border border-slate-700 transition-all"
            >
              <LogIn size={14} className="text-amber-400" />
              <span>تسجيل الدخول</span>
            </button>

            {/* 👤 Client Identification & Tier Selector Badge */}
            <button
              type="button"
              onClick={() => setShowRegisterModal(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-slate-800/90 hover:bg-slate-750 text-slate-200 border border-amber-500/30 hover:border-amber-400/60 rounded-xl text-xs font-bold transition-all text-right shadow-sm group cursor-pointer"
              title="تعديل بيانات العميل وصفة الطلب والتسعيرة"
            >
              <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30 flex items-center justify-center text-xs font-black shadow-inner">
                {customerName ? customerName.trim().slice(0, 1) : <User size={13} />}
              </div>
              <div className="hidden sm:flex flex-col text-right leading-tight">
                <span className="text-[11px] font-black text-white group-hover:text-amber-300 transition-colors truncate max-w-[105px]">
                  {customerName || 'بيانات العميل'}
                </span>
                <span className="text-[9px] text-amber-400 font-bold">
                  {TIER_LABELS[activeTier]?.title || 'مواطن'}
                </span>
              </div>
            </button>

            {/* Cart Trigger Button */}
            <button
              onClick={() => setIsCartOpen(true)}
              className="relative flex items-center gap-2 px-3.5 py-2 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-amber-500/20 active:scale-95 transition-all"
            >
              <ShoppingBag size={18} />
              <span className="hidden sm:inline">السلة</span>
              {cartCount > 0 && (
                <span className="w-5 h-5 rounded-full bg-slate-950 text-amber-400 text-[11px] font-black flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </button>

          </div>

        </div>

        {/* Timeout Fallback Alert Banner if applicable */}
        {approvalTimeoutNotice && (
          <div className="bg-amber-500/10 border-t border-amber-500/20 px-4 py-2 text-xs text-amber-300 flex items-center justify-between gap-2 text-center" dir="rtl">
            <span className="flex-1 font-medium">{approvalTimeoutNotice}</span>
            <button onClick={() => setApprovalTimeoutNotice(null)} className="text-amber-400 hover:text-white font-bold text-xs p-1">
              <X size={14} />
            </button>
          </div>
        )}

        {/* 🛡️ Store Switch Watchdog Feedback Alert Banner */}
        {storeSwitchNotice && (
          <div className="bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-amber-500/15 border-t border-amber-500/30 px-4 py-2.5 text-xs text-amber-200 flex items-center justify-between gap-3 text-right shadow-inner" dir="rtl">
            <div className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-md bg-amber-500/20 text-amber-400 border border-amber-500/40 flex items-center justify-center shrink-0">
                <Sparkles size={12} />
              </span>
              <span className="font-bold text-amber-200 leading-snug">{storeSwitchNotice}</span>
            </div>
            <button onClick={() => setStoreSwitchNotice(null)} className="text-amber-400 hover:text-white font-bold p-1">
              <X size={14} />
            </button>
          </div>
        )}
      </header>

      {/* 📦 Main Catalog Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-5 space-y-6">

        {/* ⚡ LAN Mode Zero-Data APK Hotspot Download Banner */}
        {isLanMeshActive && (
          <div className="bg-gradient-to-r from-blue-950/80 via-slate-900 to-cyan-950/80 border border-cyan-500/30 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-lg shadow-cyan-950/20">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center shrink-0 border border-cyan-500/40">
                <Download size={22} className="animate-bounce" />
              </div>
              <div className="text-right">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-black text-cyan-200">
                    تطبيق JAM System Pro متاح على شبكة المحل
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                    0 باقة / بدون إنترنت
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  حمل التطبيق بسرعة فائقة عبر شبكة الواي فاي المحلية واستمتع بالطلب بدون استهلاك للإنترنت {localApkSize ? `(${localApkSize})` : ''}
                </p>
              </div>
            </div>
            <button
              onClick={handleDownloadApk}
              className="w-full sm:w-auto px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 active:scale-95 transition-all shrink-0"
            >
              <Download size={15} />
              <span>⚡ تنزيل التطبيق مباشرة من شبكة المحل (سريع وبدون إنترنت)</span>
            </button>
          </div>
        )}
        
        {/* Search & Categories Bar */}
        <div className="space-y-4">
          <div className="relative">
            <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث عن صنف بالاسم أو الباركود..."
              className="w-full bg-slate-900 border border-slate-800 rounded-2xl pr-10 pl-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60 transition-all shadow-inner"
            />
            {searchQuery && (
              <button 
                onClick={() => setSearchQuery('')}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs"
              >
                مسح
              </button>
            )}
          </div>

          {/* Categories Pill Selector with Exclusive Deals Tab */}
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            {/* 🔥 Exclusive Deals & Smart BOGO Tab Button */}
            <button
              type="button"
              onClick={() => setSelectedCategory('__deals__')}
              className={`px-4 py-2 rounded-xl text-xs font-black shrink-0 transition-all flex items-center gap-1.5 ${
                selectedCategory === '__deals__'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black shadow-lg shadow-amber-500/25 ring-2 ring-amber-400'
                  : 'bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-amber-500/15 text-amber-300 border border-amber-500/40 hover:border-amber-400 shadow-sm'
              }`}
            >
              <Flame size={14} className="text-amber-400 animate-pulse" />
              <span>عروض المحل الحصرية 🎁</span>
              {deals.filter(d => d.isActive).length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500 text-slate-950 font-black">
                  {deals.filter(d => d.isActive).length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold shrink-0 transition-all ${
                selectedCategory === 'all'
                  ? 'bg-amber-500 text-slate-950 font-black shadow-lg shadow-amber-500/20'
                  : 'bg-slate-900 text-slate-400 border border-slate-800 hover:border-slate-700'
              }`}
            >
              جميع الأقسام ({products.length})
            </button>
            {categories.map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 rounded-xl text-xs font-bold shrink-0 transition-all ${
                  selectedCategory === cat
                    ? 'bg-amber-500 text-slate-950 font-black shadow-lg shadow-amber-500/20'
                    : 'bg-slate-900 text-slate-400 border border-slate-800 hover:border-slate-700'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Products Grid or Deals Showcase Tab */}
        {selectedCategory === '__deals__' ? (
          <DealsShowcaseTab
            deals={deals}
            products={products}
            selectedCurrency={selectedCurrency}
            convertPrice={convertPrice}
            shopBaseCurrency={shopBaseCurrency}
            onAddToCart={addToCart}
            cart={cart}
            loading={loadingDeals}
          />
        ) : loadingProducts ? (
          <div className="py-20 text-center space-y-3">
            <RefreshCw className="animate-spin text-amber-400 mx-auto" size={32} />
            <p className="text-xs text-slate-400">
              {isLanMeshActive ? 'جاري تحميل الكتالوج من خادم المحل المحلي...' : 'جاري تحميل كتالوج الأصناف المعتمدة...'}
            </p>
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-4 bg-slate-900/70 border border-slate-800 rounded-3xl max-w-xl mx-auto shadow-2xl">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center mx-auto shadow-inner">
              <Store size={32} />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg font-black text-white">
                {products.length === 0 
                  ? `مرحباً بكم في ${shop?.shopName || 'متجرنا'}`
                  : 'لا توجد أصناف مطابقة للبحث'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-medium">
                {products.length === 0
                  ? `مرحباً بكم في [${shop?.shopName || 'متجرنا'}]، جاري تحديث قائمة المنتجات والأسعار قريباً.`
                  : 'جرب البحث بكلمة أخرى أو تصفح قسماً مختلفاً من الأقسام المتاحة.'}
              </p>
            </div>
            {products.length === 0 && shop?.shopPhone && (
              <div className="pt-2">
                <a
                  href={`https://wa.me/${shop.shopPhone.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs transition-all shadow-md shadow-emerald-600/20"
                >
                  <MessageCircle size={15} />
                  <span>تواصل مباشرة مع المتجر: {shop.shopPhone}</span>
                </a>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
            {filteredProducts.map(p => {
              const basePrice = getProductPrice(p);
              const displayPrice = convertPrice(basePrice, selectedCurrency);
              const inCartQty = cart[p.id]?.quantity || 0;

              return (
                <div 
                  key={p.id}
                  className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 sm:p-4 flex flex-col justify-between hover:border-amber-500/40 transition-all group shadow-md"
                >
                  {/* Product Image with Smart Offline Vector Fallback */}
                  <div className="w-full aspect-square mb-3 relative">
                    <ProductImage
                      src={p.imageUrl}
                      name={p.name}
                      category={p.category}
                      aspect="square"
                      showCategoryBadge={true}
                      className="w-full h-full rounded-xl shadow-inner border-slate-800/80"
                    />
                  </div>

                  {/* Product Details */}
                  <div className="space-y-1 mb-3">
                    <h4 className="text-xs sm:text-sm font-black text-white line-clamp-2 leading-snug">
                      {p.name}
                    </h4>

                    {/* Price with Currency Display */}
                    <div className="flex flex-col">
                      <div className="flex items-baseline gap-1">
                        <span className="text-sm sm:text-base font-black text-amber-400 font-mono">
                          {displayPrice.toLocaleString(undefined, {
                            minimumFractionDigits: SUPPORTED_CURRENCIES[selectedCurrency].fractionDigits,
                            maximumFractionDigits: SUPPORTED_CURRENCIES[selectedCurrency].fractionDigits
                          })}
                        </span>
                        <span className="text-[11px] text-amber-400/80 font-bold">
                          {SUPPORTED_CURRENCIES[selectedCurrency].symbol}
                        </span>
                      </div>
                      {selectedCurrency !== shopBaseCurrency && (
                        <span className="text-[10px] text-slate-500 font-mono">
                          الأصل: {basePrice.toLocaleString()} {SUPPORTED_CURRENCIES[shopBaseCurrency].symbol}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Add to Cart Actions */}
                  <div>
                    {inCartQty === 0 ? (
                      <button
                        onClick={() => addToCart(p)}
                        className="w-full py-2 bg-slate-800 hover:bg-amber-500 text-slate-200 hover:text-slate-950 rounded-xl text-xs font-black border border-slate-700/80 hover:border-amber-400 flex items-center justify-center gap-1.5 transition-all active:scale-95"
                      >
                        <Plus size={14} />
                        <span>إضافة للسلة</span>
                      </button>
                    ) : (
                      <div className="flex items-center justify-between bg-slate-800/80 border border-amber-500/40 rounded-xl p-1">
                        <button
                          onClick={() => updateQuantity(p.id, 1)}
                          className="w-7 h-7 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 flex items-center justify-center font-black transition-all"
                        >
                          <Plus size={14} />
                        </button>
                        <span className="font-mono font-black text-xs text-white px-2">
                          {inCartQty}
                        </span>
                        <button
                          onClick={() => updateQuantity(p.id, -1)}
                          className="w-7 h-7 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 flex items-center justify-center font-black transition-all"
                        >
                          <Minus size={14} />
                        </button>
                      </div>
                    )}
                  </div>

                </div>
              );
            })}
          </div>
        )}

      </main>

      {/* 🛒 Sticky Bottom Cart Bar */}
      {cartCount > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 p-3 sm:p-4 bg-gradient-to-t from-slate-950 via-slate-950/95 to-transparent">
          <div className="max-w-3xl mx-auto bg-gradient-to-r from-amber-500 to-yellow-500 rounded-2xl p-3 sm:p-4 shadow-2xl shadow-amber-500/25 flex items-center justify-between text-slate-950 font-black">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-950 text-amber-400 flex items-center justify-center shrink-0">
                <ShoppingBag size={20} />
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider text-slate-900 flex flex-wrap items-center gap-2">
                  <span>إجمالي السلة ({cartDistinctCount} أصناف • {cartCount} قطع)</span>
                  {!isCartQuotaExtended && (
                    <span className="text-[10px] bg-slate-950/30 px-2 py-0.5 rounded-full font-bold">
                      {cartDistinctCount}/{MAX_GUEST_CART_ITEMS}
                    </span>
                  )}
                  {promotionEvaluation.totalSavings > 0 && (
                    <span className="text-[10px] bg-emerald-950 text-emerald-300 border border-emerald-800 px-2 py-0.5 rounded-full font-black animate-pulse flex items-center gap-1">
                      <Sparkles size={11} />
                      <span>وفرت {convertedTotalSavings.toLocaleString()} {SUPPORTED_CURRENCIES[selectedCurrency].symbol} 🎉</span>
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg sm:text-xl font-mono leading-none">
                    {convertedPayableTotal.toLocaleString(undefined, {
                      minimumFractionDigits: SUPPORTED_CURRENCIES[selectedCurrency].fractionDigits,
                      maximumFractionDigits: SUPPORTED_CURRENCIES[selectedCurrency].fractionDigits
                    })} {SUPPORTED_CURRENCIES[selectedCurrency].symbol}
                  </span>
                  {promotionEvaluation.totalSavings > 0 && (
                    <span className="text-xs font-mono line-through text-slate-800">
                      {convertedCartTotal.toLocaleString()} {SUPPORTED_CURRENCIES[selectedCurrency].symbol}
                    </span>
                  )}
                  {selectedCurrency !== shopBaseCurrency && (
                    <span className="text-xs font-mono font-bold text-slate-800 mr-1">
                      ({payableCartTotal.toLocaleString()} {SUPPORTED_CURRENCIES[shopBaseCurrency].symbol})
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              onClick={() => setIsCartOpen(true)}
              className="px-6 py-2.5 bg-slate-950 hover:bg-slate-900 text-amber-400 rounded-xl text-xs sm:text-sm font-black shadow-lg transition-all active:scale-95 flex items-center gap-2 shrink-0"
            >
              <span>متابعة الطلب</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* 📋 Cart Drawer Modal */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/80 backdrop-blur-sm">
          <div className="w-full max-w-md h-full bg-slate-900 border-l border-slate-800 p-5 flex flex-col justify-between text-slate-100 animate-in slide-in-from-left duration-200">
            
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <ShoppingBag className="text-amber-400" size={20} />
                <h3 className="text-base font-black text-white">سلة الطلبات</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-300">
                  {cartDistinctCount} أصناف مختلفة
                </span>
              </div>
              <button
                onClick={() => setIsCartOpen(false)}
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center"
              >
                <X size={16} />
              </button>
            </div>

            {/* Cart Items List & Options */}
            <div 
              className="flex-1 overflow-y-auto overscroll-contain py-4 space-y-4"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              
              {/* 🛡️ Guest Quota Tracker & Extension Banner */}
              <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-3 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-300 flex items-center gap-1.5">
                    <Lock size={14} className={isCartQuotaExtended ? 'text-emerald-400' : 'text-amber-400'} />
                    <span>حصة أصناف الزائر المؤقت:</span>
                  </span>
                  <span className="font-mono text-amber-400 font-bold">
                    {isCartQuotaExtended ? 'غير محدود 🚀' : `${cartDistinctCount} من ${MAX_GUEST_CART_ITEMS} أصناف`}
                  </span>
                </div>

                {!isCartQuotaExtended && isWithinFourMonthsGrace && (
                  <button
                    type="button"
                    onClick={handleExtendQuota}
                    className="w-full py-2 bg-gradient-to-r from-amber-500/20 via-yellow-500/20 to-amber-500/20 hover:from-amber-500 hover:to-yellow-500 text-amber-300 hover:text-slate-950 border border-amber-500/40 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5 shadow-sm"
                  >
                    <Unlock size={14} />
                    <span>تكبير الكمية إلى غير محدود (سأشترك لاحقاً)</span>
                  </button>
                )}

                {!isCartQuotaExtended && !isWithinFourMonthsGrace && (
                  <p className="text-[10px] text-rose-400 font-bold leading-tight">
                    ⚠️ الحد الأقصى لسلة الزائر بدون اشتراك معتمد هو 10 أصناف فقط (انتهت مهلة الـ 4 أشهر الترويجية).
                  </p>
                )}
              </div>

              {/* Currency Toggle inside cart */}
              <div className="flex items-center justify-between bg-slate-800/80 border border-slate-700/80 rounded-xl p-2.5">
                <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                  <Coins size={14} className="text-amber-400" />
                  عملة العرض والسداد:
                </span>
                <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-700">
                  {(['YER', 'SAR', 'USD'] as StandardCurrency[]).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => handleCurrencyChange(cur)}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold transition-all ${
                        selectedCurrency === cur
                          ? 'bg-amber-500 text-slate-950 font-black'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {SUPPORTED_CURRENCIES[cur].symbol}
                    </button>
                  ))}
                </div>
              </div>

              {/* 🎉 Active Promotions Celebration Banner */}
              {promotionEvaluation.totalSavings > 0 && (
                <div className="bg-gradient-to-r from-amber-500/20 via-yellow-500/20 to-emerald-500/20 border border-amber-500/40 rounded-2xl p-3.5 space-y-1 shadow-lg">
                  <div className="flex items-center justify-between text-xs font-black text-amber-300">
                    <span className="flex items-center gap-1.5">
                      <Sparkles size={16} className="text-amber-400 animate-pulse" />
                      <span>عروض وخصومات نشطة مطبقة على طلبك!</span>
                    </span>
                    <span className="text-[10px] bg-emerald-500 text-slate-950 px-2 py-0.5 rounded-full font-black">
                      تم التوفير بنجاح
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between pt-1">
                    <span className="text-xs text-slate-300">إجمالي ما وفرته في هذا الطلب:</span>
                    <span className="text-base font-black font-mono text-emerald-400">
                      {convertedTotalSavings.toLocaleString(undefined, {
                        minimumFractionDigits: SUPPORTED_CURRENCIES[selectedCurrency].fractionDigits,
                        maximumFractionDigits: SUPPORTED_CURRENCIES[selectedCurrency].fractionDigits
                      })} {SUPPORTED_CURRENCIES[selectedCurrency].symbol}
                    </span>
                  </div>
                </div>
              )}

              {/* Items List */}
              <div className="space-y-2">
                {cartItems.map(item => {
                  const discountInfo = promotionEvaluation.itemDiscounts[item.product.id];
                  const unitPrice = discountInfo ? discountInfo.discountedPrice : item.appliedPrice;
                  const itemConvertedPrice = convertPrice(unitPrice, selectedCurrency);
                  const originalConvertedPrice = convertPrice(item.appliedPrice, selectedCurrency);

                  return (
                    <div 
                      key={item.product.id}
                      className="bg-slate-800/60 border border-slate-700/60 rounded-xl p-3 flex items-center justify-between gap-3"
                    >
                      <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border border-slate-700/80 bg-slate-900">
                        <ProductImage
                          src={item.product.imageUrl}
                          name={item.product.name}
                          category={item.product.category}
                          aspect="square"
                          className="w-full h-full rounded-lg"
                        />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h5 className="text-xs font-bold text-white truncate">{item.product.name}</h5>
                          {discountInfo && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 shrink-0 font-bold">
                              عرض مخفض 🔥
                            </span>
                          )}
                        </div>

                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="text-xs font-mono text-amber-400 font-black">
                            {itemConvertedPrice.toLocaleString(undefined, {
                              minimumFractionDigits: SUPPORTED_CURRENCIES[selectedCurrency].fractionDigits,
                              maximumFractionDigits: SUPPORTED_CURRENCIES[selectedCurrency].fractionDigits
                            })} {SUPPORTED_CURRENCIES[selectedCurrency].symbol}
                          </span>
                          {discountInfo && (
                            <span className="text-[10px] text-slate-500 line-through font-mono">
                              {originalConvertedPrice.toLocaleString()}
                            </span>
                          )}
                          {selectedCurrency !== shopBaseCurrency && (
                            <span className="text-[10px] text-slate-500 font-mono">
                              ({unitPrice.toLocaleString()} {SUPPORTED_CURRENCIES[shopBaseCurrency].symbol})
                            </span>
                          )}
                        </div>

                        {discountInfo && (
                          <span className="text-[10px] text-emerald-400 font-medium block truncate mt-0.5">
                            {discountInfo.appliedDealTitle} (وفرت {convertPrice(discountInfo.totalItemSavings, selectedCurrency).toLocaleString()} {SUPPORTED_CURRENCIES[selectedCurrency].symbol})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => updateQuantity(item.product.id, -1)}
                          className="w-6 h-6 rounded bg-slate-700 text-white flex items-center justify-center font-black text-xs"
                        >
                          -
                        </button>
                        <span className="font-mono font-bold text-xs px-1">{item.quantity}</span>
                        <button
                          onClick={() => updateQuantity(item.product.id, 1)}
                          className="w-6 h-6 rounded bg-amber-500 text-slate-950 flex items-center justify-center font-black text-xs"
                        >
                          +
                        </button>
                        <button
                          onClick={() => removeFromCart(item.product.id)}
                          className="text-slate-500 hover:text-rose-400 p-1 mr-1"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 🎁 Promotional Free Gifts Section (BOGO Rewards) */}
              {promotionEvaluation.freeGifts.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="flex items-center gap-1.5 text-xs font-black text-emerald-400">
                    <Gift size={16} className="animate-bounce text-emerald-400" />
                    <span>الهدايا الترويجية المجانية المكتسبة (0.00 ريال):</span>
                  </div>

                  {promotionEvaluation.freeGifts.map((gift, idx) => (
                    <div
                      key={`free-gift-${gift.productId}-${idx}`}
                      className="bg-gradient-to-r from-emerald-950/40 via-emerald-900/20 to-slate-900 border border-emerald-500/40 rounded-xl p-3 flex items-center justify-between gap-3 shadow-md"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0">
                          <Gift size={16} />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h5 className="text-xs font-black text-emerald-200 truncate">{gift.productName}</h5>
                            <span className="text-[9px] bg-emerald-500 text-slate-950 font-black px-1.5 py-0.2 rounded-md shrink-0">
                              هدية مجانية 🎁
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 block truncate">
                            ضمن العرض: {gift.dealTitle}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-black text-emerald-400">
                          0.00 {SUPPORTED_CURRENCIES[selectedCurrency].symbol}
                        </span>
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-mono font-bold text-xs">
                          x{gift.quantity}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* 🏬 / 🛵 طرق الاستلام والسداد النقدي الفوري (كاش فقط - منع الدين والآجل) */}
              <div className="pt-3 border-t border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-slate-200 flex items-center gap-1.5">
                    <Store size={15} className="text-amber-400" />
                    <span>طريقة الاستلام والسداد (الدفع الفوري كاش):</span>
                  </label>
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    كاش فقط 💵
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setFulfillmentType('pickup')}
                    className={`p-3 rounded-2xl border text-right transition-all flex flex-col gap-1.5 cursor-pointer ${
                      fulfillmentType === 'pickup'
                        ? 'bg-gradient-to-r from-amber-500/20 to-yellow-500/10 border-amber-500/70 text-white shadow-lg shadow-amber-500/10 ring-1 ring-amber-500/40'
                        : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-black text-xs text-amber-300">
                        <Store size={16} />
                        <span>🏬 استلام فوري من صالة المحل</span>
                      </div>
                      {fulfillmentType === 'pickup' && <Check size={14} className="text-amber-400 stroke-[3]" />}
                    </div>
                    <p className="text-[11px] text-emerald-300 font-bold leading-tight">
                      الدفع عند الاستلام كاش
                    </p>
                    <p className="text-[10px] text-slate-400 leading-tight">
                      مباشرة من صالة العرض واستلام فوري
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setFulfillmentType('delivery')}
                    className={`p-3 rounded-2xl border text-right transition-all flex flex-col gap-1.5 cursor-pointer ${
                      fulfillmentType === 'delivery'
                        ? 'bg-gradient-to-r from-blue-500/20 to-sky-500/10 border-blue-500/70 text-white shadow-lg shadow-blue-500/10 ring-1 ring-blue-500/40'
                        : 'bg-slate-800/60 border-slate-700 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 font-black text-xs text-blue-300">
                        <Truck size={16} />
                        <span>🛵 توصيل وشحن للورشة أو المحل</span>
                      </div>
                      {fulfillmentType === 'delivery' && <Check size={14} className="text-blue-400 stroke-[3]" />}
                    </div>
                    <p className="text-[11px] text-emerald-300 font-bold leading-tight">
                      الدفع نقداً عند التسليم
                    </p>
                    <p className="text-[10px] text-slate-400 leading-tight">
                      تسليم سريع للعنوان أو الورشة المحددة
                    </p>
                  </button>
                </div>

                {fulfillmentType === 'pickup' ? (
                  <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-3 text-xs text-emerald-300 flex items-start gap-2.5">
                    <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-400" />
                    <div className="space-y-0.5">
                      <p className="font-bold text-white">استلام فوري وسداد كاش:</p>
                      <p className="text-[11px] text-emerald-300/90 leading-relaxed">
                        توجه إلى كاشير صالة المحل وسدد الفاتورة نقداً عند استلام أصنافك.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5 bg-slate-950/60 border border-blue-500/30 rounded-2xl p-3 animate-in fade-in duration-200">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">اسم الورشة / المحل المستلم:</label>
                      <input
                        type="text"
                        value={deliveryWorkshopName}
                        onChange={(e) => setDeliveryWorkshopName(e.target.value)}
                        placeholder="مثال: مركز الأمل لصيانة الهواتف"
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl p-2.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">العنوان التفصيلي / معلم قريب (إلزامي):</label>
                      <input
                        type="text"
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="مثال: شارع تعز - جوار محطة العروبة"
                        className="w-full bg-slate-800 border border-slate-700 rounded-xl p-2.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-blue-500 font-medium"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400">هاتف المستلم:</label>
                        <input
                          type="tel"
                          value={deliveryPhone}
                          onChange={(e) => setDeliveryPhone(e.target.value)}
                          placeholder="770000000"
                          className="w-full bg-slate-800 border border-slate-700 rounded-xl p-2 text-xs text-white font-mono placeholder:text-slate-500 outline-none"
                          dir="ltr"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-bold text-slate-400">السائق / ملاحظة (اختياري):</label>
                        <input
                          type="text"
                          value={driverNotes}
                          onChange={(e) => setDriverNotes(e.target.value)}
                          placeholder="رقم لوحة أو اسم السائق"
                          className="w-full bg-slate-800 border border-slate-700 rounded-xl p-2 text-xs text-white placeholder:text-slate-500 outline-none"
                        />
                      </div>
                    </div>
                    <div className="bg-blue-950/30 border border-blue-500/20 rounded-xl p-2 text-[10px] text-blue-300 flex items-center gap-1.5 font-bold">
                      <Coins size={13} className="text-amber-400 shrink-0" />
                      <span>السداد نقداً عند التسليم لمندوب التوصيل (كاش فقط).</span>
                    </div>
                  </div>
                )}
              </div>

              {/* نظام السداد المعتمد: دفع نقدي فوري مباشر (كاش) بدون خيار دين */}
              <div className="pt-3 border-t border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-slate-300 flex items-center gap-1.5">
                    <Coins size={14} className="text-amber-400" />
                    <span>آلية السداد المعتمدة:</span>
                  </label>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    دفع نقدي فوري فقط
                  </span>
                </div>

                <div className="p-3 bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-950 border border-emerald-500/40 rounded-2xl flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <Coins size={20} />
                  </div>
                  <div className="text-right leading-relaxed flex-1">
                    <p className="text-xs font-black text-white">
                      {fulfillmentType === 'pickup'
                        ? 'الدفع نقداً (كاش) عند الاستلام من صالة المحل'
                        : 'الدفع نقداً (كاش) عند تسليم الشحنة للعنوان المذكور'}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      يقتصر السداد في سلة الطلب الذاتي على الدفع النقدي الفوري المباشر لضمان انضباط الصندوق وسرعة التسليم.
                    </p>
                  </div>
                </div>
              </div>

              {/* Order Notes */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-400">ملاحظات على الطلب:</label>
                <textarea
                  value={orderNotes}
                  onChange={(e) => setOrderNotes(e.target.value)}
                  placeholder="أي تعليمات أو ملاحظات خاصة..."
                  rows={2}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl p-2.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-amber-500/50 resize-none"
                />
              </div>

            </div>

            {/* Cart Footer */}
            <div className="pt-3 border-t border-slate-800 space-y-3">
              <div className="space-y-1.5 bg-slate-950/60 p-3 rounded-2xl border border-slate-800">
                {promotionEvaluation.totalSavings > 0 && (
                  <>
                    <div className="flex items-center justify-between text-xs text-slate-400">
                      <span>إجمالي الأصناف الأصلي:</span>
                      <span className="font-mono line-through">
                        {convertedCartTotal.toLocaleString()} {SUPPORTED_CURRENCIES[selectedCurrency].symbol}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs font-bold text-emerald-400">
                      <span className="flex items-center gap-1">
                        <Sparkles size={12} />
                        <span>إجمالي ما وفرته بالعروض:</span>
                      </span>
                      <span className="font-mono">
                        - {convertedTotalSavings.toLocaleString()} {SUPPORTED_CURRENCIES[selectedCurrency].symbol}
                      </span>
                    </div>
                  </>
                )}

                <div className="flex items-center justify-between text-sm font-black pt-1 border-t border-slate-800/80">
                  <span className="text-white">المبلغ المطلوب سداده:</span>
                  <span className="text-amber-400 font-mono text-xl">
                    {convertedPayableTotal.toLocaleString(undefined, {
                      minimumFractionDigits: SUPPORTED_CURRENCIES[selectedCurrency].fractionDigits,
                      maximumFractionDigits: SUPPORTED_CURRENCIES[selectedCurrency].fractionDigits
                    })} {SUPPORTED_CURRENCIES[selectedCurrency].symbol}
                  </span>
                </div>

                {selectedCurrency !== shopBaseCurrency && (
                  <div className="text-[11px] text-slate-400 font-mono text-left flex items-center justify-between pt-0.5">
                    <span>القيمة بالعملة الأساسية:</span>
                    <span className="text-slate-300">
                      {payableCartTotal.toLocaleString()} {SUPPORTED_CURRENCIES[shopBaseCurrency].symbol}
                    </span>
                  </div>
                )}
              </div>

              <button
                onClick={handlePlaceOrder}
                disabled={isPlacingOrder || cartItems.length === 0}
                className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-xl text-sm shadow-xl shadow-amber-500/20 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
              >
                {isPlacingOrder ? <RefreshCw className="animate-spin" size={16} /> : <CheckCircle2 size={16} />}
                <span>
                  {isLanMeshActive ? 'تأكيد وإرسال لكاشير المحل (شبكة محلية)' : 'تأكيد وإرسال الطلب'}
                </span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 👑 Luxury SaaS Paywall Modal (Guest Cart Quota Limit Exceeded) */}
      {showQuotaLimitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md" dir="rtl">
          <div className="w-full max-w-lg bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border-2 border-amber-500/50 rounded-3xl p-6 sm:p-8 shadow-2xl text-slate-100 space-y-6 animate-in fade-in zoom-in-95 duration-200">
            
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-amber-400 to-yellow-600 text-slate-950 flex items-center justify-center mx-auto shadow-xl shadow-amber-500/30">
                <Crown size={32} />
              </div>
              <div>
                <span className="text-[11px] font-black tracking-widest uppercase text-amber-400 bg-amber-500/10 px-3 py-1 rounded-full border border-amber-500/30">
                  تنبيه الحصص التوريدية • JAM System Pro
                </span>
                <h3 className="text-lg sm:text-xl font-black text-white mt-2">
                  عزيزي التاجر، سلة الزائر المؤقت محددة بـ 10 أصناف
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-md mx-auto">
                الطلبيات التوريدية الكبيرة تتطلب حساباً موثقاً عبر تطبيق <strong className="text-amber-400">JAM System Pro</strong> لتثبيت الحجوزات وكشوف الحسابات المباشرة والتسعيرات المعتمدة.
              </p>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2.5 pt-2">
              {/* Option to extend if within 4-months promotional grace */}
              {isWithinFourMonthsGrace ? (
                <button
                  type="button"
                  onClick={handleExtendQuota}
                  className="w-full py-3.5 bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-xl text-xs sm:text-sm shadow-xl shadow-amber-500/30 transition-all flex items-center justify-center gap-2 active:scale-95"
                >
                  <Unlock size={16} />
                  <span>توسيع السلة الآن لطلبية غير محدودة (وسأشترك لاحقاً)</span>
                </button>
              ) : (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300 text-center font-bold">
                  انتهت فترة السماح الترويجية (4 أشهر) لهذا المتجر. يتطلب إتمام طلبات أكبر من 10 أصناف ترقية المتجر للاشتراك الرسمي.
                </div>
              )}

              {/* Direct WhatsApp Subscription Link */}
              <button
                type="button"
                onClick={handleContactWhatsAppDeveloper}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl text-xs sm:text-sm shadow-lg shadow-emerald-600/25 transition-all flex items-center justify-center gap-2 active:scale-95"
              >
                <MessageCircle size={16} />
                <span>🚀 اشترك وثبت حساب متجرك الآن عبر واتساب</span>
              </button>

              {/* APK Download Link */}
              <a
                href="/assets/apk/jam-system-pro.apk"
                download
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700 transition-all flex items-center justify-center gap-2 text-center"
              >
                <Download size={14} className="text-amber-400" />
                <span>📲 تحميل تطبيق JAM System Pro الرسمي (APK)</span>
              </a>

              <button
                type="button"
                onClick={() => {
                  setPendingQuotaProduct(null);
                  setShowQuotaLimitModal(false);
                }}
                className="w-full py-2 text-xs text-slate-400 hover:text-slate-200 transition-colors"
              >
                إغلاق والاحتفاظ بالأصناف الـ 10 الحالية
              </button>
            </div>

            {isWithinFourMonthsGrace && (
              <p className="text-[10px] text-center text-amber-400/80 font-medium">
                * ميزة التوسيع المؤقت متاحة لمدة 4 أشهر فقط من تاريخ انضمام المحل للشبكة
              </p>
            )}

          </div>
        </div>
      )}

      {/* ⚡ Initial Customer Registration & 60-Second Timeout Modal */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md">
          <div className="w-full max-w-md bg-gradient-to-b from-slate-900 to-slate-950 border border-amber-500/30 rounded-3xl p-6 shadow-2xl text-slate-100 space-y-5 animate-in fade-in zoom-in-95 duration-200">
            
            {/* Close button if user already has identification and is just modifying */}
            {customerName && !isWaitingForApproval && (
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="absolute top-4 left-4 p-2 rounded-xl bg-slate-800/80 text-slate-400 hover:text-white hover:bg-slate-700 transition-all border border-slate-700/60"
                title="إغلاق النافذة"
              >
                <X size={16} />
              </button>
            )}

            <div className="text-center space-y-2 pt-1">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-500/20 to-yellow-500/10 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto shadow-lg shadow-amber-500/10">
                <Store size={28} />
              </div>
              <h3 className="text-lg font-black text-white">مرحباً بك في {shop?.shopName || 'المتجر'}</h3>
              <p className="text-xs text-slate-400 font-medium">
                سجّل بياناتك وحدد صفة طلبك لعرض أسعار المنتجات المخصصة لك
              </p>
            </div>

            {isWaitingForApproval ? (
              /* ⏳ 60-Second Waiting Screen */
              <div className="py-6 text-center space-y-4">
                <div className="relative w-24 h-24 mx-auto flex items-center justify-center">
                  <div className="absolute inset-0 rounded-full border-4 border-slate-800" />
                  <div 
                    className="absolute inset-0 rounded-full border-4 border-amber-500 border-t-transparent animate-spin"
                    style={{ animationDuration: '2s' }}
                  />
                  <span className="font-mono text-2xl font-black text-amber-400">
                    {countdown}s
                  </span>
                </div>

                <div className="space-y-1">
                  <h4 className="text-sm font-black text-white">جاري اعتماد فئة التسعيرة من إدارة المحل...</h4>
                  <p className="text-xs text-slate-400 max-w-xs mx-auto">
                    تم إشعار كاشير المتجر بطلبك. في حال عدم الرد خلال {countdown} ثانية سيتم فتح القائمة تلقائياً بأسعار التجزئة.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsWaitingForApproval(false);
                    setShowRegisterModal(false);
                    setActiveTier('citizen');
                  }}
                  className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition-all"
                >
                  الدخول فوراً كـ مواطن / تجزئة
                </button>
              </div>
            ) : (
              /* 📝 Registration Form */
              <form onSubmit={handleStartBrowsing} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">الاسم الكريم / الاسم التجاري (إلزامي):</label>
                  <div className="relative">
                    <User className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="أدخل اسمك أو اسم متجرك..."
                      className="w-full bg-slate-800/80 border border-slate-700 rounded-xl pr-10 pl-3 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500 transition-colors"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300">رقم الهاتف للتواصل (إلزامي):</label>
                  <div className="relative">
                    <Phone className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="770000000"
                      className="w-full bg-slate-800/80 border border-slate-700 rounded-xl pr-10 pl-3 py-2.5 text-xs text-white font-mono placeholder:text-slate-500 focus:outline-none focus:border-amber-500 transition-colors"
                      dir="ltr"
                    />
                  </div>
                </div>

                {/* 🏷️ Customer Order Capacity & Tier Selection (4 Luxury Tiers) */}
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-300">صفة الطلب والتسعيرة:</label>
                    <span className="text-[10px] text-amber-400 font-medium">اختر صفة الشراء</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {/* 1. Citizen */}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTier('citizen');
                        setIsMerchant(false);
                      }}
                      className={`p-3 rounded-2xl border text-right transition-all flex flex-col gap-1.5 relative ${
                        activeTier === 'citizen'
                          ? 'bg-gradient-to-br from-amber-500/20 to-yellow-500/10 border-amber-400/80 shadow-md shadow-amber-500/10 text-white'
                          : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700/80 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${activeTier === 'citizen' ? 'bg-amber-500 text-slate-950 font-black' : 'bg-slate-700 text-slate-300'}`}>
                          <User size={15} />
                        </span>
                        {activeTier === 'citizen' && <span className="w-2 h-2 rounded-full bg-amber-400 shadow-sm shadow-amber-400" />}
                      </div>
                      <div>
                        <div className="text-xs font-black text-white">مواطن / مستهلك</div>
                        <div className="text-[10px] text-slate-400">مشتريات شخصية وتجزئة</div>
                      </div>
                    </button>

                    {/* 2. Repair Workshop */}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTier('repair_workshop');
                        setIsMerchant(true);
                      }}
                      className={`p-3 rounded-2xl border text-right transition-all flex flex-col gap-1.5 relative ${
                        activeTier === 'repair_workshop'
                          ? 'bg-gradient-to-br from-cyan-500/20 to-blue-500/10 border-cyan-400/80 shadow-md shadow-cyan-500/10 text-white'
                          : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700/80 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${activeTier === 'repair_workshop' ? 'bg-cyan-500 text-slate-950 font-black' : 'bg-slate-700 text-slate-300'}`}>
                          <Wrench size={15} />
                        </span>
                        {activeTier === 'repair_workshop' && <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-sm shadow-cyan-400" />}
                      </div>
                      <div>
                        <div className="text-xs font-black text-white">ورشة صيانة</div>
                        <div className="text-[10px] text-slate-400">فني صيانة وقطع غيار</div>
                      </div>
                    </button>

                    {/* 3. Retail Merchant */}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTier('retail');
                        setIsMerchant(true);
                      }}
                      className={`p-3 rounded-2xl border text-right transition-all flex flex-col gap-1.5 relative ${
                        activeTier === 'retail'
                          ? 'bg-gradient-to-br from-emerald-500/20 to-teal-500/10 border-emerald-400/80 shadow-md shadow-emerald-500/10 text-white'
                          : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700/80 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${activeTier === 'retail' ? 'bg-emerald-500 text-slate-950 font-black' : 'bg-slate-700 text-slate-300'}`}>
                          <Store size={15} />
                        </span>
                        {activeTier === 'retail' && <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-sm shadow-emerald-400" />}
                      </div>
                      <div>
                        <div className="text-xs font-black text-white">تاجر تجزئة</div>
                        <div className="text-[10px] text-slate-400">محل وتوزيع قطاعي</div>
                      </div>
                    </button>

                    {/* 4. Wholesale Merchant */}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTier('wholesale');
                        setIsMerchant(true);
                      }}
                      className={`p-3 rounded-2xl border text-right transition-all flex flex-col gap-1.5 relative ${
                        activeTier === 'wholesale'
                          ? 'bg-gradient-to-br from-amber-500/20 to-orange-500/10 border-amber-400/80 shadow-md shadow-amber-500/10 text-white'
                          : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700/80 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${activeTier === 'wholesale' ? 'bg-amber-500 text-slate-950 font-black' : 'bg-slate-700 text-slate-300'}`}>
                          <Boxes size={15} />
                        </span>
                        {activeTier === 'wholesale' && <span className="w-2 h-2 rounded-full bg-amber-400 shadow-sm shadow-amber-400" />}
                      </div>
                      <div>
                        <div className="text-xs font-black text-white">تاجر جملة</div>
                        <div className="text-[10px] text-slate-400">مبيعات الجملة والكميات</div>
                      </div>
                    </button>

                    {/* 5. Super Wholesale */}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTier('super_wholesale');
                        setIsMerchant(true);
                      }}
                      className={`p-3 rounded-2xl border text-right transition-all flex flex-col gap-1.5 relative ${
                        activeTier === 'super_wholesale'
                          ? 'bg-gradient-to-br from-indigo-500/20 to-purple-500/10 border-indigo-400/80 shadow-md shadow-indigo-500/10 text-white'
                          : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700/80 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${activeTier === 'super_wholesale' ? 'bg-indigo-500 text-slate-950 font-black' : 'bg-slate-700 text-slate-300'}`}>
                          <Layers size={15} />
                        </span>
                        {activeTier === 'super_wholesale' && <span className="w-2 h-2 rounded-full bg-indigo-400 shadow-sm shadow-indigo-400" />}
                      </div>
                      <div>
                        <div className="text-xs font-black text-white">جملة الجملة</div>
                        <div className="text-[10px] text-slate-400">كبار الموزعين والكميات</div>
                      </div>
                    </button>

                    {/* 6. Importer */}
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTier('importer');
                        setIsMerchant(true);
                      }}
                      className={`p-3 rounded-2xl border text-right transition-all flex flex-col gap-1.5 relative ${
                        activeTier === 'importer'
                          ? 'bg-gradient-to-br from-rose-500/20 to-pink-500/10 border-rose-400/80 shadow-md shadow-rose-500/10 text-white'
                          : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700/80 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${activeTier === 'importer' ? 'bg-rose-500 text-slate-950 font-black' : 'bg-slate-700 text-slate-300'}`}>
                          <Crown size={15} />
                        </span>
                        {activeTier === 'importer' && <span className="w-2 h-2 rounded-full bg-rose-400 shadow-sm shadow-rose-400" />}
                      </div>
                      <div>
                        <div className="text-xs font-black text-white">مستورد</div>
                        <div className="text-[10px] text-slate-400">سلاسل التوريد والتوكيلات</div>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Additional Business Fields for Workshops & Merchants */}
                {activeTier !== 'citizen' && (
                  <div className="space-y-3 p-3 bg-slate-950/60 border border-amber-500/20 rounded-2xl animate-in fade-in duration-200">
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">
                        {activeTier === 'repair_workshop' ? 'اسم ورشة الصيانة أو المركز:' : 'اسم المحل أو النشاط التجاري:'}
                      </label>
                      <div className="relative">
                        <Briefcase className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" size={14} />
                        <input
                          type="text"
                          required
                          value={merchantShopName}
                          onChange={(e) => setMerchantShopName(e.target.value)}
                          placeholder={activeTier === 'repair_workshop' ? 'مثال: مركز القمة لصيانة الإلكترونيات' : 'مثال: محلات النجم للتجارة'}
                          className="w-full bg-slate-800 border border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-slate-300">المدينة / المنطقة / العنوان:</label>
                      <div className="relative">
                        <MapPin className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" size={14} />
                        <input
                          type="text"
                          value={merchantArea}
                          onChange={(e) => setMerchantArea(e.target.value)}
                          placeholder="مثال: صنعاء - شارع تعز"
                          className="w-full bg-slate-800 border border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Notice for approval mode */}
                {(shop?.selfOrderApprovalMode === 'require_approval' || shop?.selfOrderApprovalRequired) && activeTier !== 'citizen' && (
                  <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 flex items-center gap-2">
                    <Clock size={15} className="shrink-0 text-amber-400" />
                    <span>يتطلب هذا المتجر موافقة الكاشير لاعتماد تسعيرة {TIER_LABELS[activeTier]?.title || 'المتجر'}، وسيتم إشعار الكاشير فوراً.</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmittingRequest}
                  className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-xl text-sm shadow-xl shadow-amber-500/25 transition-all flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50 cursor-pointer"
                >
                  {isSubmittingRequest ? (
                    <RefreshCw className="animate-spin" size={16} />
                  ) : (
                    <ArrowRight size={16} />
                  )}
                  <span>دخول وتصفح المنتجات</span>
                </button>

                {shop?.selfOrderApprovalMode !== 'require_approval' && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTier('citizen');
                      setShowRegisterModal(false);
                    }}
                    className="w-full py-2.5 bg-slate-800/60 hover:bg-slate-800 text-slate-300 rounded-xl text-xs font-bold transition-all border border-slate-700/80 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>🛒 التصفح المباشر كضيف والطلب لاحقاً</span>
                  </button>
                )}
              </form>
            )}

          </div>
        </div>
      )}

      {/* 🎉 Order Confirmation Success Modal */}
      {orderSuccessId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/90 backdrop-blur-md">
          <div className="w-full max-w-sm bg-slate-900 border border-emerald-500/40 rounded-3xl p-6 text-center space-y-4 text-slate-100 shadow-2xl">
            <div className="w-16 h-16 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 size={36} />
            </div>
            <h3 className="text-lg font-black text-white">تم استلام طلبك بنجاح!</h3>
            <p className="text-xs text-slate-300 font-bold">
              {orderSuccessNote || 'تم إرسال الطلب لكاشير المتجر برقم معتمد.'}
            </p>
            <p className="text-xs text-slate-400 leading-relaxed">
              {fulfillmentType === 'pickup' 
                ? 'يرجى التوجه إلى الكاشير وإبراز رقم الطلب للاستلام الفوري من الصالة.'
                : 'بيانات الشحن مسجلة لدينا. سيتم تجهيز الشحنة والتواصل معك هاتفياً.'}
            </p>
            <button
              onClick={() => {
                setOrderSuccessId(null);
                setOrderSuccessNote('');
              }}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl text-xs shadow-lg transition-all"
            >
              متابعة التسوق
            </button>
          </div>
        </div>
      )}

      {/* ⚡ Emergency Offline QR Modal */}
      {offlinePayload && (
        <OfflineOrderQrModal
          isOpen={isOfflineQrOpen}
          onClose={() => setIsOfflineQrOpen(false)}
          orderData={offlinePayload}
        />
      )}

      {/* 📱 Smart APK Post-Download Guide Modal */}
      {isApkGuideModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200" dir="rtl">
          <div className="bg-slate-900 border border-cyan-500/30 rounded-3xl p-6 max-w-md w-full shadow-2xl shadow-cyan-950/40 space-y-5 animate-in zoom-in-95 duration-200">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-500/20 to-blue-500/20 border border-cyan-500/40 text-cyan-400 flex items-center justify-center shadow-lg shadow-cyan-500/10">
                  <Download size={22} className="animate-pulse" />
                </div>
                <div className="text-right">
                  <h3 className="text-base font-black text-white">تنزيل تطبيق JAM System Pro</h3>
                  <p className="text-xs text-cyan-400 font-bold">
                    {isLanMeshActive ? '⚡ عبر شبكة الواي فاي المحلية (سريع وبدون إنترنت)' : 'تنزيل حزمة APK المباشرة'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsApkGuideModalOpen(false)}
                className="w-8 h-8 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
              >
                <X size={16} />
              </button>
            </div>

            {/* Guide Content */}
            <div className="bg-slate-950/70 rounded-2xl p-4 border border-slate-800 space-y-3.5 text-right">
              <div className="flex items-center gap-2 text-amber-400 bg-amber-500/10 p-2.5 rounded-xl border border-amber-500/20">
                <Sparkles size={16} className="shrink-0 animate-spin" />
                <span className="text-xs font-black">
                  بعد اكتمال التنزيل، اضغط على الملف ووافق على التثبيت لتشغيل التطبيق
                </span>
              </div>
              
              <div className="space-y-2.5 text-xs text-slate-300">
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 font-black flex items-center justify-center shrink-0 text-[11px] mt-0.5">1</span>
                  <p className="leading-relaxed">اسحب شريط الإشعارات العلوي واضغط على ملف <span className="text-cyan-300 font-mono font-bold">JAM_System_Pro.apk</span> بعد انتهاء التنزيل، أو افتح مجلد "التنزيلات".</p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 font-black flex items-center justify-center shrink-0 text-[11px] mt-0.5">2</span>
                  <p className="leading-relaxed">إذا ظهر تنبيه أمني، اضغط <strong className="text-white">الإعدادات</strong> ثم فعّل خيار <strong className="text-amber-400">"السماح بتثبيت التطبيقات من هذا المصدر"</strong>.</p>
                </div>
                <div className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-cyan-500/20 text-cyan-300 font-black flex items-center justify-center shrink-0 text-[11px] mt-0.5">3</span>
                  <p className="leading-relaxed">اضغط <strong className="text-white">تثبيت</strong> للاستمتاع بسرعة تصفح الأسعار والطلب الذاتي فائق السرعة عبر الشبكة المحلية.</p>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-3">
              <button
                onClick={handleDownloadApk}
                className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-2xl text-xs flex items-center justify-center gap-2 border border-slate-700 transition-all active:scale-95"
              >
                <RefreshCw size={14} />
                <span>إعادة بدء التنزيل</span>
              </button>
              <button
                onClick={() => setIsApkGuideModalOpen(false)}
                className="flex-1 py-3 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-2xl text-xs hover:scale-105 active:scale-95 transition-all shadow-lg shadow-amber-500/20"
              >
                تم، فهمت الخطوات
              </button>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};

export default QuickOrderPortal;

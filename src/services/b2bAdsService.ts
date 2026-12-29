import {
  collection,
  doc,
  getDoc,
  setDoc,
  addDoc,
  deleteDoc,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  getDocs
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  AdVisibilityScope,
  CommercialTierLevel,
  canViewerSeeTargetedAd,
  getAllowedPublishTargetLevels,
  sanitizeTargetLevelsForPublisher,
  tierKeyToLevel
} from '../utils/commercialTierHierarchy';

export type ShopTier = 'importer' | 'mega_wholesale' | 'wholesale' | 'retailer' | 'customer';

export interface StoreAdConfig {
  storeId: string;
  storeName: string;
  canAdvertise: boolean;
  tier: ShopTier;
  tierLevel?: CommercialTierLevel;
  adSubscriptionExpiry?: string; // YYYY-MM-DD
  dailyAdsLimit: number;
  maxImagesPerAd: number;
  adDisplayDurationHours: number; // e.g. 24, 48, 72
  displaySchedule: 'always' | 'hourly' | 'business_hours' | 'custom';
  startHour?: number; // 0-23
  endHour?: number; // 0-23
  allowedTargetTiers: ShopTier[];
  updatedAt?: any;
}

export interface B2BProductAd {
  id?: string;
  storeId: string;
  storeName: string;
  storePhone?: string;
  publisherTier: ShopTier;
  publisherTierLevel?: CommercialTierLevel;
  productId?: string;
  productName: string;
  description: string;
  price: number;
  currency: string;
  availableStock?: number;
  images: string[];
  targetTiers: ShopTier[];
  allowedAudienceTiers?: CommercialTierLevel[];
  visibilityScope?: AdVisibilityScope;
  shareToAllCitizens?: boolean;
  displaySchedule: 'always' | 'hourly' | 'business_hours' | 'custom';
  createdAt: any;
  expiresAt: any;
  status: 'active' | 'paused' | 'expired';
  viewsCount?: number;
  clicksCount?: number;
  category?: string;
}

export function levelToShopTier(level: CommercialTierLevel): ShopTier {
  if (level === 1) return 'importer';
  if (level === 2) return 'mega_wholesale';
  if (level === 3) return 'wholesale';
  if (level === 5) return 'customer';
  return 'retailer';
}

/**
 * Returns strictly lower allowed target tiers based on the canonical 0..5 Commercial Hierarchy:
 * 1. Importer (مستورد, 1)       -> mega_wholesale (2), wholesale (3), retailer (4), customer (5)
 * 2. Mega-Wholesale (جملة الجملة, 2) -> wholesale (3), retailer (4), customer (5)
 * 3. Wholesale (جملة, 3)        -> retailer (4), customer (5)
 * 4. Retailer (تجزئة, 4)        -> customer (5) ONLY (never other merchants!)
 */
export function getDefaultAllowedTargetTiers(tier: ShopTier): ShopTier[] {
  const pubLevel = tierKeyToLevel(tier);
  return getAllowedPublishTargetLevels(pubLevel).map(levelToShopTier);
}

/**
 * Checks if a given viewer (merchant tier or citizen) can see an ad under strict descending hierarchy.
 * Guarantees:
 * - No competitor in the same tier ever sees the ad.
 * - No upper tier ever sees a lower tier's ad.
 * - Retail citizen ads respect `linked_customers` vs `all_citizens` ("مشاركة للجميع").
 */
export function isAdVisibleToViewer(
  ad: B2BProductAd,
  viewerTier: ShopTier,
  viewerStoreId?: string,
  linkedShopIds: string[] = []
): boolean {
  // 1. Expiration check
  if (ad.expiresAt) {
    const expDate = ad.expiresAt.toDate ? ad.expiresAt.toDate() : new Date(ad.expiresAt);
    if (new Date() > expDate) return false;
  }

  // 2. Display schedule check
  const now = new Date();
  const currentHour = now.getHours();

  if (ad.displaySchedule === 'business_hours') {
    if (currentHour < 8 || currentHour >= 22) return false;
  } else if (ad.displaySchedule === 'hourly') {
    const minutes = now.getMinutes();
    if (minutes > 35) return false;
  }

  // 3. Strict 5-tier descending visibility check
  const viewerLevel = tierKeyToLevel(viewerTier);
  return canViewerSeeTargetedAd(ad, viewerLevel, viewerStoreId, linkedShopIds);
}

/**
 * Fetch a store's advertising configuration from Firestore.
 */
export async function getStoreAdConfig(storeId: string): Promise<StoreAdConfig> {
  if (!storeId) {
    return createDefaultConfig(storeId, 'متجر غير معروف', 'retailer');
  }

  try {
    const ref = doc(db, 'b2b_ad_configs', storeId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const cfg = snap.data() as StoreAdConfig;
      const resolvedTier = cfg.tier || 'retailer';
      const pubLevel = tierKeyToLevel(resolvedTier);
      return {
        ...cfg,
        tier: resolvedTier,
        tierLevel: pubLevel,
        canAdvertise: resolvedTier === 'retailer' ? true : cfg.canAdvertise,
        allowedTargetTiers: sanitizeTargetLevelsForPublisher(pubLevel, cfg.allowedTargetTiers).map(levelToShopTier)
      };
    }

    const userRef = doc(db, 'users', storeId);
    const userSnap = await getDoc(userRef);
    let tier: ShopTier = 'retailer';
    let sName = 'المتجر';

    if (userSnap.exists()) {
      const uData = userSnap.data();
      sName = uData.shopName || uData.name || 'المتجر';
      const level = tierKeyToLevel(
        uData.tierLevel ?? uData.businessTier ?? uData.businessType ?? uData.trade_role ?? 'retailer'
      );
      tier = levelToShopTier(level === 0 ? 1 : level);

      if (uData.b2bAdsConfig) {
        const merged = {
          ...createDefaultConfig(storeId, sName, tier),
          ...uData.b2bAdsConfig,
          tier
        };
        merged.allowedTargetTiers = sanitizeTargetLevelsForPublisher(
          tierKeyToLevel(tier),
          merged.allowedTargetTiers
        ).map(levelToShopTier);
        return merged;
      }
    }

    return createDefaultConfig(storeId, sName, tier);
  } catch (error) {
    console.warn('Error reading store ad config:', error);
    return createDefaultConfig(storeId, 'المتجر', 'retailer');
  }
}

function createDefaultConfig(storeId: string, storeName: string, tier: ShopTier): StoreAdConfig {
  const pubLevel = tierKeyToLevel(tier);
  return {
    storeId,
    storeName,
    // Retailers can publish citizen offers/ads (strictly to citizens only); upper tiers publish B2B/B2C downward
    canAdvertise: true,
    tier,
    tierLevel: pubLevel,
    adSubscriptionExpiry: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    dailyAdsLimit: tier === 'importer' ? 10 : tier === 'mega_wholesale' ? 6 : tier === 'wholesale' ? 4 : 3,
    maxImagesPerAd: tier === 'importer' ? 4 : 2,
    adDisplayDurationHours: 48,
    displaySchedule: 'always',
    allowedTargetTiers: getDefaultAllowedTargetTiers(tier)
  };
}

/**
 * Save store advertising permissions & configuration.
 */
export async function saveStoreAdConfig(storeId: string, config: Partial<StoreAdConfig>): Promise<void> {
  if (!storeId) return;

  const targetRef = doc(db, 'b2b_ad_configs', storeId);
  const data = {
    ...config,
    storeId,
    updatedAt: serverTimestamp()
  };

  await setDoc(targetRef, data, { merge: true });

  try {
    const userRef = doc(db, 'users', storeId);
    await setDoc(userRef, { b2bAdsConfig: data }, { merge: true });
  } catch {}

  try {
    const shopRef = doc(db, 'shops', storeId);
    await setDoc(shopRef, { b2bAdsConfig: data }, { merge: true });
  } catch {}
}

/**
 * Check how many ads the store has published today.
 */
export async function getTodayPublishedAdsCount(storeId: string): Promise<number> {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const adsRef = collection(db, 'b2b_product_ads');
    const q = query(
      adsRef,
      where('storeId', '==', storeId),
      where('createdAt', '>=', Timestamp.fromDate(today)),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.size;
  } catch {
    return 0;
  }
}

/**
 * Publish a new Hierarchical Targeted Product Advertisement (B2B downward OR Retailer->Citizen).
 */
export async function publishB2BProductAd(
  adData: Omit<B2BProductAd, 'id' | 'createdAt' | 'expiresAt' | 'status'>,
  durationHours = 48
): Promise<{ success: boolean; message: string; adId?: string }> {
  try {
    const config = await getStoreAdConfig(adData.storeId);
    const publisherTier: ShopTier = config.tier || adData.publisherTier || 'retailer';
    const publisherTierLevel = tierKeyToLevel(publisherTier);
    const isRetailer = publisherTierLevel === 4;

    if (!isRetailer && !config.canAdvertise) {
      return {
        success: false,
        message: 'عذراً، ميزة الإعلانات التجارية غير مفعلة لهذا المحل حالياً. يرجى مراجعة إدارة المنظومة للتفعيل.'
      };
    }

    if (!isRetailer && config.adSubscriptionExpiry) {
      const expDate = new Date(config.adSubscriptionExpiry);
      expDate.setHours(23, 59, 59, 999);
      if (new Date() > expDate) {
        return {
          success: false,
          message: 'عذراً، انتهت صلاحية اشتراك باقة الإعلانات الخاصة بهذا المحل. يرجى تجديد الاشتراك مع الإدارة.'
        };
      }
    }

    const todayCount = await getTodayPublishedAdsCount(adData.storeId);
    if (todayCount >= config.dailyAdsLimit) {
      return {
        success: false,
        message: `لقد استنفدت الحد اليومي المسموح به لنشر الإعلانات (${config.dailyAdsLimit} إعلانات يومياً). يمكنك إضافة إعلان جديد غداً.`
      };
    }

    // Strictly sanitize target tiers so NO publisher can target same or upper tiers
    const requested =
      isRetailer
        ? [5 as CommercialTierLevel]
        : adData.allowedAudienceTiers?.length
          ? adData.allowedAudienceTiers
          : adData.targetTiers?.length
            ? adData.targetTiers
            : config.allowedTargetTiers;

    const allowedAudienceTiers = sanitizeTargetLevelsForPublisher(publisherTierLevel, requested);
    const sanitizedTargetTiers = allowedAudienceTiers.map(levelToShopTier);

    const visibilityScope: AdVisibilityScope = isRetailer
      ? adData.shareToAllCitizens || adData.visibilityScope === 'all_citizens'
        ? 'all_citizens'
        : 'linked_customers'
      : 'b2b_lower_tiers';

    const effectiveHours = config.adDisplayDurationHours || durationHours || 48;
    const expiresAt = new Date(Date.now() + effectiveHours * 60 * 60 * 1000);

    const payload: any = {
      ...adData,
      publisherTier,
      publisherTierLevel,
      targetTiers: sanitizedTargetTiers,
      allowedAudienceTiers,
      visibilityScope,
      shareToAllCitizens: visibilityScope === 'all_citizens',
      createdAt: serverTimestamp(),
      expiresAt: Timestamp.fromDate(expiresAt),
      status: 'active',
      viewsCount: 0,
      clicksCount: 0,
      displaySchedule: adData.displaySchedule || config.displaySchedule || 'always'
    };

    const docRef = await addDoc(collection(db, 'b2b_product_ads'), payload);
    return {
      success: true,
      message: isRetailer
        ? visibilityScope === 'all_citizens'
          ? '🌐 تم نشر العرض ومشاركته للجميع (كافة المواطنين في Store Pro) بنجاح!'
          : '🔒 تم نشر العرض لزبائن محلك المرتبطين في Store Pro بنجاح!'
        : 'تم نشر الإعلان الهرمي بنجاح، وسيظهر للطبقات الأدنى المستهدفة فورياً!',
      adId: docRef.id
    };
  } catch (error: any) {
    console.error('Failed to publish hierarchical ad:', error);
    return {
      success: false,
      message: `فشل نشر الإعلان: ${error.message || 'خطأ غير معروف'}`
    };
  }
}

/**
 * Delete a B2B/B2C Product Ad.
 */
export async function deleteB2BProductAd(adId: string): Promise<void> {
  if (!adId) return;
  await deleteDoc(doc(db, 'b2b_product_ads', adId));
}

function getAdCreatedMs(ad: B2BProductAd): number {
  const c = ad.createdAt;
  if (!c) return 0;
  if (typeof c.toMillis === 'function') return c.toMillis();
  if (typeof c.toDate === 'function') return c.toDate().getTime();
  if (typeof c === 'number') return c;
  const parsed = Date.parse(String(c));
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Real-time subscription to active hierarchical ads visible to a viewing merchant tier.
 */
export function subscribeToActiveB2BAds(
  viewerTier: ShopTier,
  callback: (ads: B2BProductAd[]) => void,
  viewerStoreId?: string
): () => void {
  const adsRef = collection(db, 'b2b_product_ads');
  const q = query(
    adsRef,
    where('status', '==', 'active'),
    limit(100)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: B2BProductAd[] = [];
      snapshot.docs.forEach((d) => {
        const data = d.data() as any;
        const ad: B2BProductAd = {
          id: d.id,
          ...data
        };
        if (isAdVisibleToViewer(ad, viewerTier, viewerStoreId)) {
          list.push(ad);
        }
      });
      list.sort((a, b) => getAdCreatedMs(b) - getAdCreatedMs(a));
      callback(list);
    },
    (err) => {
      console.warn('B2B Ads subscription notice:', err);
      callback([]);
    }
  );
}

/**
 * Real-time subscription for Store Pro Citizens (Tier 5):
 * Receives:
 * - Active ads from Importers (1), Mega-Wholesalers (2), and Wholesalers (3) targeting Citizens (5)
 * - Active ads from Retailers (4) where either `visibilityScope === 'all_citizens'` ("مشاركة للجميع")
 *   OR `storeId` is in the citizen's `linkedShopIds`.
 */
export function subscribeToCitizenTargetedAds(
  linkedShopIds: string[],
  callback: (ads: B2BProductAd[]) => void
): () => void {
  const adsRef = collection(db, 'b2b_product_ads');
  const q = query(
    adsRef,
    where('allowedAudienceTiers', 'array-contains', 5),
    limit(80)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: B2BProductAd[] = [];
      snapshot.docs.forEach((d) => {
        const ad = { id: d.id, ...(d.data() as any) } as B2BProductAd;
        if (ad.status === 'active' && isAdVisibleToViewer(ad, 'customer', undefined, linkedShopIds)) {
          list.push(ad);
        }
      });
      list.sort((a, b) => getAdCreatedMs(b) - getAdCreatedMs(a));
      callback(list);
    },
    (err) => {
      console.warn('Citizen targeted ads subscription notice:', err);
      callback([]);
    }
  );
}

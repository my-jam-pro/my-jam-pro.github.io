/**
 * commercialTierHierarchy.ts
 * =========================================================================
 * Phase 2 Architecture: Unified 6-Level Commercial Tier Hierarchy (0..5)
 *
 * Hierarchy Order (Top -> Bottom):
 *   0: superadmin     — مالك المشروع (Super Admin / Owner)
 *   1: importer       — تاجر مستورد / وكيل (Importer)
 *   2: mega_wholesale — تاجر جملة الجملة (Sub-Distributor / Super Wholesaler)
 *   3: wholesaler     — تاجر جملة (Wholesaler)
 *   4: retailer       — تاجر تجزئة (Retailer)
 *   5: customer       — مواطن / زبون (End Customer — Store Pro)
 *
 * Strict Descending Visibility & Advertising Rules:
 *   - Any ad/offer published by tier P is ONLY visible to tiers V where V > P.
 *   - Importer (1)       -> publishes to [2, 3, 4, 5]
 *   - Mega Wholesale (2) -> publishes to [3, 4, 5]
 *   - Wholesaler (3)     -> publishes to [4, 5] (NEVER to other wholesalers or upper tiers)
 *   - Retailer (4)       -> publishes to [5] ONLY (linked customers OR "مشاركة للجميع" for all citizens)
 *   - Customer (5)       -> cannot publish commercial ads; reads eligible offers & ads in Store Pro.
 */

export type CommercialTierLevel = 0 | 1 | 2 | 3 | 4 | 5;

export type CommercialTierKey =
  | 'superadmin'
  | 'importer'
  | 'mega_wholesale'
  | 'wholesaler'
  | 'retailer'
  | 'customer';

export type AdVisibilityScope =
  | 'b2b_lower_tiers'
  | 'linked_customers'
  | 'all_citizens';

export interface CommercialTierDescriptor {
  level: CommercialTierLevel;
  key: CommercialTierKey;
  legacyAdKey: 'importer' | 'mega_wholesale' | 'wholesale' | 'retailer' | 'customer' | 'superadmin';
  labelAr: string;
  shortLabelAr: string;
  badgeEmoji: string;
  colorClass: string;
  allowedPublishTargets: CommercialTierLevel[];
  allowedBuyFrom: CommercialTierLevel[];
  canPublishB2B: boolean;
  canSellToMerchants: boolean;
}

export const COMMERCIAL_TIERS: Record<CommercialTierLevel, CommercialTierDescriptor> = {
  0: {
    level: 0,
    key: 'superadmin',
    legacyAdKey: 'superadmin',
    labelAr: 'مالك المشروع (الإدارة العليا)',
    shortLabelAr: 'المالك الأعلى',
    badgeEmoji: '👑',
    colorClass: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
    allowedPublishTargets: [1, 2, 3, 4, 5],
    allowedBuyFrom: [1, 2, 3, 4],
    canPublishB2B: true,
    canSellToMerchants: true
  },
  1: {
    level: 1,
    key: 'importer',
    legacyAdKey: 'importer',
    labelAr: 'تاجر مستورد / وكيل',
    shortLabelAr: 'مستورد',
    badgeEmoji: '🚢',
    colorClass: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    allowedPublishTargets: [2, 3, 4, 5],
    allowedBuyFrom: [1],
    canPublishB2B: true,
    canSellToMerchants: true
  },
  2: {
    level: 2,
    key: 'mega_wholesale',
    legacyAdKey: 'mega_wholesale',
    labelAr: 'تاجر جملة الجملة',
    shortLabelAr: 'جملة الجملة',
    badgeEmoji: '🏛️',
    colorClass: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
    allowedPublishTargets: [3, 4, 5],
    allowedBuyFrom: [1],
    canPublishB2B: true,
    canSellToMerchants: true
  },
  3: {
    level: 3,
    key: 'wholesaler',
    legacyAdKey: 'wholesale',
    labelAr: 'تاجر جملة',
    shortLabelAr: 'جملة',
    badgeEmoji: '📦',
    colorClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    allowedPublishTargets: [4, 5],
    allowedBuyFrom: [1, 2],
    canPublishB2B: true,
    canSellToMerchants: true
  },
  4: {
    level: 4,
    key: 'retailer',
    legacyAdKey: 'retailer',
    labelAr: 'تاجر تجزئة',
    shortLabelAr: 'تجزئة',
    badgeEmoji: '🏪',
    colorClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
    allowedPublishTargets: [5],
    allowedBuyFrom: [1, 2, 3],
    canPublishB2B: false,
    canSellToMerchants: false
  },
  5: {
    level: 5,
    key: 'customer',
    legacyAdKey: 'customer',
    labelAr: 'مواطن / زبون (Store Pro)',
    shortLabelAr: 'مواطنين / زبائن',
    badgeEmoji: '👤',
    colorClass: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
    allowedPublishTargets: [],
    allowedBuyFrom: [1, 2, 3, 4],
    canPublishB2B: false,
    canSellToMerchants: false
  }
};

const MASTER_OWNER_EMAILS = ['a777503191@gmail.com', 'a777503191@jam-pro.net', 'system@jam-pro.net'];

function normToken(v: unknown): string {
  return String(v || '').trim().toLowerCase();
}

export function tierLevelToKey(level: CommercialTierLevel): CommercialTierKey {
  return COMMERCIAL_TIERS[level]?.key || 'retailer';
}

export function tierKeyToLevel(key: string | number | undefined | null): CommercialTierLevel {
  if (typeof key === 'number' && key >= 0 && key <= 5) {
    return key as CommercialTierLevel;
  }
  const t = normToken(key);
  if (!t) return 4;

  if (t === '0' || t === 'superadmin' || t === 'super_admin' || t === 'master_owner' || t === 'developer') return 0;
  if (t === '1' || t === 'importer' || t === 'main_importer' || t === 'agency' || t.includes('مستورد') || t.includes('وكيل')) return 1;
  if (
    t === '2' ||
    t === 'mega_wholesale' ||
    t === 'master_wholesale' ||
    t === 'master_wholesaler' ||
    t === 'wholesale_master' ||
    t === 'wholesale_wholesale' ||
    t === 'sub_distributor' ||
    t === 'large_distributor' ||
    t === 'grand_wholesale' ||
    t.includes('جملة الجملة')
  ) {
    return 2;
  }
  if (
    t === '3' ||
    t === 'wholesaler' ||
    t === 'wholesale' ||
    t === 'distributor' ||
    t === 'supplier' ||
    t === 'jumla' ||
    t.includes('جملة')
  ) {
    return 3;
  }
  if (
    t === '5' ||
    t === 'customer' ||
    t === 'customers' ||
    t === 'citizen' ||
    t === 'citizens' ||
    t === 'client' ||
    t === 'individual' ||
    t === 'retail_customer' ||
    t === 'retail_customers' ||
    t === 'b2c_client' ||
    t.includes('مواطن') ||
    t.includes('زبون') ||
    t.includes('أفراد')
  ) {
    return 5;
  }
  return 4;
}

/**
 * Resolves the canonical commercial tier level (0..5) for any user profile, shop settings, or role string.
 */
export function resolveCommercialTierLevel(
  profileOrRole?: any,
  shopSettings?: any
): CommercialTierLevel {
  if (typeof profileOrRole === 'number' && profileOrRole >= 0 && profileOrRole <= 5) {
    return profileOrRole as CommercialTierLevel;
  }
  if (typeof profileOrRole === 'string') {
    return tierKeyToLevel(profileOrRole);
  }
  if (!profileOrRole && !shopSettings) return 4;

  const email = normToken(profileOrRole?.email);
  const role = normToken(profileOrRole?.role || profileOrRole?.userRole);
  if (
    role === 'superadmin' ||
    role === 'super_admin' ||
    role === 'master_owner' ||
    profileOrRole?.isSuperAdmin === true ||
    MASTER_OWNER_EMAILS.includes(email)
  ) {
    return 0;
  }

  if (role === 'customer' || role === 'client' || role === 'retail_customer' || role === 'b2c_client' || role === 'citizen') {
    return 5;
  }

  const explicitLevel = Number(
    profileOrRole?.tierLevel ??
    shopSettings?.tierLevel ??
    profileOrRole?.merchantLevel ??
    shopSettings?.merchantLevel
  );
  if (Number.isInteger(explicitLevel) && explicitLevel >= 0 && explicitLevel <= 5) {
    return explicitLevel as CommercialTierLevel;
  }

  // Check explicit account prefix (`m_` = importer, `j_` = mega_wholesale, `g_` = wholesaler, `t_` = retailer)
  const username = normToken(
    profileOrRole?.prefixedUsername || profileOrRole?.username || profileOrRole?.accountCode || ''
  );
  if (username.startsWith('m_')) return 1;
  if (username.startsWith('j_')) return 2;
  if (username.startsWith('g_')) return 3;
  if (username.startsWith('t_')) return 4;

  // Check explicit tier/type fields across profile and shop settings
  const candidates = [
    profileOrRole?.businessTier,
    profileOrRole?.businessType,
    profileOrRole?.merchantTier,
    profileOrRole?.accountTier,
    profileOrRole?.shopTier,
    profileOrRole?.ownerBusinessTier,
    profileOrRole?.trade_role,
    profileOrRole?.tier,
    shopSettings?.businessTier,
    shopSettings?.businessType,
    shopSettings?.merchantTier,
    shopSettings?.shopTier,
    role
  ].filter(Boolean);

  for (const c of candidates) {
    const token = normToken(c);
    if (!token || token === 'owner' || token === 'manager' || token === 'admin' || token === 'cashier' || token === 'staff' || token === 'employee' || token === 'engineer' || token === 'warehouse' || token === 'accountant' || token === 'treasury') {
      continue;
    }
    return tierKeyToLevel(token);
  }

  return 4;
}

export function getTierDescriptor(levelOrProfile: CommercialTierLevel | any, shopSettings?: any): CommercialTierDescriptor {
  const level =
    typeof levelOrProfile === 'number'
      ? (levelOrProfile as CommercialTierLevel)
      : resolveCommercialTierLevel(levelOrProfile, shopSettings);
  return COMMERCIAL_TIERS[level] || COMMERCIAL_TIERS[4];
}

/**
 * Returns the strictly lower tier levels that a publisher of `publisherLevel` is allowed to target.
 */
export function getAllowedPublishTargetLevels(publisherLevel: CommercialTierLevel): CommercialTierLevel[] {
  return [...(COMMERCIAL_TIERS[publisherLevel]?.allowedPublishTargets || [])];
}

/**
 * Returns true if `publisherLevel` is allowed to sell/publish products or ads to `targetLevel`.
 * Strict rule: targetLevel MUST be strictly below publisherLevel (targetLevel > publisherLevel).
 */
export function canTierPublishTo(
  publisherLevel: CommercialTierLevel,
  targetLevel: CommercialTierLevel
): boolean {
  if (publisherLevel === 0) return targetLevel >= 1 && targetLevel <= 5;
  if (publisherLevel >= 5) return false;
  if (publisherLevel === 4) return targetLevel === 5;
  return targetLevel > publisherLevel && targetLevel <= 5;
}

/**
 * Returns true if `buyerLevel` is allowed to buy/order from `supplierLevel`.
 */
export function canTierBuyFrom(
  buyerLevel: CommercialTierLevel,
  supplierLevel: CommercialTierLevel
): boolean {
  if (buyerLevel === 0) return true;
  if (buyerLevel === 1) return supplierLevel === 1;
  return supplierLevel >= 1 && supplierLevel < buyerLevel;
}

/**
 * Enforces strict hierarchy by stripping any requested target tier that is equal to or above `publisherLevel`.
 */
export function sanitizeTargetLevelsForPublisher(
  publisherLevel: CommercialTierLevel,
  requestedLevels?: (CommercialTierLevel | string)[]
): CommercialTierLevel[] {
  const allowed = getAllowedPublishTargetLevels(publisherLevel);
  if (!requestedLevels || requestedLevels.length === 0) {
    return allowed;
  }
  const normalized = requestedLevels
    .map((lvl) => tierKeyToLevel(lvl))
    .filter((lvl) => allowed.includes(lvl));

  const unique = Array.from(new Set(normalized)).sort((a, b) => a - b) as CommercialTierLevel[];
  return unique.length > 0 ? unique : allowed;
}

/**
 * Canonical visibility evaluator for Hierarchical Targeted Ads & Offers.
 * - SuperAdmin (0) and the publishing shop itself always see the ad for management.
 * - Any other viewer MUST be strictly lower in the commercial hierarchy (`viewerLevel > publisherTierLevel`)
 *   AND included in `allowedAudienceTiers`.
 * - For Retailer (4) citizen ads:
 *   * `visibilityScope === 'all_citizens'` ("مشاركة للجميع") -> visible to ALL citizens (5).
 *   * `visibilityScope === 'linked_customers'` -> visible ONLY to citizens linked to `storeId`.
 */
export function canViewerSeeTargetedAd(
  ad: {
    storeId?: string;
    publisherTierLevel?: number;
    publisherTier?: string;
    allowedAudienceTiers?: number[];
    targetTiers?: string[];
    visibilityScope?: AdVisibilityScope;
    shareToAllCitizens?: boolean;
  },
  viewerLevel: CommercialTierLevel,
  viewerStoreId?: string,
  linkedShopIds: string[] = []
): boolean {
  if (!ad) return false;

  // SuperAdmin or the ad's own store can always view/manage it
  if (viewerLevel === 0) return true;
  if (viewerStoreId && ad.storeId && viewerStoreId === ad.storeId) return true;

  const publisherLevel: CommercialTierLevel =
    typeof ad.publisherTierLevel === 'number' && ad.publisherTierLevel >= 0 && ad.publisherTierLevel <= 5
      ? (ad.publisherTierLevel as CommercialTierLevel)
      : tierKeyToLevel(ad.publisherTier || 'wholesaler');

  // Core strict hierarchy law: viewer MUST be strictly below publisher
  if (viewerLevel <= publisherLevel) {
    return false;
  }

  // Derive normalized numeric audience list (supports both new numeric and legacy string targetTiers)
  const audienceLevels: CommercialTierLevel[] =
    Array.isArray(ad.allowedAudienceTiers) && ad.allowedAudienceTiers.length > 0
      ? sanitizeTargetLevelsForPublisher(publisherLevel, ad.allowedAudienceTiers as CommercialTierLevel[])
      : Array.isArray(ad.targetTiers) && ad.targetTiers.length > 0
      ? sanitizeTargetLevelsForPublisher(publisherLevel, ad.targetTiers)
      : getAllowedPublishTargetLevels(publisherLevel);

  if (!audienceLevels.includes(viewerLevel)) {
    return false;
  }

  // Retailer (4) -> Citizen (5) visibility scope rule ("مشاركة للجميع" vs "زبائني المرتبطين فقط")
  if (publisherLevel === 4 && viewerLevel === 5) {
    const isPublicForAllCitizens =
      ad.visibilityScope === 'all_citizens' || ad.shareToAllCitizens === true;
    if (isPublicForAllCitizens) {
      return true;
    }
    return Boolean(ad.storeId && linkedShopIds.includes(ad.storeId));
  }

  return true;
}

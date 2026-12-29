/**
 * JAM System Pro 2026 - Unified 5-Tier B2B/B2C Commercial Hierarchy Engine (Phase 2)
 *
 * Canonical Hierarchy Levels (0..5):
 *   - Level 0: Super Admin / Master Owner (مالك المشروع)
 *   - Level 1: Importer / Agency (تاجر مستورد / وكيل)
 *   - Level 2: Mega Wholesaler / Sub-Distributor (تاجر جملة الجملة)
 *   - Level 3: Wholesaler (تاجر جملة)
 *   - Level 4: Retailer (تاجر تجزئة)
 *   - Level 5: Citizen / End Customer (مواطن / زبون — Store Pro)
 *
 * Descending Visibility & Trade Law:
 *   - Suppliers sell & publish strictly DOWNWARDS (`targetLevel > publisherLevel`).
 *   - Buyers order strictly UPWARDS from linked upper-tier suppliers (`supplierLevel < buyerLevel`).
 *   - Retailer (4) buys from [1, 2, 3] and sells/publishes ONLY to Citizens (5).
 */

import {
  CommercialTierLevel,
  canTierBuyFrom,
  canTierPublishTo,
  tierKeyToLevel,
  COMMERCIAL_TIERS
} from './commercialTierHierarchy';

export type TraderTierRole = 'importer' | 'mega_wholesale' | 'distributor' | 'wholesaler' | 'retailer';

export const TIER_HIERARCHY_MAP: Record<string, number> = {
  superadmin: 0,
  super_admin: 0,
  master_owner: 0,

  // Level 1 — Importer / Agency
  importer: 1,
  main_importer: 1,
  agency: 1,

  // Level 2 — Mega Wholesaler / Sub-Distributor
  mega_wholesale: 2,
  master_wholesale: 2,
  master_wholesaler: 2,
  wholesale_master: 2,
  sub_distributor: 2,
  large_distributor: 2,
  grand_wholesale: 2,

  // Level 3 — Wholesaler
  wholesaler: 3,
  wholesale: 3,
  distributor: 3,
  supplier: 3,

  // Level 4 — Retailer
  retailer: 4,
  retail: 4,
  manager: 4,
  owner: 4,
  cashier: 4,

  // Level 5 — Citizen / Customer
  customer: 5,
  citizen: 5,
  client: 5,
  individual: 5
};

export const TIER_NAMES_AR: Record<number, string> = {
  0: COMMERCIAL_TIERS[0].labelAr,
  1: COMMERCIAL_TIERS[1].labelAr,
  2: COMMERCIAL_TIERS[2].labelAr,
  3: COMMERCIAL_TIERS[3].labelAr,
  4: COMMERCIAL_TIERS[4].labelAr,
  5: COMMERCIAL_TIERS[5].labelAr
};

/**
 * Gets canonical numerical hierarchy level (0..5) for a user role or tier string.
 */
export function getHierarchyLevel(roleOrLevel: string | number | undefined): number {
  if (typeof roleOrLevel === 'number' && roleOrLevel >= 0 && roleOrLevel <= 5) return roleOrLevel;
  if (!roleOrLevel) return 4;
  return tierKeyToLevel(roleOrLevel);
}

/**
 * Validates whether a buyer of `buyerRoleOrLevel` is allowed to view/order from a supplier of `supplierRoleOrLevel`.
 * Follows the exact 5-tier descending rule:
 * - Retailer (4) can order from Importer (1), Mega-Wholesaler (2), or Wholesaler (3).
 * - Wholesaler (3) can order from Importer (1) or Mega-Wholesaler (2).
 * - Mega-Wholesaler (2) can order from Importer (1).
 * - Importer (1) can trade with peer Importers (1).
 */
export function isAllowedTierGap(
  buyerRoleOrLevel: string | number,
  supplierRoleOrLevel: string | number
): boolean {
  if (buyerRoleOrLevel === 'superadmin' || buyerRoleOrLevel === 'admin' || buyerRoleOrLevel === 0) {
    return true;
  }
  const buyerLevel = getHierarchyLevel(buyerRoleOrLevel) as CommercialTierLevel;
  const supplierLevel = getHierarchyLevel(supplierRoleOrLevel) as CommercialTierLevel;
  return canTierBuyFrom(buyerLevel, supplierLevel);
}

/**
 * Validates whether a publisher can sell or publish ads/products to a target tier.
 */
export function isAllowedPublishTarget(
  publisherRoleOrLevel: string | number,
  targetRoleOrLevel: string | number
): boolean {
  const pubLevel = getHierarchyLevel(publisherRoleOrLevel) as CommercialTierLevel;
  const targetLevel = getHierarchyLevel(targetRoleOrLevel) as CommercialTierLevel;
  return canTierPublishTo(pubLevel, targetLevel);
}

/**
 * Filters supplier list strictly by:
 * 1. Active connection present
 * 2. Not blocked
 * 3. Not mock/demo data
 * 4. Strictly upper tier (`supplierLevel < buyerLevel`, or peer Importers)
 */
export function filterConnectedSuppliersByTier(
  buyerRoleOrLevel: string | number,
  connectedSuppliers: any[]
): any[] {
  if (buyerRoleOrLevel === 'superadmin' || buyerRoleOrLevel === 'admin' || buyerRoleOrLevel === 0) {
    return (connectedSuppliers || []).filter(
      (s) => s && (s.status === 'active' || s.status === 'connected') && !s.isDemo && !s.id?.includes('DEMO')
    );
  }
  const buyerLevel = getHierarchyLevel(buyerRoleOrLevel) as CommercialTierLevel;

  return (connectedSuppliers || []).filter((supplier) => {
    // 1. Purge mock/demo data
    if (!supplier || supplier.isDemo || supplier.supplierId?.includes('DEMO') || supplier.id?.includes('DEMO')) {
      return false;
    }

    // 2. Check active connection status
    const isConnectionActive =
      supplier.status === 'active' || supplier.status === 'connected' || supplier.status === 'approved';
    const isBlocked = supplier.status === 'blocked' || supplier.permissions?.is_blocked === true;
    if (!isConnectionActive || isBlocked) {
      return false;
    }

    // 3. Enforce strict upper-tier supplier law
    const supplierLevel = getHierarchyLevel(
      supplier.tierLevel ??
        supplier.hierarchyLevel ??
        supplier.supplierTier ??
        supplier.supplierRole ??
        supplier.businessType ??
        supplier.role ??
        'wholesaler'
    ) as CommercialTierLevel;

    return canTierBuyFrom(buyerLevel, supplierLevel);
  });
}

/**
 * Sanity check if a product is allowed to be viewed or purchased by buyer.
 */
export function isProductTierAllowed(
  buyerRoleOrLevel: string | number,
  productWholesalerRoleOrLevel: string | number,
  productWholesalerId: string,
  connectedSuppliers: any[]
): boolean {
  const allowedSuppliers = filterConnectedSuppliersByTier(buyerRoleOrLevel, connectedSuppliers);
  const isLinked = allowedSuppliers.some((s) => s.supplierId === productWholesalerId || s.id === productWholesalerId);
  if (!isLinked) return false;

  return isAllowedTierGap(buyerRoleOrLevel, productWholesalerRoleOrLevel);
}

/**
 * Dynamic Tier Pricing Calculation
 * Calculates adjusted B2B wholesale price according to customer tier/discount percentage.
 */
export function calculateTierPrice(
  basePrice: number,
  customDiscountPercent: number = 0,
  minAllowedMargin: number = 0
): number {
  const numPrice = Number(basePrice) || 0;
  if (numPrice <= 0) return 0;

  const discountFactor = Math.min(100, Math.max(0, Number(customDiscountPercent) || 0)) / 100;
  const discounted = numPrice * (1 - discountFactor);

  return Math.max(minAllowedMargin, Math.round(discounted));
}

/**
 * Cost Price Masking Security Utility
 * Strips supplier purchase cost prices and margin stats from B2B items before sending to buyer views.
 */
export function sanitizeCatalogItemForBuyer<T extends Record<string, any>>(item: T): T {
  if (!item) return item;
  const sanitized = { ...item };

  delete sanitized.cost;
  delete sanitized.costPrice;
  delete sanitized.buyPrice;
  delete sanitized.supplierCost;
  delete sanitized.profitMargin;
  delete sanitized.internalMargin;

  return sanitized;
}

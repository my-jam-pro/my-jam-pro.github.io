import {
  CommercialTierDescriptor,
  CommercialTierLevel,
  getTierDescriptor,
  resolveCommercialTierLevel,
  COMMERCIAL_TIERS
} from './commercialTierHierarchy';
import {
  CanonicalStaffRole,
  getStaffRoleMeta,
  isNavItemAllowedForStaff,
  resolveCanonicalStaffRole
} from './staffRolesRbac';
import { isModuleAutoHidden, isProjectMasterOwner } from './businessPermissions';

/**
 * Phase 5: Internal Dual-Pillar Workspace Architecture for Jam Store
 *
 * Pillar A ('erp'): القسم المحاسبي الخاص (ERP & POS)
 *   - المبيعات، المشتريات، المخزون، الصيانة، الفائض والعجز، الزبائن، الموظفين، التقارير، إعدادات المتجر
 *
 * Pillar B ('b2b'): قسم السوق والربط (B2B Hub)
 *   - سوق الطلبات والشراء، نشر العروض، الإعلانات الهرمية، مكاتب الأمانات والتوصيل، الدردشة بين التجار
 */
export type JamWorkspacePillar = 'all' | 'erp' | 'b2b';

export const WORKSPACE_PILLAR_STORAGE_KEY = 'jam_store_workspace_pillar_v5';
export const WORKSPACE_PILLAR_EVENT = 'jam:workspace-pillar-changed';

const B2B_NAV_IDS = new Set<string>([
  'market',
  'open-demand',
  'orders',
  'wholesale-pos',
  'operations-customers',
  'reels-manager',
  'delivery',
  'chat',
  'notifications-center'
]);

const B2B_ROUTE_PREFIXES: string[] = [
  '/market',
  '/smart-commerce',
  '/open-demand',
  '/orders',
  '/wholesale-pos',
  '/operations-customers',
  '/reels-manager',
  '/delivery',
  '/chat',
  '/notifications-center'
];

export function getNavItemPillar(navId: string): 'erp' | 'b2b' {
  const clean = String(navId || '').trim().toLowerCase();
  if (B2B_NAV_IDS.has(clean)) {
    return 'b2b';
  }
  return 'erp';
}

export function getRoutePillar(pathname: string): 'erp' | 'b2b' {
  const cleanPath = String(pathname || '/').split('?')[0].split('#')[0].toLowerCase();
  if (B2B_ROUTE_PREFIXES.some((prefix) => cleanPath === prefix || cleanPath.startsWith(`${prefix}/`))) {
    return 'b2b';
  }
  return 'erp';
}

export function getSavedWorkspacePillar(uid?: string | null): JamWorkspacePillar {
  try {
    const key = uid ? `${WORKSPACE_PILLAR_STORAGE_KEY}_${uid}` : WORKSPACE_PILLAR_STORAGE_KEY;
    const raw = localStorage.getItem(key) || localStorage.getItem(WORKSPACE_PILLAR_STORAGE_KEY);
    if (raw === 'erp' || raw === 'b2b' || raw === 'all') {
      return raw;
    }
  } catch {
    // Offline/private storage fallback
  }
  return 'all';
}

export function saveWorkspacePillar(pillar: JamWorkspacePillar, uid?: string | null): void {
  try {
    localStorage.setItem(WORKSPACE_PILLAR_STORAGE_KEY, pillar);
    if (uid) {
      localStorage.setItem(`${WORKSPACE_PILLAR_STORAGE_KEY}_${uid}`, pillar);
    }
  } catch {
    // Ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(WORKSPACE_PILLAR_EVENT, { detail: { pillar } }));
  }
}

export function isActualStoreOwnerProfile(profile?: any): boolean {
  if (!profile) return false;
  if (isProjectMasterOwner(profile)) return true;
  const roleLower = String(profile.role || profile.userRole || '').toLowerCase().trim();
  return (
    Boolean(profile.isOwner) ||
    (Boolean(profile.uid) && Boolean(profile.ownerId) && profile.uid === profile.ownerId) ||
    [
      'owner',
      'superadmin',
      'wholesaler',
      'wholesale',
      'distributor',
      'retailer',
      'retail',
      'importer',
      'master_wholesale',
      'mega_wholesale',
      'developer'
    ].includes(roleLower)
  );
}

export interface RoleLandingDescriptor {
  canonicalStaffRole: CanonicalStaffRole | null;
  defaultRoute: string;
  roleLabelAr: string;
  workspaceLabelAr: string;
  strictNoDashboard: boolean;
  defaultPillar: JamWorkspacePillar;
}

/**
 * Resolves the canonical automatic landing route & preferred workspace pillar
 * for every store owner, superadmin, and the 7 unified staff roles.
 */
export function getRoleLandingDescriptor(profile?: any): RoleLandingDescriptor {
  if (!profile || isActualStoreOwnerProfile(profile)) {
    return {
      canonicalStaffRole: null,
      defaultRoute: '/dashboard',
      roleLabelAr: isProjectMasterOwner(profile) ? 'مالك المشروع' : 'مالك المتجر',
      workspaceLabelAr: 'لوحة التحكم الموحدة (ERP + B2B)',
      strictNoDashboard: false,
      defaultPillar: 'all'
    };
  }

  const canonical = resolveCanonicalStaffRole(profile.role || profile.userRole);
  const meta = getStaffRoleMeta(canonical);

  switch (canonical) {
    case 'store_manager':
      return {
        canonicalStaffRole: 'store_manager',
        defaultRoute: '/dashboard',
        roleLabelAr: meta?.shortLabelAr || 'مدير المتجر',
        workspaceLabelAr: 'لوحة إدارة المتجر والعمليات',
        strictNoDashboard: false,
        defaultPillar: 'all'
      };
    case 'cashier':
      return {
        canonicalStaffRole: 'cashier',
        defaultRoute: '/sales',
        roleLabelAr: meta?.shortLabelAr || 'كاشير',
        workspaceLabelAr: 'صالة المبيعات والكاشير السريع',
        strictNoDashboard: false,
        defaultPillar: 'erp'
      };
    case 'treasury':
      return {
        canonicalStaffRole: 'treasury',
        defaultRoute: '/finances',
        roleLabelAr: meta?.shortLabelAr || 'أمين الصندوق',
        workspaceLabelAr: 'الصناديق والخزائن والمحاسبة',
        strictNoDashboard: false,
        defaultPillar: 'erp'
      };
    case 'warehouse':
      return {
        canonicalStaffRole: 'warehouse',
        defaultRoute: '/inventory',
        roleLabelAr: meta?.shortLabelAr || 'مستودع وتجهيز',
        workspaceLabelAr: 'المخزون وتجهيز المستودع',
        strictNoDashboard: false,
        defaultPillar: 'erp'
      };
    case 'engineer':
      return {
        canonicalStaffRole: 'engineer',
        defaultRoute: '/maintenance',
        roleLabelAr: meta?.shortLabelAr || 'مهندس صيانة',
        workspaceLabelAr: 'الصيانة والورشة وقطع الغيار',
        strictNoDashboard: true,
        defaultPillar: 'erp'
      };
    case 'delivery_courier':
      return {
        canonicalStaffRole: 'delivery_courier',
        defaultRoute: '/delivery',
        roleLabelAr: meta?.shortLabelAr || 'عامل توصيل',
        workspaceLabelAr: 'بوابة التوصيل والطرود المسندة',
        strictNoDashboard: true,
        defaultPillar: 'b2b'
      };
    case 'consignment_office':
      return {
        canonicalStaffRole: 'consignment_office',
        defaultRoute: '/delivery',
        roleLabelAr: meta?.shortLabelAr || 'مسؤول أمانات',
        workspaceLabelAr: 'بوابة مكاتب الأمانات والطرود',
        strictNoDashboard: true,
        defaultPillar: 'b2b'
      };
    default:
      return {
        canonicalStaffRole: null,
        defaultRoute: '/dashboard',
        roleLabelAr: 'موظف',
        workspaceLabelAr: 'لوحة التحكم الرئيسية',
        strictNoDashboard: false,
        defaultPillar: 'all'
      };
  }
}

export function getDefaultLandingRouteForProfile(profile?: any): string {
  return getRoleLandingDescriptor(profile).defaultRoute;
}

/**
 * Checks whether a staff role has already completed its automatic first-login redirect
 * in the current browser session (so roles that also allow /dashboard are never trapped).
 */
export function consumeInitialRoleRedirectRoute(profile?: any, currentPath?: string): string | null {
  if (!profile) return null;
  const landing = getRoleLandingDescriptor(profile);
  if (landing.defaultRoute === '/dashboard') return null;

  const cleanPath = String(currentPath || '/').split('?')[0].split('#')[0] || '/';
  const isAtRootOrDashboard = cleanPath === '/' || cleanPath === '/dashboard';
  if (!isAtRootOrDashboard) return null;

  // Roles that are strictly excluded from Dashboard always redirect to their workstation
  if (landing.strictNoDashboard) {
    return landing.defaultRoute;
  }

  // Roles with optional dashboard access (cashier, treasury, warehouse) redirect once on login
  try {
    const flagKey = `jam_role_initial_landed_${profile.uid || profile.role || 'staff'}`;
    if (sessionStorage.getItem(flagKey) === 'done') {
      return null;
    }
    sessionStorage.setItem(flagKey, 'done');
  } catch {
    // If sessionStorage unavailable, still honor landing
  }

  return landing.defaultRoute;
}

export interface B2BHubTierPolicy {
  tierLevel: CommercialTierLevel;
  descriptor: CommercialTierDescriptor;
  isRetailerTier4: boolean;
  canOrderFromHigherTiers: boolean;
  canPublishToCitizens: boolean;
  canSellB2BToMerchants: boolean;
  targetAudienceLabelAr: string;
  hubSubtitleAr: string;
}

/**
 * Computes B2B Hub capabilities and copy strictly aligned with the 0..5 Commercial Tier Hierarchy.
 * - Retailer (tierLevel == 4): Ordering from higher tiers (1..3) + publishing offers to Citizens (5)
 *   with the "مشاركة للجميع" toggle ONLY (no merchant-to-merchant wholesale selling).
 * - Tiers 0..3: Full descending B2B selling, hierarchical ads, supplier market, consignment & chat.
 */
export function getB2BHubTierPolicy(profile?: any, shopSettings?: any): B2BHubTierPolicy {
  const isMaster = isProjectMasterOwner(profile);
  const tierLevel: CommercialTierLevel = isMaster
    ? 0
    : resolveCommercialTierLevel(profile, shopSettings);
  const descriptor = getTierDescriptor(tierLevel);
  const isRetailerTier4 = !isMaster && tierLevel === 4;

  const targetNames = descriptor.allowedPublishTargets
    .map((lvl) => COMMERCIAL_TIERS[lvl]?.shortLabelAr)
    .filter(Boolean)
    .join('، ');

  if (isRetailerTier4) {
    return {
      tierLevel,
      descriptor,
      isRetailerTier4: true,
      canOrderFromHigherTiers: true,
      canPublishToCitizens: true,
      canSellB2BToMerchants: false,
      targetAudienceLabelAr: 'المواطنين والزبائن فقط (+ زر مشاركة للجميع)',
      hubSubtitleAr:
        'الطلب من المستوردين وتجار الجملة (الطبقات 1–3) + نشر عروضك للمواطنين مع خيار «مشاركة للجميع» دون البيع لتجار آخرين.'
    };
  }

  return {
    tierLevel,
    descriptor,
    isRetailerTier4: false,
    canOrderFromHigherTiers: tierLevel !== 0 ? descriptor.allowedBuyFrom.length > 0 : true,
    canPublishToCitizens: descriptor.allowedPublishTargets.includes(5),
    canSellB2BToMerchants: descriptor.canSellToMerchants || isMaster,
    targetAudienceLabelAr: targetNames || 'جميع الطبقات الأدنى',
    hubSubtitleAr:
      tierLevel === 0
        ? 'إدارة شاملة لسوق الطلبات، العروض والإعلانات الهرمية (0–5)، مكاتب الأمانات، والتواصل بين التجار.'
        : `الطلب من الطبقات الأعلى + البيع ونشر العروض والإعلانات الهرمية للطبقات الأدنى (${targetNames}).`
  };
}

/**
 * Unified visibility predicate shared by Dashboard Quick-Access Dual Hub and Sidebar filters.
 * Never removes existing pages for authorized owners/managers; strictly honors RBAC & Tier 4 rules.
 */
export function isWorkspaceModuleAllowed(
  navId: string,
  profile?: any,
  shopSettings?: any
): boolean {
  if (!profile) return false;
  if (isProjectMasterOwner(profile)) return true;

  const roleLower = String(profile.role || profile.userRole || '').toLowerCase().trim();
  if (roleLower === 'customer' || roleLower === 'retail_customer' || roleLower === 'client') {
    return false;
  }

  if (isModuleAutoHidden(navId, profile)) return false;

  // Retailer (tierLevel == 4) cannot sell B2B to other merchants
  const tierPolicy = getB2BHubTierPolicy(profile, shopSettings);
  if (tierPolicy.isRetailerTier4 && navId === 'wholesale-pos') {
    return false;
  }

  const isOwner = isActualStoreOwnerProfile(profile);
  const canonicalStaff = resolveCanonicalStaffRole(roleLower);

  if (!isOwner && canonicalStaff && canonicalStaff !== 'store_manager') {
    return isNavItemAllowedForStaff(navId, profile);
  }

  if (navId === 'superadmin' || navId === 'super-admin') {
    return false;
  }

  if (profile.enabledModules && Array.isArray(profile.enabledModules) && profile.enabledModules.length > 0) {
    if (!['reels-manager', 'owner-control', 'smart-import'].includes(navId)) {
      if (!profile.enabledModules.includes(navId)) return false;
    }
  }

  return true;
}

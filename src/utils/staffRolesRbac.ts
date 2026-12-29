import { EmployeePermissions, UserRole } from '../types';
import { resolveCommercialTierLevel } from './commercialTierHierarchy';

/**
 * Canonical 7 Staff Roles for JAM System Pro (Phase 3 Unified RBAC)
 * Keeps full backwards-compatibility with all legacy employee roles so zero existing accounts break.
 */
export type CanonicalStaffRole =
  | 'store_manager'
  | 'cashier'
  | 'treasury'
  | 'warehouse'
  | 'engineer'
  | 'delivery_courier'
  | 'consignment_office';

export interface StaffRoleMeta {
  id: CanonicalStaffRole;
  labelAr: string;
  shortLabelAr: string;
  labelEn: string;
  descriptionAr: string;
  badgeClass: string;
  legacyAliases: string[];
  allowedNavIds: string[];
  defaultPermissions: Required<EmployeePermissions> & {
    canWithdrawSurplus: boolean;
    canModifyStoreSettings: boolean;
    canManageEmployees: boolean;
    canAccessMaintenance: boolean;
    canAccessDelivery: boolean;
    canAccessConsignment: boolean;
  };
}

export const CANONICAL_STAFF_ROLES: StaffRoleMeta[] = [
  {
    id: 'store_manager',
    labelAr: 'مدير المتجر (Store Manager)',
    shortLabelAr: 'مدير المتجر',
    labelEn: 'Store Manager',
    descriptionAr: 'إدارة المبيعات والمخزون والعمليات والتقارير (سحب الفائض حصري لمالك المحل)',
    badgeClass: 'bg-brand-primary/10 text-brand-primary',
    legacyAliases: ['store_manager', 'manager', 'admin', 'branch_manager'],
    allowedNavIds: [
      'dashboard', 'sales', 'wholesale-pos', 'wholesale-purchases', 'operations-customers',
      'open-demand', 'orders', 'maintenance', 'mobile-balance', 'inventory', 'sim-cards-wh',
      'invoice-scanner', 'warehouse-prep', 'delivery', 'shortages', 'inventory-match',
      'damaged', 'returns', 'phone-reports', 'reports', 'archive', 'voucher-vault',
      'notifications-center', 'sim-cards', 'finances', 'bank-transfers', 'cash-drawer',
      'commissions', 'cashier', 'accounts', 'smart-accounting', 'market', 'chat',
      'customers', 'suppliers', 'users', 'engineer-accounts', 'reels-manager',
      'attendance', 'activity-logs', 'smart-import', 'settings', 'help'
    ],
    defaultPermissions: {
      canViewCostPrice: true,
      canSeeBuyPrice: true,
      canViewFinancialReportsAndVaults: true,
      canAccessFinancials: true,
      canEditPricesAndDiscounts: true,
      canGiveDiscount: true,
      canDeleteInvoice: true,
      canManageStock: true,
      canChangeMaintenanceStatus: true,
      canSetRepairPrice: true,
      canDeliverDevice: true,
      canWithdrawCash: true,
      canEditStockQuantities: true,
      canDeleteProducts: true,
      canImportGoods: true,
      canWithdrawSurplus: false, // Owner-only invariant
      canModifyStoreSettings: true,
      canManageEmployees: true,
      canAccessMaintenance: true,
      canAccessDelivery: true,
      canAccessConsignment: true,
    }
  },
  {
    id: 'cashier',
    labelAr: 'كاشير (Cashier)',
    shortLabelAr: 'كاشير',
    labelEn: 'Cashier',
    descriptionAr: 'البيع السريع وإغلاق الشيفت فقط — ممنوع من حذف الفواتير، سحب الفائض، التكلفة، والإعدادات',
    badgeClass: 'bg-emerald-500/10 text-emerald-500',
    legacyAliases: ['cashier', 'sales', 'sales_rep', 'pos'],
    allowedNavIds: [
      'dashboard', 'sales', 'cashier', 'cash-drawer', 'customers',
      'operations-customers', 'mobile-balance', 'sim-cards', 'returns',
      'notifications-center', 'chat', 'help', 'wholesale-pos'
    ],
    defaultPermissions: {
      canViewCostPrice: false,
      canSeeBuyPrice: false,
      canViewFinancialReportsAndVaults: false,
      canAccessFinancials: false,
      canEditPricesAndDiscounts: false,
      canGiveDiscount: false,
      canDeleteInvoice: false,
      canManageStock: false,
      canChangeMaintenanceStatus: false,
      canSetRepairPrice: false,
      canDeliverDevice: true,
      canWithdrawCash: false,
      canEditStockQuantities: false,
      canDeleteProducts: false,
      canImportGoods: false,
      canWithdrawSurplus: false,
      canModifyStoreSettings: false,
      canManageEmployees: false,
      canAccessMaintenance: false,
      canAccessDelivery: false,
      canAccessConsignment: false,
    }
  },
  {
    id: 'treasury',
    labelAr: 'أمين الصندوق (Treasury)',
    shortLabelAr: 'أمين الصندوق',
    labelEn: 'Treasury',
    descriptionAr: 'الصناديق والسندات والمحاسبة والتقارير المالية — ممنوع من سحب/تعديل الفائض والمخزون والصيانة',
    badgeClass: 'bg-cyan-500/10 text-cyan-500',
    legacyAliases: ['treasury', 'accountant', 'treasurer', 'finance'],
    allowedNavIds: [
      'dashboard', 'finances', 'bank-transfers', 'cash-drawer', 'cashier',
      'accounts', 'smart-accounting', 'commissions', 'reports', 'customers',
      'suppliers', 'archive', 'voucher-vault', 'notifications-center', 'chat', 'help'
    ],
    defaultPermissions: {
      canViewCostPrice: true,
      canSeeBuyPrice: true,
      canViewFinancialReportsAndVaults: true,
      canAccessFinancials: true,
      canEditPricesAndDiscounts: false,
      canGiveDiscount: false,
      canDeleteInvoice: false,
      canManageStock: false,
      canChangeMaintenanceStatus: false,
      canSetRepairPrice: false,
      canDeliverDevice: false,
      canWithdrawCash: true,
      canEditStockQuantities: false,
      canDeleteProducts: false,
      canImportGoods: false,
      canWithdrawSurplus: false, // Strictly store owner only
      canModifyStoreSettings: false,
      canManageEmployees: false,
      canAccessMaintenance: false,
      canAccessDelivery: false,
      canAccessConsignment: false,
    }
  },
  {
    id: 'warehouse',
    labelAr: 'مستودع وتجهيز (Warehouse)',
    shortLabelAr: 'مستودع وتجهيز',
    labelEn: 'Warehouse & Prep',
    descriptionAr: 'إدارة المخزون، الجرد، التوالف، النواقص، وتجهيز الطلبيات دون الوصول للخزينة والإعدادات',
    badgeClass: 'bg-purple-500/10 text-purple-500',
    legacyAliases: ['warehouse', 'inventory_manager', 'packer', 'staff', 'warehouse_worker', 'warehouse_keeper', 'storekeeper', 'employee'],
    allowedNavIds: [
      'dashboard', 'inventory', 'warehouse-prep', 'shortages', 'inventory-match',
      'damaged', 'returns', 'orders', 'sim-cards-wh', 'invoice-scanner',
      'archive', 'notifications-center', 'chat', 'help'
    ],
    defaultPermissions: {
      canViewCostPrice: false,
      canSeeBuyPrice: false,
      canViewFinancialReportsAndVaults: false,
      canAccessFinancials: false,
      canEditPricesAndDiscounts: false,
      canGiveDiscount: false,
      canDeleteInvoice: false,
      canManageStock: true,
      canChangeMaintenanceStatus: false,
      canSetRepairPrice: false,
      canDeliverDevice: false,
      canWithdrawCash: false,
      canEditStockQuantities: true,
      canDeleteProducts: false,
      canImportGoods: true,
      canWithdrawSurplus: false,
      canModifyStoreSettings: false,
      canManageEmployees: false,
      canAccessMaintenance: false,
      canAccessDelivery: false,
      canAccessConsignment: false,
    }
  },
  {
    id: 'engineer',
    labelAr: 'مهندس صيانة (Engineer)',
    shortLabelAr: 'مهندس صيانة',
    labelEn: 'Maintenance Engineer',
    descriptionAr: 'محصور في أوامر الصيانة وقطع الغيار وعهدة الفنيين وإشعارات الجاهزية فقط',
    badgeClass: 'bg-blue-500/10 text-blue-500',
    legacyAliases: ['engineer', 'technician', 'maintenance'],
    allowedNavIds: [
      'maintenance', 'engineer-accounts', 'open-demand', 'phone-reports',
      'notifications-center', 'chat', 'help'
    ],
    defaultPermissions: {
      canViewCostPrice: false,
      canSeeBuyPrice: false,
      canViewFinancialReportsAndVaults: false,
      canAccessFinancials: false,
      canEditPricesAndDiscounts: false,
      canGiveDiscount: false,
      canDeleteInvoice: false,
      canManageStock: false,
      canChangeMaintenanceStatus: true,
      canSetRepairPrice: true,
      canDeliverDevice: true,
      canWithdrawCash: false,
      canEditStockQuantities: false,
      canDeleteProducts: false,
      canImportGoods: false,
      canWithdrawSurplus: false,
      canModifyStoreSettings: false,
      canManageEmployees: false,
      canAccessMaintenance: true,
      canAccessDelivery: false,
      canAccessConsignment: false,
    }
  },
  {
    id: 'delivery_courier',
    labelAr: 'عامل توصيل (Delivery Courier)',
    shortLabelAr: 'عامل توصيل',
    labelEn: 'Delivery Courier',
    descriptionAr: 'محصور في الطرود والطلبات المسندة إليه فقط وتحديث حالة التسليم',
    badgeClass: 'bg-amber-500/10 text-amber-500',
    legacyAliases: ['delivery_courier', 'delivery_agent', 'driver', 'delivery', 'courier'],
    allowedNavIds: ['delivery', 'notifications-center', 'chat', 'help'],
    defaultPermissions: {
      canViewCostPrice: false,
      canSeeBuyPrice: false,
      canViewFinancialReportsAndVaults: false,
      canAccessFinancials: false,
      canEditPricesAndDiscounts: false,
      canGiveDiscount: false,
      canDeleteInvoice: false,
      canManageStock: false,
      canChangeMaintenanceStatus: false,
      canSetRepairPrice: false,
      canDeliverDevice: true,
      canWithdrawCash: false,
      canEditStockQuantities: false,
      canDeleteProducts: false,
      canImportGoods: false,
      canWithdrawSurplus: false,
      canModifyStoreSettings: false,
      canManageEmployees: false,
      canAccessMaintenance: false,
      canAccessDelivery: true,
      canAccessConsignment: false,
    }
  },
  {
    id: 'consignment_office',
    labelAr: 'مسؤول أمانات (Consignment Office)',
    shortLabelAr: 'مسؤول أمانات',
    labelEn: 'Consignment Officer',
    descriptionAr: 'محصور في طرود مكتب الأمانات فقط دون أي وصول لبيانات المحلات المحاسبية أو المخزون',
    badgeClass: 'bg-teal-500/10 text-teal-500',
    legacyAliases: ['consignment_office', 'consignment', 'custody_officer', 'amanat'],
    allowedNavIds: ['delivery', 'notifications-center', 'chat', 'help'],
    defaultPermissions: {
      canViewCostPrice: false,
      canSeeBuyPrice: false,
      canViewFinancialReportsAndVaults: false,
      canAccessFinancials: false,
      canEditPricesAndDiscounts: false,
      canGiveDiscount: false,
      canDeleteInvoice: false,
      canManageStock: false,
      canChangeMaintenanceStatus: false,
      canSetRepairPrice: false,
      canDeliverDevice: true,
      canWithdrawCash: false,
      canEditStockQuantities: false,
      canDeleteProducts: false,
      canImportGoods: false,
      canWithdrawSurplus: false,
      canModifyStoreSettings: false,
      canManageEmployees: false,
      canAccessMaintenance: false,
      canAccessDelivery: false,
      canAccessConsignment: true,
    }
  }
];

export const ALL_VALID_STAFF_ROLE_STRINGS: string[] = Array.from(
  new Set(CANONICAL_STAFF_ROLES.flatMap((r) => [r.id, ...r.legacyAliases]))
);

/**
 * Normalizes any canonical or legacy employee role string into one of the 7 CanonicalStaffRole values.
 * Returns null if the role belongs to a store owner, superadmin, or customer.
 */
export function resolveCanonicalStaffRole(role?: string | null): CanonicalStaffRole | null {
  const clean = String(role || '').toLowerCase().trim();
  if (!clean) return null;

  for (const meta of CANONICAL_STAFF_ROLES) {
    if (meta.id === clean || meta.legacyAliases.includes(clean)) {
      return meta.id;
    }
  }
  return null;
}

export function getStaffRoleMeta(role?: string | null): StaffRoleMeta | null {
  const canonical = resolveCanonicalStaffRole(role);
  if (!canonical) return null;
  return CANONICAL_STAFF_ROLES.find((r) => r.id === canonical) || null;
}

export function getStaffRoleArabicLabel(role?: string | null): string {
  const meta = getStaffRoleMeta(role);
  if (meta) return meta.shortLabelAr;
  const clean = String(role || '').toLowerCase().trim();
  if (clean === 'superadmin') return 'المالك الأعلى';
  if (clean === 'owner') return 'مالك المحل';
  if (clean === 'importer') return 'مستورد';
  if (clean === 'mega_wholesale' || clean === 'master_wholesale') return 'جملة الجملة';
  if (clean === 'wholesaler') return 'تاجر جملة';
  if (clean === 'retailer') return 'تاجر تجزئة';
  if (clean === 'customer') return 'زبون';
  return 'موظف';
}

export function getStaffRoleBadgeClass(role?: string | null): string {
  const meta = getStaffRoleMeta(role);
  if (meta) return meta.badgeClass;
  const clean = String(role || '').toLowerCase().trim();
  if (clean === 'wholesaler' || clean === 'importer' || clean === 'mega_wholesale') return 'bg-indigo-500/10 text-indigo-500';
  if (clean === 'retailer' || clean === 'owner') return 'bg-emerald-500/10 text-emerald-500';
  if (clean === 'customer') return 'bg-royal-gold/10 text-royal-gold';
  return 'bg-navy-700/10 text-gray-400';
}

/**
 * Checks whether a given staff user (non-owner) is allowed to access a navigation module ID,
 * respecting both their canonical 7-role policy AND retail tierLevel == 4 citizen-only constraints.
 */
export function isNavItemAllowedForStaff(navId: string, profile?: any): boolean {
  if (!profile) return false;
  const canonical = resolveCanonicalStaffRole(profile.role || profile.userRole);
  if (!canonical) return true; // Owners / superadmins are handled by caller

  const meta = CANONICAL_STAFF_ROLES.find((r) => r.id === canonical);
  if (!meta) return false;

  // Retail store (tierLevel == 4) employees cannot open B2B wholesale selling POS
  const tierLevel = resolveCommercialTierLevel(profile);
  if (tierLevel === 4 && navId === 'wholesale-pos') {
    return false;
  }

  return meta.allowedNavIds.includes(navId);
}

/**
 * Normalizes a legacy role into its canonical dropdown value for editing without breaking old accounts.
 */
export function toEditableStaffRole(role?: string | null): UserRole {
  return (resolveCanonicalStaffRole(role) || 'cashier') as UserRole;
}

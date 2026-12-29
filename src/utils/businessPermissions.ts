export interface UserProfileInfo {
  businessType?: string;
  businessLevel?: string;
  role?: string;
  rank?: string;
  hierarchyLevel?: number;
  businessTier?: string;
  tier?: string;
  userTier?: string;
  email?: string;
  enabledModules?: string[];
  hiddenPages?: string[];
  disabledModules?: string[];
  [key: string]: any;
}

/**
 * Checks if user is Master Project Owner or SuperAdmin (with safe offline/slow-network fallback)
 */
export const isProjectMasterOwner = (profile?: UserProfileInfo | null): boolean => {
  const resolveTarget = (): any => {
    if (profile) return profile;
    if (typeof window !== 'undefined') {
      if ((window as any).__user_profile) return (window as any).__user_profile;
      try {
        const cached =
          sessionStorage.getItem('jam_fast_auth_profile') ||
          localStorage.getItem('jam_fast_auth_profile') ||
          localStorage.getItem('jam_cached_user_profile');
        if (cached) return JSON.parse(cached);
      } catch {}
    }
    return null;
  };

  const target = resolveTarget();
  if (!target) return false;
  const email = (target.email || '').toLowerCase().trim();
  const username = ((target as any).username || (target as any).prefixedUsername || '').toLowerCase().trim();
  const phone = ((target as any).phone || '').replace(/[\s\-\(\)]/g, '');
  const uid = ((target as any).uid || '').trim();
  const role = (target.role || target.rank || '').toLowerCase().trim();
  const masterEmails = ['a777503191@gmail.com', 'system@jam-pro.net', 'joad7723@gmail.com', 'a777503191@jam-pro.net'];
  return (
    masterEmails.includes(email) ||
    email.includes('a777503191') ||
    email.includes('777503191') ||
    username.includes('a777503191') ||
    username.includes('777503191') ||
    phone.endsWith('777503191') ||
    uid.includes('a777503191') ||
    uid === 'master-a777503191' ||
    Boolean((target as any).isSuperAdmin) ||
    role === 'superadmin' ||
    role === 'developer' ||
    role === 'master_developer'
  );
};

export const isSuperAdmin = (profile?: UserProfileInfo | null): boolean => isProjectMasterOwner(profile);

/**
 * Checks if user is the Project Master Owner, General Manager, or Store Owner.
 * Grants absolute bypass across Warehouse, Staff/Users, Retail Cashier, and all ERP sections.
 */
export const isOwnerOrGeneralManager = (profile?: UserProfileInfo | null): boolean => {
  if (isProjectMasterOwner(profile)) return true;
  if (!profile) return false;

  const roleLower = (profile.role || (profile as any).userRole || (profile as any).networkRole || profile.rank || '').toLowerCase().trim();

  // Explicit non-manager staff roles must NEVER be elevated via store businessType/tier
  const staffRoles = [
    'cashier',
    'treasury',
    'accountant',
    'treasurer',
    'finance',
    'employee',
    'engineer',
    'technician',
    'warehouse_worker',
    'warehouse',
    'warehouse_keeper',
    'inventory_manager',
    'packer',
    'delivery_courier',
    'delivery_agent',
    'driver',
    'delivery',
    'courier',
    'consignment_office',
    'consignment',
    'custody_officer',
    'amanat',
    'staff',
    'sales',
    'sales_rep',
    'customer',
    'retail_customer',
    'client',
    'guest'
  ];
  if (staffRoles.includes(roleLower) && !Boolean((profile as any).isOwner)) {
    return false;
  }

  const ownerManagerRoles = [
    'owner',
    'store_manager',
    'manager',
    'branch_manager',
    'superadmin',
    'admin',
    'developer',
    'master_developer',
    'wholesaler',
    'wholesale',
    'master_wholesale',
    'mega_wholesale',
    'importer',
    'retailer',
    'retail',
    'distributor'
  ];

  if (ownerManagerRoles.includes(roleLower)) {
    return true;
  }

  // Also if the user's uid matches their store's ownerId (they own the store) or isOwner is true
  if (
    Boolean((profile as any).isOwner) ||
    ((profile as any).uid && (profile as any).ownerId && (profile as any).uid === (profile as any).ownerId)
  ) {
    return true;
  }

  return false;
};

/**
 * Universal role checker with automatic SuperAdmin / Owner / General Manager bypass
 */
export const checkRole = (profile?: UserProfileInfo | null, allowedRoles: string[] = []): boolean => {
  if (isOwnerOrGeneralManager(profile)) return true;
  if (!profile) return false;
  const roleLower = (profile.role || (profile as any).userRole || '').toLowerCase().trim();
  return allowedRoles.map(r => r.toLowerCase().trim()).includes(roleLower);
};

/**
 * Checks if user belongs to Wholesale, Grand Wholesale, or Importer groups.
 * (تجار الجملة، جملة الجملة، والمستوردين)
 */
export const isWholesaleUserGroup = (profile?: UserProfileInfo | null): boolean => {
  if (!profile) return false;
  const bType = (profile.businessType || profile.businessLevel || profile.businessTier || profile.tier || profile.userTier || '').toLowerCase();
  const roleLower = (profile.role || profile.rank || '').toLowerCase();
  const hLevel = profile.hierarchyLevel;

  const wholesaleKeywords = [
    'wholesale',
    'wholesaler',
    'grand_wholesale',
    'master_wholesale',
    'mega_wholesale',
    'importer',
    'supplier',
    'distributor',
    'wholesale_and_retail',
    'wholesale_master'
  ];

  const arabicKeywords = ['جملة', 'جملة الجملة', 'مستورد', 'مورد', 'موزع', 'تاجر جملة'];

  const matchesEn = wholesaleKeywords.some(k => bType.includes(k) || roleLower.includes(k));
  const matchesAr = arabicKeywords.some(k => bType.includes(k) || roleLower.includes(k));

  return (
    matchesEn ||
    matchesAr ||
    (typeof hLevel === 'number' && hLevel >= 1 && hLevel <= 3)
  );
};

/**
 * Checks if user belongs to Retail Merchant group.
 * (تجار التجزئة)
 */
export const isRetailUserGroup = (profile?: UserProfileInfo | null): boolean => {
  if (!profile) return true;
  return !isWholesaleUserGroup(profile);
};

/**
 * Note: Role/Rank-based automatic hiding for merchants is disabled (all merchant pages are visible to store owners).
 * For store employees (cashier, technician/engineer, warehouse keeper, accountant), financial reports & vaults modules
 * are controlled by Store RBAC (canViewFinancialReportsAndVaults / canAccessFinancials).
 */
export const isModuleAutoHidden = (modId: string, profile?: UserProfileInfo | null): boolean => {
  if (!profile) return false;
  // الحساب المشرف العام والمالك يتخطى كافة قيود الإخفاء تماماً
  if (isProjectMasterOwner(profile)) return false;

  const cleanId = (modId || '').toLowerCase().replace('/', '').trim();

  // 1. Strict protection for Master Project Owner pages:
  const masterOnlyPages = ['superadmin', 'super-admin', 'system_logs', 'blueprint_control', 'search_purge'];
  if (masterOnlyPages.includes(cleanId)) {
    return !isProjectMasterOwner(profile);
  }

  // 2. Check explicit custom hidden pages set by Master Developer in SuperAdmin
  const explicitHidden = profile.hiddenPages || profile.disabledModules || [];
  if (Array.isArray(explicitHidden) && explicitHidden.includes(cleanId)) {
    return true;
  }

  // 3. Store Employee RBAC: Check if user is a non-owner staff member and whether financial reports & vaults are restricted
  if (!isOwnerOrGeneralManager(profile)) {
    const financialAndVaultModules = ['finances', 'accounts', 'smart-accounting', 'reports', 'archive', 'bank-transfers'];
    if (financialAndVaultModules.includes(cleanId)) {
      const roleLower = (profile.role || '').toLowerCase().trim();
      if (profile.hideNetProfit === true) return true;
      const perms = (profile as any).permissions || {};
      if (typeof perms.canViewFinancialReportsAndVaults === 'boolean') {
        return !perms.canViewFinancialReportsAndVaults;
      }
      if (typeof perms.canAccessFinancials === 'boolean') {
        return !perms.canAccessFinancials;
      }
      // By default, only store_manager/treasury/accountant/manager can view financial reports and vaults unless owner explicitly grants it
      if (roleLower !== 'treasury' && roleLower !== 'accountant' && roleLower !== 'store_manager' && roleLower !== 'manager' && roleLower !== 'admin') {
        return true;
      }
    }
  }

  return false;
};

/**
 * Get all auto-hidden module IDs for a given user profile
 */
export const getAutoHiddenModules = (profile?: UserProfileInfo | null): string[] => {
  if (!profile) return [];
  const hidden: string[] = [];
  if (!isProjectMasterOwner(profile)) {
    hidden.push('superadmin', 'super-admin', 'system_logs', 'blueprint_control');
  }
  if (Array.isArray(profile.hiddenPages)) {
    hidden.push(...profile.hiddenPages);
  }
  if (!isOwnerOrGeneralManager(profile)) {
    const financialAndVaultModules = ['finances', 'accounts', 'smart-accounting', 'reports', 'archive', 'bank-transfers'];
    for (const mod of financialAndVaultModules) {
      if (isModuleAutoHidden(mod, profile)) {
        hidden.push(mod);
      }
    }
  }
  return Array.from(new Set(hidden));
};


import { query as realQuery, where as realWhere, QueryConstraint } from 'firebase/firestore';
import {
  ALL_VALID_STAFF_ROLE_STRINGS,
  getStaffRoleMeta,
  resolveCanonicalStaffRole
} from '../utils/staffRolesRbac';

/**
 * 🛡️ MULTI-TENANT ATOMIC CHECK & ISOLATION SERVICE (المهمة العلاجية الأولى)
 * Enforces strict tenant separation at both the data-access level (Firestore query & voucher verification)
 * and the client-session level (deep cache purging on context switch / new user login).
 */
export class MultiTenantService {
  private static tenantCollections = [
    'inventory',
    'inventory_costs',
    'sales',
    'expenses',
    'transactions',
    'orders',
    'maintenanceOrders',
    'warehousePrepOrders',
    'adjustmentVouchers',
    'journal_entries',
    'journalEntries',
    'vouchers',
    'ledgers',
    'invoices',
    'purchaseInvoices',
    'payments',
    'accounts',
    'employees',
    'payroll',
    'payroll_records',
    'customers',
    'suppliers',
    'activityLogs',
    'auditLogs',
    'drawers',
    'vaults',
    'purchases',
    'returns',
    'customBoxes',
    'bank_accounts',
    'shift_closings',
    'official_holidays',
    'leave_requests',
    'damaged_items',
    'fixed_assets',
    'b2b_returns',
    'quarantined_transactions'
  ];

  private static sensitiveUserFields = [
    'password',
    'currentPassword',
    'passwordHash',
    'pin',
    'passcode',
    'secretKey',
    'apiKey',
    'otp',
    'verificationCode',
    'securityAnswer',
    'privateKey',
    'recoveryCode',
    'creditCard',
    'bankSecret'
  ];

  private static costAndProfitFields = [
    'cost',
    'costPrice',
    'purchasePrice',
    'buyPrice',
    'supplierCost',
    'unitCost',
    'lastCostPrice',
    'averageCost',
    'profit',
    'profitMargin',
    'margin',
    'totalCost',
    'purchaseInvoiceId',
    'purchaseHistory'
  ];

  /**
   * 🛡️ COST PRICE ISOLATION ENGINE (المحور الثاني: فصل أسعار التكلفة ومنع أي تسريب)
   * Recursively strips all purchase/cost price and profit margin fields from any object, array,
   * or nested invoice/order items before sending to B2B market, Customer Portal, or public views.
   */
  static stripCostAndProfitFields<T = any>(payload: T): T {
    if (!payload || typeof payload !== 'object') return payload;
    if (Array.isArray(payload)) {
      return payload.map(item => this.stripCostAndProfitFields(item)) as unknown as T;
    }

    const sanitized: any = { ...payload };
    for (const field of this.costAndProfitFields) {
      if (field in sanitized) {
        delete sanitized[field];
      }
    }

    if (Array.isArray(sanitized.items)) {
      sanitized.items = sanitized.items.map((it: any) => this.stripCostAndProfitFields(it));
    }
    if (Array.isArray(sanitized.products)) {
      sanitized.products = sanitized.products.map((it: any) => this.stripCostAndProfitFields(it));
    }
    if (Array.isArray(sanitized.variants)) {
      sanitized.variants = sanitized.variants.map((v: any) => this.stripCostAndProfitFields(v));
    }

    return sanitized as T;
  }

  /**
   * Default Granular Store RBAC Permissions per Canonical 7-Role Staff Profile
   * (مدير المتجر، كاشير، أمين الصندوق، مستودع وتجهيز، مهندس صيانة، عامل توصيل، مسؤول أمانات)
   * Note: Cost prices and profit margins are hidden by default from cashiers, engineers, warehouse, delivery, and consignment staff.
   * Surplus withdrawal is ALWAYS restricted to Store Owner / SuperAdmin only.
   */
  static getDefaultPermissionsForRole(role?: string) {
    const r = String(role || '').toLowerCase().trim();
    if (r === 'owner' || r === 'superadmin' || r === 'importer' || r === 'mega_wholesale' || r === 'wholesaler' || r === 'retailer') {
      return {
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
      };
    }

    const meta = getStaffRoleMeta(r);
    if (meta) {
      return {
        canViewCostPrice: meta.defaultPermissions.canViewCostPrice,
        canSeeBuyPrice: meta.defaultPermissions.canSeeBuyPrice,
        canViewFinancialReportsAndVaults: meta.defaultPermissions.canViewFinancialReportsAndVaults,
        canAccessFinancials: meta.defaultPermissions.canAccessFinancials,
        canEditPricesAndDiscounts: meta.defaultPermissions.canEditPricesAndDiscounts,
        canGiveDiscount: meta.defaultPermissions.canGiveDiscount,
        canDeleteInvoice: meta.defaultPermissions.canDeleteInvoice,
        canManageStock: meta.defaultPermissions.canManageStock,
        canChangeMaintenanceStatus: meta.defaultPermissions.canChangeMaintenanceStatus,
        canSetRepairPrice: meta.defaultPermissions.canSetRepairPrice,
        canDeliverDevice: meta.defaultPermissions.canDeliverDevice,
        canWithdrawCash: meta.defaultPermissions.canWithdrawCash,
        canEditStockQuantities: meta.defaultPermissions.canEditStockQuantities,
        canDeleteProducts: meta.defaultPermissions.canDeleteProducts,
        canImportGoods: meta.defaultPermissions.canImportGoods,
      };
    }

    // Safe fallback for unknown staff roles: least privilege
    return {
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
      canDeliverDevice: false,
      canWithdrawCash: false,
      canEditStockQuantities: false,
      canDeleteProducts: false,
      canImportGoods: false,
    };
  }

  /**
   * Checks if the active profile is the Store Owner or Project SuperAdmin.
   * Note: Even store_manager and treasury are NOT store owners (surplus withdrawal is strictly owner-only).
   */
  static isStoreOwnerOrSuperAdmin(profile?: any): boolean {
    const activeProfile = profile || (typeof window !== 'undefined' ? (window as any).__user_profile : null);
    if (!activeProfile) return false;
    const role = String(activeProfile.role || '').toLowerCase().trim();
    const staffOnlyRoles = [
      ...ALL_VALID_STAFF_ROLE_STRINGS,
      'customer',
      'client',
      'consumer'
    ];
    if (staffOnlyRoles.includes(role) && activeProfile.isOwner !== true && activeProfile.isSuperAdmin !== true) {
      return false;
    }
    return (
      role === 'owner' ||
      role === 'superadmin' ||
      role === 'super_admin' ||
      role === 'wholesaler' ||
      role === 'master_wholesale' ||
      role === 'mega_wholesale' ||
      role === 'importer' ||
      role === 'retailer' ||
      activeProfile.isOwner === true ||
      activeProfile.isSuperAdmin === true ||
      (Boolean(activeProfile.uid) && Boolean(activeProfile.ownerId) && activeProfile.uid === activeProfile.ownerId)
    );
  }

  /**
   * 1. صلاحية عرض أسعار التكلفة وهامش الربح (Cost Price & Profit Margin RBAC)
   * Automatically hides cost and profit fields from Cashiers, Engineers, Warehouse, Delivery, and Consignment staff.
   */
  static canViewCostPrice(profile?: any): boolean {
    const activeProfile = profile || (typeof window !== 'undefined' ? (window as any).__user_profile : null);
    if (!activeProfile) return false;

    const role = String(activeProfile.role || '').toLowerCase().trim();
    const accountType = String(activeProfile.accountType || '').toLowerCase().trim();

    if (
      role === 'customer' ||
      role === 'client' ||
      role === 'consumer' ||
      role === 'retail_customer' ||
      accountType === 'customer' ||
      accountType === 'client'
    ) {
      return false;
    }

    // Store Owner & SuperAdmin always have full visibility
    if (this.isStoreOwnerOrSuperAdmin(activeProfile)) {
      return true;
    }

    // Strict hard lock: Cashiers, Engineers, Delivery Couriers, and Consignment Officers never see cost price
    const canonical = resolveCanonicalStaffRole(role);
    if (canonical === 'cashier' || canonical === 'engineer' || canonical === 'delivery_courier' || canonical === 'consignment_office') {
      return false;
    }

    // Explicit field-level restriction flags set by owner
    if (activeProfile.hideCostPrice === true || activeProfile.hideNetProfit === true) {
      return false;
    }

    const perms = activeProfile.permissions || {};
    if (typeof perms.canViewCostPrice === 'boolean') {
      return perms.canViewCostPrice;
    }
    if (typeof perms.canSeeBuyPrice === 'boolean') {
      return perms.canSeeBuyPrice;
    }

    if (canonical === 'store_manager' || canonical === 'treasury') {
      return true;
    }

    return false;
  }

  /**
   * 2. صلاحية عرض التقارير المالية الشاملة والخزائن (Financial Reports & Vaults RBAC)
   */
  static canViewFinancialReportsAndVaults(profile?: any): boolean {
    const activeProfile = profile || (typeof window !== 'undefined' ? (window as any).__user_profile : null);
    if (!activeProfile) return false;

    const role = String(activeProfile.role || '').toLowerCase().trim();
    if (role === 'customer' || role === 'client' || role === 'consumer') {
      return false;
    }

    if (this.isStoreOwnerOrSuperAdmin(activeProfile)) {
      return true;
    }

    if (activeProfile.hideNetProfit === true) {
      return false;
    }

    const perms = activeProfile.permissions || {};
    if (typeof perms.canViewFinancialReportsAndVaults === 'boolean') {
      return perms.canViewFinancialReportsAndVaults;
    }
    if (typeof perms.canAccessFinancials === 'boolean') {
      return perms.canAccessFinancials;
    }

    const canonical = resolveCanonicalStaffRole(role);
    if (canonical === 'store_manager' || canonical === 'treasury') {
      return true;
    }

    return false;
  }

  /**
   * 3. صلاحية تعديل الأسعار أو الخصومات (Edit Prices & Discounts RBAC)
   */
  static canEditPricesAndDiscounts(profile?: any): boolean {
    const activeProfile = profile || (typeof window !== 'undefined' ? (window as any).__user_profile : null);
    if (!activeProfile) return false;

    const role = String(activeProfile.role || '').toLowerCase().trim();
    if (role === 'customer' || role === 'client' || role === 'consumer') {
      return false;
    }

    if (this.isStoreOwnerOrSuperAdmin(activeProfile)) {
      return true;
    }

    const perms = activeProfile.permissions || {};
    if (typeof perms.canEditPricesAndDiscounts === 'boolean') {
      return perms.canEditPricesAndDiscounts;
    }
    if (typeof perms.canGiveDiscount === 'boolean') {
      return perms.canGiveDiscount;
    }

    const canonical = resolveCanonicalStaffRole(role);
    if (canonical === 'store_manager') {
      return true;
    }

    return false;
  }

  /**
   * 0. Unified Effective Store / Owner ID Resolver (توحيد استخراج معرف المحل الأب)
   * Guarantees that all operations, tables, drawers, and audit logs are attributed strictly
   * to the parent store regardless of whether the executor is the owner or any employee
   * (store_manager, cashier, treasury, warehouse, engineer, delivery_courier, consignment_office).
   */
  static getEffectiveStoreId(profile?: any, fallbackData?: any): string {
    const activeProfile = profile || (typeof window !== 'undefined' ? (window as any).__user_profile : null);
    if (!activeProfile && !fallbackData) return '';

    const role = String(activeProfile?.role || '').toLowerCase().trim();
    const isStaffMember = ALL_VALID_STAFF_ROLE_STRINGS.includes(role) || role === 'sub_user';

    const isSuperAdmin =
      role === 'superadmin' ||
      activeProfile?.isSuperAdmin === true ||
      activeProfile?.uid === 'master-a777503191' ||
      activeProfile?.ownerId === 'master-a777503191' ||
      activeProfile?.ownerId === 'system';

    // Explicit store reference on the operation payload takes precedence when SuperAdmin is operating on a shop
    const payloadStoreId =
      fallbackData?.ownerId ||
      fallbackData?.storeId ||
      fallbackData?.shopId ||
      fallbackData?.tenantId ||
      '';

    if (isSuperAdmin) {
      if (payloadStoreId && payloadStoreId !== 'system' && payloadStoreId !== 'master-a777503191') {
        return String(payloadStoreId).trim();
      }
      return '';
    }

    // Priority 1: Explicit parent store / owner reference on profile
    const parentStoreId =
      activeProfile?.ownerId ||
      activeProfile?.storeId ||
      activeProfile?.shopId ||
      activeProfile?.primaryStoreId ||
      activeProfile?.parentUid ||
      '';

    if (parentStoreId) {
      return String(parentStoreId).trim();
    }

    // Priority 2: Explicit store reference on the operation payload
    if (payloadStoreId) {
      return String(payloadStoreId).trim();
    }

    // Priority 3: If staff member has no parentStoreId resolved yet, check cached profile in localStorage
    if (isStaffMember && typeof window !== 'undefined') {
      try {
        const cachedRaw = localStorage.getItem('jam_cached_user_profile');
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          const cachedParent = cached?.ownerId || cached?.storeId || cached?.shopId || cached?.primaryStoreId || cached?.parentUid;
          if (cachedParent) return String(cachedParent).trim();
        }
      } catch {}
    }

    // Priority 4: Owner's own UID
    return String(activeProfile?.uid || activeProfile?.id || fallbackData?.uid || '').trim();
  }

  /**
   * Strips passwords, hashes, PINs, and sensitive secrets before saving user profile to localStorage/sessionStorage
   */
  static sanitizeUserProfileForStorage<T = any>(profile: T): T {
    if (!profile || typeof profile !== 'object') return profile;
    const sanitized: any = Array.isArray(profile) ? [...profile] : { ...profile };
    for (const field of this.sensitiveUserFields) {
      if (field in sanitized) {
        delete sanitized[field];
      }
    }
    // Ensure unified effective store ID is always stamped on the cached profile
    const effectiveStoreId = this.getEffectiveStoreId(sanitized);
    if (effectiveStoreId) {
      if (!sanitized.ownerId) sanitized.ownerId = effectiveStoreId;
      if (!sanitized.storeId) sanitized.storeId = effectiveStoreId;
    }
    return sanitized as T;
  }

  /**
   * Strips sensitive credentials and internal hardware/device identifiers from public B2B directory profiles
   */
  static sanitizePublicMerchantProfile<T = any>(profile: T): T {
    if (!profile || typeof profile !== 'object') return profile;
    const sanitized: any = this.stripCostAndProfitFields(this.sanitizeUserProfileForStorage(profile));
    delete sanitized.registered_pcs;
    delete sanitized.registered_mobiles;
    delete sanitized.hwid;
    delete sanitized.hwid_bypass;
    return sanitized as T;
  }

  /**
   * 1. Session & Cache Purge Controller (تطهير كاش الجلسة للعميل الجديد)
   * Wipes all user-specific data from localStorage and local state to ensure 100% clean sheet.
   */
  static purgeTenantCache(): string[] {
    console.log("🧹 [Multi-Tenant Purge] Performing deep session cache purge for clean-sheet user isolation...");
    const purgedKeys: string[] = [];
    const keysToPurge = [
      'jam_cached_user_profile',
      'customerPhone',
      'customerName',
      'user_token',
      'user_role',
      'current_shop_id',
      'jam_session_verified',
      'jam_remembered_username',
      'jam_remembered_password',
      'jam_remember_me',
      'jam_shop_subscription_expiry',
      'jam_last_sync',
      'jam_last_active',
      'jam_recent_transactions_signatures',
      'jam_license_cache',
      'jam_guest_recovery_force_owner'
    ];

    // Purge specific keys
    keysToPurge.forEach(key => {
      if (localStorage.getItem(key) !== null) {
        localStorage.removeItem(key);
        purgedKeys.push(key);
      }
    });

    // Purge any residual local fallbacks or user tour markers
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('tour_seen_') || key.startsWith('jam_local_shop_') || key.startsWith('jam_order_status_lock_'))) {
        localStorage.removeItem(key);
        purgedKeys.push(key);
      }
    }

    // Trigger clear internal memory registers
    if (typeof window !== 'undefined') {
      (window as any).__user_profile = null;
      (window as any).__lastTransactionId = null;
      (window as any).__transactionWriteCount = 0;
      (window as any).__quota_exceeded = false;
    }

    console.log(`✅ [Multi-Tenant Purge] Purged ${purgedKeys.length} localStorage cache & state variables.`);
    return purgedKeys;
  }

  /**
   * 2. Programmatic Query Validator & Filter Injector (التأكد والتحقق من قيود عزل المستعلم)
   * Inspects a query on a tenant collection. If it is missing a tenant constraint (ownerId / storeId),
   * it programmatically injects it or triggers a defensive lockdown block.
   */
  static verifyQueryConstraints(collectionPath: string, constraints: any[], activeOwnerId: string): { isValid: boolean; updatedConstraints: any[]; actionTaken: string } {
    const isTenantSpecific = this.tenantCollections.some(col => collectionPath.toLowerCase().includes(col.toLowerCase()));
    
    if (!isTenantSpecific) {
      return { isValid: true, updatedConstraints: constraints, actionTaken: 'Passed: Global collection' };
    }

    if (!activeOwnerId) {
      console.error(`🚨 [Security Alert] Unauthorized access block! Collection "${collectionPath}" queried without an active owner context.`);
      throw new Error(`خطأ حماية عزل البيانات: محاولة استعلام غير مصرح بها لجدول ${collectionPath} دون وجود مستأجر نشط.`);
    }

    // Check if there is an active 'where' constraint filtering by 'ownerId' or 'storeId'
    let hasTenantFilter = false;
    constraints.forEach(c => {
      // Introspect the query constraint structure (depends on Firestore JS SDK compiled objects)
      const str = JSON.stringify(c);
      if (str.includes('"ownerId"') || str.includes('"storeId"') || str.includes('"tenantId"') || str.includes(activeOwnerId)) {
        hasTenantFilter = true;
      }
    });

    if (hasTenantFilter) {
      return { isValid: true, updatedConstraints: constraints, actionTaken: 'Valid: Existing tenant isolation filter verified' };
    }

    // Programmatic auto-injection fallback (صمام الأمان التلقائي لحقن كود المستأجر)
    console.warn(`🛡️ [Multi-Tenant Security Gate] Injection Action: Query on "${collectionPath}" was missing tenant filter. Automatically injected filter for ownerId: ${activeOwnerId}`);
    
    // Create an explicit programmatic filter wrapper
    const injectedConstraint = realWhere('ownerId', '==', activeOwnerId);
    const updated = [injectedConstraint, ...constraints];

    return { 
      isValid: false, 
      updatedConstraints: updated, 
      actionTaken: `Safe fallback: Programmatically injected filter 'ownerId == ${activeOwnerId}'` 
    };
  }

  /**
   * Helper to check whether a Firestore collection path belongs to isolated tenant business ledgers
   */
  static isTenantCollection(collectionPath: string): boolean {
    if (!collectionPath) return false;
    const clean = collectionPath.trim().replace(/^\/+/, '');
    const segments = clean.split('/').filter(Boolean);
    const rootCol = segments[0] || '';

    // Non-tenant collections (identity, platform, and public directories)
    const nonTenantPrefixes = [
      'users',
      'user_index',
      'settings',
      'system',
      'stores',
      'emergency_hotfixes',
      'deals',
      'b2b_link_requests',
      'b2bConnectionKeys',
      'b2bStoreProfiles',
      'verification_otps',
      'system_bug_reports',
      'storeMedia',
      'publicHaraj',
      'telecom_packages_catalog'
    ];

    if (nonTenantPrefixes.some(prefix => rootCol.toLowerCase() === prefix.toLowerCase())) {
      return false;
    }

    return this.tenantCollections.some(col => 
      col.toLowerCase() === rootCol.toLowerCase() ||
      clean.toLowerCase().includes('/' + col.toLowerCase() + '/') ||
      clean.toLowerCase().endsWith('/' + col.toLowerCase())
    );
  }

  /**
   * 3. Voucher/Ledger Atomic Write Guard (صمام منع التداخل في القيود والسندات)
   * Verifies that any voucher, transaction, or inventory write contains the exact tenant context.
   */
  static validateVoucherWrite(collectionPath: string, data: any, activeOwnerId: string): boolean {
    if (!this.isTenantCollection(collectionPath)) return true;

    if (!activeOwnerId) {
      const fallbackId = data?.ownerId || data?.storeId || data?.shopId || data?.tenantId;
      if (fallbackId) return true;
      throw new Error("تنبيه أمان: لا يمكن تسجيل مستند مالي أو بضاعة دون تحديد هوية المستأجر النشط.");
    }

    const dataOwnerId = data?.ownerId || data?.storeId || data?.shopId || data?.tenantId;
    if (dataOwnerId && dataOwnerId !== activeOwnerId) {
      console.warn(`🛡️ [Multi-Tenant Isolation Guard] Write payload has ownerId: "${dataOwnerId}" but active profile session has: "${activeOwnerId}". Cross-tenant write blocked.`);
      throw new Error(`خرق أمني لعزل المستأجرين: تداخل معرّفات الحسابات! الحساب النشط (${activeOwnerId}) لا يطابق معرّف البيانات المرسلة (${dataOwnerId}).`);
    }

    return true;
  }

  /**
   * 4. Double Isolation Guard (Store Guard + Staff Guard + Tier Guard + Geo & Accounting Boundary)
   * Enforces strict merchant and employee data isolation inside each project tier and across store IDs & regional boundaries.
   */
  static validateStoreAndStaffIsolation(collectionPath: string, data: any, activeProfile: any): boolean {
    // 1. Non-tenant collections (e.g. users, settings, system) never block on tenant ledger checks
    if (!this.isTenantCollection(collectionPath)) {
      return true;
    }

    // 2. If no active profile yet (e.g. early startup, guest checkout), allow if payload has context
    if (!activeProfile) {
      return true;
    }

    // 3. SuperAdmin / Master Owner / Developer has full platform oversight
    const userRole = (activeProfile.role || '').toLowerCase();
    if (
      userRole === 'super_admin' || 
      userRole === 'superadmin' || 
      userRole === 'developer' || 
      userRole === 'master_owner' ||
      activeProfile.isSuperAdmin === true ||
      activeProfile.isOwner === true
    ) {
      return true;
    }

    // 4. Resolve unified effective store/owner ID
    const effectiveOwnerId = this.getEffectiveStoreId(activeProfile, data);

    if (!effectiveOwnerId) {
      // If user is a customer or guest placing an order, allow
      if (userRole === 'customer' || userRole === 'guest' || !userRole) {
        return true;
      }
      throw new Error("تنبيه حماية العزل: تعذر التحقق من هوية التاجر أو المالك للمستند.");
    }

    // 5. Verify staff scope lock (Cashier, Warehouse, Delivery, Tech, Staff stick strictly to merchant ownerId)
    const isStaffRole = [
      'cashier',
      'warehouse',
      'delivery',
      'driver',
      'technician',
      'employee',
      'sub_user',
      'inventory_manager',
      'staff',
      'accountant',
      'sales'
    ].includes(userRole);
    if (isStaffRole) {
      const dataOwnerId = data?.ownerId || data?.storeId || data?.shopId;
      if (dataOwnerId && dataOwnerId !== effectiveOwnerId) {
        console.warn(`🛡️ [Staff Guard Lockdown] Employee (${activeProfile.uid}, role: ${userRole}) attempted cross-merchant action!`);
        throw new Error("عزل الموظفين الصارم: لا يمتلك الموظف صلاحية للتعامل مع بيانات خارج نطاق متجر مالكه.");
      }
    }

    // 6. Verify Geographical & Accounting Boundary Isolation
    if (data && data.geoBoundary && activeProfile.geoBoundary && data.geoBoundary !== activeProfile.geoBoundary) {
      console.warn(`🛡️ [Geo-Isolation Lockdown] Blocked cross-region access attempt: ${data.geoBoundary} vs ${activeProfile.geoBoundary}`);
      throw new Error("حجب الأمان الجغرافي: محاولة الوصول لقيد خارج الحدود والنطاق الجغرافي المعين للمتجر.");
    }

    if (data && data.accountingBoundary && activeProfile.accountingBoundary && data.accountingBoundary !== activeProfile.accountingBoundary) {
      console.warn(`🛡️ [Accounting-Isolation Lockdown] Blocked cross-ledger access attempt: ${data.accountingBoundary} vs ${activeProfile.accountingBoundary}`);
      throw new Error("حجب الأمان المحاسبي: محاولة قيد أو تعديل دفتر حسابات يتبع نطاقاً محاسبياً مستقلاً.");
    }

    return this.validateVoucherWrite(collectionPath, data, effectiveOwnerId);
  }

  /**
   * 5. Non-Owner Clean-up Utility
   * Clears non-owner local account data, caches, and temporary sessions without generating any mock/dummy data.
   */
  static purgeAllNonOwnerAccountsAndData(): void {
    console.log("🧹 [Clean-Sheet Engine] Wiping non-owner account caches & data references...");
    this.purgeTenantCache();
    
    // Clear mock or non-owner tokens from localStorage
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && !key.includes('super_admin') && !key.includes('master_key')) {
        if (key.includes('demo') || key.includes('mock') || key.includes('user_') || key.includes('shop_')) {
          keysToRemove.push(key);
        }
      }
    }
    keysToRemove.forEach(k => localStorage.removeItem(k));
    console.log(`✅ [Clean-Sheet Engine] Purged ${keysToRemove.length} non-owner local references. System is clean.`);
  }

  /**
   * 6. Merchant Tier Identification & Strict Isolation
   * Maps shorthand merchant types:
   * 'm' -> 'importer' (مستورد)
   * 'j' -> 'mega_wholesale' (جملة الجملة)
   * 'g' -> 'wholesale' (جملة)
   * 't' -> 'retailer' (تجزئة)
   */
  static normalizeMerchantTier(tierCodeOrName: string): 'importer' | 'mega_wholesale' | 'wholesale' | 'retailer' {
    const code = (tierCodeOrName || '').toLowerCase().trim();
    if (code === 'm' || code === 'importer' || code === 'import' || code === 'مستورد') return 'importer';
    if (code === 'j' || code === 'mega_wholesale' || code === 'super_wholesale' || code === 'wholesale_wholesale' || code === 'جملة الجملة') return 'mega_wholesale';
    if (code === 'g' || code === 'wholesale' || code === 'wholesaler' || code === 'جملة') return 'wholesale';
    return 'retailer'; // Default 't'
  }

  /**
   * 7. Active Store Link Verification & Approved Tier Lookup
   * Checks whether an active, valid connection exists in store_links between buyer and supplier.
   */
  static async getApprovedStoreLink(supplierId: string, buyerShopId: string): Promise<{
    hasActiveLink: boolean;
    approvedTier: 'importer' | 'mega_wholesale' | 'wholesale' | 'retailer';
    linkDoc?: any;
    reason?: string;
  }> {
    if (!supplierId || !buyerShopId) {
      return { hasActiveLink: false, approvedTier: 'retailer', reason: 'معرفات المتاجر غير مكتملة' };
    }

    try {
      const { doc, getDoc, collection, query, where, getDocs } = await import('firebase/firestore');
      const { db } = await import('../firebase');

      // Check standard link IDs: link_{supplierId}_{buyerShopId} or link_{buyerShopId}_{supplierId}
      const directLinkId1 = `link_${supplierId.replace(/[^a-zA-Z0-9_-]/g, '_')}_${buyerShopId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
      const directLinkId2 = `link_${buyerShopId.replace(/[^a-zA-Z0-9_-]/g, '_')}_${supplierId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

      const snap1 = await getDoc(doc(db, 'store_links', directLinkId1));
      let linkData: any = null;

      if (snap1.exists()) {
        linkData = snap1.data();
      } else {
        const snap2 = await getDoc(doc(db, 'store_links', directLinkId2));
        if (snap2.exists()) {
          linkData = snap2.data();
        }
      }

      // Query store_links by sourceStore & targetEntity
      if (!linkData) {
        const q1 = query(
          collection(db, 'store_links'),
          where('sourceStore', '==', supplierId),
          where('targetEntity', '==', buyerShopId)
        );
        const docs1 = await getDocs(q1);
        if (!docs1.empty) {
          linkData = docs1.docs[0].data();
        } else {
          const q2 = query(
            collection(db, 'store_links'),
            where('sourceStore', '==', buyerShopId),
            where('targetEntity', '==', supplierId)
          );
          const docs2 = await getDocs(q2);
          if (!docs2.empty) {
            linkData = docs2.docs[0].data();
          }
        }
      }

      // Query b2bConnections fallback
      if (!linkData) {
        const connId1 = `${buyerShopId}_${supplierId}`;
        const connSnap = await getDoc(doc(db, 'b2bConnections', connId1));
        if (connSnap.exists()) {
          linkData = connSnap.data();
        }
      }

      if (!linkData) {
        return {
          hasActiveLink: false,
          approvedTier: 'retailer',
          reason: 'لا يوجد وثيقة ارتباط في store_links مع هذا المورد. يلزم إدخال كود الارتباط أو موافقة المورد.'
        };
      }

      const status = (linkData.status || '').toUpperCase();
      if (status !== 'ACTIVE') {
        return {
          hasActiveLink: false,
          approvedTier: 'retailer',
          linkDoc: linkData,
          reason: `حالة الارتباط غير مفعلة (${linkData.status || 'معلق'}).`
        };
      }

      // Expiration check
      if (linkData.validUntil) {
        const expiry = new Date(linkData.validUntil).getTime();
        if (!isNaN(expiry) && expiry <= Date.now()) {
          return {
            hasActiveLink: false,
            approvedTier: 'retailer',
            linkDoc: linkData,
            reason: 'انتهت صلاحية وثيقة الارتباط التجاري. يرجى التجديد مع المورد.'
          };
        }
      }

      const rawTier = linkData.approvedTier || linkData.customPriceTier || linkData.assignedPriceTier || 'wholesale';
      const approvedTier = this.normalizeMerchantTier(rawTier);

      return {
        hasActiveLink: true,
        approvedTier,
        linkDoc: linkData
      };
    } catch (err: any) {
      console.warn('[MultiTenantService] Error checking approved store link:', err);
      return {
        hasActiveLink: false,
        approvedTier: 'retailer',
        reason: 'تعذر التحقق من وثيقة الارتباط: ' + err.message
      };
    }
  }

  /**
   * 8. Supplier Product Catalog Filter & Strict Price Protection
   * - Filters products strictly by ownerId == selectedSupplierId to prevent inventory leakage.
   * - Displays ONLY the approved tier price for the buyer.
   * - Strictly scrubs and removes costPrice, cost, and purchasePrice fields completely.
   */
  static async getSupplierProductsForBuyer(supplierId: string, buyerShopId: string): Promise<{
    allowed: boolean;
    products: any[];
    approvedTier: 'importer' | 'mega_wholesale' | 'wholesale' | 'retailer';
    reason?: string;
  }> {
    const linkCheck = await this.getApprovedStoreLink(supplierId, buyerShopId);
    if (!linkCheck.hasActiveLink) {
      return {
        allowed: false,
        products: [],
        approvedTier: 'retailer',
        reason: linkCheck.reason || 'لا يرى التاجر بضاعة مورد آخر إلا بعد وجود وثيقة ربط نشطة في store_links.'
      };
    }

    try {
      const { collection, query, where, getDocs } = await import('firebase/firestore');
      const { db } = await import('../firebase');

      // 1. Query wholesaleProducts strictly filtered by ownerId / wholesalerId == supplierId
      const prodsRef = collection(db, 'wholesaleProducts');
      const q = query(
        prodsRef,
        where('wholesalerId', '==', supplierId),
        where('isActive', '==', true)
      );

      const snap = await getDocs(q);
      const rawProducts: any[] = [];
      snap.forEach(d => {
        rawProducts.push({ id: d.id, ...d.data() });
      });

      // Also check shops/{supplierId}/public_catalog if wholesaleProducts is empty (strictly published items only, never private inventory)
      if (rawProducts.length === 0) {
        try {
          const publicCatalogRef = collection(db, 'shops', supplierId, 'public_catalog');
          const publicCatalogQ = query(publicCatalogRef, where('isActive', '==', true));
          const publicSnap = await getDocs(publicCatalogQ);
          publicSnap.forEach(d => {
            const data = d.data();
            if (data.hidden !== true && data.isActive !== false) {
              rawProducts.push({ id: d.id, wholesalerId: supplierId, ownerId: supplierId, ...data });
            }
          });
        } catch (_) {}
      }

      const approvedTier = linkCheck.approvedTier;

      // 2. Map products with strict price protection and costPrice removal
      const sanitizedProducts = rawProducts
        .filter(p => (p.ownerId === supplierId || p.wholesalerId === supplierId || p.storeId === supplierId) && p.hidden !== true && p.isActive !== false)
        .map(prod => {
          const originalPrice = Number(prod.price || prod.wholesalePrice || prod.retailPrice || 0);
          let tierPrice = originalPrice;

          if (approvedTier === 'importer') {
            tierPrice = Number(prod.prices?.importer ?? prod.prices?.imported ?? prod.importerPrice ?? prod.price_importer ?? (originalPrice * 0.78));
          } else if (approvedTier === 'mega_wholesale') {
            tierPrice = Number(prod.prices?.mega_wholesale ?? prod.prices?.wholesale_wholesale ?? prod.superWholesalePrice ?? prod.price_mega_wholesale ?? (originalPrice * 0.84));
          } else if (approvedTier === 'wholesale') {
            tierPrice = Number(prod.prices?.wholesale ?? prod.wholesalePrice ?? prod.price_wholesale ?? (originalPrice * 0.90));
          } else {
            tierPrice = Number(prod.prices?.retail ?? prod.retailPrice ?? prod.price_retail ?? originalPrice);
          }

          tierPrice = Math.max(1, Math.round(tierPrice));

          // Create pristine sanitized copy WITHOUT cost fields
          const clean: any = {
            id: prod.id,
            name: prod.name || prod.productName || 'صنف مورد',
            category: prod.category || 'عام',
            barcode: prod.barcode || '',
            imageUrl: prod.imageUrl || prod.image || '',
            unit: prod.unit || 'حبة',
            price: tierPrice,
            approvedTierPrice: tierPrice,
            approvedTier,
            minOrderQty: prod.minOrderQty || prod.minQuantity || 1,
            ownerId: supplierId,
            wholesalerId: supplierId,
            wholesalerName: prod.wholesalerName || prod.storeName || 'المورد المعتمد',
            availableStock: Number(prod.stock ?? prod.availableStock ?? prod.quantity ?? 0) > 0,
            inStock: Number(prod.stock ?? prod.availableStock ?? prod.quantity ?? 0) > 0
          };

          // Explicitly ensure NO cost price or internal margin leaks
          delete clean.costPrice;
          delete clean.cost;
          delete clean.purchasePrice;
          delete clean.buyPrice;
          delete clean.supplierCost;
          delete clean.margin;

          return clean;
        });

      return {
        allowed: true,
        products: sanitizedProducts,
        approvedTier
      };
    } catch (err: any) {
      console.error('[MultiTenantService] Error loading supplier products:', err);
      return {
        allowed: false,
        products: [],
        approvedTier: linkCheck.approvedTier,
        reason: 'حدث خطأ أثناء جلب بضاعة المورد: ' + err.message
      };
    }
  }

  /**
   * 9. Automatic Chat Thread Activation
   * Once linked in store_links, automatically ensures a direct chat document exists
   * in `chats` so the merchants appear instantly in each other's chat hub.
   */
  static async ensureChatThreadOnLink(merchantA: string, merchantB: string, metadata?: any): Promise<string> {
    if (!merchantA || !merchantB) return '';
    const cleanA = merchantA.replace(/[^a-zA-Z0-9_-]/g, '_');
    const cleanB = merchantB.replace(/[^a-zA-Z0-9_-]/g, '_');
    const sorted = [cleanA, cleanB].sort();
    const chatId = `b2b_chat_${sorted[0]}_${sorted[1]}`;

    try {
      const { doc, getDoc, setDoc, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../firebase');

      const chatRef = doc(db, 'chats', chatId);
      const snap = await getDoc(chatRef);

      if (!snap.exists()) {
        await setDoc(chatRef, {
          id: chatId,
          participantIds: [merchantA, merchantB],
          participants: [merchantA, merchantB],
          type: 'b2b_direct',
          status: 'active',
          linkedViaStoreLink: true,
          lastMessage: 'تم تفعيل الارتباط التجاري B2B بنجاح. يمكنكما الآن بدء المحادثة المباشرة.',
          lastMessageAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          metadata: metadata || {}
        });
        console.log(`✅ [MultiTenantService] Automatic chat thread established between [${merchantA}] and [${merchantB}]: ${chatId}`);
      }

      return chatId;
    } catch (err) {
      console.warn('[MultiTenantService] Note on chat thread activation:', err);
      return chatId;
    }
  }
}

export const getEffectiveStoreId = (profile?: any, fallbackData?: any): string =>
  MultiTenantService.getEffectiveStoreId(profile, fallbackData);

export const getEffectiveOwnerId = getEffectiveStoreId;



import { UserProfile, UserRole } from '../types';

export type AppVariantType = 
  | 'JAM_STORE'    // APK 1: تطبيق التجار والمتاجر (Jam store) - Package: com.jam.store
  | 'JAM_MAIN'     // Alias for JAM_STORE
  | 'JAM_CUSTOMER_VIP' // APK 2: تطبيق الزبائن والمواطنين (Store pro) - Package: com.jam.storepro
  | 'JAM_PORTAL'   // Alias for JAM_CUSTOMER_VIP
  | 'JAM_CUSTOMER' // Alias for JAM_CUSTOMER_VIP
  | 'JAM_DESKTOP'  // EXE: تطبيق الكمبيوتر المباشر لسطح المكتب (Jam store)
  | 'JAM_RETAIL'   // Alias
  | 'JAM_WHOLESALE'// Alias
  | 'JAM_MASTER'   // Alias
  | 'JAM_IMPORTER' // Alias
  | 'ALL';         // النسخة الشاملة للتطوير والتحكم الشامل

export interface AppVariantInfo {
  code: AppVariantType;
  key: string;
  titleAr: string;
  appName: string;
  subtitleAr: string;
  category: 'CUSTOMER' | 'MERCHANT' | 'DESKTOP' | 'MASTER_OWNER';
  editionNumber: string;
  iconName: string;
  packageId: string;
  badgeColor: string;
  accentGradient: string;
  allowedRoles: string[];
  descriptionAr: string;
}

export const APP_VARIANTS: Record<AppVariantType, AppVariantInfo> = {
  JAM_STORE: {
    code: 'JAM_STORE',
    key: 'jam_store',
    appName: 'Jam store',
    titleAr: 'تطبيق التجار (Jam store)',
    subtitleAr: 'حزمة APK رقم (1) - النظام الموحد للتجار، الكاشير، المحلات، والمخازن',
    category: 'MERCHANT',
    editionNumber: 'تطبيق التجار (Jam store)',
    iconName: 'Store',
    packageId: 'com.jam.store',
    badgeColor: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
    accentGradient: 'from-sky-500 to-blue-600',
    allowedRoles: ['owner', 'superadmin', 'manager', 'cashier', 'sales', 'wholesaler', 'importer', 'engineer', 'staff', 'employee', 'retailer', 'packer', 'delivery_agent', 'admin'],
    descriptionAr: 'تطبيق الإدارة والبيع الكامل للتجار والمحلات والمخازن والكاشير.'
  },
  JAM_MAIN: {
    code: 'JAM_STORE',
    key: 'jam_main',
    appName: 'Jam store',
    titleAr: 'تطبيق التجار (Jam store)',
    subtitleAr: 'حزمة APK رقم (1) - النظام الموحد للتجار، الكاشير، المحلات، والمخازن',
    category: 'MERCHANT',
    editionNumber: 'تطبيق التجار (Jam store)',
    iconName: 'Store',
    packageId: 'com.jam.store',
    badgeColor: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
    accentGradient: 'from-sky-500 to-blue-600',
    allowedRoles: ['owner', 'superadmin', 'manager', 'cashier', 'sales', 'wholesaler', 'importer', 'engineer', 'staff', 'employee', 'retailer', 'packer', 'delivery_agent', 'admin'],
    descriptionAr: 'تطبيق الإدارة والبيع الكامل للتجار والمحلات والمخازن والكاشير.'
  },
  JAM_CUSTOMER_VIP: {
    code: 'JAM_CUSTOMER_VIP',
    key: 'store_pro',
    appName: 'Store pro',
    titleAr: 'تطبيق الزبائن (Store pro)',
    subtitleAr: 'حزمة APK رقم (2) - تطبيق المواطنين والزبائن المباشر',
    category: 'CUSTOMER',
    editionNumber: 'تطبيق الزبائن (Store pro)',
    iconName: 'ShoppingBag',
    packageId: 'com.jam.storepro',
    badgeColor: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    accentGradient: 'from-emerald-500 to-teal-600',
    allowedRoles: ['customer', 'retail_customer', 'customer/client', 'client', 'guest'],
    descriptionAr: 'التطبيق المخصص للمواطنين والزبائن لمتابعة المشتريات والديون والطلبات.'
  },
  JAM_PORTAL: {
    code: 'JAM_CUSTOMER_VIP',
    key: 'jam_portal',
    appName: 'Store pro',
    titleAr: 'تطبيق الزبائن (Store pro)',
    subtitleAr: 'حزمة APK رقم (2) - تطبيق المواطنين والزبائن المباشر',
    category: 'CUSTOMER',
    editionNumber: 'تطبيق الزبائن (Store pro)',
    iconName: 'ShoppingBag',
    packageId: 'com.jam.storepro',
    badgeColor: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    accentGradient: 'from-emerald-500 to-teal-600',
    allowedRoles: ['customer', 'retail_customer', 'customer/client', 'client', 'guest'],
    descriptionAr: 'التطبيق المخصص للمواطنين والزبائن لمتابعة المشتريات والديون والطلبات.'
  },
  JAM_CUSTOMER: {
    code: 'JAM_CUSTOMER_VIP',
    key: 'jam_customer',
    appName: 'Store pro',
    titleAr: 'تطبيق الزبائن (Store pro)',
    subtitleAr: 'حزمة APK رقم (2) - تطبيق المواطنين والزبائن المباشر',
    category: 'CUSTOMER',
    editionNumber: 'تطبيق الزبائن (Store pro)',
    iconName: 'ShoppingBag',
    packageId: 'com.jam.storepro',
    badgeColor: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    accentGradient: 'from-emerald-500 to-teal-600',
    allowedRoles: ['customer', 'retail_customer', 'customer/client', 'client', 'guest'],
    descriptionAr: 'التطبيق المخصص للمواطنين والزبائن لمتابعة المشتريات والديون والطلبات.'
  },
  JAM_DESKTOP: {
    code: 'JAM_DESKTOP',
    key: 'jam_desktop',
    appName: 'Jam store',
    titleAr: 'برنامج سطح المكتب (Jam store)',
    subtitleAr: 'حزمة EXE - تطبيق الويندوز المباشر لسطح المكتب وطابعات الفواتير',
    category: 'DESKTOP',
    editionNumber: 'EXE الويندوز',
    iconName: 'Monitor',
    packageId: 'com.jam.store.desktop',
    badgeColor: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
    accentGradient: 'from-purple-500 to-indigo-600',
    allowedRoles: ['owner', 'superadmin', 'manager', 'cashier', 'sales', 'wholesaler', 'importer', 'engineer', 'staff', 'employee', 'retailer', 'packer', 'delivery_agent', 'admin'],
    descriptionAr: 'برنامج الويندوز المباشر لأجهزة الكاشير والمحلات وطباعة الفواتير بدون إنترنت.'
  },
  JAM_RETAIL: {
    code: 'JAM_STORE',
    key: 'jam_retail',
    appName: 'Jam store',
    titleAr: 'تطبيق التجار (Jam store)',
    subtitleAr: 'تطبيق تجزئة المحلات والتجار',
    category: 'MERCHANT',
    editionNumber: 'تطبيق التجار',
    iconName: 'Store',
    packageId: 'com.jam.store',
    badgeColor: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
    accentGradient: 'from-sky-500 to-blue-600',
    allowedRoles: ['owner', 'superadmin', 'manager', 'cashier', 'sales', 'wholesaler', 'importer', 'engineer', 'staff', 'employee', 'retailer', 'admin'],
    descriptionAr: 'تطبيق إدارة المتاجر والتجزئة.'
  },
  JAM_WHOLESALE: {
    code: 'JAM_STORE',
    key: 'jam_wholesale',
    appName: 'Jam store',
    titleAr: 'تطبيق التجار (Jam store)',
    subtitleAr: 'تطبيق تجار الجملة والمستودعات',
    category: 'MERCHANT',
    editionNumber: 'تطبيق التجار',
    iconName: 'Store',
    packageId: 'com.jam.store',
    badgeColor: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
    accentGradient: 'from-sky-500 to-blue-600',
    allowedRoles: ['owner', 'superadmin', 'manager', 'cashier', 'sales', 'wholesaler', 'importer', 'engineer', 'staff', 'employee', 'retailer', 'admin'],
    descriptionAr: 'تطبيق إدارة مبيعات الجملة والمخازن.'
  },
  JAM_MASTER: {
    code: 'JAM_STORE',
    key: 'jam_master',
    appName: 'Jam store',
    titleAr: 'تطبيق التجار (Jam store)',
    subtitleAr: 'تطبيق الموزعين وكبار التجار',
    category: 'MERCHANT',
    editionNumber: 'تطبيق التجار',
    iconName: 'Store',
    packageId: 'com.jam.store',
    badgeColor: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
    accentGradient: 'from-sky-500 to-blue-600',
    allowedRoles: ['owner', 'superadmin', 'manager', 'cashier', 'sales', 'wholesaler', 'importer', 'engineer', 'staff', 'employee', 'retailer', 'admin'],
    descriptionAr: 'تطبيق الموزعين وكبار التجار.'
  },
  JAM_IMPORTER: {
    code: 'JAM_STORE',
    key: 'jam_importer',
    appName: 'Jam store',
    titleAr: 'تطبيق التجار (Jam store)',
    subtitleAr: 'تطبيق المستوردين والتوكيلات',
    category: 'MERCHANT',
    editionNumber: 'تطبيق التجار',
    iconName: 'Store',
    packageId: 'com.jam.store',
    badgeColor: 'bg-sky-500/10 text-sky-400 border-sky-500/30',
    accentGradient: 'from-sky-500 to-blue-600',
    allowedRoles: ['owner', 'superadmin', 'manager', 'cashier', 'sales', 'wholesaler', 'importer', 'engineer', 'staff', 'employee', 'retailer', 'admin'],
    descriptionAr: 'تطبيق المستوردين والتوكيلات التجارية.'
  },
  ALL: {
    code: 'ALL',
    key: 'ALL',
    appName: 'Jam store & Store pro',
    titleAr: 'المنظومة الشاملة (Jam store & Store pro)',
    subtitleAr: 'النسخة الكاملة للربط والتحكم الشامل',
    category: 'MASTER_OWNER',
    editionNumber: 'نسخة المالك الشاملة',
    iconName: 'Crown',
    packageId: 'com.jam.master.all',
    badgeColor: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/30',
    accentGradient: 'from-amber-400 via-yellow-500 to-amber-600',
    allowedRoles: ['*'],
    descriptionAr: 'تمنح المالك والإدارة العليا تحكماً كاملاً للربط والتنقل بين جميع التطبيقات.'
  }
};

/**
 * Switch active variant in localStorage and trigger instant reload/event
 */
export function switchAppVariant(variantCode: AppVariantType): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem('JAM_APP_VARIANT', variantCode);
  }
  if (typeof window !== 'undefined') {
    (window as any).JAM_APP_VARIANT = variantCode;
    applyVariantBranding(variantCode);
    window.dispatchEvent(new CustomEvent('JAM_VARIANT_CHANGED', { detail: { variant: variantCode } }));
  }
}

/**
 * Apply title and meta branding according to active variant
 */
export function applyVariantBranding(variantCode?: AppVariantType): void {
  const code = variantCode || getCurrentVariant();
  const info = APP_VARIANTS[code] || APP_VARIANTS.ALL;

  if (typeof document !== 'undefined') {
    document.title = `${info.titleAr} - JAM SYSTEM PRO`;
  }
}

// Auto-apply branding on load
if (typeof window !== 'undefined') {
  try {
    applyVariantBranding();
  } catch (e) {
    // SSR fallback
  }
}

/**
 * Get active application variant
 */
export function getCurrentVariant(): AppVariantType {
  const envVar = import.meta.env.VITE_APP_VARIANT as string | undefined;
  const localVar = typeof localStorage !== 'undefined' ? localStorage.getItem('JAM_APP_VARIANT') : null;
  const windowVar = typeof window !== 'undefined' ? (window as any).JAM_APP_VARIANT : null;

  const raw = envVar || localVar || windowVar || 'ALL';
  
  if (raw in APP_VARIANTS) {
    return raw as AppVariantType;
  }
  
  // Also check key matching
  for (const variant of Object.values(APP_VARIANTS)) {
    if (variant.key === raw) {
      return variant.code;
    }
  }

  return 'ALL';
}

/**
 * Helper to check if an identifier/email/role belongs to the Master Project Owner (العصر الحديث للأنظمة المحاسبية (MEAS) - 777503191 / a777503191).
 * Master Project Owner can log in through ANY application (Merchant APK, Customer APK, Desktop EXE, Web).
 */
export function isMasterOwnerIdentity(
  role?: string | null,
  email?: string | null,
  identifier?: string | null
): boolean {
  const normalizedRole = (role || '').toLowerCase().trim();
  const normalizedEmail = (email || '').toLowerCase().trim();
  const normalizedIdent = (identifier || '').toLowerCase().trim();
  const emailHandle = normalizedEmail.includes('@') ? normalizedEmail.split('@')[0] : normalizedEmail;

  return (
    normalizedRole === 'superadmin' ||
    normalizedEmail === 'a777503191@gmail.com' ||
    normalizedEmail === 'system@jam-pro.net' ||
    emailHandle === 'a777503191' ||
    emailHandle === 'a_777503191' ||
    emailHandle === '777503191' ||
    normalizedIdent === 'a777503191' ||
    normalizedIdent === 'a_777503191' ||
    normalizedIdent === '777503191' ||
    normalizedIdent === 'a777503191@gmail.com'
  );
}

/**
 * Strictly check if user role and identifier are permitted to enter the current app variant.
 * - Customer APK (Store pro): ONLY citizens whose identifier/email handle is pure digits (no letters before the number), PLUS Master Project Owner.
 * - Merchant APK (Jam store) & Desktop EXE: ONLY merchants (registered by Owner or by other merchants with prefix m_, j_, g_, t_) and staff (o_), PLUS Master Project Owner.
 */
export function validateUserVariantAccess(
  role?: string | null,
  email?: string | null,
  identifier?: string | null
): { allowed: boolean; message?: string; targetVariant?: string } {
  const currentVariant = getCurrentVariant();

  const normalizedRole = (role || '').toLowerCase().trim();
  const normalizedEmail = (email || '').toLowerCase().trim();
  const normalizedIdent = (identifier || '').toLowerCase().trim();

  // 1. 👑 Master Project Owner (العصر الحديث للأنظمة المحاسبية (MEAS) - 777503191 / a777503191) has unrestricted access across ALL app versions & interfaces
  if (isMasterOwnerIdentity(normalizedRole, normalizedEmail, normalizedIdent)) {
    return { allowed: true };
  }

  const emailHandle = normalizedEmail.includes('@') ? normalizedEmail.split('@')[0] : normalizedEmail;
  const checkStr = (normalizedIdent.includes('@') ? normalizedIdent.split('@')[0] : normalizedIdent) || emailHandle;

  // Check if identifier has any letter prefix before digits (e.g. m_77..., j_77..., g_77..., t_77..., o_77..., m77...)
  const hasLetterPrefix = /^[a-z]+_?\d{3,15}$/i.test(checkStr) || /[a-z]/i.test(checkStr);
  const isPureDigitsOnly = /^\d{4,15}$/.test(checkStr.replace(/[\s\-\(\)\+]/g, ''));

  const isCustomerRole = [
    'customer',
    'retail_customer',
    'customer/client',
    'client',
    'guest'
  ].includes(normalizedRole);

  const isMerchantOrStaffRole = [
    'owner',
    'superadmin',
    'manager',
    'cashier',
    'sales',
    'wholesaler',
    'importer',
    'engineer',
    'staff',
    'employee',
    'retailer',
    'packer',
    'delivery_agent',
    'driver',
    'admin',
    'merchant_client'
  ].includes(normalizedRole);

  const variantInfo = APP_VARIANTS[currentVariant];
  const isCustomerApp =
    currentVariant === 'JAM_CUSTOMER_VIP' ||
    currentVariant === 'JAM_PORTAL' ||
    currentVariant === 'JAM_CUSTOMER' ||
    variantInfo?.category === 'CUSTOMER';

  // 2. If this is the Customer App (Store pro): strictly citizens with pure digits ONLY (no letter before number)
  if (isCustomerApp) {
    if (hasLetterPrefix || !isPureDigitsOnly || (isMerchantOrStaffRole && !isCustomerRole)) {
      return {
        allowed: false,
        message: 'عذراً، تطبيق الزبائن (Store pro) مخصص للمواطنين فقط (الذين رقم دخولهم أرقام صافية بدون أي حرف قبله). حسابات التجار تُفتح عبر تطبيق التجار (Jam store).',
        targetVariant: 'Jam store'
      };
    }
    return { allowed: true };
  }

  // 3. If this is the Merchant App (Jam store / Desktop EXE / ERP Login):
  // Citizens with pure digits (no letter prefix) or customer role cannot enter the Merchant ERP App
  if ((isPureDigitsOnly && !hasLetterPrefix) || (isCustomerRole && !hasLetterPrefix)) {
    return {
      allowed: false,
      message: 'عذراً، هذا الحساب خاص بالمواطنين (رقم هاتف صافي بدون حرف بادئة). تطبيق التجار مخصص للتجار فقط، يرجى الدخول عبر تطبيق الزبائن (Store pro).',
      targetVariant: 'Store pro'
    };
  }

  if (currentVariant === 'ALL' || !variantInfo) {
    return { allowed: true };
  }

  // 4. Merchant & Staff Role Check
  const isAllowedInVariant =
    variantInfo.allowedRoles.includes(normalizedRole) ||
    variantInfo.allowedRoles.includes('*') ||
    hasLetterPrefix;

  if (isAllowedInVariant) {
    return { allowed: true };
  }

  return {
    allowed: false,
    message: `حسابك غير مصرح له بالدخول في هذه النسخة (${variantInfo.titleAr}). يرجى استخدام تطبيق التجار (Jam store).`,
    targetVariant: 'Jam store'
  };
}


/**
 * 🏷️ JAM SYSTEM PRO - Unified Account Prefix & Role Architecture
 * =========================================================================
 * Single source of truth for distinguishing user roles and multi-tenant tiers
 * via standardized single-letter prefixes:
 *
 *   'a' -> مالك المشروع (Project Owner / SuperAdmin)
 *   'm' -> مستورد (Importer)
 *   'j' -> جملة الجملة (Mega Wholesale / Super Wholesale)
 *   'g' -> جملة (Wholesale)
 *   't' -> تجزئة (Retailer)
 *   'o' -> موظفي وعمال المحلات (Shop Staff & Employees)
 *   ''  -> زبائن تطبيق الزبائن (VIP Customer App Clients - plain phone, no prefix)
 *   --  -> عملاء الطلب الذاتي (Guest self-order - no account, name & phone on order)
 *
 * Fully decoupled from legacy email domains (@gmail, @yahoo, @jam.com, etc.).
 */

export const ACCOUNT_PREFIXES = {
  MASTER_OWNER: 'a',
  IMPORTER: 'm',
  MEGA_WHOLESALE: 'j',
  WHOLESALE: 'g',
  RETAIL: 't',
  STAFF: 'o'
} as const;

export type AccountPrefix = 'a' | 'm' | 'j' | 'g' | 't' | 'o' | '';

export interface ParsedIdentifier {
  raw: string;
  prefix: AccountPrefix;
  cleanPhone: string;
  prefixedUsername: string;
  isEmail: boolean;
  detectedRole?: string;
  detectedBusinessType?: string;
  isMasterOwner: boolean;
  isShopOwner: boolean;
  isStaff: boolean;
  isCustomer: boolean;
}

/**
 * 👑 Absolute Master Project Owner & SuperAdmin Guard (Master Bypass)
 * Checks email (a777503191@gmail.com), UID, phone (777503191), and safe offline/session fallback.
 */
export const isMasterProjectOwner = (userOrProfile?: any): boolean => {
  const checkObj = (obj: any): boolean => {
    if (!obj || typeof obj !== 'object') return false;
    const uid = String(obj.uid || '').toLowerCase().trim();
    const username = String(obj.username || obj.prefixedUsername || '').toLowerCase().trim();
    const email = String(obj.email || '').toLowerCase().trim();
    const phone = String(obj.phone || obj.shopPhone || '').replace(/[^0-9]/g, '');

    return (
      email === 'a777503191@gmail.com' ||
      email === 'system@jam-pro.net' ||
      email === 'a777503191@jam-pro.net' ||
      email === 'a_777503191@jam-pro.net' ||
      email === 'superadmin_master@jam-pro.net' ||
      email === 'joad7723@gmail.com' ||
      email === 'abojoadabdo7723@gmail.com' ||
      uid === 'a777503191' ||
      uid === 'master-a777503191' ||
      uid === 'master-joad7723' ||
      username === 'a777503191' ||
      username === 'a_777503191' ||
      username === 'joad7723' ||
      phone === '777503191' ||
      phone === '0777503191' ||
      phone === '967777503191'
    );
  };

  // If a specific user/profile object was passed, evaluate ONLY that object — never fall back to stale cached sessions
  if (userOrProfile !== undefined) {
    return checkObj(userOrProfile);
  }

  // Zero-arg fallback ONLY checks active in-memory profile
  if (typeof window !== 'undefined') {
    try {
      const winProfile = (window as any).__user_profile;
      if (winProfile) return checkObj(winProfile);
    } catch {}
  }

  return false;
};

export const isSuperAdmin = (userOrProfile?: any): boolean => isMasterProjectOwner(userOrProfile);

export const getMasterFallbackProfile = (uid = 'master-a777503191', email = 'a777503191@gmail.com'): any => ({
  uid: uid || 'master-a777503191',
  ownerId: 'system',
  shopId: 'system',
  name: 'المالك المطور (777503191)',
  phone: '777503191',
  username: 'a777503191',
  prefixedUsername: 'a777503191',
  accountPrefix: 'a',
  email: email || 'a777503191@gmail.com',
  role: 'superadmin',
  userRole: 'superadmin',
  isSuperAdmin: true,
  isOwner: true,
  isProgramUser: true,
  businessTier: 'wholesale',
  tier: 'wholesale',
  businessType: 'wholesale',
  networkRole: 'wholesaler',
  status: 'active',
  isActivated: true,
  isLifetime: true,
  subscriptionType: 'lifetime',
  hwid_bypass: true,
  maxDevices: 99,
  max_allowed_pcs: 99,
  max_allowed_mobiles: 99,
  isSecurityCodeSet: true,
  mustChangeSecurityCode: false,
  securityCode: '7727',
  shopName: 'JAM System Pro',
  currency: 'YER',
  permissions: [
    'all',
    'superadmin',
    'owner',
    'wholesale_master',
    'wholesale',
    'b2b_wholesale',
    'inventory',
    'sales',
    'reports',
    'settings',
    'finances',
    'purchases',
    'maintenance',
    'multi_tier_control'
  ]
});

export class AccountPrefixService {
  /**
   * Central check for Master Project Owner
   */
  public static isMasterProjectOwner(userOrProfile: any): boolean {
    return isMasterProjectOwner(userOrProfile);
  }
  public static isSuperAdmin(userOrProfile: any): boolean {
    return isMasterProjectOwner(userOrProfile);
  }
  /**
   * Determine the official letter prefix for a business type and role
   */
  public static getPrefix(businessType?: string, role?: string): AccountPrefix {
    const normRole = (role || '').toLowerCase();
    const normType = (businessType || '').toLowerCase();

    // 1. Master Owner
    if (
      normRole === 'superadmin' || 
      normRole === 'super_admin' || 
      normRole === 'developer' || 
      normRole === 'master_owner'
    ) {
      return ACCOUNT_PREFIXES.MASTER_OWNER; // 'a'
    }

    // 2. Staff / Employees / Delivery Agents / Warehouse Packers of shops
    if (
      [
        'cashier',
        'technician',
        'employee',
        'sub_user',
        'inventory_manager',
        'accountant',
        'sales',
        'engineer',
        'packer',
        'staff',
        'warehouse',
        'delivery_agent',
        'driver'
      ].includes(normRole) &&
      normRole !== 'owner' && normRole !== 'manager'
    ) {
      return ACCOUNT_PREFIXES.STAFF; // 'o'
    }

    // 3. Shop Owners / Managers classified by Business Type
    switch (normType) {
      case 'importer':
        return ACCOUNT_PREFIXES.IMPORTER; // 'm'
      case 'mega_wholesale':
        return ACCOUNT_PREFIXES.MEGA_WHOLESALE; // 'j'
      case 'wholesale':
        return ACCOUNT_PREFIXES.WHOLESALE; // 'g'
      case 'retailer':
      case 'retail':
        return ACCOUNT_PREFIXES.RETAIL; // 't'
      default:
        // Default merchant tier to Retailer if manager/owner, or staff if employee
        if (normRole === 'owner' || normRole === 'manager') {
          return ACCOUNT_PREFIXES.RETAIL; // 't'
        }
        return '';
    }
  }

  /**
   * Clean raw phone number (strip international codes 967, 00967, +967, spaces, dashes, underscores)
   */
  public static cleanRawPhone(phone: string): string {
    if (!phone) return '';
    let cleaned = phone.replace(/[\s\-\(\)\+_]/g, '').trim();
    if (cleaned.startsWith('00967') && cleaned.length > 5) {
      cleaned = cleaned.substring(5);
    } else if (cleaned.startsWith('967') && cleaned.length > 3) {
      cleaned = cleaned.substring(3);
    }
    // Remove leading zero if Yemeni mobile (e.g. 0777123456 -> 777123456)
    if (cleaned.startsWith('0') && cleaned.length === 10) {
      cleaned = cleaned.substring(1);
    }
    return cleaned;
  }

  /**
   * Format the final prefixed username (e.g. 'm777123456', 'a777503191')
   */
  public static formatPrefixedUsername(phone: string, businessType?: string, role?: string): string {
    const rawInput = (phone || '').trim();
    const explicitPrefix = (businessType || role) ? this.getPrefix(businessType, role) : '';

    // Extract pure digits (stripping any leading letter prefix like m_, g, t_, etc. or domain)
    const userPart = rawInput.includes('@') ? rawInput.split('@')[0] : rawInput;
    const strippedLetter = userPart.replace(/^[amjgto]_*/i, '');
    const cleanDigits = this.cleanRawPhone(strippedLetter || userPart);

    if (explicitPrefix && cleanDigits) {
      return `${explicitPrefix}${cleanDigits}`.toLowerCase();
    }

    const parsed = this.parseIdentifier(rawInput);
    if (parsed.prefix && parsed.cleanPhone) {
      return `${parsed.prefix}${parsed.cleanPhone}`.toLowerCase();
    }

    const rawClean = cleanDigits || this.cleanRawPhone(rawInput);
    const prefix = explicitPrefix || this.getPrefix(businessType, role);
    if (!prefix) return rawClean;

    if (rawClean.toLowerCase().startsWith(prefix.toLowerCase())) {
      return rawClean.toLowerCase();
    }
    return `${prefix}${rawClean}`.toLowerCase();
  }

  /**
   * Parse any login input (whether entered with prefix m_777... or m777..., without prefix, or email)
   */
  public static parseIdentifier(input: string): ParsedIdentifier {
    const raw = (input || '').trim();
    const rawLower = raw.toLowerCase();
    const isEmail = raw.includes('@');

    if (isEmail) {
      const emailLower = rawLower;
      const userPart = emailLower.split('@')[0];
      const isMaster = emailLower === 'a777503191@gmail.com' || 
                       emailLower === 'system@jam-pro.net' || 
                       emailLower === 'superadmin_master@jam-pro.net' ||
                       emailLower === 'joad7723@gmail.com' ||
                       emailLower === 'abojoadabdo7723@gmail.com' ||
                       emailLower.startsWith('a777503191@') ||
                       emailLower.startsWith('a777503191_') ||
                       emailLower.startsWith('a_777503191@') ||
                       emailLower.startsWith('777503191@') ||
                       emailLower.startsWith('superadmin_');
      const parsedUserPart = !isMaster ? this.parseIdentifier(userPart) : null;
      return {
        raw,
        prefix: isMaster ? 'a' : (parsedUserPart?.prefix || ''),
        cleanPhone: isMaster ? '777503191' : (parsedUserPart?.cleanPhone || ''),
        prefixedUsername: isMaster ? 'a777503191' : userPart.replace(/^([amjgto])_+/i, '$1'),
        isEmail: true,
        detectedRole: isMaster ? 'superadmin' : parsedUserPart?.detectedRole,
        detectedBusinessType: isMaster ? 'wholesale' : parsedUserPart?.detectedBusinessType,
        isMasterOwner: isMaster,
        isShopOwner: !isMaster && Boolean(parsedUserPart?.isShopOwner),
        isStaff: !isMaster && Boolean(parsedUserPart?.isStaff),
        isCustomer: !isMaster && Boolean(parsedUserPart?.isCustomer)
      };
    }

    // Direct Master Owner handle check (e.g. 'superadmin_v104', 'superadmin', 'a777503191', 'joad7723', 'system')
    if (
      rawLower === 'a777503191' ||
      rawLower === 'a_777503191' ||
      rawLower === '777503191' ||
      rawLower === 'joad7723' ||
      rawLower === 'abojoadabdo7723' ||
      rawLower === 'superadmin' ||
      rawLower === 'system' ||
      rawLower.startsWith('superadmin_') ||
      rawLower.startsWith('a777503191_')
    ) {
      return {
        raw,
        prefix: 'a',
        cleanPhone: '777503191',
        prefixedUsername: 'a777503191',
        isEmail: false,
        detectedRole: 'superadmin',
        detectedBusinessType: 'wholesale',
        isMasterOwner: true,
        isShopOwner: false,
        isStaff: false,
        isCustomer: false
      };
    }

    // Check if input begins with one of the standard prefixes: a, m, j, g, t, o (with optional underscore: m_777... or m777...)
    const firstChar = raw.charAt(0).toLowerCase();
    const afterFirst = raw.substring(1).replace(/^_+/, '');
    const cleanAfterFirst = this.cleanRawPhone(afterFirst);
    const isPrefixed = ['a', 'm', 'j', 'g', 't', 'o'].includes(firstChar) && /^\d{3,15}$/.test(cleanAfterFirst);

    let prefix: AccountPrefix = '';
    let remainder = raw;

    if (isPrefixed) {
      prefix = firstChar as AccountPrefix;
      remainder = afterFirst;
    }

    const cleanPhone = this.cleanRawPhone(remainder);
    const prefixedUsername = prefix ? `${prefix}${cleanPhone}` : cleanPhone;

    // Detect role & businessType from prefix
    let detectedRole: string | undefined = undefined;
    let detectedBusinessType: string | undefined = undefined;

    switch (prefix) {
      case 'a':
        detectedRole = 'superadmin';
        break;
      case 'm':
        detectedRole = 'owner';
        detectedBusinessType = 'importer';
        break;
      case 'j':
        detectedRole = 'owner';
        detectedBusinessType = 'mega_wholesale';
        break;
      case 'g':
        detectedRole = 'owner';
        detectedBusinessType = 'wholesale';
        break;
      case 't':
        detectedRole = 'owner';
        detectedBusinessType = 'retailer';
        break;
      case 'o':
        detectedRole = 'employee';
        break;
      default:
        // Plain digits -> customer
        detectedRole = 'customer';
        break;
    }

    const isMasterOwner = prefix === 'a' || cleanPhone === '777503191';
    const isShopOwner = ['m', 'j', 'g', 't'].includes(prefix);
    const isStaff = prefix === 'o';
    const isCustomer = !prefix && !isMasterOwner && !isShopOwner && !isStaff;

    return {
      raw,
      prefix: isMasterOwner && !prefix ? 'a' : prefix,
      cleanPhone,
      prefixedUsername: isMasterOwner && !prefix ? `a${cleanPhone}` : prefixedUsername,
      isEmail: false,
      detectedRole: isMasterOwner ? 'superadmin' : detectedRole,
      detectedBusinessType,
      isMasterOwner,
      isShopOwner,
      isStaff,
      isCustomer
    };
  }

  /**
   * Standard Unified Email for Firebase Auth
   * All accounts are mapped to standard @jam-pro.net regardless of role
   */
  public static getUnifiedAuthEmail(prefixedUsername: string): string {
    const clean = prefixedUsername.toLowerCase().trim();
    if (clean.includes('@')) return clean;
    return `${clean}@jam-pro.net`;
  }

  /**
   * Returns list of candidate emails for fallback lookup on legacy & underscore-prefixed accounts
   * Accepts either a ParsedIdentifier object or a raw username string
   */
  public static getCandidateEmails(parsedOrInput: ParsedIdentifier | string): string[] {
    const list: string[] = [];
    if (!parsedOrInput) return list;

    const parsed: ParsedIdentifier = typeof parsedOrInput === 'string'
      ? this.parseIdentifier(parsedOrInput)
      : parsedOrInput;

    if (parsed.isEmail) {
      list.push(parsed.raw.toLowerCase());
      return list;
    }

    // 1. Unified Primary Candidate: {prefix}{cleanPhone}@jam-pro.net AND {prefix}_{cleanPhone}@jam-pro.net
    if (parsed.prefixedUsername) {
      list.push(this.getUnifiedAuthEmail(parsed.prefixedUsername));
    }
    if (parsed.prefix && parsed.cleanPhone) {
      list.push(this.getUnifiedAuthEmail(`${parsed.prefix}_${parsed.cleanPhone}`));
      list.push(this.getUnifiedAuthEmail(`${parsed.prefix}${parsed.cleanPhone}`));
    }

    // 2. Pure Phone Candidate: {cleanPhone}@jam-pro.net
    if (parsed.cleanPhone && parsed.cleanPhone !== parsed.prefixedUsername) {
      list.push(this.getUnifiedAuthEmail(parsed.cleanPhone));
    }

    // 3. If raw input was e.g. "j_774411" or "j774411" or "774411", ensure exact raw is covered
    const cleanRaw = parsed.raw.toLowerCase().replace(/[\s\-\(\)]/g, '').trim();
    if (cleanRaw && !cleanRaw.includes('@')) {
      list.push(this.getUnifiedAuthEmail(cleanRaw));
    }

    // 4. Master Owner specific candidate
    if (parsed.isMasterOwner || parsed.cleanPhone === '777503191') {
      list.push('a777503191@gmail.com');
      list.push('system@jam-pro.net');
      list.push('a777503191@jam-pro.net');
      list.push('a_777503191@jam-pro.net');
      list.push('777503191@jam-pro.net');
    }

    // 5. Legacy domain variants for backward compatibility
    const legacyDomains = ['@yahoo.com', '@gmail.com', '@jam.com', '@joad.com', '@jam.local', '@jam-system.pro'];
    for (const dom of legacyDomains) {
      if (parsed.prefix && parsed.cleanPhone) {
        list.push(`${parsed.prefix}${parsed.cleanPhone}${dom}`);
        list.push(`${parsed.prefix}_${parsed.cleanPhone}${dom}`);
      }
      if (parsed.cleanPhone) {
        list.push(`${parsed.cleanPhone}${dom}`);
      }
      if (cleanRaw && cleanRaw !== parsed.cleanPhone && cleanRaw !== parsed.prefixedUsername) {
        list.push(`${cleanRaw}${dom}`);
      }
    }

    // Return unique list
    return Array.from(new Set(list));
  }
}

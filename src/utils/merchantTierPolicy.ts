/**
 * merchantTierPolicy.ts
 * =========================================================================
 * Unified Business-Tier Access Policy for Retail Merchants & Their Staff.
 * When the active shop is a Retail Shop (تاجر تجزئة / retailer / retail),
 * both the shop owner AND all employees under that shop are strictly
 * restricted to Citizen / Individual customers (مواطنين / أفراد) across
 * Sales, Invoices, Quick Customer Add, Customers, and Account Registration.
 */

const SUPERADMIN_EMAILS = ['a777503191@gmail.com'];

const UPPER_B2B_TIERS = new Set([
  'wholesale',
  'mega_wholesale',
  'importer',
  'distributor',
  'agency',
  'جملة',
  'جملة الجملة',
  'تاجر جملة',
  'مستورد',
  'وكيل',
  'موزع',
]);

const RETAIL_TIERS = new Set([
  'retail',
  'retailer',
  'retail_shop',
  'retail_merchant',
  'sector_retail',
  'تجزئة',
  'تاجر تجزئة',
  'قطاعي',
  'محل تجزئة',
]);

function normalizeTierToken(val: unknown): string {
  return String(val || '')
    .trim()
    .toLowerCase();
}

function readCachedShopTier(): string {
  if (typeof window === 'undefined') return '';
  const keys = [
    'jam_shop_settings',
    'jam_current_shop_settings',
    'jam_user_profile',
    'jam_active_user',
  ];
  for (const key of keys) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const candidates = [
        parsed?.businessTier,
        parsed?.merchantTier,
        parsed?.accountTier,
        parsed?.shopTier,
        parsed?.ownerBusinessTier,
        parsed?.tier,
        parsed?.merchantCategory,
      ];
      for (const c of candidates) {
        const norm = normalizeTierToken(c);
        if (norm) return norm;
      }
    } catch {}
  }
  return '';
}

/**
 * Returns true if the logged-in user is a Retail Merchant (تاجر تجزئة)
 * OR an employee/cashier/technician belonging to a Retail Merchant shop.
 */
export function isRetailOnlyProfile(profile: any, shopSettings?: any): boolean {
  if (!profile && !shopSettings) return false;

  const email = normalizeTierToken(profile?.email);
  const role = normalizeTierToken(profile?.role);

  // Master Owner / SuperAdmin always retains full system capabilities
  if (
    role === 'superadmin' ||
    role === 'master' ||
    profile?.isSuperAdmin === true ||
    SUPERADMIN_EMAILS.includes(email)
  ) {
    return false;
  }

  // Check explicit username/account prefix (`t_` = retailer, `g_` = wholesale, `j_` = mega_wholesale, `m_` = importer)
  const username = normalizeTierToken(profile?.username || profile?.accountCode || '');
  if (username.startsWith('g_') || username.startsWith('j_') || username.startsWith('m_')) {
    return false;
  }

  // Check explicit B2B / upper hierarchy level (level 1 = importer, 2 = mega_wholesale, 3 = wholesale, 4 = retailer)
  const rawLevel = Number(
    profile?.hierarchyLevel ??
      profile?.merchantLevel ??
      shopSettings?.hierarchyLevel ??
      shopSettings?.merchantLevel ??
      0
  );
  if (rawLevel === 1 || rawLevel === 2 || rawLevel === 3) {
    return false;
  }
  if (rawLevel === 4) {
    return true;
  }

  const tierCandidates = [
    profile?.businessTier,
    profile?.merchantTier,
    profile?.accountTier,
    profile?.shopTier,
    profile?.ownerBusinessTier,
    profile?.merchantCategory,
    profile?.tier,
    shopSettings?.businessTier,
    shopSettings?.merchantTier,
    shopSettings?.shopTier,
    shopSettings?.accountTier,
    role === 'retailer' ? 'retailer' : '',
    username.startsWith('t_') ? 'retailer' : '',
    readCachedShopTier(),
  ]
    .map(normalizeTierToken)
    .filter(Boolean);

  for (const t of tierCandidates) {
    if (UPPER_B2B_TIERS.has(t) || t.includes('wholesale') || t.includes('importer') || t.includes('جملة') || t.includes('مستورد')) {
      return false;
    }
  }

  for (const t of tierCandidates) {
    if (RETAIL_TIERS.has(t) || t.includes('retail') || t.includes('تجزئة') || t.includes('قطاعي')) {
      return true;
    }
  }

  // Also check explicit businessType strings
  const bType = normalizeTierToken(profile?.businessType || shopSettings?.businessType);
  if (bType.includes('retail') || bType.includes('تجزئة')) {
    return true;
  }

  return false;
}

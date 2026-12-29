/**
 * 🏪 shopDirectoryNormalizer.ts
 * ----------------------------------------------------
 * مصدر الحقيقة الموحد لتطبيع وإزالة تكرار حساب المالك الأعلى والمحلات،
 * وتوحيد حساب عدد الموظفين والزبائن الحقيقيين لكل محل في جميع شاشات لوحة المالك
 * (بطاقات المحلات + نافذة الحذف + جدول مراقبة الاستهلاك والكوتا).
 */

export const MASTER_OWNER_EMAIL = 'a777503191@gmail.com';
export const MASTER_OWNER_PHONE = '777503191';
export const MASTER_OWNER_CANONICAL_ID = 'master-a777503191';

export function normalizeDigitsPhone(val?: string | null): string {
  const digits = String(val || '').replace(/\D/g, '');
  if (digits.startsWith('00967') && digits.length >= 14) return digits.slice(5);
  if (digits.startsWith('967') && digits.length >= 12) return digits.slice(3);
  if (digits.startsWith('0') && digits.length >= 10) return digits.slice(1);
  return digits;
}

/**
 * يتحقق مما إذا كان المستند يعود للمالك الأعلى للمشروع (لضمان حمايته 100% ومنع تكراره).
 */
export function isMasterOwnerIdentity(doc: any, currentSuperAdminUid?: string | null): boolean {
  if (!doc || typeof doc !== 'object') return false;
  const email = String(doc.email || '').trim().toLowerCase();
  const phone = normalizeDigitsPhone(doc.phone || doc.ownerPhone || doc.username || '');
  const uid = String(doc.uid || doc.id || '').trim();
  const ownerId = String(doc.ownerId || '').trim();
  const role = String(doc.role || '').trim().toLowerCase();
  const shopName = String(doc.shopName || doc.name || '').trim().toLowerCase();

  if (email === MASTER_OWNER_EMAIL) return true;
  if (phone === MASTER_OWNER_PHONE) return true;
  if (uid === MASTER_OWNER_CANONICAL_ID || ownerId === MASTER_OWNER_CANONICAL_ID) return true;
  if (currentSuperAdminUid && (uid === currentSuperAdminUid || doc.id === currentSuperAdminUid)) {
    if (role === 'superadmin' || email === MASTER_OWNER_EMAIL) return true;
  }
  if (role === 'superadmin') return true;
  if (shopName === 'jam system pro' && (phone === MASTER_OWNER_PHONE || email === MASTER_OWNER_EMAIL || !phone)) {
    return true;
  }
  return false;
}

/**
 * يستخرج قائمة محلات خالية من التكرار تماماً:
 * - يدمج جميع سجلات المالك الأعلى المكررة في بطاقة واحدة رسمية (JAM System Pro)
 * - يدمج أي متجر مكرر لنفس المالك أو نفس الهاتف أو نفس المعرف
 */
export function deduplicateShopsList<T extends Record<string, any>>(
  rawShops: T[],
  currentSuperAdminUid?: string | null
): T[] {
  const result: T[] = [];
  let masterShop: T | null = null;
  const seenKeys = new Map<string, number>();

  for (const shop of rawShops || []) {
    if (!shop) continue;

    // 1. دمج جميع نسخ المالك الأعلى في سجل واحد موحد
    if (isMasterOwnerIdentity(shop, currentSuperAdminUid)) {
      const score = (s: any) =>
        (s.id === MASTER_OWNER_CANONICAL_ID ? 100 : 0) +
        (s.uid && s.uid === currentSuperAdminUid ? 80 : 0) +
        (String(s.email || '').toLowerCase() === MASTER_OWNER_EMAIL ? 40 : 0) +
        (s.shopName ? 10 : 0);

      if (!masterShop) {
        masterShop = {
          ...shop,
          shopName: shop.shopName || 'JAM System Pro',
          name: shop.name || 'المالك المطور (777503191)',
          isMasterOwnerCanonical: true
        };
      } else if (score(shop) > score(masterShop)) {
        masterShop = {
          ...masterShop,
          ...shop,
          shopName: shop.shopName || masterShop.shopName || 'JAM System Pro',
          name: shop.name || masterShop.name || 'المالك المطور (777503191)',
          isMasterOwnerCanonical: true
        };
      }
      continue;
    }

    // 2. مفتاح توحيد فريد للمحلات التجارية العادية
    const canonicalOwner = String(shop.ownerId || shop.uid || shop.id || '').trim();
    const normPhone = normalizeDigitsPhone(shop.phone || shop.ownerPhone || '');
    const normName = String(shop.shopName || shop.name || '').trim().toLowerCase();
    const primaryKey = canonicalOwner || (normPhone ? `p:${normPhone}` : `n:${normName}`);
    const secondaryKey = normPhone && normName ? `pn:${normPhone}:${normName}` : '';

    const existingIdx =
      seenKeys.get(primaryKey) ??
      (secondaryKey ? seenKeys.get(secondaryKey) : undefined);

    if (existingIdx !== undefined) {
      const prev = result[existingIdx];
      // احتفظ بالنسخة الأغنى بالبيانات
      const prevFields = Object.keys(prev).length;
      const currFields = Object.keys(shop).length;
      if (currFields > prevFields) {
        result[existingIdx] = { ...prev, ...shop };
      }
    } else {
      const idx = result.length;
      result.push(shop);
      seenKeys.set(primaryKey, idx);
      if (secondaryKey) seenKeys.set(secondaryKey, idx);
    }
  }

  return masterShop ? [masterShop, ...result] : result;
}

export interface UnifiedShopCounts {
  employeesCount: number;
  customersCount: number;
  employees: any[];
  customers: any[];
}

/**
 * مصدر الحقيقة الموحد لحساب موظفي وزبائن أي محل بدقة 100%
 * بحيث يتطابق الرقم تماماً في بطاقة المحل + نافذة الحذف + جدول مراقبة الاستهلاك
 */
export function countShopEmployeesAndCustomers(
  shop: any,
  allUsers: any[] = [],
  allCustomers: any[] = [],
  allClients: any[] = [],
  currentSuperAdminUid?: string | null
): UnifiedShopCounts {
  if (!shop) return { employeesCount: 0, customersCount: 0, employees: [], customers: [] };

  const shopIsMaster = isMasterOwnerIdentity(shop, currentSuperAdminUid);
  const shopIdentifiers = new Set<string>(
    [shop.id, shop.uid, shop.ownerId, shop.storeCode, shop.shopId]
      .filter((v) => typeof v === 'string' && v.trim().length > 0)
      .map((v) => String(v).trim())
  );

  // 1. الموظفون الحقيقيون المرتبطون بهذا المحل فقط (بدون الزبائن وبدون تكرار المالك نفسه)
  const employeeMap = new Map<string, any>();
  for (const u of allUsers || []) {
    if (!u) continue;
    const uRole = String(u.role || '').trim().toLowerCase();
    if (uRole === 'customer' || uRole === 'client') continue;

    // لا نحسب المالك الأعلى كموظف داخل محل تجاري آخر
    if (!shopIsMaster && isMasterOwnerIdentity(u, currentSuperAdminUid)) continue;

    const uId = String(u.id || u.uid || '').trim();
    const uOwner = String(u.ownerId || '').trim();
    const uShopId = String(u.shopId || u.storeId || u.storeCode || '').trim();

    // استبعاد حساب صاحب المحل نفسه من عداد الموظفين
    const isTheShopOwnerSelf =
      (uId && (uId === shop.id || uId === shop.uid)) ||
      ((uRole === 'owner' || uRole === 'superadmin') && uOwner && shopIdentifiers.has(uOwner) && uId === uOwner);
    if (isTheShopOwnerSelf) continue;

    const belongsToShop =
      (uOwner && shopIdentifiers.has(uOwner)) ||
      (uShopId && shopIdentifiers.has(uShopId));

    if (!belongsToShop) continue;

    const dedupeKey =
      normalizeDigitsPhone(u.phone || u.username || '') ||
      String(u.email || '').trim().toLowerCase() ||
      uId;
    if (dedupeKey && !employeeMap.has(dedupeKey)) {
      employeeMap.set(dedupeKey, u);
    }
  }

  // 2. الزبائن الحقيقيون المرتبطون بهذا المحل فقط (توحيد customers + clients + customer users)
  const customerMap = new Map<string, any>();
  const addIfBelongsCustomer = (c: any) => {
    if (!c) return;
    const cOwner = String(c.ownerId || c.shopId || c.storeId || c.storeCode || '').trim();
    const linkedStores: string[] = Array.isArray(c.linkedStores)
      ? c.linkedStores
      : Array.isArray(c.linkedShopIds)
      ? c.linkedShopIds
      : [];

    const belongs =
      (cOwner && shopIdentifiers.has(cOwner)) ||
      linkedStores.some((ls) => shopIdentifiers.has(String(ls || '').trim()));

    if (!belongs) return;

    const normPhone = normalizeDigitsPhone(c.phone || c.mobile || c.username || '');
    const dedupeKey = normPhone || String(c.id || c.uid || c.name || '').trim().toLowerCase();
    if (dedupeKey && !customerMap.has(dedupeKey)) {
      customerMap.set(dedupeKey, c);
    }
  };

  for (const c of allCustomers || []) addIfBelongsCustomer(c);
  for (const c of allClients || []) addIfBelongsCustomer(c);
  for (const u of allUsers || []) {
    const r = String(u?.role || '').trim().toLowerCase();
    if (r === 'customer' || r === 'client') addIfBelongsCustomer(u);
  }

  const employees = Array.from(employeeMap.values());
  const customers = Array.from(customerMap.values());

  return {
    employeesCount: employees.length,
    customersCount: customers.length,
    employees,
    customers
  };
}

import * as realFirestore from '@firebase/firestore';
import { db } from '../firebase';
import { MultiTenantService } from './multiTenantService';

/**
 * 🛡️ Store Pro Isolated Lightweight Summary Service (المرحلة 4)
 * =========================================================================
 * Feeds Store Pro (Customer App) strictly from isolated, cost-free summary docs
 * stored in `customer_portal_summaries/{storeId}_{phoneHash}`.
 *
 * Benefits:
 * - Zero direct queries from Store Pro to internal store collections (`sales`, `customers`, `maintenanceOrders`).
 * - Single O(1) document read/listener per linked store instead of 12+ queries.
 * - Strict `phoneHash` (SHA-256) key isolation + full offline localStorage caching.
 */

export const CUSTOMER_PORTAL_SUMMARIES_COLLECTION = 'customer_portal_summaries';
export const SUMMARY_SCHEMA_VERSION = 1;
const MAX_STATEMENT_ITEMS = 30;
const MAX_MAINTENANCE_ITEMS = 25;

export interface CompactStatementItem {
  id: string;
  type: 'sale' | 'maintenance' | 'network' | 'payment';
  title: string;
  amount: number;
  remainingDebt: number;
  paymentMethod: string;
  status: string;
  isDebt: boolean;
  itemsSummary?: string;
  deviceBrand?: string;
  issue?: string;
  advancePayment?: number;
  dateIso: string;
}

export interface CompactMaintenanceItem {
  id: string;
  ticketNumber?: string;
  deviceName: string;
  deviceModel?: string;
  deviceBrand?: string;
  deviceType?: string;
  imei?: string;
  issue?: string;
  status: string;
  estimatedCost: number;
  advancePayment: number;
  remainingDebt: number;
  deliveredAtIso?: string;
  updatedAtIso: string;
  createdAtIso: string;
}

export interface CustomerPortalSummaryDoc {
  id: string; // `${cleanStoreId}_${phoneHash}`
  storeId: string;
  storeName: string;
  phoneHash: string;
  customerId: string;
  customerName: string;
  currency: string;
  // Compact Account Statement Summary
  netDebt: number;
  salesDebt: number;
  maintenanceDebt: number;
  networkDebt: number;
  totalPaid: number;
  salesCount: number;
  maintenanceCount: number;
  recentStatementItems: CompactStatementItem[];
  // Compact Maintenance Status Summary
  activeMaintenanceCount: number;
  readyMaintenanceCount: number;
  maintenanceItems: CompactMaintenanceItem[];
  schemaVersion: number;
  updatedAt?: any;
  updatedAtIso: string;
}

// =========================================================================
// 🔐 1. Pure-JS Synchronous SHA-256 (FIPS 180-4) + Canonical Phone Normalization
// =========================================================================

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function sha256HexSync(input: string): string {
  const utf8: number[] = [];
  for (let i = 0; i < input.length; i++) {
    let charCode = input.charCodeAt(i);
    if (charCode < 0x80) {
      utf8.push(charCode);
    } else if (charCode < 0x800) {
      utf8.push(0xc0 | (charCode >> 6), 0x80 | (charCode & 0x3f));
    } else if (charCode < 0xd800 || charCode >= 0xe000) {
      utf8.push(0xe0 | (charCode >> 12), 0x80 | ((charCode >> 6) & 0x3f), 0x80 | (charCode & 0x3f));
    } else {
      i++;
      charCode = 0x10000 + (((charCode & 0x3ff) << 10) | (input.charCodeAt(i) & 0x3ff));
      utf8.push(
        0xf0 | (charCode >> 18),
        0x80 | ((charCode >> 12) & 0x3f),
        0x80 | ((charCode >> 6) & 0x3f),
        0x80 | (charCode & 0x3f)
      );
    }
  }

  const bitLen = utf8.length * 8;
  utf8.push(0x80);
  while (utf8.length % 64 !== 56) {
    utf8.push(0);
  }
  const hiLen = Math.floor(bitLen / 0x100000000);
  const loLen = bitLen >>> 0;
  utf8.push(
    (hiLen >>> 24) & 0xff, (hiLen >>> 16) & 0xff, (hiLen >>> 8) & 0xff, hiLen & 0xff,
    (loLen >>> 24) & 0xff, (loLen >>> 16) & 0xff, (loLen >>> 8) & 0xff, loLen & 0xff
  );

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < utf8.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      const j = offset + i * 4;
      w[i] = ((utf8[j] << 24) | (utf8[j + 1] << 16) | (utf8[j + 2] << 8) | utf8[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];
      const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
      const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Normalizes Yemeni & international phone numbers to a single canonical digits string
 * so `777503191`, `0777503191`, `+967777503191`, `00967777503191` all map to the exact same hash.
 */
export function normalizePhoneForSummaryHash(rawPhone?: string | null): string {
  if (!rawPhone) return '';
  let digits = String(rawPhone)
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00967')) digits = digits.slice(5);
  else if (digits.startsWith('967') && digits.length >= 11) digits = digits.slice(3);
  if (digits.startsWith('0') && digits.length === 10 && digits[1] === '7') {
    digits = digits.slice(1);
  }
  return digits;
}

export function computeCustomerPhoneHash(rawPhone?: string | null): string {
  const normalized = normalizePhoneForSummaryHash(rawPhone);
  if (!normalized || normalized.length < 6) return '';
  return sha256HexSync(`jam_storepro_phone_v1:${normalized}`);
}

export function sanitizeStoreIdForSummaryKey(storeId: string): string {
  return String(storeId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function buildCustomerSummaryDocId(storeId: string, phoneHash: string): string {
  const cleanStore = sanitizeStoreIdForSummaryKey(storeId);
  const cleanHash = String(phoneHash || '').trim().toLowerCase();
  if (!cleanStore || cleanHash.length !== 64) return '';
  return `${cleanStore}_${cleanHash}`;
}

// =========================================================================
// 🧰 2. Date & Payload Builders (Cost-Isolated, Compact)
// =========================================================================

function toSafeIsoDate(val: any): string {
  if (!val) return new Date().toISOString();
  try {
    if (typeof val?.toDate === 'function') return val.toDate().toISOString();
    if (typeof val?.seconds === 'number') return new Date(val.seconds * 1000).toISOString();
    if (val instanceof Date) return isNaN(val.getTime()) ? new Date().toISOString() : val.toISOString();
    if (typeof val === 'number') return new Date(val).toISOString();
    const parsed = new Date(val);
    return isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
  } catch {
    return new Date().toISOString();
  }
}

function getRepairStatusArabicShort(st: string): string {
  const s = String(st || '').toLowerCase();
  if (s === 'received') return 'تم استلام الجهاز';
  if (s === 'working' || s === 'processing') return 'قيد الإصلاح والصيانة';
  if (s === 'ready' || s === 'completed') return 'جاهز للاستلام بالمحل';
  if (s === 'delivered') return 'تم التسليم بنجاح';
  if (s === 'awaiting_response') return 'بانتظار ردك على التكلفة';
  if (s === 'failed') return 'تعذر الإصلاح';
  return 'قيد الانتظار';
}

export function buildCustomerPortalSummaryPayload(params: {
  storeId: string;
  storeName?: string;
  customerPhone: string;
  customerRecord?: any;
  salesDocs?: any[];
  maintenanceDocs?: any[];
}): CustomerPortalSummaryDoc | null {
  const { storeId, storeName, customerPhone, customerRecord, salesDocs = [], maintenanceDocs = [] } = params;
  const phoneHash = computeCustomerPhoneHash(customerPhone);
  const docId = buildCustomerSummaryDocId(storeId, phoneHash);
  if (!docId) return null;

  let totalSalesDebt = 0;
  let totalNetworkDebt = 0;
  let totalPaid = 0;
  let salesCount = 0;

  const compactSales: CompactStatementItem[] = [];
  for (const rawSale of salesDocs) {
    if (!rawSale || rawSale._deleted) continue;
    const sale = MultiTenantService.stripCostAndProfitFields(rawSale);
    const total = Number(sale.total ?? sale.totalAmount ?? 0) || 0;
    const paid = Number(sale.paidAmount ?? sale.paid ?? (sale.paymentMethod === 'cash' ? total : 0)) || 0;
    const remaining =
      sale.remainingDebt !== undefined
        ? Math.max(0, Number(sale.remainingDebt) || 0)
        : sale.paymentMethod === 'debt' || sale.isDebt
          ? Math.max(0, total - paid)
          : 0;
    const isDebt = sale.paymentMethod === 'debt' || sale.isDebt === true || remaining > 0;
    const isNetwork = sale.category === 'recharge' || sale.category === 'sim' || sale.type === 'sim_sale';

    totalPaid += paid;
    if (isDebt) {
      if (isNetwork) totalNetworkDebt += remaining || total;
      else totalSalesDebt += remaining || total;
      salesCount++;
    }

    const itemsSummary = Array.isArray(sale.items)
      ? sale.items
          .slice(0, 6)
          .map((it: any) => `${String(it.name || 'صنف').slice(0, 40)} (${Number(it.quantity || 1)})`)
          .join(' ، ')
      : String(sale.description || 'مبيعات متجر').slice(0, 120);

    const safeId = String(sale.id || sale.docId || `s_${compactSales.length}`);
    compactSales.push({
      id: safeId,
      type: isNetwork ? 'network' : 'sale',
      title: isNetwork
        ? `خدمة رصيد/شريحة #${safeId.slice(-6).toUpperCase()}`
        : `فاتورة مبيعات #${safeId.slice(-6).toUpperCase()}`,
      amount: total,
      remainingDebt: remaining,
      paymentMethod: String(sale.paymentMethod || 'cash'),
      status: isDebt ? 'آجل (دين)' : 'مدفوع نقدياً',
      isDebt,
      itemsSummary,
      dateIso: toSafeIsoDate(sale.createdAt || sale.date)
    });
  }

  let totalMaintenanceDebt = 0;
  let maintenanceCount = 0;
  let activeMaintenanceCount = 0;
  let readyMaintenanceCount = 0;

  const compactMaintenance: CompactMaintenanceItem[] = [];
  const compactMaintenanceStatement: CompactStatementItem[] = [];

  for (const rawMaint of maintenanceDocs) {
    if (!rawMaint || rawMaint._deleted) continue;
    // Note: customer-facing repair fee is `estimatedCost` / `totalPrice` / `repairPrice` / `price` (never internal purchase cost!)
    const repairFee =
      Number(
        rawMaint.totalPrice ??
          rawMaint.repairPrice ??
          rawMaint.customerPrice ??
          rawMaint.estimatedCost ??
          rawMaint.price ??
          rawMaint.cost ??
          (Number(rawMaint.laborCost || 0) + Number(rawMaint.sparePartsCost || 0))
      ) || 0;
    const advance = Number(rawMaint.advancePayment || 0) || 0;
    const remaining = Math.max(0, repairFee - advance);
    const statusRaw = String(rawMaint.status || 'received');
    const statusLower = statusRaw.toLowerCase();

    if (statusLower !== 'delivered' && remaining > 0) {
      totalMaintenanceDebt += remaining;
      maintenanceCount++;
    }
    if (['received', 'working', 'processing', 'ready', 'awaiting_response'].includes(statusLower)) {
      activeMaintenanceCount++;
    }
    if (statusLower === 'ready' || statusLower === 'completed') {
      readyMaintenanceCount++;
    }

    const safeId = String(rawMaint.id || rawMaint.docId || `m_${compactMaintenance.length}`);
    const deviceLabel = String(rawMaint.deviceModel || rawMaint.deviceName || rawMaint.deviceType || 'جوال').slice(0, 80);
    const createdAtIso = toSafeIsoDate(rawMaint.createdAt || rawMaint.receivedAt);
    const updatedAtIso = toSafeIsoDate(rawMaint.updatedAt || rawMaint.createdAt);

    compactMaintenance.push({
      id: safeId,
      ticketNumber: rawMaint.ticketNumber ? String(rawMaint.ticketNumber).slice(0, 32) : safeId.slice(-6).toUpperCase(),
      deviceName: deviceLabel,
      deviceModel: rawMaint.deviceModel ? String(rawMaint.deviceModel).slice(0, 80) : deviceLabel,
      deviceBrand: rawMaint.deviceBrand ? String(rawMaint.deviceBrand).slice(0, 40) : '',
      deviceType: rawMaint.deviceType ? String(rawMaint.deviceType).slice(0, 40) : '',
      imei: rawMaint.imei ? String(rawMaint.imei).slice(0, 32) : '',
      issue: String(rawMaint.issue || rawMaint.problem || 'صيانة عامة').slice(0, 140),
      status: statusRaw,
      estimatedCost: repairFee,
      advancePayment: advance,
      remainingDebt: remaining,
      deliveredAtIso: rawMaint.deliveredAt ? toSafeIsoDate(rawMaint.deliveredAt) : '',
      updatedAtIso,
      createdAtIso
    });

    compactMaintenanceStatement.push({
      id: safeId,
      type: 'maintenance',
      title: `صيانة جهاز: ${deviceLabel} #${safeId.slice(-6).toUpperCase()}`,
      amount: repairFee,
      remainingDebt: remaining,
      advancePayment: advance,
      deviceBrand: rawMaint.deviceBrand ? String(rawMaint.deviceBrand).slice(0, 40) : '',
      issue: String(rawMaint.issue || rawMaint.problem || 'صيانة عامة').slice(0, 120),
      paymentMethod: advance > 0 ? (remaining === 0 ? 'fully_paid' : 'partially_paid') : 'unpaid',
      status: getRepairStatusArabicShort(statusRaw),
      isDebt: remaining > 0,
      dateIso: createdAtIso
    });
  }

  compactMaintenance.sort((a, b) => new Date(b.createdAtIso).getTime() - new Date(a.createdAtIso).getTime());

  const recentStatementItems = [...compactSales, ...compactMaintenanceStatement]
    .sort((a, b) => new Date(b.dateIso).getTime() - new Date(a.dateIso).getTime())
    .slice(0, MAX_STATEMENT_ITEMS);

  const netDebt =
    customerRecord && customerRecord.debt !== undefined && customerRecord.debt !== null
      ? Number(customerRecord.debt) || 0
      : totalSalesDebt + totalMaintenanceDebt + totalNetworkDebt;

  const nowIso = new Date().toISOString();
  const payload: CustomerPortalSummaryDoc = {
    id: docId,
    storeId: sanitizeStoreIdForSummaryKey(storeId),
    storeName: String(storeName || customerRecord?.storeName || customerRecord?.shopName || 'المتجر').slice(0, 120),
    phoneHash,
    customerId: String(customerRecord?.id || customerRecord?.uid || customerRecord?.customerId || '').slice(0, 128),
    customerName: String(customerRecord?.name || customerRecord?.customerName || 'زبون').slice(0, 100),
    currency: String(customerRecord?.currency || 'YER').slice(0, 12),
    netDebt,
    salesDebt: totalSalesDebt,
    maintenanceDebt: totalMaintenanceDebt,
    networkDebt: totalNetworkDebt,
    totalPaid,
    salesCount,
    maintenanceCount,
    recentStatementItems,
    activeMaintenanceCount,
    readyMaintenanceCount,
    maintenanceItems: compactMaintenance.slice(0, MAX_MAINTENANCE_ITEMS),
    schemaVersion: SUMMARY_SCHEMA_VERSION,
    updatedAtIso: nowIso
  };

  // Final defensive strip to guarantee zero cost/profit fields ever enter the summary doc
  return MultiTenantService.stripCostAndProfitFields(payload);
}

// =========================================================================
// 💾 3. Offline Local Cache Helpers for Store Pro
// =========================================================================

const SUMMARY_CACHE_PREFIX = 'jam_storepro_summary_v1_';

export function readCachedCustomerSummary(storeId: string, rawPhone: string): CustomerPortalSummaryDoc | null {
  if (typeof window === 'undefined') return null;
  const phoneHash = computeCustomerPhoneHash(rawPhone);
  const docId = buildCustomerSummaryDocId(storeId, phoneHash);
  if (!docId) return null;
  try {
    const raw = localStorage.getItem(`${SUMMARY_CACHE_PREFIX}${docId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.storeId && parsed.phoneHash ? parsed : null;
  } catch {
    return null;
  }
}

export function writeCachedCustomerSummary(summary: CustomerPortalSummaryDoc): void {
  if (typeof window === 'undefined' || !summary?.id) return;
  try {
    localStorage.setItem(`${SUMMARY_CACHE_PREFIX}${summary.id}`, JSON.stringify(summary));
  } catch {
    // Non-fatal quota notice
  }
}

// =========================================================================
// 📡 4. Store Pro Consumer (Single Lightweight Document Read / Listener)
// =========================================================================

export function subscribeCustomerPortalSummary(
  storeId: string,
  rawPhone: string,
  onUpdate: (summary: CustomerPortalSummaryDoc | null, meta: { fromCache: boolean }) => void
): () => void {
  const phoneHash = computeCustomerPhoneHash(rawPhone);
  const docId = buildCustomerSummaryDocId(storeId, phoneHash);

  if (!docId) {
    onUpdate(null, { fromCache: true });
    return () => {};
  }

  // 1. Instant 0ms offline-first emission from local cache
  const cached = readCachedCustomerSummary(storeId, rawPhone);
  if (cached) {
    onUpdate(cached, { fromCache: true });
  }

  // 2. Single O(1) real-time document listener on isolated `customer_portal_summaries/{storeId}_{phoneHash}`
  try {
    const summaryRef = realFirestore.doc(db, CUSTOMER_PORTAL_SUMMARIES_COLLECTION, docId);
    const unsubscribe = realFirestore.onSnapshot(
      summaryRef,
      (snap) => {
        if (snap.exists()) {
          const data = { id: snap.id, ...snap.data() } as CustomerPortalSummaryDoc;
          writeCachedCustomerSummary(data);
          onUpdate(data, { fromCache: snap.metadata?.fromCache === true });
        } else {
          onUpdate(cached || null, { fromCache: true });
        }
      },
      (err) => {
        console.warn('⚠️ [StoreProSummary] Listener notice (using offline cache):', err?.message || err);
        onUpdate(cached || null, { fromCache: true });
      }
    );
    return unsubscribe;
  } catch (err) {
    console.warn('⚠️ [StoreProSummary] Fallback to cached summary:', err);
    return () => {};
  }
}

export async function fetchCustomerPortalSummaryOnce(
  storeId: string,
  rawPhone: string
): Promise<CustomerPortalSummaryDoc | null> {
  const phoneHash = computeCustomerPhoneHash(rawPhone);
  const docId = buildCustomerSummaryDocId(storeId, phoneHash);
  if (!docId) return null;

  const cached = readCachedCustomerSummary(storeId, rawPhone);
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return cached;
  }

  try {
    const summaryRef = realFirestore.doc(db, CUSTOMER_PORTAL_SUMMARIES_COLLECTION, docId);
    const snap = await realFirestore.getDoc(summaryRef);
    if (snap.exists()) {
      const data = { id: snap.id, ...snap.data() } as CustomerPortalSummaryDoc;
      writeCachedCustomerSummary(data);
      return data;
    }
    return cached;
  } catch {
    return cached;
  }
}

// =========================================================================
// 🔄 5. Jam Store Publisher (Debounced Incremental Sync + Store Backfill)
// =========================================================================

const pendingRefreshTimers = new Map<string, ReturnType<typeof setTimeout>>();

/**
 * Publishes a pre-built summary doc directly to `customer_portal_summaries/{storeId}_{phoneHash}`
 */
export async function saveCustomerPortalSummaryDoc(summary: CustomerPortalSummaryDoc): Promise<boolean> {
  if (!summary?.id || !summary?.storeId || summary?.phoneHash?.length !== 64) return false;
  writeCachedCustomerSummary(summary);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }

  try {
    const summaryRef = realFirestore.doc(db, CUSTOMER_PORTAL_SUMMARIES_COLLECTION, summary.id);
    await realFirestore.setDoc(
      summaryRef,
      {
        ...summary,
        updatedAt: realFirestore.serverTimestamp()
      },
      { merge: true }
    );
    return true;
  } catch (err: any) {
    console.warn('⚠️ [StoreProSummary] Save notice (non-blocking):', err?.message || err);
    return false;
  }
}

/**
 * Rebuilds and publishes a single customer's lightweight summary strictly from `stores/{storeId}/...`
 */
export async function refreshSingleCustomerSummary(
  storeId: string,
  rawPhone: string,
  storeName?: string
): Promise<CustomerPortalSummaryDoc | null> {
  const cleanStoreId = String(storeId || '').trim();
  const normalizedPhone = normalizePhoneForSummaryHash(rawPhone);
  if (!cleanStoreId || !normalizedPhone || normalizedPhone.length < 6) return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;

  const phoneCandidates = Array.from(
    new Set([
      rawPhone.trim(),
      normalizedPhone,
      `0${normalizedPhone}`,
      `967${normalizedPhone}`,
      `+967${normalizedPhone}`
    ].filter(Boolean))
  ).slice(0, 10);

  try {
    const [custSnap, salesSnap, maintSnap] = await Promise.all([
      realFirestore
        .getDocs(
          realFirestore.query(
            realFirestore.collection(db, 'stores', cleanStoreId, 'customers'),
            realFirestore.where('phone', 'in', phoneCandidates),
            realFirestore.limit(5)
          )
        )
        .catch(() => ({ docs: [] } as any)),
      realFirestore
        .getDocs(
          realFirestore.query(
            realFirestore.collection(db, 'stores', cleanStoreId, 'sales'),
            realFirestore.where('customerPhone', 'in', phoneCandidates),
            realFirestore.limit(50)
          )
        )
        .catch(() => ({ docs: [] } as any)),
      realFirestore
        .getDocs(
          realFirestore.query(
            realFirestore.collection(db, 'stores', cleanStoreId, 'maintenance'),
            realFirestore.where('customerPhone', 'in', phoneCandidates),
            realFirestore.limit(40)
          )
        )
        .catch(() => ({ docs: [] } as any))
    ]);

    const customerRecord = custSnap.docs[0]
      ? { id: custSnap.docs[0].id, ...custSnap.docs[0].data() }
      : undefined;
    const salesDocs = salesSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
    const maintenanceDocs = maintSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));

    const resolvedStoreName =
      storeName ||
      (typeof window !== 'undefined' ? (window as any).__user_profile?.shopName : '') ||
      customerRecord?.storeName ||
      'المتجر';

    const summary = buildCustomerPortalSummaryPayload({
      storeId: cleanStoreId,
      storeName: resolvedStoreName,
      customerPhone: normalizedPhone,
      customerRecord,
      salesDocs,
      maintenanceDocs
    });

    if (summary) {
      await saveCustomerPortalSummaryDoc(summary);
    }
    return summary;
  } catch (err: any) {
    console.warn('⚠️ [StoreProSummary] Single refresh notice:', err?.message || err);
    return null;
  }
}

/**
 * Debounced non-blocking refresh triggered automatically whenever Jam Store saves
 * a customer, sale/invoice, or maintenance order.
 */
export function scheduleCustomerSummaryRefresh(
  storeId: string,
  rawPhone?: string | null,
  storeName?: string
): void {
  const cleanStoreId = String(storeId || '').trim();
  const normalizedPhone = normalizePhoneForSummaryHash(rawPhone);
  if (!cleanStoreId || !normalizedPhone || normalizedPhone.length < 6) return;

  const timerKey = `${cleanStoreId}:${normalizedPhone}`;
  const existing = pendingRefreshTimers.get(timerKey);
  if (existing) clearTimeout(existing);

  const timer = setTimeout(() => {
    pendingRefreshTimers.delete(timerKey);
    refreshSingleCustomerSummary(cleanStoreId, normalizedPhone, storeName).catch(() => {});
  }, 1400);

  pendingRefreshTimers.set(timerKey, timer);
}

/**
 * Backfills lightweight Store Pro summaries for ALL customers of `storeId`
 * in a single pass over `stores/{storeId}/customers`, `stores/{storeId}/sales`, and `stores/{storeId}/maintenance`.
 */
export async function backfillStoreProSummariesForStore(
  storeId: string,
  storeName?: string,
  onProgress?: (msg: string) => void
): Promise<{ generated: number; skipped: number }> {
  const cleanStoreId = String(storeId || '').trim();
  if (!cleanStoreId || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { generated: 0, skipped: 0 };
  }

  let generated = 0;
  let skipped = 0;

  try {
    onProgress?.('جاري تجهيز ملخصات Store Pro المعزولة للزبائن...');
    const [custSnap, salesSnap, maintSnap] = await Promise.all([
      realFirestore.getDocs(realFirestore.query(realFirestore.collection(db, 'stores', cleanStoreId, 'customers'), realFirestore.limit(500))).catch(() => ({ docs: [] } as any)),
      realFirestore.getDocs(realFirestore.query(realFirestore.collection(db, 'stores', cleanStoreId, 'sales'), realFirestore.limit(500))).catch(() => ({ docs: [] } as any)),
      realFirestore.getDocs(realFirestore.query(realFirestore.collection(db, 'stores', cleanStoreId, 'maintenance'), realFirestore.limit(400))).catch(() => ({ docs: [] } as any))
    ]);

    const customerByPhone = new Map<string, any>();
    const salesByPhone = new Map<string, any[]>();
    const maintByPhone = new Map<string, any[]>();
    const allPhones = new Set<string>();

    for (const d of custSnap.docs) {
      const data = { id: d.id, ...d.data() };
      const p = normalizePhoneForSummaryHash(data.phone || data.customerPhone);
      if (p && p.length >= 6) {
        customerByPhone.set(p, data);
        allPhones.add(p);
      }
    }

    for (const d of salesSnap.docs) {
      const data = { id: d.id, ...d.data() };
      const p = normalizePhoneForSummaryHash(data.customerPhone || data.phone);
      if (p && p.length >= 6) {
        if (!salesByPhone.has(p)) salesByPhone.set(p, []);
        salesByPhone.get(p)!.push(data);
        allPhones.add(p);
      }
    }

    for (const d of maintSnap.docs) {
      const data = { id: d.id, ...d.data() };
      const p = normalizePhoneForSummaryHash(data.customerPhone || data.phone);
      if (p && p.length >= 6) {
        if (!maintByPhone.has(p)) maintByPhone.set(p, []);
        maintByPhone.get(p)!.push(data);
        allPhones.add(p);
      }
    }

    const phonesList = Array.from(allPhones);
    const resolvedStoreName =
      storeName ||
      (typeof window !== 'undefined' ? (window as any).__user_profile?.shopName : '') ||
      'المتجر';

    // Commit in safe batches of 200
    const batchSize = 200;
    for (let i = 0; i < phonesList.length; i += batchSize) {
      const slice = phonesList.slice(i, i + batchSize);
      const batch = realFirestore.writeBatch(db);
      let batchCount = 0;

      for (const phone of slice) {
        const summary = buildCustomerPortalSummaryPayload({
          storeId: cleanStoreId,
          storeName: resolvedStoreName,
          customerPhone: phone,
          customerRecord: customerByPhone.get(phone),
          salesDocs: salesByPhone.get(phone) || [],
          maintenanceDocs: maintByPhone.get(phone) || []
        });

        if (summary) {
          const ref = realFirestore.doc(db, CUSTOMER_PORTAL_SUMMARIES_COLLECTION, summary.id);
          batch.set(ref, { ...summary, updatedAt: realFirestore.serverTimestamp() }, { merge: true });
          batchCount++;
          generated++;
        } else {
          skipped++;
        }
      }

      if (batchCount > 0) {
        await batch.commit();
      }
      await new Promise((r) => setTimeout(r, 40));
    }

    onProgress?.(`تم تحديث ${generated} ملخص خفيف ومعزول لتطبيق الزبائن Store Pro.`);
  } catch (err: any) {
    console.warn('⚠️ [StoreProSummary] Backfill notice:', err?.message || err);
  }

  return { generated, skipped };
}

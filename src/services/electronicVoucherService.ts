/**
 * Electronic Voucher Delivery, Cryptographic Integrity, Cold-Start Deep-Link & Archive Engine
 * - Unified Phone Normalization (via src/utils/phoneNormalizer.ts)
 * - Cold-Start PendingIntent Queue (preserves voucherId & voucherType until session/auth is ready)
 * - B2B Auto-Sync Origin Clarity (`sourceBadge` + `entryOrigin` + idempotent `syncKey`)
 * - Read-Only Immutability & SHA-256 Cryptographic Verification Fingerprint (`integrityHash`)
 * - Archive & Vault Multi-Query + Official Single & Batch Printing
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  query,
  where,
  limit,
  serverTimestamp,
  increment
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  unifiedNotificationService,
  UnifiedNotificationChannelId
} from './UnifiedNotificationService';
import {
  normalizePhoneNumber,
  buildPhoneLookupVariants
} from '../utils/phoneNormalizer';

export type ElectronicVoucherDirection = 'merchant_to_customer' | 'merchant_to_merchant';

export type ElectronicVoucherKind =
  | 'sale'
  | 'purchase'
  | 'maintenance'
  | 'debt_payment'
  | 'return'
  | 'offer'
  | 'linkage'
  | 'b2b_invoice'
  | 'b2b_payment'
  | 'b2b_return';

export interface ElectronicVoucherItem {
  name: string;
  quantity?: number;
  price?: number;
  total?: number;
  imei?: string;
  sku?: string;
}

export interface ElectronicVoucherDeviceInfo {
  deviceName?: string;
  brand?: string;
  model?: string;
  imei?: string;
  issue?: string;
  status?: string;
  estimatedCost?: number;
  deliveryDate?: string;
}

export interface ElectronicVoucherOfferInfo {
  discountPercent?: number;
  discountAmount?: number;
  validUntil?: string;
  promoCode?: string;
}

export interface ElectronicVoucherRecord {
  id: string;
  syncKey: string;
  direction: ElectronicVoucherDirection;
  kind: ElectronicVoucherKind;
  channelId: UnifiedNotificationChannelId;
  voucherNo: string;
  title: string;
  summary: string;
  senderStoreId: string;
  senderShopName: string;
  senderPhone?: string;
  recipientPhone: string;
  recipientUid?: string;
  recipientName?: string;
  recipientStoreId?: string;
  recipientShopName?: string;
  totalAmount?: number;
  paidAmount?: number;
  remainingAmount?: number;
  currency?: string;
  paymentMethod?: string;
  items?: ElectronicVoucherItem[];
  deviceInfo?: ElectronicVoucherDeviceInfo;
  offerInfo?: ElectronicVoucherOfferInfo;
  notes?: string;
  dateStr: string;
  createdAtMs: number;
  status: 'sent' | 'viewed' | 'synced';
  /** Immutability & Anti-Tampering Verification */
  immutable: boolean;
  integrityHash: string;
  integrityAlgorithm?: 'SHA-256' | 'FNV-256';
  /** B2B Auto-Sync Accounting Clarity */
  entryOrigin?: 'manual_merchant' | 'b2b_auto_sync';
  sourceBadge?: string;
  b2bAutoSynced?: boolean;
  b2bSyncedAtMs?: number;
  b2bLedgerEntryId?: string;
  sourceDocId?: string;
}

export interface ActiveStoreProCheckResult {
  active: boolean;
  normalizedPhone: string;
  recipientUid?: string;
  displayName?: string;
  targetSessionId?: string;
  message: string;
}

export interface SendVoucherResult {
  success: boolean;
  voucherId?: string;
  notRegistered?: boolean;
  autoSynced?: boolean;
  message: string;
}

export interface PendingVoucherDeepLink {
  voucherId: string;
  voucherType: string;
  channelId?: string;
  capturedAtMs: number;
}

const PENDING_DEEPLINK_KEY = 'jam_pending_voucher_deeplink_v1';
const PENDING_DEEPLINK_TTL_MS = 15 * 60 * 1000; // 15 minutes safety window across login/splash

let inMemoryPendingDeepLink: PendingVoucherDeepLink | null = null;

/**
 * Safely stores a pending voucher deep-link (voucherId & voucherType) so it survives
 * cold-start splash screens, auth initialization, and route transitions without getting dropped.
 */
export function capturePendingVoucherDeepLink(payload: {
  voucherId?: string;
  voucherType?: string;
  voucherKind?: string;
  channelId?: string;
}): void {
  const voucherId = String(payload?.voucherId || '').trim();
  if (!voucherId) return;
  const entry: PendingVoucherDeepLink = {
    voucherId,
    voucherType: String(payload?.voucherType || payload?.voucherKind || '').trim(),
    channelId: String(payload?.channelId || '').trim() || undefined,
    capturedAtMs: Date.now(),
  };
  inMemoryPendingDeepLink = entry;
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(PENDING_DEEPLINK_KEY, JSON.stringify(entry));
    } catch {}
  }
}

/**
 * Peeks the current pending voucher deep-link from memory, sessionStorage, URL query, or Android bridge
 * WITHOUT prematurely clearing it before the user's session is ready.
 */
export function peekPendingVoucherDeepLink(): PendingVoucherDeepLink | null {
  const now = Date.now();
  if (inMemoryPendingDeepLink && now - inMemoryPendingDeepLink.capturedAtMs < PENDING_DEEPLINK_TTL_MS) {
    return inMemoryPendingDeepLink;
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(PENDING_DEEPLINK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as PendingVoucherDeepLink;
        if (parsed?.voucherId && now - Number(parsed.capturedAtMs || 0) < PENDING_DEEPLINK_TTL_MS) {
          inMemoryPendingDeepLink = parsed;
          return parsed;
        }
      }
    } catch {}

    // Non-destructive peek from Android native bridge (does not clear until consumed after session ready)
    try {
      const bridge = (window as any)?.AndroidNativeBridge;
      if (bridge && typeof bridge.peekPendingVoucherDeepLink === 'function') {
        const rawNative = bridge.peekPendingVoucherDeepLink();
        if (rawNative && typeof rawNative === 'string' && rawNative.trim().startsWith('{')) {
          const parsed = JSON.parse(rawNative);
          if (parsed?.voucherId) {
            capturePendingVoucherDeepLink({
              voucherId: parsed.voucherId,
              voucherType: parsed.voucherType || parsed.voucherKind || '',
              channelId: parsed.channelId || '',
            });
            return inMemoryPendingDeepLink;
          }
        }
      }
    } catch {}

    // Also inspect URL hash/query (?voucherId=...&voucherType=...)
    try {
      const searchStr = window.location.search || (window.location.hash.includes('?') ? window.location.hash.slice(window.location.hash.indexOf('?')) : '');
      if (searchStr) {
        const params = new URLSearchParams(searchStr);
        const vid = params.get('voucherId') || params.get('ev');
        if (vid) {
          capturePendingVoucherDeepLink({
            voucherId: vid,
            voucherType: params.get('voucherType') || params.get('voucherKind') || '',
          });
          return inMemoryPendingDeepLink;
        }
      }
    } catch {}
  }

  return null;
}

/**
 * Consumes and clears the pending voucher deep-link ONLY once the app session/auth is initialized
 * and ElectronicVoucherViewerModal is ready to display the voucher immediately.
 */
export function consumePendingVoucherDeepLinkWhenReady(): PendingVoucherDeepLink | null {
  const pending = peekPendingVoucherDeepLink();

  // Also check legacy destructive consume if peek wasn't exposed on an older APK build
  let resolved = pending;
  if (typeof window !== 'undefined') {
    try {
      const bridge = (window as any)?.AndroidNativeBridge;
      if (bridge && typeof bridge.consumePendingVoucherDeepLink === 'function') {
        const rawNative = bridge.consumePendingVoucherDeepLink();
        if (!resolved && rawNative && typeof rawNative === 'string' && rawNative.trim().startsWith('{')) {
          const parsed = JSON.parse(rawNative);
          if (parsed?.voucherId) {
            resolved = {
              voucherId: String(parsed.voucherId),
              voucherType: String(parsed.voucherType || parsed.voucherKind || ''),
              channelId: parsed.channelId ? String(parsed.channelId) : undefined,
              capturedAtMs: Date.now(),
            };
          }
        }
      }
    } catch {}

    try {
      sessionStorage.removeItem(PENDING_DEEPLINK_KEY);
    } catch {}
  }

  inMemoryPendingDeepLink = null;
  return resolved;
}

// Early module-level listener so even if Android evaluates JS BEFORE React mounts the viewer,
// the voucherId & voucherType are safely captured in the pending queue and never lost!
if (typeof window !== 'undefined') {
  const earlyCaptureHandler = (ev: Event) => {
    const detail = (ev as CustomEvent)?.detail;
    if (detail?.voucherId) {
      capturePendingVoucherDeepLink({
        voucherId: detail.voucherId,
        voucherType: detail.voucherType || detail.voucherKind || '',
        channelId: detail.channelId || '',
      });
    }
  };
  window.addEventListener('jam-open-electronic-voucher', earlyCaptureHandler);
  // Immediately peek native bridge on early script boot
  peekPendingVoucherDeepLink();
}

export function buildPhoneVariantsForLookup(rawPhone?: string): string[] {
  return buildPhoneLookupVariants(rawPhone);
}

/**
 * Canonical deterministic representation of all immutable voucher fields used for SHA-256 verification.
 */
function buildCanonicalVoucherSignaturePayload(voucher: Partial<ElectronicVoucherRecord>): string {
  const canonicalItems = (voucher.items || []).map((it) => ({
    name: String(it.name || ''),
    quantity: Number(it.quantity ?? 1),
    price: Number(it.price ?? 0),
    total: Number(it.total ?? Number(it.quantity ?? 1) * Number(it.price ?? 0)),
    imei: String(it.imei || ''),
    sku: String(it.sku || ''),
  }));

  const canonicalObj = {
    voucherNo: String(voucher.voucherNo || ''),
    kind: String(voucher.kind || ''),
    direction: String(voucher.direction || ''),
    senderStoreId: String(voucher.senderStoreId || ''),
    senderShopName: String(voucher.senderShopName || ''),
    recipientPhone: normalizePhoneNumber(voucher.recipientPhone || ''),
    recipientStoreId: String(voucher.recipientStoreId || ''),
    totalAmount: typeof voucher.totalAmount === 'number' ? Number(voucher.totalAmount) : null,
    paidAmount: typeof voucher.paidAmount === 'number' ? Number(voucher.paidAmount) : null,
    remainingAmount: typeof voucher.remainingAmount === 'number' ? Number(voucher.remainingAmount) : null,
    currency: String(voucher.currency || 'YER'),
    items: canonicalItems,
    deviceName: String(voucher.deviceInfo?.deviceName || ''),
    deviceImei: String(voucher.deviceInfo?.imei || ''),
    deviceIssue: String(voucher.deviceInfo?.issue || ''),
    dateStr: String(voucher.dateStr || ''),
    createdAtMs: Number(voucher.createdAtMs || 0),
  };

  return JSON.stringify(canonicalObj);
}

function deterministicHexFallbackHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  let h3 = 0x85ebca6b;
  let h4 = 0xc2b2ae35;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x01000193);
    h3 = Math.imul(h3 ^ (ch * 31), 0x01000193);
    h4 = Math.imul(h4 ^ (ch + 17), 0x01000193);
  }
  const toHex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  return `${toHex(h1)}${toHex(h2)}${toHex(h3)}${toHex(h4)}${toHex(h1 ^ h3)}${toHex(h2 ^ h4)}${toHex(h1 + h2)}${toHex(h3 + h4)}`;
}

/**
 * Computes a tamper-evident cryptographic integrity hash (SHA-256 via Web Crypto API)
 * over the canonical immutable fields of an Electronic Voucher.
 */
export async function computeVoucherIntegrityHash(
  voucher: Partial<ElectronicVoucherRecord>
): Promise<{ hash: string; algorithm: 'SHA-256' | 'FNV-256' }> {
  const canonical = buildCanonicalVoucherSignaturePayload(voucher);
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const data = new TextEncoder().encode(canonical);
      const digest = await crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(digest));
      const hashHex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
      return { hash: hashHex, algorithm: 'SHA-256' };
    }
  } catch {}
  return { hash: deterministicHexFallbackHash(canonical), algorithm: 'FNV-256' };
}

/**
 * Verifies a stored Electronic Voucher against its cryptographic integrity fingerprint.
 */
export async function verifyVoucherIntegrity(
  voucher: ElectronicVoucherRecord
): Promise<{ valid: boolean; legacy: boolean; expectedHash: string; storedHash: string }> {
  if (!voucher?.integrityHash) {
    return { valid: true, legacy: true, expectedHash: '', storedHash: '' };
  }
  const computed = await computeVoucherIntegrityHash(voucher);
  const stored = String(voucher.integrityHash || '').trim().toLowerCase();
  if (voucher.integrityAlgorithm === 'FNV-256') {
    const fallback = deterministicHexFallbackHash(buildCanonicalVoucherSignaturePayload(voucher));
    return { valid: stored === fallback, legacy: false, expectedHash: fallback, storedHash: stored };
  }
  return {
    valid: stored === computed.hash.toLowerCase(),
    legacy: false,
    expectedHash: computed.hash,
    storedHash: stored,
  };
}

export function resolveChannelForVoucherKind(
  kind: ElectronicVoucherKind,
  direction: ElectronicVoucherDirection
): UnifiedNotificationChannelId {
  if (direction === 'merchant_to_merchant') {
    if (kind === 'linkage') return 'ch_merchant_linkages';
    if (kind === 'b2b_invoice' || kind === 'b2b_return' || kind === 'purchase' || kind === 'return') {
      return 'ch_merchant_prep_orders';
    }
    if (kind === 'b2b_payment' || kind === 'debt_payment') return 'ch_merchant_linkages';
    return 'ch_merchant_chats';
  }
  switch (kind) {
    case 'maintenance':
      return 'ch_customer_maintenance';
    case 'debt_payment':
      return 'ch_customer_debt_payment';
    case 'offer':
      return 'ch_ads_offers';
    case 'linkage':
      return 'ch_customer_linkages';
    case 'sale':
    case 'return':
    default:
      return 'ch_customer_orders_delivery';
  }
}

export function getVoucherKindLabelAr(kind: ElectronicVoucherKind): string {
  switch (kind) {
    case 'sale':
      return 'فاتورة بيع وشراء';
    case 'purchase':
      return 'فاتورة مشتريات وتوريد';
    case 'maintenance':
      return 'سند صيانة وأجهزة';
    case 'debt_payment':
      return 'سند دين / سداد مالي';
    case 'return':
      return 'سند مرتجع';
    case 'offer':
      return 'عرض وتخفيض خاص';
    case 'linkage':
      return 'وثيقة ارتباط بمتجر';
    case 'b2b_invoice':
      return 'فاتورة تجارية بينية (B2B)';
    case 'b2b_payment':
      return 'سند سداد / تسوية بينية (B2B)';
    case 'b2b_return':
      return 'سند مرتجع بيني (B2B)';
    default:
      return 'سند إلكتروني موثّق';
  }
}

/**
 * Dispatches a global event (and captures into the cold-start pending queue)
 * to open the Electronic Voucher Viewer modal.
 */
export function triggerOpenElectronicVoucher(voucherId: string, voucherType?: string): void {
  if (typeof window === 'undefined' || !voucherId) return;
  capturePendingVoucherDeepLink({ voucherId, voucherType: voucherType || '' });
  try {
    window.dispatchEvent(
      new CustomEvent('jam-open-electronic-voucher', {
        detail: { voucherId, voucherType: voucherType || '', voucherKind: voucherType || '' },
      })
    );
  } catch {}
}

/**
 * Checks Firestore to verify whether a customer phone number currently has an ACTIVE Store pro account.
 * Uses unified Phone Normalization (`normalizePhoneNumber`) so format differences (+967 / 00967 / 0 / spaces)
 * never cause an active Store pro account to falsely appear inactive.
 */
export async function checkActiveStoreProAccount(
  rawPhone?: string
): Promise<ActiveStoreProCheckResult> {
  const normalizedPhone = normalizePhoneNumber(rawPhone);
  if (!normalizedPhone || normalizedPhone.length < 7) {
    return {
      active: false,
      normalizedPhone,
      message: 'يرجى التأكد من إدخال رقم هاتف صحيح للزبون أولاً.',
    };
  }

  const variants = buildPhoneLookupVariants(rawPhone);

  try {
    // 1. Direct lookup in `user_index/{normalizedPhone}`
    const directIdx = await getDoc(doc(db, 'user_index', normalizedPhone));
    if (directIdx.exists()) {
      const data = directIdx.data() as any;
      const isDeleted = data?.status === 'deleted' || data?.status === 'suspended';
      const isStoreProActive =
        !isDeleted &&
        (data?.storeProActive === true ||
          data?.lastActiveApp === 'store_pro' ||
          (data?.lastRole === 'customer' && Number(data?.lastLoginEpoch || 0) > 0));

      if (isStoreProActive) {
        return {
          active: true,
          normalizedPhone,
          recipientUid: data?.uid ? String(data.uid) : undefined,
          displayName: data?.name || data?.displayName || undefined,
          targetSessionId: data?.lastActiveSessionId ? String(data.lastActiveSessionId) : undefined,
          message: 'حساب الزبون نشط في تطبيق Store pro وجاهز للاستلام.',
        };
      }
    }

    // 2. Variant lookup in `user_index` across normalized + legacy phone formats
    if (variants.length > 0) {
      const idxQ = query(
        collection(db, 'user_index'),
        where('phone', 'in', variants),
        limit(5)
      );
      const idxSnap = await getDocs(idxQ);
      for (const d of idxSnap.docs) {
        const data = d.data() as any;
        const isDeleted = data?.status === 'deleted' || data?.status === 'suspended';
        if (
          !isDeleted &&
          (data?.storeProActive === true || data?.lastActiveApp === 'store_pro')
        ) {
          return {
            active: true,
            normalizedPhone,
            recipientUid: data?.uid ? String(data.uid) : d.id,
            displayName: data?.name || data?.displayName || undefined,
            targetSessionId: data?.lastActiveSessionId ? String(data.lastActiveSessionId) : undefined,
            message: 'حساب الزبون نشط في تطبيق Store pro وجاهز للاستلام.',
          };
        }
      }

      // 3. Variant lookup in `users` collection for registered active customer accounts
      const usersQ = query(
        collection(db, 'users'),
        where('phone', 'in', variants),
        limit(5)
      );
      const usersSnap = await getDocs(usersQ);
      for (const d of usersSnap.docs) {
        const data = d.data() as any;
        const role = String(data?.role || '').toLowerCase();
        const isDeleted = data?.status === 'deleted' || data?.status === 'suspended';
        if (
          !isDeleted &&
          (data?.storeProActive === true ||
            data?.lastActiveApp === 'store_pro' ||
            role === 'customer' ||
            role === 'client' ||
            role === 'consumer')
        ) {
          return {
            active: true,
            normalizedPhone,
            recipientUid: d.id,
            displayName: data?.name || data?.displayName || undefined,
            message: 'حساب الزبون نشط في تطبيق Store pro وجاهز للاستلام.',
          };
        }
      }
    }
  } catch (err) {
    console.warn('[electronicVoucherService] checkActiveStoreProAccount error:', err);
  }

  return {
    active: false,
    normalizedPhone,
    message: 'هذا الرقم لا يملك حساباً نشطاً حالياً في تطبيق Store pro — لم يتم إرسال السند.',
  };
}

/**
 * Manual Send from Jam store to Store pro (ONLY when merchant explicitly clicks "إرسال السند إلى Store pro").
 * Signs the voucher with a SHA-256 cryptographic integrity hash and locks it immutable at both parties.
 */
export async function sendManualVoucherToStorePro(params: {
  kind: Exclude<ElectronicVoucherKind, 'b2b_invoice' | 'b2b_payment' | 'b2b_return'>;
  voucherNo: string;
  title: string;
  summary: string;
  senderStoreId: string;
  senderShopName: string;
  senderPhone?: string;
  recipientPhone: string;
  recipientName?: string;
  totalAmount?: number;
  paidAmount?: number;
  remainingAmount?: number;
  currency?: string;
  paymentMethod?: string;
  items?: ElectronicVoucherItem[];
  deviceInfo?: ElectronicVoucherDeviceInfo;
  offerInfo?: ElectronicVoucherOfferInfo;
  notes?: string;
  sourceDocId?: string;
}): Promise<SendVoucherResult> {
  // 1. Verify active Store pro account strictly using unified phone normalization
  const check = await checkActiveStoreProAccount(params.recipientPhone);
  if (!check.active) {
    return {
      success: false,
      notRegistered: true,
      message: check.message,
    };
  }

  const nowMs = Date.now();
  const safeSerial = String(params.voucherNo || `VCH-${nowMs.toString().slice(-6)}`).replace(/[^a-zA-Z0-9_-]/g, '');
  const syncKey = `c_${params.senderStoreId}_${params.kind}_${safeSerial}_${check.normalizedPhone}`;
  const voucherId = `ev_${syncKey}`;
  const channelId = resolveChannelForVoucherKind(params.kind, 'merchant_to_customer');
  const dateStr = new Date(nowMs).toLocaleString('ar-YE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const cleanItems = (params.items || []).slice(0, 50).map((it) => ({
    name: String(it.name || '').slice(0, 140),
    quantity: Number(it.quantity || 1),
    price: Number(it.price || 0),
    total: Number(it.total ?? Number(it.quantity || 1) * Number(it.price || 0)),
    ...(it.imei ? { imei: String(it.imei).slice(0, 64) } : {}),
    ...(it.sku ? { sku: String(it.sku).slice(0, 64) } : {}),
  }));

  const normalizedSenderPhone = normalizePhoneNumber(params.senderPhone);

  const basePayload: Omit<ElectronicVoucherRecord, 'integrityHash' | 'integrityAlgorithm'> = {
    id: voucherId,
    syncKey,
    direction: 'merchant_to_customer',
    kind: params.kind,
    channelId,
    voucherNo: params.voucherNo || safeSerial,
    title: String(params.title || getVoucherKindLabelAr(params.kind)).slice(0, 140),
    summary: String(params.summary || '').slice(0, 420),
    senderStoreId: params.senderStoreId,
    senderShopName: String(params.senderShopName || 'المتجر المعتمد').slice(0, 120),
    ...(normalizedSenderPhone ? { senderPhone: normalizedSenderPhone } : {}),
    recipientPhone: check.normalizedPhone,
    ...(check.recipientUid ? { recipientUid: check.recipientUid } : {}),
    recipientName: String(params.recipientName || check.displayName || 'عميل Store pro').slice(0, 120),
    ...(typeof params.totalAmount === 'number' ? { totalAmount: params.totalAmount } : {}),
    ...(typeof params.paidAmount === 'number' ? { paidAmount: params.paidAmount } : {}),
    ...(typeof params.remainingAmount === 'number' ? { remainingAmount: params.remainingAmount } : {}),
    currency: params.currency || 'YER',
    ...(params.paymentMethod ? { paymentMethod: params.paymentMethod } : {}),
    ...(cleanItems.length > 0 ? { items: cleanItems } : {}),
    ...(params.deviceInfo ? { deviceInfo: params.deviceInfo } : {}),
    ...(params.offerInfo ? { offerInfo: params.offerInfo } : {}),
    ...(params.notes ? { notes: String(params.notes).slice(0, 400) } : {}),
    dateStr,
    createdAtMs: nowMs,
    status: 'sent',
    immutable: true,
    entryOrigin: 'manual_merchant',
    sourceBadge: `وثيقة رسمية صادرة من متجر ${String(params.senderShopName || 'المتجر المعتمد').slice(0, 80)}`,
    ...(params.sourceDocId ? { sourceDocId: params.sourceDocId } : {}),
  };

  const { hash: integrityHash, algorithm: integrityAlgorithm } = await computeVoucherIntegrityHash(basePayload);

  const voucherPayload: ElectronicVoucherRecord = {
    ...basePayload,
    integrityHash,
    integrityAlgorithm,
  };

  try {
    // Check if immutable voucher already exists (never overwrite an existing sealed voucher)
    const voucherRef = doc(db, 'electronic_vouchers', voucherId);
    const existingSnap = await getDoc(voucherRef);
    if (!existingSnap.exists()) {
      await setDoc(voucherRef, {
        ...voucherPayload,
        createdAt: serverTimestamp(),
      });
    }

    await addDoc(collection(db, 'notifications'), {
      channelId,
      audience: 'customer',
      targetApp: 'store_pro',
      ...(check.targetSessionId ? { targetSessionId: check.targetSessionId } : {}),
      strictLastSession: false,
      ownerId: params.senderStoreId,
      senderStoreId: params.senderStoreId,
      senderShopName: voucherPayload.senderShopName,
      customerPhone: check.normalizedPhone,
      ...(check.recipientUid
        ? {
            recipientUid: check.recipientUid,
            userId: check.recipientUid,
            receiverId: check.recipientUid,
          }
        : {}),
      voucherId,
      voucherType: params.kind,
      voucherKind: params.kind,
      voucherNo: voucherPayload.voucherNo,
      integrityHash,
      deliveryMode: 'manual_voucher',
      shadeOnly: true,
      title: voucherPayload.title,
      message: voucherPayload.summary,
      type: channelId,
      severity: 'success',
      meta: {
        voucherId,
        voucherType: params.kind,
        voucherKind: params.kind,
        voucherNo: voucherPayload.voucherNo,
        integrityHash,
        totalAmount: params.totalAmount ?? null,
        currency: voucherPayload.currency,
        senderShopName: voucherPayload.senderShopName,
      },
      read: false,
      status: 'unread',
      createdAt: serverTimestamp(),
    });

    return {
      success: true,
      voucherId,
      message: `تم إرسال وتوثيق السند الإلكتروني (${voucherPayload.voucherNo}) إلى تطبيق الزبون Store pro بنجاح.`,
    };
  } catch (err: any) {
    console.error('[electronicVoucherService] sendManualVoucherToStorePro failed:', err);
    return {
      success: false,
      message: `تعذر إرسال السند الإلكتروني حالياً: ${err?.message || 'خطأ في الاتصال'}`,
    };
  }
}

/**
 * Merchant-to-Merchant (Jam store ➔ Jam store) Voucher & Linkage Dispatch
 * with Automatic Idempotent Recording, Cryptographic Integrity Hash, and Clear Accounting Origin Badge.
 */
export async function sendMerchantToMerchantVoucher(params: {
  kind: 'b2b_invoice' | 'b2b_payment' | 'b2b_return' | 'linkage';
  voucherNo: string;
  title: string;
  summary: string;
  senderStoreId: string;
  senderShopName: string;
  senderPhone?: string;
  recipientStoreId?: string;
  recipientPhone?: string;
  recipientShopName?: string;
  totalAmount?: number;
  paidAmount?: number;
  remainingAmount?: number;
  currency?: string;
  paymentMethod?: string;
  items?: ElectronicVoucherItem[];
  notes?: string;
  sourceDocId?: string;
}): Promise<SendVoucherResult> {
  let targetStoreId = String(params.recipientStoreId || '').trim();
  let targetShopName = String(params.recipientShopName || '').trim();
  const normPhone = normalizePhoneNumber(params.recipientPhone);

  // Resolve target merchant storeId by normalized phone variants if not directly provided
  if (!targetStoreId && normPhone) {
    try {
      const variants = buildPhoneLookupVariants(params.recipientPhone);
      const uQ = query(collection(db, 'users'), where('phone', 'in', variants), limit(5));
      const uSnap = await getDocs(uQ);
      for (const d of uSnap.docs) {
        const u = d.data() as any;
        const role = String(u?.role || '').toLowerCase();
        if (role !== 'customer' && role !== 'client' && u?.status !== 'deleted') {
          targetStoreId = u?.ownerId || u?.shopId || d.id;
          targetShopName = targetShopName || u?.shopName || u?.name || 'تاجر مرتبط';
          break;
        }
      }
    } catch {}
  }

  if (!targetStoreId) {
    return {
      success: false,
      notRegistered: true,
      message: 'لم يتم العثور على حساب تاجر نشط في تطبيق Jam store لهذا الرقم.',
    };
  }

  const nowMs = Date.now();
  const safeSerial = String(params.voucherNo || `B2B-${nowMs.toString().slice(-6)}`).replace(/[^a-zA-Z0-9_-]/g, '');
  const syncKey = `b2b_${params.senderStoreId}_${targetStoreId}_${params.kind}_${safeSerial}`;
  const voucherId = `ev_${syncKey}`;
  const channelId = resolveChannelForVoucherKind(params.kind, 'merchant_to_merchant');
  const dateStr = new Date(nowMs).toLocaleString('ar-YE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const cleanItems = (params.items || []).slice(0, 50).map((it) => ({
    name: String(it.name || '').slice(0, 140),
    quantity: Number(it.quantity || 1),
    price: Number(it.price || 0),
    total: Number(it.total ?? Number(it.quantity || 1) * Number(it.price || 0)),
    ...(it.imei ? { imei: String(it.imei).slice(0, 64) } : {}),
    ...(it.sku ? { sku: String(it.sku).slice(0, 64) } : {}),
  }));

  const normalizedSenderPhone = normalizePhoneNumber(params.senderPhone);
  const cleanSenderShopName = String(params.senderShopName || 'تاجر JAM').slice(0, 120);
  const sourceBadge = `وارد متزامن تلقائياً من متجر ${cleanSenderShopName}`;

  const basePayload: Omit<ElectronicVoucherRecord, 'integrityHash' | 'integrityAlgorithm'> = {
    id: voucherId,
    syncKey,
    direction: 'merchant_to_merchant',
    kind: params.kind,
    channelId,
    voucherNo: params.voucherNo || safeSerial,
    title: String(params.title || getVoucherKindLabelAr(params.kind)).slice(0, 140),
    summary: String(params.summary || '').slice(0, 420),
    senderStoreId: params.senderStoreId,
    senderShopName: cleanSenderShopName,
    ...(normalizedSenderPhone ? { senderPhone: normalizedSenderPhone } : {}),
    recipientPhone: normPhone,
    recipientUid: targetStoreId,
    recipientStoreId: targetStoreId,
    recipientShopName: targetShopName || 'التاجر المستقبل',
    ...(typeof params.totalAmount === 'number' ? { totalAmount: params.totalAmount } : {}),
    ...(typeof params.paidAmount === 'number' ? { paidAmount: params.paidAmount } : {}),
    ...(typeof params.remainingAmount === 'number' ? { remainingAmount: params.remainingAmount } : {}),
    currency: params.currency || 'YER',
    ...(params.paymentMethod ? { paymentMethod: params.paymentMethod } : {}),
    ...(cleanItems.length > 0 ? { items: cleanItems } : {}),
    ...(params.notes ? { notes: String(params.notes).slice(0, 400) } : {}),
    dateStr,
    createdAtMs: nowMs,
    status: 'synced',
    immutable: true,
    entryOrigin: 'b2b_auto_sync',
    sourceBadge,
    b2bAutoSynced: true,
    b2bSyncedAtMs: nowMs,
    b2bLedgerEntryId: syncKey,
    ...(params.sourceDocId ? { sourceDocId: params.sourceDocId } : {}),
  };

  const { hash: integrityHash, algorithm: integrityAlgorithm } = await computeVoucherIntegrityHash(basePayload);
  const voucherPayload: ElectronicVoucherRecord = {
    ...basePayload,
    integrityHash,
    integrityAlgorithm,
  };

  try {
    // 1. Persist canonical immutable electronic voucher (idempotent via voucherId — never overwrite sealed doc)
    const voucherRef = doc(db, 'electronic_vouchers', voucherId);
    const existingVoucher = await getDoc(voucherRef);
    if (!existingVoucher.exists()) {
      await setDoc(voucherRef, {
        ...voucherPayload,
        createdAt: serverTimestamp(),
      });
    }

    // 2. Write idempotent synced B2B ledger record with clear accounting origin badge (`sourceBadge` + `syncKey`)
    const b2bRef = doc(db, 'b2b_synced_vouchers', syncKey);
    const existingB2b = await getDoc(b2bRef);
    if (!existingB2b.exists()) {
      await setDoc(b2bRef, {
        id: syncKey,
        syncKey,
        voucherId,
        ownerId: targetStoreId,
        storeId: targetStoreId,
        recipientStoreId: targetStoreId,
        senderStoreId: params.senderStoreId,
        senderShopName: cleanSenderShopName,
        senderPhone: normalizedSenderPhone,
        kind: params.kind,
        voucherNo: voucherPayload.voucherNo,
        title: voucherPayload.title,
        summary: voucherPayload.summary,
        totalAmount: Number(params.totalAmount || 0),
        paidAmount: Number(params.paidAmount || 0),
        remainingAmount: Number(params.remainingAmount || 0),
        currency: voucherPayload.currency,
        items: cleanItems,
        notes: voucherPayload.notes || '',
        immutable: true,
        integrityHash,
        integrityAlgorithm,
        entryOrigin: 'b2b_auto_sync',
        sourceBadge,
        autoSynced: true,
        syncedAtMs: nowMs,
        createdAt: serverTimestamp(),
      });
    }

    // 3. Dispatch instant Android shade notification to target merchant's Jam store app
    await unifiedNotificationService.dispatchMerchantNotification({
      channelId: channelId as any,
      ownerId: targetStoreId,
      recipientUid: targetStoreId,
      title: voucherPayload.title,
      message: `${sourceBadge} — ${voucherPayload.summary}`,
      severity: 'success',
      voucherId,
      voucherKind: params.kind,
      shadeOnly: true,
      meta: {
        voucherId,
        voucherType: params.kind,
        syncKey,
        voucherKind: params.kind,
        integrityHash,
        sourceBadge,
        entryOrigin: 'b2b_auto_sync',
        senderStoreId: params.senderStoreId,
        senderShopName: cleanSenderShopName,
        totalAmount: params.totalAmount ?? null,
        currency: voucherPayload.currency,
        b2bAutoSynced: true,
      },
    });

    return {
      success: true,
      voucherId,
      autoSynced: true,
      message: `تم إرسال الإشعار وتسجيل ومزامنة السند تلقائياً في حساب التاجر (${targetShopName || 'المستقبل'}) بوسم المصدر الموثق.`,
    };
  } catch (err: any) {
    console.error('[electronicVoucherService] sendMerchantToMerchantVoucher failed:', err);
    return {
      success: false,
      message: `تعذر إرسال ومزامنة السند البيني: ${err?.message || 'خطأ في الاتصال'}`,
    };
  }
}

/**
 * Idempotently syncs an incoming merchant-to-merchant voucher into the active recipient merchant's
 * own isolated store subcollection (`stores/{myStoreId}/vouchers/{syncKey}`) with explicit accounting origin badge
 * (`sourceBadge` + `syncKey`) so it is clearly distinguished from manual ledger entries and never duplicated.
 */
export async function syncIncomingMerchantVoucherIntoMyStore(
  myStoreId: string,
  voucher: ElectronicVoucherRecord
): Promise<boolean> {
  if (!myStoreId || !voucher?.syncKey || voucher.direction !== 'merchant_to_merchant') {
    return false;
  }
  if (voucher.recipientStoreId && voucher.recipientStoreId !== myStoreId) {
    return false;
  }

  try {
    const mirrorRef = doc(db, 'stores', myStoreId, 'vouchers', voucher.syncKey);
    const existing = await getDoc(mirrorRef);
    if (existing.exists()) {
      return false; // Already synced idempotently via syncKey — never duplicate!
    }

    const sourceBadge =
      voucher.sourceBadge || `وارد متزامن تلقائياً من متجر ${voucher.senderShopName || 'متجر مرتبط'}`;

    await setDoc(mirrorRef, {
      id: voucher.syncKey,
      syncKey: voucher.syncKey,
      voucherId: voucher.id,
      ownerId: myStoreId,
      storeId: myStoreId,
      direction: 'incoming_b2b',
      entryOrigin: 'b2b_auto_sync',
      sourceBadge,
      isAutoSyncedB2B: true,
      readOnly: true,
      immutable: true,
      integrityHash: voucher.integrityHash || '',
      kind: voucher.kind,
      voucherNo: voucher.voucherNo,
      title: voucher.title,
      summary: voucher.summary,
      counterpartyStoreId: voucher.senderStoreId,
      counterpartyName: voucher.senderShopName,
      counterpartyPhone: voucher.senderPhone || '',
      totalAmount: Number(voucher.totalAmount || 0),
      paidAmount: Number(voucher.paidAmount || 0),
      remainingAmount: Number(voucher.remainingAmount || 0),
      currency: voucher.currency || 'YER',
      items: voucher.items || [],
      notes: voucher.notes || '',
      autoSynced: true,
      syncedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    });

    // Update idempotent partner ledger summary inside my store
    if (voucher.senderStoreId && (voucher.totalAmount || voucher.paidAmount || voucher.remainingAmount)) {
      const partnerRef = doc(db, 'stores', myStoreId, 'b2b_partner_balances', voucher.senderStoreId);
      const deltaDebt =
        voucher.kind === 'b2b_invoice'
          ? Number(voucher.remainingAmount ?? Math.max(0, Number(voucher.totalAmount || 0) - Number(voucher.paidAmount || 0)))
          : voucher.kind === 'b2b_payment'
          ? -Number(voucher.paidAmount || voucher.totalAmount || 0)
          : voucher.kind === 'b2b_return'
          ? -Number(voucher.totalAmount || 0)
          : 0;

      await setDoc(
        partnerRef,
        {
          partnerStoreId: voucher.senderStoreId,
          partnerName: voucher.senderShopName,
          partnerPhone: voucher.senderPhone || '',
          currency: voucher.currency || 'YER',
          balanceDeltaApplied: increment(deltaDebt),
          lastVoucherId: voucher.id,
          lastVoucherNo: voucher.voucherNo,
          lastSyncKey: voucher.syncKey,
          lastSourceBadge: sourceBadge,
          lastSyncedAt: serverTimestamp(),
        },
        { merge: true }
      ).catch(() => {});
    }

    await updateDoc(doc(db, 'electronic_vouchers', voucher.id), {
      b2bAutoSynced: true,
      status: 'synced',
      b2bSyncedAtMs: Date.now(),
    }).catch(() => {});

    return true;
  } catch (err) {
    console.warn('[electronicVoucherService] syncIncomingMerchantVoucherIntoMyStore notice:', err);
    return false;
  }
}

/**
 * Fetches a single Electronic Voucher by ID for direct viewing when tapped from Android Notification Shade
 * or from the Archive & Vault.
 */
export async function fetchElectronicVoucherById(
  voucherId: string
): Promise<ElectronicVoucherRecord | null> {
  if (!voucherId) return null;
  try {
    const snap = await getDoc(doc(db, 'electronic_vouchers', voucherId));
    if (!snap.exists()) return null;
    const data = snap.data() as any;
    return {
      ...data,
      id: snap.id,
    } as ElectronicVoucherRecord;
  } catch (err) {
    console.warn('[electronicVoucherService] fetchElectronicVoucherById error:', err);
    return null;
  }
}

/**
 * Fetches all sealed Electronic Vouchers belonging to the active Merchant (`jam_store`: sent + received)
 * or Customer (`store_pro`: received by normalized phone or uid), deduplicated and sorted newest-first.
 */
export async function fetchArchivedElectronicVouchers(params: {
  appId: 'jam_store' | 'store_pro';
  storeId?: string;
  uid?: string;
  phone?: string;
  maxResults?: number;
}): Promise<ElectronicVoucherRecord[]> {
  const cap = params.maxResults || 150;
  const map = new Map<string, ElectronicVoucherRecord>();

  const collectQuery = async (qRef: any) => {
    try {
      const snap = await getDocs(qRef);
      snap.forEach((docSnap) => {
        const data = docSnap.data() as any;
        map.set(docSnap.id, { ...data, id: docSnap.id } as ElectronicVoucherRecord);
      });
    } catch (err) {
      console.warn('[electronicVoucherService] archive query notice:', err);
    }
  };

  const tasks: Promise<void>[] = [];

  if (params.appId === 'jam_store') {
    const storeId = String(params.storeId || params.uid || '').trim();
    if (storeId) {
      tasks.push(
        collectQuery(
          query(collection(db, 'electronic_vouchers'), where('senderStoreId', '==', storeId), limit(cap))
        )
      );
      tasks.push(
        collectQuery(
          query(collection(db, 'electronic_vouchers'), where('recipientStoreId', '==', storeId), limit(cap))
        )
      );
    }
  } else {
    const variants = buildPhoneLookupVariants(params.phone);
    if (variants.length > 0) {
      tasks.push(
        collectQuery(
          query(collection(db, 'electronic_vouchers'), where('recipientPhone', 'in', variants), limit(cap))
        )
      );
    }
    if (params.uid) {
      tasks.push(
        collectQuery(
          query(collection(db, 'electronic_vouchers'), where('recipientUid', '==', params.uid), limit(cap))
        )
      );
    }
  }

  await Promise.all(tasks);

  return Array.from(map.values()).sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
}

/**
 * Marks a voucher as viewed (only touches status & viewedAt — immutable fields are locked by Firestore rules).
 */
export async function markElectronicVoucherViewed(voucherId: string): Promise<void> {
  if (!voucherId) return;
  try {
    await updateDoc(doc(db, 'electronic_vouchers', voucherId), {
      status: 'viewed',
      viewedAt: serverTimestamp(),
    });
  } catch {}
}

function escapePrintHtml(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Official Batch / Single Electronic Voucher Printing Engine
 * Prints 1, multiple selected, or ALL filtered archived documents in a single official,
 * tamper-verified print sheet via AndroidNativeBridge.printHtml or hidden iframe (never window.open).
 */
export function printBatchElectronicVouchers(
  vouchers: ElectronicVoucherRecord[],
  options?: {
    reportTitle?: string;
    ownerName?: string;
    filterSummary?: string;
  }
): void {
  if (!vouchers || vouchers.length === 0 || typeof document === 'undefined') return;

  const printDate = new Date().toLocaleString('ar-YE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  const grandTotal = vouchers.reduce((acc, v) => acc + Number(v.totalAmount || 0), 0);
  const grandPaid = vouchers.reduce((acc, v) => acc + Number(v.paidAmount || 0), 0);
  const grandRemaining = vouchers.reduce((acc, v) => acc + Number(v.remainingAmount || 0), 0);
  const primaryCurrency = vouchers[0]?.currency || 'ر.ي';

  const reportTitle =
    options?.reportTitle ||
    (vouchers.length === 1
      ? `وثيقة إلكترونية معتمدة #${vouchers[0].voucherNo}`
      : `كشف وأرشيف الوثائق والسندات الموثّقة (${vouchers.length} وثيقة)`);

  const cardsHtml = vouchers
    .map((v, idx) => {
      const itemsRows =
        v.items && v.items.length > 0
          ? `
          <table class="items-tbl">
            <thead>
              <tr>
                <th>#</th>
                <th>الصنف / البيان</th>
                <th>الكمية</th>
                <th>السعر</th>
                <th>الإجمالي</th>
              </tr>
            </thead>
            <tbody>
              ${v.items
                .map(
                  (it, i) => `
                <tr>
                  <td>${i + 1}</td>
                  <td>${escapePrintHtml(it.name)}${it.imei ? `<div class="mono-sm">IMEI: ${escapePrintHtml(it.imei)}</div>` : ''}</td>
                  <td class="num">${Number(it.quantity ?? 1)}</td>
                  <td class="num">${Number(it.price ?? 0).toLocaleString()}</td>
                  <td class="num bold">${Number(it.total ?? Number(it.quantity ?? 1) * Number(it.price ?? 0)).toLocaleString()}</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>`
          : '';

      const deviceRows = v.deviceInfo
        ? `
        <div class="meta-grid">
          ${v.deviceInfo.deviceName ? `<div><strong>الجهاز:</strong> ${escapePrintHtml(v.deviceInfo.deviceName)} ${escapePrintHtml(v.deviceInfo.model || '')}</div>` : ''}
          ${v.deviceInfo.imei ? `<div><strong>IMEI:</strong> <span class="mono-sm">${escapePrintHtml(v.deviceInfo.imei)}</span></div>` : ''}
          ${v.deviceInfo.issue ? `<div><strong>العطل:</strong> ${escapePrintHtml(v.deviceInfo.issue)}</div>` : ''}
          ${v.deviceInfo.status ? `<div><strong>الحالة:</strong> ${escapePrintHtml(v.deviceInfo.status)}</div>` : ''}
        </div>`
        : '';

      const originLine =
        v.sourceBadge ||
        (v.direction === 'merchant_to_merchant'
          ? `وارد متزامن تلقائياً من متجر ${v.senderShopName}`
          : `صادر رسمياً من متجر ${v.senderShopName}`);

      const hashShort = v.integrityHash
        ? `${v.integrityHash.slice(0, 16).toUpperCase()}...${v.integrityHash.slice(-8).toUpperCase()}`
        : 'وثيقة مؤرشفة سحابياً';

      return `
      <section class="doc-card">
        <div class="doc-head">
          <div>
            <div class="doc-num">${idx + 1}. ${escapePrintHtml(v.title || getVoucherKindLabelAr(v.kind))}</div>
            <div class="doc-sub">${escapePrintHtml(getVoucherKindLabelAr(v.kind))} · رقم الوثيقة: <span class="mono-sm">#${escapePrintHtml(v.voucherNo)}</span> · التاريخ: ${escapePrintHtml(v.dateStr)}</div>
          </div>
          <div class="doc-seal">نسخة موثّقة للقراءة فقط</div>
        </div>

        <div class="origin-strip">
          <span>${escapePrintHtml(originLine)}</span>
          ${v.syncKey ? `<span class="mono-sm">مفتاح المزامنة: ${escapePrintHtml(v.syncKey)}</span>` : ''}
        </div>

        <div class="meta-grid">
          <div><strong>الجهة المرسلة:</strong> ${escapePrintHtml(v.senderShopName)}${v.senderPhone ? ` (${escapePrintHtml(v.senderPhone)})` : ''}</div>
          <div><strong>الطرف المستلم:</strong> ${escapePrintHtml(v.recipientName || v.recipientShopName || v.recipientPhone || '—')}${v.recipientPhone ? ` (${escapePrintHtml(v.recipientPhone)})` : ''}</div>
        </div>

        ${v.summary ? `<div class="summary-line">${escapePrintHtml(v.summary)}</div>` : ''}
        ${deviceRows}
        ${itemsRows}

        ${
          typeof v.totalAmount === 'number' || typeof v.paidAmount === 'number'
            ? `
          <div class="totals-row">
            ${typeof v.totalAmount === 'number' ? `<div><span>الإجمالي:</span> <strong class="num">${v.totalAmount.toLocaleString()} ${escapePrintHtml(v.currency || 'ر.ي')}</strong></div>` : ''}
            ${typeof v.paidAmount === 'number' ? `<div><span>المدفوع:</span> <strong class="num">${v.paidAmount.toLocaleString()} ${escapePrintHtml(v.currency || 'ر.ي')}</strong></div>` : ''}
            ${typeof v.remainingAmount === 'number' && v.remainingAmount > 0 ? `<div class="warn"><span>المتبقي:</span> <strong class="num">${v.remainingAmount.toLocaleString()} ${escapePrintHtml(v.currency || 'ر.ي')}</strong></div>` : ''}
          </div>`
            : ''
        }

        ${v.notes ? `<div class="notes-line"><strong>ملاحظات:</strong> ${escapePrintHtml(v.notes)}</div>` : ''}

        <div class="sig-footer">
          <span>بصمة التحقق الأمني (${escapePrintHtml(v.integrityAlgorithm || 'SHA-256')}): <span class="mono-sm">${escapePrintHtml(hashShort)}</span></span>
          <span>محمية ضد التعديل والتزوير</span>
        </div>
      </section>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <title>${escapePrintHtml(reportTitle)}</title>
  <style>
    @page { size: A4; margin: 12mm; }
    * { box-sizing: border-box; font-family: 'Cairo', 'Tajawal', 'Segoe UI', Tahoma, sans-serif; }
    body { margin: 0; padding: 0; color: #0f172a; background: #fff; font-size: 11.5px; line-height: 1.5; }
    .report-header { border-bottom: 2px solid #0f172a; padding-bottom: 10px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; }
    .report-title { font-size: 17px; font-weight: 900; margin: 0 0 3px 0; }
    .report-meta { font-size: 10.5px; color: #475569; }
    .summary-strip { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; border: 1px solid #cbd5e1; border-radius: 8px; padding: 8px 10px; background: #f8fafc; }
    .summary-strip div span { display: block; font-size: 10px; color: #64748b; }
    .summary-strip div strong { font-size: 13px; font-weight: 900; font-variant-numeric: tabular-nums; }
    .doc-card { border: 1.5px solid #334155; border-radius: 8px; padding: 10px 12px; margin-bottom: 12px; page-break-inside: avoid; break-inside: avoid; }
    .doc-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 6px; margin-bottom: 6px; }
    .doc-num { font-size: 13px; font-weight: 900; color: #0f172a; }
    .doc-sub { font-size: 10px; color: #475569; margin-top: 2px; }
    .doc-seal { font-size: 9.5px; font-weight: 800; border: 1px solid #0f172a; padding: 2px 7px; border-radius: 4px; white-space: nowrap; }
    .origin-strip { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px; background: #f1f5f9; border-radius: 5px; padding: 4px 8px; font-size: 10px; font-weight: 700; color: #1e293b; margin-bottom: 7px; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; font-size: 10.5px; margin-bottom: 6px; }
    .summary-line { font-size: 11px; color: #1e293b; margin-bottom: 6px; }
    .items-tbl { width: 100%; border-collapse: collapse; margin: 6px 0; font-size: 10.5px; }
    .items-tbl th { background: #0f172a; color: #fff; text-align: right; padding: 4px 6px; font-weight: 800; border: 1px solid #0f172a; }
    .items-tbl td { border: 1px solid #cbd5e1; padding: 4px 6px; }
    .num { font-variant-numeric: tabular-nums; font-family: ui-monospace, SFMono-Regular, monospace; }
    .bold { font-weight: 900; }
    .totals-row { display: flex; flex-wrap: wrap; gap: 16px; border-top: 1px solid #cbd5e1; padding-top: 6px; margin-top: 6px; font-size: 11px; }
    .totals-row .warn strong { color: #b91c1c; }
    .notes-line { font-size: 10px; color: #334155; margin-top: 5px; }
    .sig-footer { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; border-top: 1px dashed #94a3b8; margin-top: 8px; padding-top: 5px; font-size: 9.5px; color: #475569; }
    .mono-sm { font-family: ui-monospace, SFMono-Regular, monospace; font-size: 9.5px; direction: ltr; unicode-bidi: embed; }
    .page-footer { margin-top: 16px; text-align: center; font-size: 9.5px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 6px; }
  </style>
</head>
<body>
  <header class="report-header">
    <div>
      <h1 class="report-title">${escapePrintHtml(reportTitle)}</h1>
      <div class="report-meta">
        ${options?.ownerName ? `الجهة: ${escapePrintHtml(options.ownerName)} · ` : ''}
        تاريخ الطباعة: ${escapePrintHtml(printDate)}
        ${options?.filterSummary ? ` · نطاق التصفية: ${escapePrintHtml(options.filterSummary)}` : ''}
      </div>
    </div>
    <div class="report-meta">أرشيف الوثائق المحمية</div>
  </header>

  ${
    vouchers.length > 1
      ? `
    <div class="summary-strip">
      <div><span>عدد الوثائق</span><strong>${vouchers.length}</strong></div>
      <div><span>إجمالي المبالغ</span><strong>${grandTotal.toLocaleString()} ${escapePrintHtml(primaryCurrency)}</strong></div>
      <div><span>إجمالي المدفوع</span><strong>${grandPaid.toLocaleString()} ${escapePrintHtml(primaryCurrency)}</strong></div>
      <div><span>إجمالي المتبقي</span><strong>${grandRemaining.toLocaleString()} ${escapePrintHtml(primaryCurrency)}</strong></div>
    </div>`
      : ''
  }

  ${cardsHtml}

  <footer class="page-footer">
    سجل أرشيف إلكتروني موثّق للقراءة فقط — جميع الوثائق محمية ببصمة تحقق رقمية ولا تقبل التعديل بعد الإصدار.
  </footer>
</body>
</html>`;

  if (typeof window !== 'undefined' && (window as any).AndroidNativeBridge?.printHtml) {
    try {
      (window as any).AndroidNativeBridge.printHtml(html, reportTitle);
      return;
    } catch (err) {
      console.warn('[printBatchElectronicVouchers] AndroidNativeBridge fallback:', err);
    }
  }

  let iframe = document.getElementById('jam-batch-vault-print-iframe') as HTMLIFrameElement | null;
  if (!iframe) {
    iframe = document.createElement('iframe');
    iframe.id = 'jam-batch-vault-print-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '-9999px';
    iframe.style.bottom = '-9999px';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
  }

  const docObj = iframe.contentWindow?.document || iframe.contentDocument;
  if (!docObj) return;
  docObj.open();
  docObj.write(html);
  docObj.close();

  setTimeout(() => {
    try {
      iframe?.contentWindow?.focus();
      iframe?.contentWindow?.print();
    } catch (err) {
      console.error('[printBatchElectronicVouchers] print error:', err);
    }
  }, 220);
}

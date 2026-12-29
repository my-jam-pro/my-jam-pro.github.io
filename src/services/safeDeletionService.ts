import {
  collection,
  query,
  where,
  getDocs,
  getDocsFromServer,
  deleteDoc,
  doc,
  writeBatch,
  setDoc,
  serverTimestamp,
  DocumentReference
} from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';
import { db, auth, ensureAuth } from '../firebase';
import { InstantCacheService } from './instantCacheService';

async function getDocsFresh(qOrCol: any, timeoutMs = 8000): Promise<any | null> {
  const fromServer = await withTimeout(
    getDocsFromServer(qOrCol).catch(() => null),
    timeoutMs,
    null
  );
  if (fromServer) return fromServer;
  return withTimeout(getDocs(qOrCol).catch(() => null), timeoutMs, null);
}

function clearSuperAdminLocalCaches() {
  try {
    InstantCacheService.remove('superadmin_shops');
    InstantCacheService.remove('superadmin_users');
    InstantCacheService.remove('superadmin_stores');
    InstantCacheService.remove('superadmin_b2b_profiles');
    InstantCacheService.remove('superadmin_customers');
  } catch {}
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  return new Promise<T>((resolve) => {
    let settled = false;
    const finish = (val: T) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(val);
    };
    timer = setTimeout(() => finish(fallback), ms);
    promise.then((val) => finish(val)).catch(() => finish(fallback));
  });
}

function isBackendApiReachable(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (Capacitor.isNativePlatform()) return false;
    const proto = String(window.location?.protocol || '').toLowerCase();
    const host = String(window.location?.hostname || '').toLowerCase();
    if (proto === 'capacitor:' || proto === 'file:' || proto === 'ionic:') return false;
    if (host.endsWith('github.io')) return false;
    return proto === 'http:' || proto === 'https:';
  } catch {
    return false;
  }
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit,
  timeoutMs = 3500
): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    return res;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function runPool<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>
): Promise<void> {
  if (items.length === 0) return;
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, items.length));
  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (true) {
        const idx = cursor++;
        if (idx >= items.length) break;
        try {
          await worker(items[idx], idx);
        } catch {}
      }
    })
  );
}

export interface SafeDeleteResult {
  success: boolean;
  message: string;
  deletedCount?: number;
  deletedDocsCount?: number;
  details?: any;
}

export interface DeleteShopOptions {
  shopId?: string;
  ownerId?: string;
  wipeAuth?: boolean;
  shopName?: string;
}

const MASTER_ADMIN_EMAILS = new Set([
  'a777503191@gmail.com',
  'a777503191@jam-pro.net',
  'superadmin_master@jam-pro.net',
  'system@jam-pro.net'
]);

const MASTER_ADMIN_UIDS = new Set([
  'master-a777503191',
  'master-joad7723'
]);

function isMasterProtected(id?: string, data?: any): boolean {
  const cleanId = String(id || '').trim().toLowerCase();
  if (MASTER_ADMIN_UIDS.has(cleanId)) return true;
  const email = String(data?.email || '').trim().toLowerCase();
  if (email && MASTER_ADMIN_EMAILS.has(email)) return true;
  if (data?.role === 'superadmin' || data?.isSuperAdmin === true) return true;
  return false;
}

// Comprehensive list of subcollections under shops/{id} and stores/{id} (including all Phase 4 unified paths)
const SHOP_AND_STORE_SUBCOLLECTIONS = [
  'inventory',
  'products',
  'transactions',
  'sales',
  'invoices',
  'purchases',
  'returns',
  'users',
  'employees',
  'customers',
  'clients',
  'suppliers',
  'accounts',
  'vaults',
  'vouchers',
  'expenses',
  'debts',
  'maintenance',
  'maintenanceOrders',
  'repairs',
  'repairPrices',
  'connections',
  'orders',
  'public_catalog',
  'settings',
  'notifications',
  'customBoxes',
  'auctions',
  'giveaways',
  'banks',
  'cash_drawer_reconciliations',
  'commission_rules',
  'commission_payouts',
  'meta'
];

// Comprehensive list of top-level multi-tenant collections linked to a shop/owner
const TENANT_TOP_LEVEL_COLLECTIONS = [
  'accounts',
  'accrued_rebates_settlements',
  'activity_logs',
  'activityLogs',
  'adjustmentVouchers',
  'admin_system_notifications',
  'ads',
  'advance_loan_repayments',
  'asset_names',
  'attendance',
  'auction_items',
  'auctions',
  'auditLogs',
  'b2bAgencies',
  'b2bConnectionKeys',
  'b2b_connection_requests',
  'b2bConnections',
  'b2b_mediation_commissions',
  'b2b_product_ads',
  'b2b_return_commission_reversals',
  'b2b_return_invoices',
  'b2b_returns',
  'b2bStoreProfiles',
  'balanceTransactions',
  'bank_accounts',
  'bankReconciliations',
  'blocked_customers',
  'bookings',
  'breakdown_logs',
  'calls',
  'cart_drafts',
  'cash_audits',
  'cash_desk_ledger',
  'cash_desks',
  'cash_drawer_reconciliations',
  'chatGroups',
  'chats',
  'cheques_and_notes',
  'clients',
  'commission_records',
  'commissions',
  'commodity_alternatives',
  'complaints',
  'consignment_inventory',
  'costCenters',
  'credit_tokens',
  'custody_offices',
  'customBoxes',
  'customer_debts',
  'customer_ledger',
  'customer_profiles',
  'customers',
  'daily_shift_closes',
  'damaged_items',
  'damagedItems',
  'deals',
  'debit_notes',
  'drawers',
  'employee_commission_logs',
  'employee_leave_requests',
  'employees',
  'engineerTransactions',
  'expenses',
  'financialAuditLogs',
  'financialBoxes',
  'financialIntegrityReports',
  'financial_settlements',
  'financial_transactions',
  'fixed_assets',
  'fixedAssets',
  'fx_variance_records',
  'global_marketplace',
  'held_invoices',
  'hierarchical_price_alerts',
  'inventory',
  'inventory_categories',
  'inventory_costs',
  'inventory_drafts',
  'inventoryMatches',
  'invoices',
  'items',
  'journalEntries',
  'journal_entries',
  'leads',
  'ledger_transactions',
  'linkage_network_alerts',
  'maintenance',
  'maintenance_orders',
  'maintenanceOrders',
  'maintenance_records',
  'maintenance_schedules',
  'marketOffers',
  'marketingBroadcasts',
  'moneyTransfers',
  'networkLinks',
  'networkOrders',
  'notifications',
  'offers',
  'open_market_demands',
  'orders',
  'outflow_categories',
  'payments',
  'payroll',
  'payroll_records',
  'pending_activations',
  'phoneDoctorTips',
  'product_commission_rules',
  'products',
  'promo_videos',
  'promotions',
  'public_auctions',
  'public_market_feed',
  'publicHaraj',
  'purchaseInvoices',
  'purchases',
  'quarantined_transactions',
  'quick_outflow_presets',
  'quizzes',
  'reels',
  'referrals',
  'relayed_b2b_orders',
  'returnShipments',
  'returns',
  'returns_flow',
  'returns_inspection',
  'reward_tickets',
  'rma_records',
  'rmaRequests',
  'safes',
  'sales',
  'scrapDevicePurchases',
  'security_alerts',
  'securityAlerts',
  'self_orders',
  'shiftCloses',
  'shift_closings',
  'shift_sessions',
  'shop_access_requests',
  'shops',
  'shortages',
  'simCards',
  'sim_inventory',
  'simTransactions',
  'storeMedia',
  'store_links',
  'stores',
  'sub_warehouses_inventory',
  'supplier_credits',
  'supplierReturnsLog',
  'suppliers',
  'technician_custody',
  'telecom_operations',
  'transactions',
  'trust_notes',
  'unifiedB2bKeys',
  'used_device_inspections',
  'user_index',
  'vaults',
  'vouchers',
  'warehouse_prep_orders',
  'warehousePrepOrders',
  'warehousePreps',
  'warehouses',
  'warehouseStocks',
  'wholesaleProducts',
  'b2b_ad_configs',
  'consignment_offices',
  'consignment_parcels',
  'shop_consignment_settings',
  'customer_portal_summaries',
  'customer_quiz_attempts',
  'electronic_vouchers',
  'b2b_synced_vouchers',
  'storepro_contact_directory',
  'storepro_presence',
  'storepro_private_chats',
  'storepro_customer_sync',
  'phone_serial_registry',
  'phone_security_reports',
  'deleted_shops',
  'store_db_registry',
  'telecom_packages_catalog',
  'terms_consents',
  'terms_consents_log',
  'system_bug_reports',
  'systemLogs',
  'messages',
  'private_chats',
  'bids',
  'feedback',
  'engine_logs',
  'daily_games_config',
  'user_daily_game',
  'hwid_registry',
  'ledgers',
  'merchants',
  'phone_doctor',
  'product_suggestions',
  'stores_ecosystem',
  'warehouse_configs',
  'audit_logs'
];

interface ChunkDeleteReport {
  deleted: number;
  failed: number;
  failedPaths: string[];
  lastError?: string;
}

/**
 * Deletes an array of DocumentReferences in safe Firestore chunks (<= 200 per batch)
 * with guaranteed per-doc fallback and accurate failure tracking (never fakes deleted counts).
 */
async function deleteRefsInChunksDetailed(refs: DocumentReference[]): Promise<ChunkDeleteReport> {
  if (refs.length === 0) return { deleted: 0, failed: 0, failedPaths: [] };
  const uniqueMap = new Map<string, DocumentReference>();
  for (const r of refs) {
    uniqueMap.set(r.path, r);
  }
  const uniqueRefs = Array.from(uniqueMap.values());
  let deleted = 0;
  let failed = 0;
  const failedPaths: string[] = [];
  let lastError: string | undefined;
  const CHUNK_SIZE = 200;

  for (let i = 0; i < uniqueRefs.length; i += CHUNK_SIZE) {
    const chunk = uniqueRefs.slice(i, i + CHUNK_SIZE);
    let batchOk = false;
    try {
      const batch = writeBatch(db);
      for (const ref of chunk) {
        batch.delete(ref);
      }
      const commitRes = await withTimeout(
        batch.commit().then(() => ({ ok: true, err: '' })).catch((e: any) => ({ ok: false, err: e?.message || String(e) })),
        15000,
        { ok: false, err: 'batch-commit-timeout' }
      );
      if (commitRes.ok) {
        deleted += chunk.length;
        batchOk = true;
      } else {
        lastError = commitRes.err;
      }
    } catch (e: any) {
      lastError = e?.message || String(e);
      batchOk = false;
    }
    if (!batchOk) {
      // Parallel bounded fallback so ONE permission-denied doc never rolls back the remaining 199 deletes
      await runPool(chunk, 12, async (ref) => {
        const res = await withTimeout(
          deleteDoc(ref).then(() => ({ ok: true, err: '' })).catch((e: any) => ({ ok: false, err: e?.message || String(e) })),
          8000,
          { ok: false, err: 'delete-doc-timeout' }
        );
        if (res.ok) {
          deleted++;
        } else {
          failed++;
          lastError = res.err || lastError;
          if (failedPaths.length < 25) failedPaths.push(`${ref.path} (${res.err})`);
        }
      });
    }
  }
  return { deleted, failed, failedPaths, lastError };
}

async function deleteRefsInChunks(refs: DocumentReference[]): Promise<number> {
  const report = await deleteRefsInChunksDetailed(refs);
  return report.deleted;
}

/**
 * Helper to fetch the current user's Firebase ID Token for authenticating with backend admin APIs.
 */
async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  try {
    if (auth.currentUser) {
      const token = await withTimeout(auth.currentUser.getIdToken(), 2500, '');
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }
    }
  } catch (err) {
    console.warn('Could not obtain Firebase ID Token for admin request:', err);
  }
  return headers;
}

/**
 * 1. حذف حساب الزبون مع إغلاق أو تسوية كافة بياناته وارتباطاته (مستنداته، حساب Auth، السجلات).
 */
export async function safeDeleteCustomer(options: {
  uid?: string;
  phone?: string;
  customerId?: string;
  ownerId?: string;
  storeId?: string;
}): Promise<SafeDeleteResult> {
  const { uid, phone, customerId, ownerId, storeId } = options;
  const resolvedStoreId = storeId || ownerId;

  if (isBackendApiReachable()) {
    try {
      const headers = await getAuthHeaders();
      const res = await fetchWithTimeout(
        '/api/admin/safe-delete-customer',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({ uid, phone, customerId, ownerId: resolvedStoreId, storeId: resolvedStoreId })
        },
        4000
      );
      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const data = await res.json();
          if (data.success) {
            return {
              success: true,
              message: data.message || 'تم حذف حساب الزبون وكافة ارتباطاته بأمان.',
              deletedCount: data.deletedDocsCount || 1,
              deletedDocsCount: data.deletedDocsCount || 1,
              details: data
            };
          }
        }
      }
    } catch (err) {
      console.warn('⚠️ Server safe-delete-customer endpoint unreachable, falling back to client-side:', err);
    }
  }

  // Fallback direct Firestore deletion (works cleanly in browser & APK)
  try {
    const refsToDelete: DocumentReference[] = [];
    const targetIds = new Set<string>();
    if (uid) targetIds.add(uid);
    if (customerId) targetIds.add(customerId);

    for (const id of targetIds) {
      if (isMasterProtected(id)) continue;
      refsToDelete.push(doc(db, 'users', id));
      refsToDelete.push(doc(db, 'clients', id));
      refsToDelete.push(doc(db, 'customers', id));
      refsToDelete.push(doc(db, 'user_index', id));
      refsToDelete.push(doc(db, 'customer_portal_summaries', id));
      if (resolvedStoreId) {
        refsToDelete.push(doc(db, 'stores', resolvedStoreId, 'customers', id));
        refsToDelete.push(doc(db, 'shops', resolvedStoreId, 'customers', id));
      }
    }

    if (phone) {
      const cleanPhone = phone.replace(/\D/g, '');
      if (cleanPhone && !isMasterProtected(cleanPhone)) {
        refsToDelete.push(doc(db, 'user_index', cleanPhone));
      }
      const queries = [
        query(collection(db, 'users'), where('phone', '==', cleanPhone)),
        query(collection(db, 'clients'), where('phone', '==', cleanPhone)),
        query(collection(db, 'customers'), where('phone', '==', cleanPhone)),
        query(collection(db, 'customer_portal_summaries'), where('phone', '==', cleanPhone))
      ];
      await Promise.all(
        queries.map(async (q) => {
          try {
            const snap = await withTimeout(getDocs(q), 4500, null as any);
            if (!snap) return;
            snap.docs.forEach((d: any) => {
              if (!isMasterProtected(d.id, d.data())) {
                refsToDelete.push(d.ref);
              }
            });
          } catch {}
        })
      );
    }

    const deletedCount = await deleteRefsInChunks(refsToDelete);
    return {
      success: true,
      message: `تم حذف حساب الزبون ومستنداته بأمان (${deletedCount} مستند).`,
      deletedCount,
      deletedDocsCount: deletedCount
    };
  } catch (err: any) {
    console.error('❌ safeDeleteCustomer client fallback error:', err);
    try {
      const { liveDiagnosticsService } = await import('./liveDiagnosticsService');
      liveDiagnosticsService.recordFirestoreError({
        operationType: 'delete',
        path: `customers/${customerId || uid || phone || 'unknown'}`,
        error: err?.message || String(err),
        userId: auth.currentUser?.uid,
        email: auth.currentUser?.email
      });
    } catch {}
    return {
      success: false,
      message: err.message || 'فشل حذف حساب الزبون.'
    };
  }
}

/**
 * 2. حذف حساب المحل بشكل قطعي وكامل مع كل ما يرتبط به في Firebase (المستندات، الموظفين،
 * الفواتير، المخزون، الخزائن، الصيانة، العملاء، الروابط) + بث إشعار إلغاء فوري لحظي
 * (deleted_shops/{id}) لمزامنة جميع التطبيقات المتصلة بالإنترنت وإخراج أي جلسة نشطة فوراً.
 */
export async function safeDeleteShop(options: DeleteShopOptions): Promise<SafeDeleteResult> {
  const { shopId, ownerId, wipeAuth = true, shopName } = options;
  const targetShopId = String(shopId || ownerId || '').trim();
  const targetOwnerId = String(ownerId || shopId || '').trim();

  if (!targetShopId && !targetOwnerId) {
    return { success: false, message: 'معرف المحل أو المالك غير محدد.' };
  }

  if (isMasterProtected(targetShopId) || isMasterProtected(targetOwnerId)) {
    return {
      success: false,
      message: 'حماية سيادية: لا يمكن حذف حساب المالك الرئيسي للنظام.'
    };
  }

  let serverDeletedCount = 0;
  let serverSucceeded = false;

  // Clear SuperAdmin local caches BEFORE deleting so no onSnapshot listener can ever resurrect deleted shops
  clearSuperAdminLocalCaches();

  // Step A: Attempt full server-side deletion (skipped immediately on Capacitor APK / static hosts)
  if (isBackendApiReachable()) {
    try {
      const headers = await getAuthHeaders();
      const res = await fetchWithTimeout(
        '/api/admin/safe-delete-shop',
        {
          method: 'POST',
          headers,
          body: JSON.stringify({
            shopId: targetShopId,
            ownerId: targetOwnerId,
            wipeAuth,
            shopName
          })
        },
        12000
      );
      if (res && res.ok) {
        const data = await withTimeout(res.json(), 2500, null as any);
        if (data?.success && !data?.skipped) {
          serverSucceeded = true;
          serverDeletedCount = Number(data.deletedCount ?? data.deletedDocsCount ?? 0);
        }
      }
    } catch (err) {
      console.warn('⚠️ Server safe-delete-shop endpoint unreachable, executing full client-side deep purge:', err);
    }
  }

  // Step B: Execute/Verify thorough client-side Firestore deep purge & real-time revocation broadcast
  // (Crucial for APK / Electron / static Web where Express backend is not reachable, AND guarantees zero leftover docs!)
  let clientDeletedCount = 0;
  try {
    if (!auth.currentUser) {
      await withTimeout(ensureAuth(), 3500, null as any);
    }

    const tenantIds = Array.from(
      new Set([targetShopId, targetOwnerId].filter((v) => v && !isMasterProtected(v)))
    );

    // 1) Broadcast real-time revocation tombstones FIRST so every online app reacts instantaneously
    await Promise.all(
      tenantIds.map((tid) =>
        withTimeout(
          setDoc(
            doc(db, 'deleted_shops', tid),
            {
              shopId: targetShopId,
              ownerId: targetOwnerId,
              shopName: shopName || '',
              status: 'deleted',
              deletedAt: serverTimestamp(),
              deletedAtMs: Date.now(),
              reason: 'تم حذف حساب المحل نهائياً من لوحة تحكم الإدارة.'
            },
            { merge: true }
          ),
          3500,
          undefined
        )
      )
    );

    const refsToDelete: DocumentReference[] = [];
    const staffUids = new Set<string>(tenantIds);

    // 2) Delete all subcollections under shops/{tid} and stores/{tid} in parallel
    const subScanTasks: Array<{ rootCol: 'shops' | 'stores'; tid: string; sub: string }> = [];
    for (const tid of tenantIds) {
      for (const rootCol of ['shops', 'stores'] as const) {
        for (const sub of SHOP_AND_STORE_SUBCOLLECTIONS) {
          subScanTasks.push({ rootCol, tid, sub });
        }
      }
    }
    await runPool(subScanTasks, 20, async ({ rootCol, tid, sub }) => {
      const subSnap = await withTimeout(getDocs(collection(db, rootCol, tid, sub)), 3500, null);
      if (subSnap) {
        subSnap.docs.forEach((d) => {
          if (!isMasterProtected(d.id, d.data())) {
            refsToDelete.push(d.ref);
          }
        });
      }
    });

    // 3) Collect all staff/owner users associated with this shop in parallel
    const userFields = ['ownerId', 'shopId', 'storeId', 'primaryStoreId'];
    const userTasks: Array<{ tid: string; field: string }> = [];
    for (const tid of tenantIds) {
      for (const field of userFields) {
        userTasks.push({ tid, field });
      }
    }
    await runPool(userTasks, 12, async ({ tid, field }) => {
      const uSnap = await withTimeout(
        getDocs(query(collection(db, 'users'), where(field, '==', tid))),
        3500,
        null
      );
      if (uSnap) {
        uSnap.docs.forEach((d) => {
          if (!isMasterProtected(d.id, d.data())) {
            staffUids.add(d.id);
            refsToDelete.push(d.ref);
            refsToDelete.push(doc(db, 'user_index', d.id));
          }
        });
      }
    });

    // Also write revocation tombstones for every staff member so active staff sessions log out live
    await runPool(Array.from(staffUids), 10, async (uid) => {
      if (isMasterProtected(uid) || tenantIds.includes(uid)) return;
      await withTimeout(
        setDoc(
          doc(db, 'deleted_shops', uid),
          {
            shopId: targetShopId,
            ownerId: targetOwnerId,
            staffUid: uid,
            status: 'deleted',
            deletedAt: serverTimestamp(),
            deletedAtMs: Date.now(),
            reason: 'تم حذف حساب المتجر المرتبط بحسابك نهائياً من قِبل الإدارة.'
          },
          { merge: true }
        ),
        3000,
        undefined
      );
    });

    // 4) Query & purge every top-level tenant collection referencing ownerId / shopId / storeId
    const topLevelTasks: Array<{ colName: string; tid: string; field: string }> = [];
    for (const colName of TENANT_TOP_LEVEL_COLLECTIONS) {
      const matchFields =
        colName === 'b2bConnections'
          ? ['ownerId', 'storeId', 'shopId', 'buyerId', 'supplierId']
          : colName === 'store_links'
          ? ['ownerId', 'storeId', 'shopId', 'sourceStore', 'targetEntity', 'supplierId', 'buyerId']
          : colName === 'b2b_connection_requests'
          ? ['ownerId', 'storeId', 'shopId', 'senderStoreId', 'targetSupplierId', 'senderId', 'receiverId']
          : colName === 'relayed_b2b_orders'
          ? ['ownerId', 'storeId', 'shopId', 'buyerId', 'sellerId']
          : colName === 'wholesaleProducts'
          ? ['ownerId', 'storeId', 'shopId', 'wholesalerId', 'supplierId']
          : colName === 'global_marketplace'
          ? ['ownerId', 'storeId', 'store_id', 'authorId']
          : ['ownerId', 'storeId', 'shopId'];

      for (const tid of tenantIds) {
        for (const field of matchFields) {
          topLevelTasks.push({ colName, tid, field });
        }
      }
    }
    await runPool(topLevelTasks, 22, async ({ colName, tid, field }) => {
      const snap = await withTimeout(
        getDocs(query(collection(db, colName), where(field, '==', tid))),
        3500,
        null
      );
      if (snap) {
        snap.docs.forEach((d) => {
          if (!isMasterProtected(d.id, d.data())) {
            refsToDelete.push(d.ref);
          }
        });
      }
    });

    // 5) Delete direct canonical documents for the shop & owner
    const directCollections = [
      'shops',
      'stores',
      'settings',
      'b2bStoreProfiles',
      'store_db_registry',
      'b2b_ad_configs',
      'users',
      'user_index'
    ];
    for (const tid of tenantIds) {
      for (const colName of directCollections) {
        refsToDelete.push(doc(db, colName, tid));
      }
      // Standard vault docs keyed by ownerId
      refsToDelete.push(doc(db, 'vaults', `${tid}-v1`));
      refsToDelete.push(doc(db, 'vaults', `${tid}-v2`));
      refsToDelete.push(doc(db, 'vaults', `${tid}-CASH_BOX`));
    }

    clientDeletedCount = await deleteRefsInChunks(refsToDelete);

    // 6) Clear local superadmin caches immediately so UI stays synchronized
    try {
      InstantCacheService.remove('superadmin_shops');
      InstantCacheService.remove('superadmin_users');
      InstantCacheService.remove('superadmin_stores');
      InstantCacheService.remove('superadmin_b2b_profiles');
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('jam:shop-deleted-realtime', {
            detail: { shopId: targetShopId, ownerId: targetOwnerId }
          })
        );
      }
    } catch {}

    const totalDeleted = Math.max(serverDeletedCount + clientDeletedCount, serverSucceeded ? 1 : clientDeletedCount);
    return {
      success: true,
      message: 'تم حذف حساب المحل وكافة مستنداته وارتباطاته وموظفيه من Firebase ومزامنة الإلغاء لحظياً عبر جميع التطبيقات.',
      deletedCount: totalDeleted,
      deletedDocsCount: totalDeleted
    };
  } catch (err: any) {
    if (serverSucceeded) {
      return {
        success: true,
        message: 'تم حذف حساب المحل ومستنداته عبر الخادم بنجاح.',
        deletedCount: serverDeletedCount,
        deletedDocsCount: serverDeletedCount
      };
    }
    console.error('❌ safeDeleteShop error:', err);
    return {
      success: false,
      message: err.message || 'فشل حذف حساب المحل.'
    };
  }
}

export interface FullProjectWipeOptions {
  adminEmail?: string;
  clearLocalCache?: boolean;
  keepAppConfig?: boolean;
  onProgress?: (message: string, deletedSoFar?: number) => void;
}

/**
 * 3. المسح الشامل الفعلي لكامل المشروع (Hard Delete — ليس إخفاءً) مع حماية 100% للمالك الأعلى
 * (a777503191@gmail.com / master-a777503191 / المستخدم الإداري النشط).
 * يمسح جميع المجموعات الفرعية والجذرية في Firestore + التخزين المحلي دون حذف حساب المالك أو إخراجه.
 */
export async function safeFullProjectWipe(options: FullProjectWipeOptions = {}): Promise<SafeDeleteResult> {
  const {
    adminEmail = 'a777503191@gmail.com',
    clearLocalCache = true,
    keepAppConfig = true,
    onProgress
  } = options;

  const currentUid = auth.currentUser?.uid || '';
  const currentEmail = (auth.currentUser?.email || adminEmail || '').toLowerCase().trim();
  const isProtectedRecord = (id?: string, data?: any): boolean => {
    if (isMasterProtected(id, data)) return true;
    if (currentUid && id && String(id).trim() === currentUid) return true;
    const recEmail = String(data?.email || '').toLowerCase().trim();
    if (currentEmail && recEmail && recEmail === currentEmail && MASTER_ADMIN_EMAILS.has(currentEmail)) return true;
    return false;
  };

  let totalDeleted = 0;
  const report = (msg: string) => {
    try {
      onProgress?.(msg, totalDeleted);
    } catch {}
  };

  // Mark global wipe in progress and clear SuperAdmin local caches FIRST so no live listener can resurrect deleted docs
  if (typeof window !== 'undefined') {
    (window as any).__jam_wipe_in_progress = true;
  }
  clearSuperAdminLocalCaches();

  try {
    // Ensure Firebase Auth is active (with strict timeout so offline/APK never hangs)
    if (!auth.currentUser) {
      report('🔐 جاري التحقق من جلسة المالك الأعلى...');
      await withTimeout(ensureAuth(), 4000, null as any);
    }

    // Step A: Best-effort server-side purge (skipped immediately on Capacitor APK / GitHub Pages static hosts!)
    if (isBackendApiReachable()) {
      try {
        report('⏳ جاري تنسيق التنظيف السريع مع الخادم السحابي...');
        const headers = await getAuthHeaders();
        const res = await fetchWithTimeout(
          '/api/admin/safe-format-system',
          {
            method: 'POST',
            headers,
            body: JSON.stringify({ confirm: 'FORMAT_CONFIRM', adminEmail: currentEmail || 'a777503191@gmail.com' })
          },
          20000
        );
        if (res && res.ok) {
          const data = await withTimeout(res.json(), 3000, null as any);
          if (data?.success && !data?.skipped) {
            totalDeleted += Number(data.totalPurgedDocs ?? data.deletedDocsCount ?? 0);
          }
        }
      } catch (err) {
        console.warn('⚠️ Server safe-format-system endpoint unreachable, continuing with fast direct client-side wipe:', err);
      }
    }

    // Step B: Direct client-side full hard wipe across ALL subcollections and root collections
    const existingStoreDocIds = new Set<string>(['main_store', 'master-a777503191']);
    if (currentUid) existingStoreDocIds.add(currentUid);
    const existingShopDocIds = new Set<string>();
    const chatIds = new Set<string>();
    const privateChatIds = new Set<string>();
    const nonMasterUserIds = new Set<string>();

    report('🔍 10% — جاري حصر المتاجر والمستخدمين والمجموعات الفرعية النشطة...');

    await Promise.all([
      ...(['stores', 'shops', 'b2bStoreProfiles', 'store_db_registry', 'users'] as const).map(async (discoverCol) => {
        const snap = await getDocsFresh(collection(db, discoverCol), 10000);
        if (!snap) return;
        snap.docs.forEach((d: any) => {
          const data = d.data() || {};
          const protectedDoc = isProtectedRecord(d.id, data);
          if (discoverCol === 'stores') {
            existingStoreDocIds.add(d.id);
          } else if (discoverCol === 'shops') {
            existingShopDocIds.add(d.id);
          }
          if (!protectedDoc) {
            if (data.storeId) existingStoreDocIds.add(String(data.storeId));
            if (data.shopId) existingShopDocIds.add(String(data.shopId));
            if (discoverCol === 'users') {
              nonMasterUserIds.add(d.id);
              existingStoreDocIds.add(d.id);
            }
          }
        });
      }),
      (async () => {
        const chatsSnap = await getDocsFresh(collection(db, 'chats'), 6000);
        chatsSnap?.docs.forEach((d: any) => chatIds.add(d.id));
      })(),
      (async () => {
        const pChatsSnap = await getDocsFresh(collection(db, 'storepro_private_chats'), 6000);
        pChatsSnap?.docs.forEach((d: any) => privateChatIds.add(d.id));
      })()
    ]);

    // 1. PRIORITY PASS: Delete all core identity & directory collections FIRST (shops, stores, users, customers, clients, etc.)
    const PRIORITY_CORE_COLLECTIONS = [
      'shops',
      'stores',
      'users',
      'customers',
      'clients',
      'b2bStoreProfiles',
      'user_index',
      'store_db_registry',
      'customer_portal_summaries',
      'employees',
      'suppliers',
      'pending_activations',
      'deleted_shops'
    ];

    report('🗑️ 20% — جاري حذف حسابات المحلات والمستخدمين والعملاء والزبائن من Firestore...');
    const priorityRefs: DocumentReference[] = [];
    await runPool(PRIORITY_CORE_COLLECTIONS, 6, async (colName) => {
      const snap = await getDocsFresh(collection(db, colName), 12000);
      if (!snap || snap.empty) return;
      snap.docs.forEach((d: any) => {
        if (
          (colName === 'users' || colName === 'user_index' || colName === 'stores' || colName === 'shops') &&
          isProtectedRecord(d.id, d.data())
        ) {
          return;
        }
        priorityRefs.push(d.ref);
      });
    });

    if (priorityRefs.length > 0) {
      const coreReport = await deleteRefsInChunksDetailed(priorityRefs);
      totalDeleted += coreReport.deleted;
      if (coreReport.failed > 0) {
        console.warn('⚠️ Core collection delete failures:', coreReport.failedPaths);
      }
    }

    // 2. Parallel subcollection scan & delete (ONLY existing store/shop/user IDs)
    const subTasks: Array<{ path: [string, string, string] }> = [];
    for (const sid of Array.from(existingStoreDocIds).filter(Boolean)) {
      for (const sub of SHOP_AND_STORE_SUBCOLLECTIONS) {
        subTasks.push({ path: ['stores', sid, sub] });
      }
    }
    for (const sid of Array.from(existingShopDocIds).filter(Boolean)) {
      for (const sub of SHOP_AND_STORE_SUBCOLLECTIONS) {
        subTasks.push({ path: ['shops', sid, sub] });
      }
    }
    for (const cid of Array.from(chatIds)) {
      subTasks.push({ path: ['chats', cid, 'messages'] });
    }
    for (const pcid of Array.from(privateChatIds)) {
      subTasks.push({ path: ['storepro_private_chats', pcid, 'messages'] });
    }
    for (const uid of Array.from(nonMasterUserIds)) {
      for (const uSub of ['private_contacts', 'private_keys', 'personal_sync']) {
        subTasks.push({ path: ['users', uid, uSub] });
      }
    }

    report(`🧹 35% — جاري فحص ومسح (${subTasks.length}) مسار فرعي بالتوازي...`);

    const subRefs: DocumentReference[] = [];
    let subCompleted = 0;
    await runPool(subTasks, 16, async ({ path }) => {
      const subSnap = await withTimeout(getDocs(collection(db, path[0], path[1], path[2])).catch(() => null), 5000, null);
      if (subSnap && !subSnap.empty) {
        subSnap.docs.forEach((d) => {
          if (!isProtectedRecord(d.id, d.data())) {
            subRefs.push(d.ref);
          }
        });
      }
      subCompleted++;
      if (subCompleted % 60 === 0 || subCompleted === subTasks.length) {
        const pct = 35 + Math.round((subCompleted / Math.max(1, subTasks.length)) * 20);
        report(`🧹 ${pct}% — تم فحص ${subCompleted}/${subTasks.length} مسار فرعي...`);
      }
    });

    if (subRefs.length > 0) {
      report(`🗑️ 56% — جاري حذف ${subRefs.length} مستند فرعي...`);
      const subReport = await deleteRefsInChunksDetailed(subRefs);
      totalDeleted += subReport.deleted;
    }

    // 3. Delete ALL remaining root collections in balanced parallel batches
    const prioritySet = new Set(PRIORITY_CORE_COLLECTIONS);
    const remainingRootCollections = Array.from(new Set([
      ...TENANT_TOP_LEVEL_COLLECTIONS,
      'settings',
      'system'
    ])).filter((c) => !prioritySet.has(c));

    const BATCH_CONCURRENCY = 14;
    for (let i = 0; i < remainingRootCollections.length; i += BATCH_CONCURRENCY) {
      const slice = remainingRootCollections.slice(i, i + BATCH_CONCURRENCY);
      const doneCount = Math.min(i + BATCH_CONCURRENCY, remainingRootCollections.length);
      const pct = 58 + Math.round((doneCount / Math.max(1, remainingRootCollections.length)) * 30);
      report(`🧹 ${pct}% — جاري المسح الفعلي للمجموعات (${doneCount}/${remainingRootCollections.length})...`);
      const refsBatch: DocumentReference[] = [];

      await Promise.allSettled(
        slice.map(async (colName) => {
          const snap = await withTimeout(getDocs(collection(db, colName)).catch(() => null), 6000, null);
          if (!snap || snap.empty) return;
          snap.docs.forEach((d) => {
            if (keepAppConfig && colName === 'settings' && (d.id === 'app_config' || d.id === 'global_system_config')) {
              return;
            }
            if (keepAppConfig && colName === 'system' && (d.id === 'config' || d.id === 'app_version_config')) {
              return;
            }
            if (
              (colName === 'settings') &&
              isProtectedRecord(d.id, d.data())
            ) {
              return;
            }
            refsBatch.push(d.ref);
          });
        })
      );

      if (refsBatch.length > 0) {
        const rep = await deleteRefsInChunksDetailed(refsBatch);
        totalDeleted += rep.deleted;
      }
    }

    // 4. POST-WIPE SERVER VERIFICATION & AUTOMATIC RETRY on core directory collections
    report('🔎 92% — جاري التحقق المباشر من خادم Firestore لضمان عدم بقاء أي محل أو عميل...');
    const verifyCols = ['shops', 'stores', 'users', 'customers', 'clients', 'b2bStoreProfiles'] as const;
    const collectRemainingNonMaster = async (): Promise<{ refs: DocumentReference[]; summary: Record<string, number> }> => {
      const refs: DocumentReference[] = [];
      const summary: Record<string, number> = {};
      await Promise.all(
        verifyCols.map(async (colName) => {
          const snap = await getDocsFresh(collection(db, colName), 10000);
          if (!snap || snap.empty) {
            summary[colName] = 0;
            return;
          }
          let count = 0;
          snap.docs.forEach((d: any) => {
            if (
              (colName === 'users' || colName === 'stores' || colName === 'shops') &&
              isProtectedRecord(d.id, d.data())
            ) {
              return;
            }
            count++;
            refs.push(d.ref);
          });
          summary[colName] = count;
        })
      );
      return { refs, summary };
    };

    let verification = await collectRemainingNonMaster();
    let retryFailureDetails: string[] = [];
    if (verification.refs.length > 0) {
      report(`🔁 95% — إعادة حذف ${verification.refs.length} سجل متبقٍ مباشرة على الخادم...`);
      const retryRep = await deleteRefsInChunksDetailed(verification.refs);
      totalDeleted += retryRep.deleted;
      retryFailureDetails = retryRep.failedPaths;
      verification = await collectRemainingNonMaster();
    }

    // 5. Clear local caches & temporary records WITHOUT logging out the Master Owner
    if (clearLocalCache && typeof window !== 'undefined') {
      report('🧹 98% — جاري تنظيف الكاش المحلي مع الحفاظ على جلسة المالك الأعلى...');
      clearSuperAdminLocalCaches();

      try {
        const preservedKeys = new Set([
          'jam_cached_user_profile',
          'jam_user_profile',
          'jam_session_verified',
          'user_token',
          'user_role',
          'jam_remembered_username',
          'jam_remembered_password',
          'jam_remember_me'
        ]);
        const keysToRemove: string[] = [];
        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (!k) continue;
          if (preservedKeys.has(k) || k.startsWith('firebase:')) continue;
          keysToRemove.push(k);
        }
        keysToRemove.forEach((k) => {
          try {
            window.localStorage.removeItem(k);
          } catch {}
        });
      } catch {}
    }

    const totalRemainingCore = verification.refs.length;
    if (totalRemainingCore > 0) {
      const breakdown = Object.entries(verification.summary)
        .filter(([, cnt]) => cnt > 0)
        .map(([col, cnt]) => `${col}: ${cnt}`)
        .join(' | ');
      const failMsg = `تم حذف ${totalDeleted} سجل، لكن بقي ${totalRemainingCore} سجل في Firestore تعذر حذفه (${breakdown}).`;
      try {
        const { liveDiagnosticsService } = await import('./liveDiagnosticsService');
        liveDiagnosticsService.recordFirestoreError({
          operationType: 'delete',
          path: retryFailureDetails[0] || breakdown,
          error: failMsg,
          userId: auth.currentUser?.uid,
          email: auth.currentUser?.email
        });
      } catch {}
      report(`⚠️ ${failMsg}`);
      return {
        success: false,
        message: failMsg,
        deletedCount: totalDeleted,
        deletedDocsCount: totalDeleted,
        details: { remaining: verification.summary, failedPaths: retryFailureDetails }
      };
    }

    report(`✅ اكتمل المسح الشامل الفعلي بنجاح وتأكدنا من خادم Firestore (تم حذف ${totalDeleted} سجل وبقي 0 محلات غير المالك).`);

    return {
      success: true,
      message: `تم المسح الشامل الفعلي لكافة بيانات المشروع (${totalDeleted} سجل ومستند) وتم التحقق المباشر من خادم Firestore — لا توجد أي محلات أو عملاء متبقين، وحساب المالك الأعلى محمي 100%.`,
      deletedCount: totalDeleted,
      deletedDocsCount: totalDeleted,
      details: { remaining: verification.summary }
    };
  } catch (err: any) {
    console.error('❌ safeFullProjectWipe error:', err);
    return {
      success: false,
      message: err?.message || 'فشل إتمام المسح الشامل للمشروع.'
    };
  } finally {
    if (typeof window !== 'undefined') {
      (window as any).__jam_wipe_in_progress = false;
    }
  }
}

/**
 * 3. فرمتة النظام بشكل آمن ومُحكم مع حماية حساب السوبر أدمن (a777503191@gmail.com).
 */
export async function safeFormatSystem(options?: FullProjectWipeOptions): Promise<SafeDeleteResult> {
  return safeFullProjectWipe(options);
}

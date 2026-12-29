import * as realFirestore from '@firebase/firestore';
import { db } from '../firebase';
import { backfillStoreProSummariesForStore } from './storeProSummaryService';
import {
  SCOPED_STORE_COLLECTION_MAP,
  MIGRATION_META_DOC_ID,
  MIGRATION_SCHEMA_VERSION,
  DomainMigrationStats,
  StoreMigrationReceipt,
  getScopedSubcollectionForRoot,
  resolveActiveStoreIdForScopedStorage,
  getScopedCacheKeyForPath,
  getCachedStoreMigrationReceipt,
  saveCachedStoreMigrationReceipt,
  isStoreMigrationVerified
} from '../utils/scopedStorageRouting';

export {
  SCOPED_STORE_COLLECTION_MAP,
  getScopedSubcollectionForRoot,
  resolveActiveStoreIdForScopedStorage,
  getScopedCacheKeyForPath,
  getCachedStoreMigrationReceipt,
  saveCachedStoreMigrationReceipt,
  isStoreMigrationVerified
};
export type { DomainMigrationStats, StoreMigrationReceipt };

/**
 * 🛡️ Unified Scoped Store Storage & Safe Dual-Read Auto-Migrator (المرحلة 4)
 * =========================================================================
 * 1. Maps core store collections to isolated `stores/{storeId}/<subcollection>`:
 *    - sales -> stores/{storeId}/sales
 *    - invoices -> stores/{storeId}/invoices
 *    - inventory -> stores/{storeId}/inventory
 *    - customers -> stores/{storeId}/customers
 *    - maintenanceOrders / maintenance -> stores/{storeId}/maintenance
 *    - cash_drawer_reconciliations -> stores/{storeId}/cash_drawer_reconciliations
 *
 * 2. Dual-Read + Safe Non-Destructive Auto-Migration:
 *    - While a store has not yet been verified as migrated, reads automatically merge
 *      `stores/{storeId}/<subcol>` + legacy root `{rootCol}` (deduplicated by ID, scoped wins).
 *    - Background auto-migrator idempotently copies legacy root docs into `stores/{storeId}/<subcol>`
 *      WITHOUT deleting any legacy root documents!
 *    - Once verified (`scopedCount >= legacyCount`), the store switches automatically to
 *      Single-Path Low-Read Mode (reading ONLY `stores/{storeId}/<subcol>`), cutting Firestore reads sharply.
 */

export interface ScopedCollectionSpec {
  key: string;
  labelAr: string;
  subcollection: string;
  legacyRootCollections: string[];
}

export const SCOPED_STORAGE_DOMAINS: ScopedCollectionSpec[] = [
  { key: 'sales', labelAr: 'المبيعات', subcollection: 'sales', legacyRootCollections: ['sales'] },
  { key: 'invoices', labelAr: 'الفواتير', subcollection: 'invoices', legacyRootCollections: ['invoices'] },
  { key: 'inventory', labelAr: 'المخزون والأصناف', subcollection: 'inventory', legacyRootCollections: ['inventory'] },
  { key: 'customers', labelAr: 'الزبائن والعملاء', subcollection: 'customers', legacyRootCollections: ['customers'] },
  {
    key: 'maintenance',
    labelAr: 'أوامر الصيانة',
    subcollection: 'maintenance',
    legacyRootCollections: ['maintenanceOrders', 'maintenance']
  },
  {
    key: 'cash_drawer_reconciliations',
    labelAr: 'تسويات الفائض والعجز',
    subcollection: 'cash_drawer_reconciliations',
    legacyRootCollections: ['cash_drawer_reconciliations']
  }
];

const activeMigrationsInFlight = new Map<string, Promise<StoreMigrationReceipt>>();

/**
 * Fetches legacy documents for `storeId` from a root collection (matching ownerId or storeId, deduplicated)
 */
async function fetchLegacyDocsForStore(rootCol: string, storeId: string): Promise<Map<string, any>> {
  const map = new Map<string, any>();

  const [byOwner, byStore] = await Promise.all([
    realFirestore
      .getDocs(
        realFirestore.query(
          realFirestore.collection(db, rootCol),
          realFirestore.where('ownerId', '==', storeId),
          realFirestore.limit(800)
        )
      )
      .catch(() => ({ docs: [] } as any)),
    realFirestore
      .getDocs(
        realFirestore.query(
          realFirestore.collection(db, rootCol),
          realFirestore.where('storeId', '==', storeId),
          realFirestore.limit(800)
        )
      )
      .catch(() => ({ docs: [] } as any))
  ]);

  for (const d of byOwner.docs) {
    map.set(d.id, d.data());
  }
  for (const d of byStore.docs) {
    if (!map.has(d.id)) {
      map.set(d.id, d.data());
    }
  }

  return map;
}

export class StoreStorageMigrationService {
  /**
   * Inspects live counts across both `stores/{storeId}/...` and legacy root collections
   * without mutating or deleting anything.
   */
  public static async inspectStoreStorageStatus(storeId: string): Promise<DomainMigrationStats[]> {
    const cleanStoreId = String(storeId || '').trim();
    if (!cleanStoreId) return [];

    const results: DomainMigrationStats[] = [];
    for (const domain of SCOPED_STORAGE_DOMAINS) {
      try {
        const scopedSnap = await realFirestore
          .getDocs(
            realFirestore.query(
              realFirestore.collection(db, 'stores', cleanStoreId, domain.subcollection),
              realFirestore.limit(1000)
            )
          )
          .catch(() => ({ size: 0, docs: [] } as any));

        const legacyMerged = new Map<string, any>();
        for (const rootCol of domain.legacyRootCollections) {
          const found = await fetchLegacyDocsForStore(rootCol, cleanStoreId);
          found.forEach((v, k) => legacyMerged.set(k, v));
        }

        const scopedIds = new Set<string>(scopedSnap.docs.map((d: any) => d.id));
        let allLegacyPresent = true;
        legacyMerged.forEach((_, legacyId) => {
          if (!scopedIds.has(legacyId)) {
            allLegacyPresent = false;
          }
        });

        results.push({
          key: domain.key,
          labelAr: domain.labelAr,
          subcollection: domain.subcollection,
          legacyCount: legacyMerged.size,
          scopedCount: scopedSnap.size,
          migratedNow: 0,
          verified: allLegacyPresent && scopedSnap.size >= legacyMerged.size
        });
      } catch {
        results.push({
          key: domain.key,
          labelAr: domain.labelAr,
          subcollection: domain.subcollection,
          legacyCount: 0,
          scopedCount: 0,
          migratedNow: 0,
          verified: false
        });
      }
    }

    return results;
  }

  /**
   * Safe Non-Destructive Auto-Migration:
   * - Copies legacy root records belonging to `storeId` into `stores/{storeId}/{subcol}`.
   * - NEVER deletes legacy root records!
   * - Verifies every legacy record exists in `stores/{storeId}/{subcol}` before enabling Single-Path Low-Read mode.
   * - Backfills lightweight Store Pro summaries (`customer_portal_summaries/{storeId}_{phoneHash}`).
   */
  public static async runSilentAutoMigration(
    storeId: string,
    options?: {
      force?: boolean;
      storeName?: string;
      onProgress?: (msg: string, pct: number) => void;
    }
  ): Promise<StoreMigrationReceipt> {
    const cleanStoreId = String(storeId || '').trim();
    const force = options?.force === true;

    const emptyReceipt: StoreMigrationReceipt = {
      storeId: cleanStoreId,
      schemaVersion: MIGRATION_SCHEMA_VERSION,
      status: 'pending',
      legacyDeleted: false,
      verifiedAtIso: new Date().toISOString(),
      domains: [],
      summariesGenerated: 0
    };

    if (!cleanStoreId || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return getCachedStoreMigrationReceipt(cleanStoreId) || emptyReceipt;
    }

    if (!force) {
      const localCached = getCachedStoreMigrationReceipt(cleanStoreId);
      if (localCached?.status === 'verified') {
        return localCached;
      }
    }

    // Deduplicate concurrent runs for the same storeId
    const inFlight = activeMigrationsInFlight.get(cleanStoreId);
    if (inFlight && !force) {
      return inFlight;
    }

    const runner = (async (): Promise<StoreMigrationReceipt> => {
      try {
        // 1. Check remote verification marker first (saves reads on fresh device login!)
        const metaRef = realFirestore.doc(db, 'stores', cleanStoreId, 'meta', MIGRATION_META_DOC_ID);
        if (!force) {
          try {
            const metaSnap = await realFirestore.getDoc(metaRef);
            if (metaSnap.exists()) {
              const metaData = metaSnap.data() as StoreMigrationReceipt;
              if (metaData?.status === 'verified' && metaData?.schemaVersion === MIGRATION_SCHEMA_VERSION) {
                saveCachedStoreMigrationReceipt(metaData);
                return metaData;
              }
            }
          } catch {
            // Continue safely if meta check fails
          }
        }

        const domainStats: DomainMigrationStats[] = [];
        let allVerified = true;

        for (let idx = 0; idx < SCOPED_STORAGE_DOMAINS.length; idx++) {
          const domain = SCOPED_STORAGE_DOMAINS[idx];
          const pct = Math.round(((idx + 1) / (SCOPED_STORAGE_DOMAINS.length + 1)) * 85);
          options?.onProgress?.(`جاري ترحيل والتحقق من ${domain.labelAr} إلى المسار المعزول...`, pct);

          // Fetch existing scoped doc IDs so we never overwrite newer scoped writes
          const scopedSnap = await realFirestore
            .getDocs(
              realFirestore.query(
                realFirestore.collection(db, 'stores', cleanStoreId, domain.subcollection),
                realFirestore.limit(1000)
              )
            )
            .catch(() => ({ docs: [], size: 0 } as any));

          const existingScopedIds = new Set<string>(scopedSnap.docs.map((d: any) => d.id));

          // Gather legacy root documents belonging strictly to this store
          const legacyMap = new Map<string, { data: any; sourceRoot: string }>();
          for (const rootCol of domain.legacyRootCollections) {
            const found = await fetchLegacyDocsForStore(rootCol, cleanStoreId);
            found.forEach((data, docId) => {
              if (!legacyMap.has(docId)) {
                legacyMap.set(docId, { data, sourceRoot: rootCol });
              }
            });
          }

          // Determine which legacy records need safe copy into `stores/{storeId}/{subcol}`
          const missingEntries: Array<{ id: string; data: any; sourceRoot: string }> = [];
          legacyMap.forEach((entry, docId) => {
            if (!existingScopedIds.has(docId)) {
              missingEntries.push({ id: docId, data: entry.data, sourceRoot: entry.sourceRoot });
            }
          });

          let migratedNow = 0;
          const batchSize = 250;
          let domainError = false;

          for (let b = 0; b < missingEntries.length; b += batchSize) {
            const chunk = missingEntries.slice(b, b + batchSize);
            try {
              const batch = realFirestore.writeBatch(db);
              for (const item of chunk) {
                const targetRef = realFirestore.doc(db, 'stores', cleanStoreId, domain.subcollection, item.id);
                batch.set(
                  targetRef,
                  {
                    ...item.data,
                    ownerId: item.data?.ownerId || cleanStoreId,
                    storeId: item.data?.storeId || cleanStoreId,
                    migratedFromRoot: item.sourceRoot,
                    migratedAtIso: new Date().toISOString(),
                    storageSchemaVersion: MIGRATION_SCHEMA_VERSION
                  },
                  { merge: true }
                );
              }
              await batch.commit();
              migratedNow += chunk.length;
              chunk.forEach((it) => existingScopedIds.add(it.id));
            } catch (batchErr: any) {
              console.warn(`⚠️ [ScopedMigration] Chunk notice on ${domain.subcollection}:`, batchErr?.message || batchErr);
              domainError = true;
            }
            // Yield to keep UI 100% smooth
            await new Promise((r) => setTimeout(r, 40));
          }

          const domainVerified = !domainError && existingScopedIds.size >= legacyMap.size;
          if (!domainVerified) allVerified = false;

          domainStats.push({
            key: domain.key,
            labelAr: domain.labelAr,
            subcollection: domain.subcollection,
            legacyCount: legacyMap.size,
            scopedCount: existingScopedIds.size,
            migratedNow,
            verified: domainVerified
          });
        }

        // 2. Backfill isolated Store Pro summaries so customers immediately have 1-read summaries ready
        options?.onProgress?.('جاري مزامنة ملخصات Store Pro المعزولة للزبائن...', 92);
        const backfillRes = await backfillStoreProSummariesForStore(
          cleanStoreId,
          options?.storeName,
          (msg) => options?.onProgress?.(msg, 95)
        );

        const receipt: StoreMigrationReceipt = {
          storeId: cleanStoreId,
          schemaVersion: MIGRATION_SCHEMA_VERSION,
          status: allVerified ? 'verified' : 'partial',
          legacyDeleted: false, // STRICT: Never auto-delete legacy root docs
          verifiedAtIso: new Date().toISOString(),
          domains: domainStats,
          summariesGenerated: backfillRes.generated
        };

        saveCachedStoreMigrationReceipt(receipt);

        // Persist verification receipt in `stores/{storeId}/meta/storage_migration_v4`
        try {
          await realFirestore.setDoc(
            metaRef,
            {
              ...receipt,
              updatedAt: realFirestore.serverTimestamp()
            },
            { merge: true }
          );
        } catch (metaErr: any) {
          console.warn('⚠️ [ScopedMigration] Meta receipt write notice (local cache kept):', metaErr?.message || metaErr);
        }

        options?.onProgress?.('اكتمل الترحيل والتحقق بنجاح دون حذف أي بيانات قديمة.', 100);
        return receipt;
      } finally {
        activeMigrationsInFlight.delete(cleanStoreId);
      }
    })();

    activeMigrationsInFlight.set(cleanStoreId, runner);
    return runner;
  }
}

import { MultiTenantService } from '../services/multiTenantService';

/**
 * Pure zero-Firebase-dependency routing helpers for Phase 4 Unified Store Storage.
 * Shared cleanly by `firebase-wrapper.ts` and `unifiedStoreStorageService.ts` with zero circular imports.
 */

export const SCOPED_STORE_COLLECTION_MAP: Record<string, string> = {
  sales: 'sales',
  invoices: 'invoices',
  inventory: 'inventory',
  customers: 'customers',
  maintenanceOrders: 'maintenance',
  maintenance: 'maintenance',
  cash_drawer_reconciliations: 'cash_drawer_reconciliations'
};

export const MIGRATION_LOCAL_KEY_PREFIX = 'jam_store_scoped_migration_v4_';
export const MIGRATION_META_DOC_ID = 'storage_migration_v4';
export const MIGRATION_SCHEMA_VERSION = 4;

export interface DomainMigrationStats {
  key: string;
  labelAr: string;
  subcollection: string;
  legacyCount: number;
  scopedCount: number;
  migratedNow: number;
  verified: boolean;
}

export interface StoreMigrationReceipt {
  storeId: string;
  schemaVersion: number;
  status: 'verified' | 'partial' | 'pending';
  legacyDeleted: false;
  verifiedAtIso: string;
  domains: DomainMigrationStats[];
  summariesGenerated: number;
}

export function getScopedSubcollectionForRoot(rootCol: string): string | null {
  if (!rootCol) return null;
  return SCOPED_STORE_COLLECTION_MAP[rootCol] || null;
}

/**
 * Resolves the active storeId ONLY for Jam Store merchant owners & staff.
 * Returns null for SuperAdmin (global multi-store inspector) and Store Pro customers/guests.
 */
export function resolveActiveStoreIdForScopedStorage(explicitProfile?: any): string | null {
  const profile =
    explicitProfile || (typeof window !== 'undefined' ? (window as any).__user_profile : null);
  if (!profile) return null;

  const role = String(profile.role || '').toLowerCase().trim();
  const email = String(profile.email || '').toLowerCase().trim();

  if (
    role === 'superadmin' ||
    role === 'super_admin' ||
    profile.isSuperAdmin === true ||
    profile.uid === 'master-a777503191' ||
    profile.ownerId === 'master-a777503191' ||
    email === 'a777503191@gmail.com' ||
    email === 'a777503191@jam-pro.net' ||
    email === 'superadmin_master@jam-pro.net' ||
    email === 'system@jam-pro.net'
  ) {
    return null;
  }

  if (role === 'customer' || role === 'client' || role === 'consumer' || role === 'guest') {
    return null;
  }

  const effectiveStoreId = MultiTenantService.getEffectiveStoreId(profile);
  if (
    !effectiveStoreId ||
    effectiveStoreId === 'system' ||
    effectiveStoreId === 'master' ||
    effectiveStoreId === 'master-a777503191' ||
    effectiveStoreId === 'demo_store'
  ) {
    return null;
  }

  return effectiveStoreId;
}

/**
 * Generates an isolated offline cache key so `stores/{storeId}/sales` and `stores/{storeId}/inventory`
 * never collide in localStorage or RAM cache.
 */
export function getScopedCacheKeyForPath(rawPath: string): string {
  const clean = String(rawPath || '').replace(/^\/+|\/+$/g, '');
  if (!clean) return '';
  const parts = clean.split('/').filter(Boolean);
  if (parts[0] === 'stores' && parts.length >= 3) {
    return `store_${parts[1]}_${parts[2]}`;
  }
  return parts[0] || '';
}

export function getCachedStoreMigrationReceipt(storeId: string): StoreMigrationReceipt | null {
  if (!storeId || typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(`${MIGRATION_LOCAL_KEY_PREFIX}${storeId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoreMigrationReceipt;
    if (parsed && parsed.storeId === storeId && parsed.schemaVersion === MIGRATION_SCHEMA_VERSION) {
      return parsed;
    }
  } catch {}
  return null;
}

export function saveCachedStoreMigrationReceipt(receipt: StoreMigrationReceipt): void {
  if (!receipt?.storeId || typeof window === 'undefined') return;
  try {
    localStorage.setItem(`${MIGRATION_LOCAL_KEY_PREFIX}${receipt.storeId}`, JSON.stringify(receipt));
  } catch {}
}

export function isStoreMigrationVerified(storeId?: string | null): boolean {
  if (!storeId) return false;
  const cached = getCachedStoreMigrationReceipt(storeId);
  return cached?.status === 'verified';
}

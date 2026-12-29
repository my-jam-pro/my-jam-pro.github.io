import { Firestore } from 'firebase/firestore';
import { db as defaultDb, activeConfig } from '../firebase';

/**
 * Single-Project Strict Multi-Tenant Logical Isolation Router (Phase 1 Architecture)
 * ----------------------------------------------------------------------------------
 * Routes all store operations cleanly onto the unified production Firestore instance
 * (`ai-studio-46e704b0-7071-4e96-b782-8132930c4d92`) while isolating each tenant under
 * `stores/{storeId}/...` and Firestore Security Rules.
 *
 * Eliminates all non-existent named database connections (`db-store-xxx`) and legacy
 * fake project IDs (`joad7723...`).
 */

export interface StoreDbInfo {
  storeId: string;
  dbName: string;
  dbInstance: Firestore;
  createdAt: number;
}

export interface StoreDbProvisionPayload {
  storeId: string;
  dbName: string;
  isMultiDbProvisioned: boolean;
  isolationLevel: 'strict_single_project_tenant' | 'strict_multi_db' | 'shared';
  cloudTier: string;
  projectId: string;
  microAppId: string;
  isolationKeys: {
    storeId: string;
    tenantKey: string;
    isolationSignature: string;
    geoBoundary: string;
    accountingBoundary: string;
  };
  provisionedAt: string;
  status: 'active_isolated';
}

const UNIFIED_DB_ID: string =
  (activeConfig as any).firestoreDatabaseId || 'ai-studio-46e704b0-7071-4e96-b782-8132930c4d92';

class MultiDatabaseRouterEngine {
  private activeStoreId: string | null = null;
  private storeProvisioningRegistryCache = new Map<string, StoreDbProvisionPayload>();

  /**
   * Registers logical tenant isolation metadata for a store inside the unified Firestore database.
   */
  public autoProvisionStoreDatabase(storeId: string, storeData: any = {}): StoreDbProvisionPayload {
    const cleanStoreId = this.sanitizeStoreId(storeId);
    const businessTier = String(storeData.businessType || storeData.businessTier || 'retailer').toLowerCase();

    const microAppMap: Record<string, string> = {
      importer: 'JAM_TIER_1_IMPORTER',
      wholesale_master: 'JAM_TIER_2_MEGA_WHOLESALE',
      mega_wholesale: 'JAM_TIER_2_MEGA_WHOLESALE',
      wholesale: 'JAM_TIER_3_WHOLESALE',
      wholesaler: 'JAM_TIER_3_WHOLESALE',
      retailer: 'JAM_TIER_4_RETAIL',
      retail: 'JAM_TIER_4_RETAIL',
      customer: 'JAM_TIER_5_CITIZEN'
    };

    const payload: StoreDbProvisionPayload = {
      storeId: cleanStoreId,
      dbName: UNIFIED_DB_ID,
      isMultiDbProvisioned: true,
      isolationLevel: 'strict_single_project_tenant',
      cloudTier: businessTier,
      projectId: activeConfig.projectId,
      microAppId: microAppMap[businessTier] || 'JAM_TIER_4_RETAIL',
      isolationKeys: {
        storeId: cleanStoreId,
        tenantKey: `JAM_TENANT_${cleanStoreId}`,
        isolationSignature: `ISO_SIG_${Date.now()}_${cleanStoreId.substring(0, 8)}`,
        geoBoundary: storeData.address || storeData.location || 'YEMEN_GENERAL',
        accountingBoundary: `stores/${cleanStoreId}`
      },
      provisionedAt: new Date().toISOString(),
      status: 'active_isolated'
    };

    this.storeProvisioningRegistryCache.set(cleanStoreId, payload);
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(`jam_store_db_registry_${cleanStoreId}`, JSON.stringify(payload));
      } catch {}
    }

    return payload;
  }

  /**
   * Fast 0ms getter for store tenant isolation info.
   */
  public getStoreDatabaseInfo(storeId: string): StoreDbProvisionPayload | null {
    const cleanStoreId = this.sanitizeStoreId(storeId);
    if (this.storeProvisioningRegistryCache.has(cleanStoreId)) {
      return this.storeProvisioningRegistryCache.get(cleanStoreId)!;
    }
    if (typeof localStorage !== 'undefined') {
      try {
        const cached = localStorage.getItem(`jam_store_db_registry_${cleanStoreId}`);
        if (cached) {
          const parsed = JSON.parse(cached);
          this.storeProvisioningRegistryCache.set(cleanStoreId, parsed);
          return parsed;
        }
      } catch {}
    }
    return null;
  }

  /**
   * Set active logical tenant storeId globally (used during login or SuperAdmin switching).
   */
  public setActiveStoreDatabase(storeId: string | null): void {
    if (!storeId || storeId === 'default' || storeId === 'main') {
      this.activeStoreId = null;
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('jam_active_store_db_id');
      }
      return;
    }

    const cleanStoreId = this.sanitizeStoreId(storeId);
    this.activeStoreId = cleanStoreId;
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem('jam_active_store_db_id', cleanStoreId);
    }
  }

  /**
   * SuperAdmin instant logical switch between store tenants without app reload.
   */
  public switchActiveStoreDatabase(targetStoreId: string): { success: boolean; activeDbName: string } {
    this.setActiveStoreDatabase(targetStoreId);
    return {
      success: true,
      activeDbName: UNIFIED_DB_ID
    };
  }

  /**
   * Sanitize storeId to safe tenant identifier format.
   */
  public sanitizeStoreId(storeId: string): string {
    return String(storeId || '').toLowerCase().replace(/[^a-z0-9_-]/g, '_').substring(0, 60);
  }

  /**
   * Always returns the unified production Firestore database ID.
   */
  public getStoreDbName(_storeId?: string | null): string {
    return UNIFIED_DB_ID;
  }

  /**
   * Get currently active logical tenant storeId.
   */
  public getActiveStoreId(): string | null {
    if (this.activeStoreId) return this.activeStoreId;
    if (typeof sessionStorage !== 'undefined') {
      const saved = sessionStorage.getItem('jam_active_store_db_id');
      if (saved) {
        this.activeStoreId = saved;
        return saved;
      }
    }
    return null;
  }

  /**
   * Always returns the unified production Firestore instance (zero non-existent named DB calls).
   */
  public getStoreDb(_storeId?: string | null): Firestore {
    return defaultDb;
  }

  /**
   * Get primary unified Firestore database.
   */
  public getPrimaryDb(): Firestore {
    return defaultDb;
  }

  /**
   * Returns true if an active store tenant context is selected.
   */
  public isStoreIsolated(): boolean {
    return this.getActiveStoreId() !== null;
  }
}

export const MultiDatabaseRouter = new MultiDatabaseRouterEngine();

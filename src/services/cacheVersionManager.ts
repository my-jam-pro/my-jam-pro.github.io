/**
 * 🛡️ JAM System Pro — Cache Versioning, Stale State Sanitizer & Multi-Tenant Account Switch Guard
 * Ensures zero stale local state after architectural upgrades and zero cross-account data bleed
 * when switching users/stores on the same device.
 */

export const JAM_CACHE_SCHEMA_VERSION = 'jam_erp_cache_v3.2.0_clean';
const CACHE_VERSION_STORAGE_KEY = 'jam_active_cache_schema_version';
const LAST_ACTIVE_UID_KEY = 'jam_last_active_session_uid';
const LAST_ACTIVE_OWNER_KEY = 'jam_last_active_session_owner_id';

/**
 * Legacy, deprecated, or unscoped stale keys that must be purged on version upgrade
 */
const STALE_AND_LEGACY_KEYS: string[] = [
  // Deprecated template & legacy keys
  'farmsync_dynamic_employees',
  'farmsync_remembered_user',
  'farmsync_operations_requests',
  // Heavy stale list caches replaced by live Firestore scoped queries
  'superadmin_users',
  'superadmin_shops',
  'jam_cached_users',
  // Security risk plaintext password cache
  'jam_remembered_password',
  // Unscoped financial & inventory caches from pre-fix versions
  'jam_cumulative_balances_cache',
  'jam_accounting_adjustments',
  'jam_quick_grid_rows',
  'jam_quick_setup_locked',
  'jam_quick_setup_invoice_number'
];

/**
 * Session & store-specific unscoped keys that MUST be cleared whenever a user logs out
 * or a different user/store logs in on the same device
 */
const ACCOUNT_SWITCH_SENSITIVE_KEYS: string[] = [
  'jam_fast_auth_profile',
  'jam_cached_user_profile',
  'jam_fast_user_session',
  'jam_session_verified',
  'jam_user_profile',
  'user_role',
  'jam_user_tier',
  'jam_live_user_permissions',
  'jam_shop_subscription_expiry',
  'jam_admin_store_id',
  'jam_shop_owner_id',
  'jam_selected_store_id',
  'customerPhone',
  'customerName',
  'jam_cumulative_balances_cache',
  'jam_accounting_adjustments',
  'jam_quick_grid_rows',
  'jam_quick_setup_warehouse',
  'jam_quick_setup_supplier',
  'jam_quick_setup_invoice_number',
  'jam_quick_setup_locked',
  'default_shop_name',
  'default_shop_phone',
  'default_shop_address',
  'default_shop_slogan',
  'maint_business_type',
  'jam_remembered_password'
];

export class CacheVersionManager {
  /**
   * 1. Runs synchronously on application boot (in main.tsx) BEFORE React mounts.
   * Purges stale/corrupted state from older versions while preserving valid device HWID and theme settings.
   */
  public static runStartupCacheMigration(): {
    migrated: boolean;
    previousVersion: string | null;
    currentVersion: string;
    purgedKeysCount: number;
  } {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') {
      return { migrated: false, previousVersion: null, currentVersion: JAM_CACHE_SCHEMA_VERSION, purgedKeysCount: 0 };
    }

    const previousVersion = localStorage.getItem(CACHE_VERSION_STORAGE_KEY);
    let purgedKeysCount = 0;

    // Always strip plaintext remembered password if present
    if (localStorage.getItem('jam_remembered_password') !== null) {
      localStorage.removeItem('jam_remembered_password');
      purgedKeysCount++;
    }

    if (previousVersion === JAM_CACHE_SCHEMA_VERSION) {
      return {
        migrated: false,
        previousVersion,
        currentVersion: JAM_CACHE_SCHEMA_VERSION,
        purgedKeysCount
      };
    }

    try {
      // 1. Remove known stale and legacy unscoped keys
      for (const key of STALE_AND_LEGACY_KEYS) {
        if (localStorage.getItem(key) !== null) {
          localStorage.removeItem(key);
          purgedKeysCount++;
        }
      }

      // 2. Scan dynamic localStorage keys for stale migration vaults or legacy unscoped caches
      const allKeys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k) allKeys.push(k);
      }

      for (const key of allKeys) {
        // Clean old auto-migration vaults that previously resurrected logged-out user profiles
        if (key.startsWith('jam_auto_migration_vault_')) {
          localStorage.removeItem(key);
          purgedKeysCount++;
          continue;
        }
        // Clean pre-fix offline stats so they rebuild cleanly from Firestore
        if (key.startsWith('jam_offline_stats_') || key.startsWith('jam_offline_accounts_')) {
          localStorage.removeItem(key);
          purgedKeysCount++;
          continue;
        }
      }

      // 3. Sanitize Offline Journal Vouchers Queue (keep only valid, well-formed entries with ownerId)
      const rawQueue = localStorage.getItem('jam_offline_journal_vouchers_queue');
      if (rawQueue) {
        try {
          const parsed = JSON.parse(rawQueue);
          if (Array.isArray(parsed)) {
            const validVouchers = parsed.filter(
              (v: any) =>
                v &&
                typeof v.ownerId === 'string' &&
                v.ownerId.trim().length > 0 &&
                Array.isArray(v.entries) &&
                v.entries.length >= 2
            );
            if (validVouchers.length !== parsed.length) {
              localStorage.setItem('jam_offline_journal_vouchers_queue', JSON.stringify(validVouchers));
              purgedKeysCount++;
            }
          } else {
            localStorage.removeItem('jam_offline_journal_vouchers_queue');
            purgedKeysCount++;
          }
        } catch {
          localStorage.removeItem('jam_offline_journal_vouchers_queue');
          purgedKeysCount++;
        }
      }

      // 4. Clear stale sessionStorage cached profiles so fresh Firestore profile is fetched
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('jam_fast_auth_profile');
        sessionStorage.removeItem('jam_cached_user_profile');
        sessionStorage.removeItem('jam_fast_user_session');
      }

      // 5. Stamp the new cache schema version
      localStorage.setItem(CACHE_VERSION_STORAGE_KEY, JAM_CACHE_SCHEMA_VERSION);
      localStorage.setItem('jam_last_cache_sanitized_at', new Date().toISOString());
    } catch (err) {
      console.warn('[CacheVersionManager] Non-fatal warning during startup cache migration:', err);
    }

    return {
      migrated: true,
      previousVersion,
      currentVersion: JAM_CACHE_SCHEMA_VERSION,
      purgedKeysCount
    };
  }

  /**
   * 2. Enforces strict multi-tenant isolation when switching accounts on the same device.
   * If a new user or different store logs in, wipes unscoped caches left by the previous user.
   */
  public static enforceAccountSwitchIsolation(activeUid?: string | null, activeOwnerId?: string | null): void {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return;

    try {
      const cleanUid = (activeUid || '').trim();
      const cleanOwnerId = (activeOwnerId || cleanUid || '').trim();
      if (!cleanUid) return;

      const prevUid = localStorage.getItem(LAST_ACTIVE_UID_KEY);
      const prevOwnerId = localStorage.getItem(LAST_ACTIVE_OWNER_KEY);

      const isDifferentUser = Boolean(prevUid && prevUid !== cleanUid);
      const isDifferentOwner = Boolean(prevOwnerId && cleanOwnerId && prevOwnerId !== cleanOwnerId);

      if (isDifferentUser || isDifferentOwner) {
        // Purge unscoped caches belonging to the previous user/store
        for (const key of [
          'jam_cumulative_balances_cache',
          'jam_accounting_adjustments',
          'jam_quick_grid_rows',
          'jam_quick_setup_warehouse',
          'jam_quick_setup_supplier',
          'jam_quick_setup_invoice_number',
          'jam_quick_setup_locked',
          'default_shop_name',
          'default_shop_phone',
          'default_shop_address',
          'default_shop_slogan',
          'maint_business_type',
          'jam_admin_store_id',
          'jam_shop_owner_id',
          'jam_selected_store_id',
          'customerPhone',
          'customerName',
          'jam_live_user_permissions'
        ]) {
          localStorage.removeItem(key);
        }
      }

      localStorage.setItem(LAST_ACTIVE_UID_KEY, cleanUid);
      if (cleanOwnerId) {
        localStorage.setItem(LAST_ACTIVE_OWNER_KEY, cleanOwnerId);
      }
    } catch (err) {
      console.warn('[CacheVersionManager] Account switch isolation warning:', err);
    }
  }

  /**
   * 3. Complete session & unscoped cache purge on explicit Logout
   */
  public static purgeSessionOnLogout(): void {
    if (typeof window === 'undefined') return;
    try {
      if (typeof localStorage !== 'undefined') {
        for (const key of ACCOUNT_SWITCH_SENSITIVE_KEYS) {
          localStorage.removeItem(key);
        }
        // Also remove any auto-migration vault snapshots that could resurrect a logged-out profile
        const keysToRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith('jam_auto_migration_vault_')) {
            keysToRemove.push(k);
          }
        }
        keysToRemove.forEach((k) => localStorage.removeItem(k));
      }

      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('jam_fast_auth_profile');
        sessionStorage.removeItem('jam_cached_user_profile');
        sessionStorage.removeItem('jam_fast_user_session');
        sessionStorage.removeItem('jam_session_verified');
      }
    } catch (err) {
      console.warn('[CacheVersionManager] Logout purge warning:', err);
    }
  }
}

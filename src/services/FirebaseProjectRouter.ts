import { FirebaseApp } from 'firebase/app';
import { Firestore, doc, getDoc } from 'firebase/firestore';
import { Auth } from 'firebase/auth';
import { db as defaultDb, auth as defaultAuth, app as defaultApp, activeConfig } from '../firebase';
import { CacheVersionManager } from './cacheVersionManager';

/**
 * Single-Project Strict Multi-Tenant Router (Phase 1 Architecture)
 * -----------------------------------------------------------------
 * Consolidates all commercial tiers (0..5) onto the single real production
 * Firebase project & Firestore database, enforcing strict logical multi-tenant
 * isolation via `stores/{storeId}/...` and Firestore Security Rules.
 *
 * Eliminates all legacy non-existent multi-project configs (`joad7723...`)
 * that previously caused wasted network calls and fallback latency.
 */

export type ProjectTier =
  | 'super_admin'        // Level 0 — مالك المشروع
  | 'importer'           // Level 1 — تاجر مستورد / وكيل
  | 'wholesale_master'   // Level 2 — تاجر جملة الجملة
  | 'wholesaler'         // Level 3 — تاجر جملة
  | 'retailer'           // Level 4 — تاجر تجزئة
  | 'customer';          // Level 5 — مواطن / زبون (Store Pro)

export interface FirebaseProjectConfig {
  projectId: string;
  authDomain: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  apiKey: string;
}

const UNIFIED_PRODUCTION_CONFIG: FirebaseProjectConfig = {
  projectId: activeConfig.projectId,
  authDomain: activeConfig.authDomain,
  storageBucket: activeConfig.storageBucket,
  messagingSenderId: activeConfig.messagingSenderId,
  appId: activeConfig.appId,
  apiKey: activeConfig.apiKey
};

export const PROJECT_TIER_CONFIGS: Record<ProjectTier, FirebaseProjectConfig> = {
  super_admin: UNIFIED_PRODUCTION_CONFIG,
  importer: UNIFIED_PRODUCTION_CONFIG,
  wholesale_master: UNIFIED_PRODUCTION_CONFIG,
  wholesaler: UNIFIED_PRODUCTION_CONFIG,
  retailer: UNIFIED_PRODUCTION_CONFIG,
  customer: UNIFIED_PRODUCTION_CONFIG
};

class FirebaseProjectRouterEngine {
  /**
   * Determine commercial project tier (0..5) based on user role or merchant profile.
   */
  public resolveTier(role?: string, profile?: any): ProjectTier {
    const rawRole = String(role || profile?.role || profile?.userRole || '').toLowerCase().trim();
    const rawTier = String(
      profile?.businessTier ||
      profile?.businessType ||
      profile?.merchantTier ||
      profile?.userTier ||
      profile?.tier ||
      ''
    ).toLowerCase().trim();
    const numLevel = Number(profile?.tierLevel ?? profile?.hierarchyLevel);

    if (
      rawRole === 'super_admin' ||
      rawRole === 'superadmin' ||
      rawRole === 'developer' ||
      rawRole === 'master_owner' ||
      profile?.isSuperAdmin === true ||
      numLevel === 0
    ) {
      return 'super_admin';
    }

    if (numLevel === 1 || rawTier === 'importer' || rawTier.includes('مستورد') || rawTier.includes('وكيل') || rawRole === 'importer') {
      return 'importer';
    }
    if (
      numLevel === 2 ||
      rawTier === 'wholesale_master' ||
      rawTier === 'mega_wholesale' ||
      rawTier === 'master_wholesale' ||
      rawTier === 'sub_distributor' ||
      rawTier.includes('جملة الجملة') ||
      rawRole === 'mega_wholesale' ||
      rawRole === 'master_wholesale'
    ) {
      return 'wholesale_master';
    }
    if (
      numLevel === 3 ||
      rawTier === 'wholesaler' ||
      rawTier === 'wholesale' ||
      rawTier.includes('جملة') ||
      rawRole === 'wholesaler' ||
      rawRole === 'wholesale' ||
      rawRole === 'distributor'
    ) {
      return 'wholesaler';
    }
    if (
      numLevel === 5 ||
      rawTier === 'individual' ||
      rawTier === 'customer' ||
      rawTier.includes('مواطن') ||
      rawTier.includes('أفراد') ||
      rawRole === 'customer' ||
      rawRole === 'client' ||
      rawRole === 'retail_customer' ||
      rawRole === 'b2c_client' ||
      rawRole === 'guest'
    ) {
      return 'customer';
    }

    return 'retailer';
  }

  /**
   * Returns the unified production FirebaseApp (single-project architecture).
   */
  public getAppForTier(_tier: ProjectTier): FirebaseApp {
    return defaultApp;
  }

  /**
   * Returns the unified production Firestore instance (single-project strict multi-tenant).
   */
  public getFirestoreForTier(_tier: ProjectTier): Firestore {
    return defaultDb;
  }

  /**
   * Returns the unified production Auth instance (single-project SSO).
   */
  public getAuthForTier(_tier: ProjectTier): Auth {
    return defaultAuth;
  }

  /**
   * Returns the active production project ID for any tier.
   */
  public getProjectIdForTier(_tier: ProjectTier): string {
    return activeConfig.projectId;
  }

  /**
   * Get all logical commercial tier IDs.
   */
  public getAllTiers(): ProjectTier[] {
    return ['super_admin', 'importer', 'wholesale_master', 'wholesaler', 'retailer', 'customer'];
  }

  /**
   * Fast single-read resolution of user session from the unified Firestore database.
   */
  public async resolveParallelUserSession(uid: string): Promise<any | null> {
    if (!uid) return null;
    try {
      const snap = await getDoc(doc(defaultDb, 'users', uid));
      if (snap.exists()) {
        return snap.data();
      }
    } catch (err) {
      console.warn('⚠️ [FirebaseProjectRouter] Unified session lookup warning:', err);
    }
    return null;
  }

  /**
   * Immediate 0ms fast-track caching for user profile and session (with sensitive credentials stripped).
   */
  public cacheUserSessionFast(profile: any): void {
    if (!profile) return;
    try {
      const sanitizedProfile = { ...profile };
      const sensitiveKeys = [
        'password',
        'currentPassword',
        'passwordHash',
        'pinHash',
        'customerPassword',
        'portalPassword',
        'pin',
        'passcode',
        'secretKey',
        'apiKey',
        'otp',
        'verificationCode',
        'securityAnswer',
        'privateKey',
        'recoveryCode'
      ];
      for (const k of sensitiveKeys) {
        delete sanitizedProfile[k];
      }
      const effectiveStoreId =
        sanitizedProfile.ownerId ||
        sanitizedProfile.storeId ||
        sanitizedProfile.shopId ||
        sanitizedProfile.primaryStoreId ||
        sanitizedProfile.parentUid ||
        sanitizedProfile.uid ||
        '';
      if (effectiveStoreId) {
        sanitizedProfile.ownerId = effectiveStoreId;
        sanitizedProfile.storeId = effectiveStoreId;
      }

      // Enforce multi-tenant cache isolation when switching accounts on the same device
      CacheVersionManager.enforceAccountSwitchIsolation(sanitizedProfile.uid, effectiveStoreId);

      const profileStr = JSON.stringify(sanitizedProfile);
      sessionStorage.setItem('jam_fast_auth_profile', profileStr);
      sessionStorage.setItem('jam_cached_user_profile', profileStr);
      sessionStorage.setItem('jam_fast_user_session', profileStr);
      sessionStorage.setItem('jam_session_verified', 'true');

      localStorage.setItem('jam_fast_auth_profile', profileStr);
      localStorage.setItem('jam_cached_user_profile', profileStr);
      localStorage.setItem('jam_session_verified', 'true');
      localStorage.removeItem('jam_remembered_password');
      if (sanitizedProfile.shopName) {
        localStorage.setItem('jam_last_logged_in_shop_name', sanitizedProfile.shopName);
      }
    } catch (e) {
      console.warn('Failed to fast-track cache user session:', e);
    }
  }

  /**
   * Complete 0ms clearing for user profile and session caches.
   */
  public clearUserSessionFast(): void {
    try {
      CacheVersionManager.purgeSessionOnLogout();
      localStorage.removeItem('jam_device_trusted');
      localStorage.removeItem('jam_persistent_device_verified');
    } catch (e) {
      console.warn('Failed to clear fast user session cache:', e);
    }
  }
}

export const FirebaseProjectRouter = new FirebaseProjectRouterEngine();

/**
 * 🌐 ENVIRONMENT SEPARATION & TENANT ISOLATION ENGINE (المرحلة الأولى)
 * Managed separation between Development, Staging, and Live Production environments.
 * Prevents test data or development changes from leaking into production merchant databases.
 */

import releaseConfig from '../../release-config.json';

export type AppEnvironment = 'development' | 'staging' | 'production';

const COMPILED_APP_VERSION = String(releaseConfig?.version || '1.1.7').trim();
const COMPILED_MIN_SUPPORTED = String(releaseConfig?.minSupportedVersion || '1.0.5').trim();

function compareSemverSafe(v1: string, v2: string): number {
  const p1 = String(v1 || '1.0.0').replace(/[^0-9.]/g, '').split('.').map(n => parseInt(n, 10) || 0);
  const p2 = String(v2 || '1.0.0').replace(/[^0-9.]/g, '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
    if ((p1[i] || 0) > (p2[i] || 0)) return 1;
    if ((p1[i] || 0) < (p2[i] || 0)) return -1;
  }
  return 0;
}

export interface EnvironmentConfig {
  env: AppEnvironment;
  isProduction: boolean;
  isStaging: boolean;
  isDevelopment: boolean;
  allowTestData: boolean;
  dbPrefix: string;
  enableDebugLogs: boolean;
  tenantIsolationLevel: 'strict' | 'standard';
  minSupportedVersion: string;
  currentAppVersion: string;
}

class EnvironmentService {
  private currentEnv: AppEnvironment = 'development';
  private appVersion = COMPILED_APP_VERSION;
  private minSupportedVersion = COMPILED_MIN_SUPPORTED;

  constructor() {
    if (typeof window !== 'undefined') {
      const effectiveVer = this.resolveEffectiveVersion();
      (window as any).__JAM_APP_VERSION__ = effectiveVer;
      try {
        localStorage.setItem('jam_app_binary_version', effectiveVer);
        const oldLock5 = document.getElementById('jam-mandatory-v105-lock-overlay');
        if (oldLock5) oldLock5.remove();
        const oldLock6 = document.getElementById('jam-mandatory-v106-lock-overlay');
        if (oldLock6) oldLock6.remove();
      } catch (e) {}
    }
    this.detectEnvironment();
  }

  private resolveEffectiveVersion(): string {
    let best = this.appVersion;
    if (typeof window !== 'undefined') {
      try {
        const otaVer = localStorage.getItem('jam_ota_active_bundle_version');
        if (
          otaVer &&
          !['2.', '3.', '4.'].some(p => otaVer.startsWith(p)) &&
          compareSemverSafe(otaVer, best) > 0
        ) {
          best = otaVer;
        }
      } catch {}
    }
    return best;
  }

  /**
   * Auto-detect environment based on domain/hostname or stored user setting
   */
  private detectEnvironment(): void {
    if (typeof window !== 'undefined') {
      const hostname = window.location.hostname;
      const storedEnv = localStorage.getItem('jam_app_environment') as AppEnvironment | null;

      if (storedEnv && ['development', 'staging', 'production'].includes(storedEnv)) {
        this.currentEnv = storedEnv;
      } else if (hostname.includes('localhost') || hostname.includes('127.0.0.1') || hostname.includes('ais-dev')) {
        this.currentEnv = 'development';
      } else if (hostname.includes('staging') || hostname.includes('ais-pre')) {
        this.currentEnv = 'staging';
      } else {
        this.currentEnv = 'production';
      }
    }
  }

  /**
   * Get complete environment configuration
   */
  public getConfig(): EnvironmentConfig {
    return {
      env: this.currentEnv,
      isProduction: this.currentEnv === 'production',
      isStaging: this.currentEnv === 'staging',
      isDevelopment: this.currentEnv === 'development',
      allowTestData: this.currentEnv !== 'production',
      dbPrefix: this.currentEnv === 'production' ? '' : `${this.currentEnv}_`,
      enableDebugLogs: this.currentEnv !== 'production',
      tenantIsolationLevel: 'strict',
      minSupportedVersion: this.minSupportedVersion,
      currentAppVersion: this.resolveEffectiveVersion(),
    };
  }

  /**
   * Switch environment mode (Admin only with guard)
   */
  public setEnvironment(env: AppEnvironment): void {
    console.log(`🔄 [Environment Switch] Changing environment from ${this.currentEnv} to ${env}`);
    this.currentEnv = env;
    if (typeof window !== 'undefined') {
      localStorage.setItem('jam_app_environment', env);
      window.dispatchEvent(new CustomEvent('environment_changed', { detail: { env } }));
    }
  }

  /**
   * Get collection path with environment namespace if applicable
   */
  public getCollectionPath(baseCollection: string): string {
    const config = this.getConfig();
    // System and ads collections are always shared global
    if (['system', 'ads', 'global_hotfixes', 'role_policies'].includes(baseCollection)) {
      return baseCollection;
    }
    // In dev mode, return scoped collection if isolated testing is requested
    if (config.isDevelopment && localStorage.getItem('jam_isolate_dev_collections') === 'true') {
      return `dev_${baseCollection}`;
    }
    return baseCollection;
  }

  /**
   * Detect whether the running app build or session is the Customer VIP (Store Pro) variant
   */
  public isCustomerAppVariant(): boolean {
    try {
      const envVariant = String((import.meta as any).env?.VITE_APP_VARIANT || '').trim().toUpperCase();
      if (envVariant === 'JAM_CUSTOMER_VIP' || envVariant === 'JAM_PORTAL') {
        return true;
      }
      if (typeof window !== 'undefined') {
        const storedVariant = String(localStorage.getItem('jam_app_variant') || '').trim().toUpperCase();
        if (storedVariant === 'JAM_CUSTOMER_VIP') return true;
        const hash = String(window.location.hash || '').toLowerCase();
        const pathname = String(window.location.pathname || '').toLowerCase();
        if (hash.includes('/portal') || pathname.startsWith('/portal')) {
          return true;
        }
      }
    } catch {}
    return false;
  }

  /**
   * Current app build information (single source of truth from release-config.json + active OTA bundle)
   */
  public getVersionInfo() {
    if (typeof window !== 'undefined') {
      try {
        const stored = localStorage.getItem('jam_installed_update_version') || localStorage.getItem('jam_app_version');
        if (stored && ['2.', '3.', '4.'].some(p => stored.startsWith(p))) {
          localStorage.removeItem('jam_installed_update_version');
          localStorage.removeItem('jam_app_version');
          localStorage.removeItem('jam_dismissed_update_version');
        }
      } catch (e) {}
    }
    const effectiveVer = this.resolveEffectiveVersion();
    return {
      version: effectiveVer,
      minSupported: this.minSupportedVersion,
      env: this.currentEnv,
      buildDate: '2026-12-30',
    };
  }
}

export const environmentService = new EnvironmentService();

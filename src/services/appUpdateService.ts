/**
 * 📲 JAM System Pro - App Update & Local APK Hotspot Service
 * =========================================================================
 * Automatically checks for newer OTA / Cloud APK releases when online,
 * downloads and stores the updated APK in the local storage vault,
 * making it instantly available for zero-data LAN hotspot streaming.
 * =========================================================================
 */

import { VersionControlService, VersionCheckResult } from './versionControlService';
import { localMeshServer } from './localMeshServer';
import { performPreUpdateLocalBackup } from './backupService';
import { dualOtaUpdateService } from './dualOtaUpdateService';
import { getServerAuthHeaders } from './resilientAuthService';

export interface LocalApkInfo {
  available: boolean;
  filename?: string;
  sizeBytes?: number;
  sizeMb?: string;
  modifiedAt?: number;
  downloadUrl?: string;
  cachedVersion?: string;
  isDownloading?: boolean;
}

class AppUpdateService {
  private isChecking = false;
  private isDownloading = false;
  private lastCheckTimestamp = 0;
  private syncTimer: any = null;

  constructor() {
    this.initNetworkListener();
  }

  /**
   * Listen to online events to automatically download latest release when connection is restored
   */
  private initNetworkListener(): void {
    if (typeof window === 'undefined') return;

    window.addEventListener('online', () => {
      console.log('🌐 [AppUpdateService] Internet restored. Verifying latest APK & Dual OTA bundle...');
      setTimeout(() => {
        dualOtaUpdateService.checkForUpdates({ silent: true }).catch(() => {});
        this.checkAndCacheLatestApk().catch((e) => console.warn('Background APK cache failed:', e));
      }, 5000);
    });
  }

  /**
   * Start periodic background check (default every 2 hours)
   */
  public startAutoCacheWatcher(intervalMs = 2 * 60 * 60 * 1000): void {
    if (this.syncTimer) clearInterval(this.syncTimer);

    // Initialize Dual OTA Live Updates Engine (Electron Auto-Updater + Capacitor OTA dist.zip)
    dualOtaUpdateService.init().catch(() => {});

    // Initial check after 10s of app startup
    setTimeout(() => {
      this.checkAndCacheLatestApk().catch(() => {});
    }, 10000);

    this.syncTimer = setInterval(() => {
      dualOtaUpdateService.checkForUpdates({ silent: true }).catch(() => {});
      this.checkAndCacheLatestApk().catch(() => {});
    }, intervalMs);
  }

  /**
   * Query current local APK status from local server or Electron IPC
   */
  public async getLocalApkInfo(): Promise<LocalApkInfo> {
    // 1. Electron Native Desktop Check
    if (typeof window !== 'undefined' && (window as any).require) {
      try {
        const { ipcRenderer } = (window as any).require('electron');
        const info = await ipcRenderer.invoke('get-local-apk-info');
        if (info && info.exists) {
          return {
            available: true,
            filename: info.filename || 'JAM_System_Pro.apk',
            sizeBytes: info.sizeBytes,
            sizeMb: `${(info.sizeBytes / (1024 * 1024)).toFixed(2)} MB`,
            modifiedAt: info.modifiedAt,
            downloadUrl: '/download/jam-pro.apk',
            cachedVersion: localStorage.getItem('jam_cached_apk_version') || 'latest'
          };
        }
      } catch (err) {
        // Fallback to HTTP API
      }
    }

    // 2. HTTP Server status check
    try {
      const serverStatus = await localMeshServer.checkLocalApkAvailability();
      if (serverStatus && serverStatus.available) {
        return {
          ...serverStatus,
          cachedVersion: localStorage.getItem('jam_cached_apk_version') || 'latest'
        };
      }
    } catch (e) {
      // ignore
    }

    return {
      available: false,
      cachedVersion: localStorage.getItem('jam_cached_apk_version') || undefined
    };
  }

  /**
   * 🚀 Check Cloud for latest APK and cache it locally for zero-data broadcasting
   */
  public async checkAndCacheLatestApk(force = false): Promise<{
    success: boolean;
    cached: boolean;
    version?: string;
    message: string;
  }> {
    if (this.isChecking || this.isDownloading) {
      return { success: false, cached: false, message: 'فحص التحديثات قيد التنفيذ حالياً' };
    }

    if (!navigator.onLine) {
      return { success: false, cached: false, message: 'الجهاز أوفلاين حالياً، لا يمكن الاتصال بالسحابة' };
    }

    this.isChecking = true;
    try {
      // 1. Fetch Version Configuration from Cloud
      const versionResult: VersionCheckResult = await VersionControlService.checkAppVersion();
      const apkUrl = versionResult.updateUrlApk;
      const targetVersion = versionResult.latestVersion;

      if (!apkUrl || !apkUrl.startsWith('http')) {
        this.isChecking = false;
        return {
          success: true,
          cached: false,
          version: targetVersion,
          message: 'لا يتوفر رابط تحميل APK جديد في الإعدادات السحابية'
        };
      }

      // 2. Check if already cached
      const lastCachedVersion = localStorage.getItem('jam_cached_apk_version');
      const lastCachedUrl = localStorage.getItem('jam_cached_apk_url');

      if (!force && lastCachedVersion === targetVersion && lastCachedUrl === apkUrl) {
        const localStatus = await this.getLocalApkInfo();
        if (localStatus.available) {
          this.isChecking = false;
          return {
            success: true,
            cached: true,
            version: targetVersion,
            message: 'نسخة الـ APK الأحدث متوفرة ومخزنة بالفعل في السيرفر المحلي'
          };
        }
      }

      // 2.5 🛡️ Save an additional local backup automatically before downloading/applying the new system version
      try {
        const activeShopId = localStorage.getItem('jam_active_shop_id') || 'master';
        await performPreUpdateLocalBackup(activeShopId, targetVersion, false);
      } catch (bkpErr) {
        console.warn('[AppUpdateService] Pre-update local backup notice:', bkpErr);
      }

      // 3. Trigger Server-Side Cache
      console.log(`📥 [AppUpdateService] Caching new APK version ${targetVersion} from:`, apkUrl);
      this.isDownloading = true;

      const isHttpsBrowser = typeof window !== 'undefined' && window.location.protocol === 'https:';
      const useLanEndpoint = !isHttpsBrowser && localMeshServer.isLocalNetworkContext();
      const cacheEndpoint = useLanEndpoint
        ? `${localMeshServer.getLanBaseUrl()}/api/cache-latest-apk`
        : '/api/cache-latest-apk';
      let cachedSuccessfully = false;

      try {
        const authHeaders = await getServerAuthHeaders();
        const response = await fetch(cacheEndpoint, {
          method: 'POST',
          headers: { ...authHeaders, 'Accept': 'application/json' },
          body: JSON.stringify({
            url: apkUrl,
            filename: 'JAM_System_Pro.apk'
          })
        });

        const contentType = response.headers.get('content-type') || '';
        if (response.ok && contentType.includes('application/json')) {
          const resData = await response.json();
          cachedSuccessfully = Boolean(resData?.success);
        }
      } catch (postErr) {
        // Silent background fallback if local mesh server is offline
      }

      this.isDownloading = false;
      this.isChecking = false;

      if (cachedSuccessfully) {
        localStorage.setItem('jam_cached_apk_version', targetVersion);
        localStorage.setItem('jam_cached_apk_url', apkUrl);
        localStorage.setItem('jam_cached_apk_time', String(Date.now()));

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('jam-apk-cache-updated', {
            detail: { version: targetVersion, url: apkUrl }
          }));
        }

        return {
          success: true,
          cached: true,
          version: targetVersion,
          message: `تم تنزيل وتخزين إصدار التطبيق (${targetVersion}) في سيرفر المحل المحلي بنجاح`
        };
      }

      return {
        success: false,
        cached: false,
        message: 'فشل حفظ نسخة الـ APK في مجلد التخزين المحلي'
      };
    } catch (err: any) {
      this.isChecking = false;
      this.isDownloading = false;
      console.error('[AppUpdateService] checkAndCacheLatestApk error:', err);
      return {
        success: false,
        cached: false,
        message: err?.message || 'حدث خطأ أثناء فحص وتخزين التحديث'
      };
    }
  }
}

export const appUpdateService = new AppUpdateService();

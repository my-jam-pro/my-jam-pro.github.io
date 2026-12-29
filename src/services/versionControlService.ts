import { doc, getDocFromServer, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { environmentService } from './environmentService';

export interface VersionCheckResult {
  isSupported: boolean;
  requiresUpdate: boolean;
  isForceUpdate: boolean;
  latestVersion: string;
  minSupportedVersion: string;
  releaseNotes: string;
  updateUrlApk?: string;
  updateUrlExe?: string;
  updateUrlWeb?: string;
  updatedAt?: string;
}

export interface VersionConfigInput {
  latestVersion: string;
  minSupportedVersion: string;
  isForceUpdate?: boolean;
  releaseNotes: string;
  updateUrlApk?: string;
  updateUrlExe?: string;
  updateUrlWeb?: string;
}

const DEFAULT_APK_URL = 'https://github.com/my-jam-pro/my-jam-pro.github.io/releases/latest/download/Jam-Store.apk';
const DEFAULT_EXE_URL = 'https://github.com/my-jam-pro/my-jam-pro.github.io/releases/latest/download/Jam-Store-Setup.exe';
const DEFAULT_WEB_URL =
  typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'https://ais-pre-cpravmzzzjg3jsiayido7z-320469830981.europe-west1.run.app';

/**
 * 🚀 VERSION CONTROL & BACKWARD COMPATIBILITY GUARD (المرحلة الثالثة)
 * Controls client version compatibility for APK / EXE / Web distributions.
 * Strictly stops previous versions when minSupportedVersion or isForceUpdate / isMandatory is active.
 */
export class VersionControlService {
  /**
   * Compare two semantic version strings (e.g., "1.0.5" vs "1.0.4")
   * Returns: 1 if v1 > v2, -1 if v1 < v2, 0 if equal
   */
  public static compareVersions(v1: string, v2: string): number {
    const clean1 = String(v1 || '1.0.0').replace(/[^0-9.]/g, '');
    const clean2 = String(v2 || '1.0.0').replace(/[^0-9.]/g, '');
    const parts1 = clean1.split('.').map(n => parseInt(n, 10) || 0);
    const parts2 = clean2.split('.').map(n => parseInt(n, 10) || 0);
    const len = Math.max(parts1.length, parts2.length);

    for (let i = 0; i < len; i++) {
      const p1 = parts1[i] || 0;
      const p2 = parts2[i] || 0;
      if (p1 > p2) return 1;
      if (p1 < p2) return -1;
    }
    return 0;
  }

  /**
   * Detect if running in a standard Web Browser (Chrome / Safari / Edge / AI Studio) rather than Android APK or Electron EXE
   */
  public static isStandardWebBrowser(): boolean {
    if (typeof window === 'undefined') return true;
    const isElectron = !!(
      (window as any).electron ||
      (window as any).ElectronBridge ||
      navigator.userAgent.toLowerCase().includes('electron') ||
      (window as any).process?.versions?.electron
    );
    if (isElectron) return false;

    const isCapacitor = !!(
      (window as any).Capacitor?.isNativePlatform?.() ||
      window.location.origin.includes('capacitor://') ||
      (window as any).AndroidBridge
    );
    if (isCapacitor) return false;

    return true;
  }

  /**
   * Normalize legacy test version strings (e.g., 2.x, 3.x, 4.x) to the current official release version
   */
  public static sanitizeOfficialVersion(v: string | undefined, fallback?: string): string {
    const defaultVer = fallback || environmentService.getVersionInfo().version;
    const raw = String(v || defaultVer).trim();
    if (
      raw.startsWith('2.') ||
      raw.startsWith('3.') ||
      raw.startsWith('4.')
    ) {
      return defaultVer;
    }
    return raw || defaultVer;
  }

  /**
   * Build evaluated VersionCheckResult from merged Firestore data
   */
  public static evaluateVersionData(
    sysData: Record<string, any> | null,
    appConfigData: Record<string, any> | null
  ): VersionCheckResult {
    const localInfo = environmentService.getVersionInfo();
    const currentVersion = localInfo.version;

    const sysLatest = this.sanitizeOfficialVersion(sysData?.latestVersion, currentVersion);
    const cfgLatest = this.sanitizeOfficialVersion(appConfigData?.latestVersion, currentVersion);
    const latestVersion =
      this.compareVersions(sysLatest, cfgLatest) >= 0 ? sysLatest : cfgLatest;

    const sysMin = this.sanitizeOfficialVersion(sysData?.minSupportedVersion, localInfo.minSupported);
    const cfgMin = this.sanitizeOfficialVersion(appConfigData?.minSupportedVersion, localInfo.minSupported);
    const minSupported =
      this.compareVersions(sysMin, cfgMin) >= 0 ? sysMin : cfgMin;

    const releaseNotes =
      sysData?.releaseNotes ||
      appConfigData?.whatsNew ||
      `✅ الإصدار الرسمي المعتمد v${currentVersion}: إصلاح التحديث الهوائي واستقرار كامل للمنظومة.`;

    const updateUrlApk =
      sysData?.updateUrlApk ||
      sysData?.updateUrl ||
      appConfigData?.updateUrl_apk ||
      appConfigData?.mobileDownloadUrl ||
      DEFAULT_APK_URL;

    const updateUrlExe =
      sysData?.updateUrlExe ||
      appConfigData?.updateUrl_exe ||
      appConfigData?.desktopDownloadUrl ||
      DEFAULT_EXE_URL;

    const updateUrlWeb =
      sysData?.updateUrlWeb ||
      appConfigData?.updateUrl_web ||
      appConfigData?.updateUrl ||
      DEFAULT_WEB_URL;

    const isBelowMin = this.compareVersions(currentVersion, minSupported) < 0;
    const hasNewer = this.compareVersions(currentVersion, latestVersion) < 0;
    const explicitForce =
      Boolean(sysData?.isForceUpdate) ||
      Boolean(appConfigData?.isMandatory) ||
      Boolean(appConfigData?.isMandatory_apk) ||
      Boolean(appConfigData?.isMandatory_exe);

    // If the installed version is ALREADY >= latestVersion AND >= minSupported, NEVER prompt for update!
    if (!hasNewer && !isBelowMin) {
      return {
        isSupported: true,
        requiresUpdate: false,
        isForceUpdate: false,
        latestVersion,
        minSupportedVersion: minSupported,
        releaseNotes,
        updateUrlApk,
        updateUrlExe,
        updateUrlWeb,
        updatedAt: sysData?.updatedAt || new Date().toISOString(),
      };
    }

    // 🌐 Web Browser Solution: If user is on Chrome / Web Browser and unlocked the browser or is on >= minSupported, never dead-lock the browser!
    const isWeb = this.isStandardWebBrowser();
    const browserUnlockedVer =
      typeof window !== 'undefined' ? localStorage.getItem('jam_browser_unlocked_version') : null;
    const isBrowserBypassed =
      isWeb &&
      (browserUnlockedVer === latestVersion ||
        browserUnlockedVer === 'all' ||
        this.compareVersions(currentVersion, localInfo.minSupported) >= 0);

    const isForceUpdate = !isBrowserBypassed && (isBelowMin || (hasNewer && explicitForce));

    return {
      isSupported: !isForceUpdate,
      requiresUpdate: !isBrowserBypassed && (hasNewer || isForceUpdate),
      isForceUpdate,
      latestVersion,
      minSupportedVersion: minSupported,
      releaseNotes,
      updateUrlApk,
      updateUrlExe,
      updateUrlWeb,
      updatedAt: sysData?.updatedAt || new Date().toISOString(),
    };
  }

  /**
   * Check app version against backend minimum supported version requirement
   */
  public static async checkAppVersion(): Promise<VersionCheckResult> {
    const localInfo = environmentService.getVersionInfo();
    const currentVersion = localInfo.version;

    try {
      const systemDocRef = doc(db, 'system', 'app_version_config');
      const appConfigRef = doc(db, 'settings', 'app_config');

      const [sysSnap, cfgSnap] = await Promise.all([
        getDocFromServer(systemDocRef).catch(() => getDoc(systemDocRef)),
        getDocFromServer(appConfigRef).catch(() => getDoc(appConfigRef)),
      ]);

      if (sysSnap?.exists() || cfgSnap?.exists()) {
        return this.evaluateVersionData(
          sysSnap?.exists() ? sysSnap.data() : null,
          cfgSnap?.exists() ? cfgSnap.data() : null
        );
      }
    } catch (e) {
      console.warn('⚠️ [Version Check] Could not verify version from server, operating in offline fallback mode:', e);
    }

    return {
      isSupported: true,
      requiresUpdate: false,
      isForceUpdate: false,
      latestVersion: currentVersion,
      minSupportedVersion: localInfo.minSupported,
      releaseNotes: 'نظام تشغيل التوافق المحلي محمي ومعزول بنجاح.',
      updateUrlApk: DEFAULT_APK_URL,
      updateUrlExe: DEFAULT_EXE_URL,
      updateUrlWeb: DEFAULT_WEB_URL,
    };
  }

  /**
   * Real-time listener on both system/app_version_config and settings/app_config
   * Immediately blocks older versions when SuperAdmin stops previous versions.
   */
  public static subscribeToVersionEnforcement(
    onResult: (result: VersionCheckResult) => void
  ): () => void {
    let latestSysData: Record<string, any> | null = null;
    let latestCfgData: Record<string, any> | null = null;

    const emit = () => {
      if (!latestSysData && !latestCfgData) return;
      onResult(this.evaluateVersionData(latestSysData, latestCfgData));
    };

    let unsubSys = () => {};
    let unsubCfg = () => {};

    try {
      unsubSys = onSnapshot(
        doc(db, 'system', 'app_version_config'),
        snap => {
          if (snap.exists()) {
            latestSysData = snap.data();
            emit();
          }
        },
        () => {}
      );
    } catch {}

    try {
      unsubCfg = onSnapshot(
        doc(db, 'settings', 'app_config'),
        snap => {
          if (snap.exists()) {
            latestCfgData = snap.data();
            emit();
          }
        },
        () => {}
      );
    } catch {}

    return () => {
      try {
        unsubSys();
      } catch {}
      try {
        unsubCfg();
      } catch {}
    };
  }

  /**
   * Update system version config on server (SuperAdmin)
   */
  public static async updateServerVersionConfig(input: VersionConfigInput): Promise<boolean> {
    try {
      const systemDocRef = doc(db, 'system', 'app_version_config');
      await setDoc(
        systemDocRef,
        {
          ...input,
          isForceUpdate: input.isForceUpdate !== undefined ? input.isForceUpdate : true,
          updatedAt: new Date().toISOString(),
          updatedBy: 'super_admin',
        },
        { merge: true }
      );
      console.log('✅ [Version Control] Updated server version configuration successfully');
      return true;
    } catch (e) {
      console.error('❌ [Version Control] Failed to update version config:', e);
      return false;
    }
  }
}

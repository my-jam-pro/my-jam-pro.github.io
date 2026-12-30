/**
 * 🚀 JAM System Pro & Store Pro — Dual OTA Live Updates Engine
 * ============================================================================
 * Supports two complementary OTA update mechanisms connected to GitHub Releases:
 *  1. Desktop (Electron Auto-Updater): Checks GitHub Releases via `electron-updater`,
 *     shows the Mini Update Window with live progress %, and auto-restarts silently.
 *  2. Android (Capacitor OTA Live Bundle via `@capgo/capacitor-updater` Self-Hosted):
 *     Checks `version.json` in GitHub Releases on app launch or internet reconnect.
 *     - If `forceFullInstall: false` and a newer UI version exists: silently downloads
 *       `dist.zip` in the background, stages it locally for the next session (or
 *       immediate activation via a non-intrusive toast "تم تجهيز تحديث جديد").
 *     - If `forceFullInstall: true`: triggers full APK / EXE release notification.
 * ============================================================================
 */

import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { VersionControlService } from './versionControlService';
import { environmentService } from './environmentService';
import { unifiedNotificationService } from './UnifiedNotificationService';

export interface GithubReleaseVersionManifest {
  version: string;
  bundleUrl: string;
  customerBundleUrl?: string;
  forceFullInstall: boolean;
  releaseNotes?: string;
  apkUrl?: string;
  customerApkUrl?: string;
  exeUrl?: string;
  updatedAt?: string;
}

export interface DualOtaStatus {
  state:
    | 'idle'
    | 'checking'
    | 'up-to-date'
    | 'downloading-bundle'
    | 'bundle-ready'
    | 'full-install-required'
    | 'electron-updating'
    | 'error';
  currentVersion: string;
  latestVersion: string;
  forceFullInstall: boolean;
  progressPercent: number;
  message: string;
  releaseNotes?: string;
  bundleUrl?: string;
  apkUrl?: string;
  customerApkUrl?: string;
  exeUrl?: string;
  pendingBundleId?: string;
}

const PRIMARY_PAGES_VERSION_JSON_URL =
  'https://my-jam-pro.github.io/version.json';
const PRIMARY_RELEASE_VERSION_JSON_URL =
  'https://github.com/my-jam-pro/my-jam-pro.github.io/releases/latest/download/version.json';
const GITHUB_RELEASE_VERSION_JSON_URL =
  'https://github.com/a777503191-web/Nambar1-Releases/releases/latest/download/version.json';
const GITHUB_PAGES_VERSION_JSON_URL =
  'https://a777503191-web.github.io/Nambar1-Releases/version.json';
const GITHUB_RAW_VERSION_JSON_FALLBACK =
  'https://raw.githubusercontent.com/a777503191-web/Nambar1-Releases/main/version.json';
const GITHUB_RELEASE_BUNDLE_ZIP_URL =
  'https://my-jam-pro.github.io/dist.zip';
const GITHUB_RELEASE_CUSTOMER_BUNDLE_ZIP_URL =
  'https://github.com/my-jam-pro/my-jam-pro.github.io/releases/latest/download/dist-store-pro.zip';
const DEFAULT_MERCHANT_APK_URL =
  'https://github.com/my-jam-pro/my-jam-pro.github.io/releases/latest/download/Jam-Store.apk';
const DEFAULT_CUSTOMER_APK_URL =
  'https://github.com/my-jam-pro/my-jam-pro.github.io/releases/latest/download/Store-Pro.apk';
const DEFAULT_DESKTOP_EXE_URL =
  'https://github.com/my-jam-pro/my-jam-pro.github.io/releases/latest/download/Jam-Store-Setup.exe';

const STORAGE_ACTIVE_BUNDLE_VER = 'jam_ota_active_bundle_version';
const STORAGE_STAGED_BUNDLE_VER = 'jam_ota_staged_bundle_version';
const STORAGE_STAGED_BUNDLE_ID = 'jam_ota_staged_bundle_id';

class DualOtaUpdateService {
  private status: DualOtaStatus = {
    state: 'idle',
    currentVersion: environmentService.getVersionInfo().version,
    latestVersion: environmentService.getVersionInfo().version,
    forceFullInstall: false,
    progressPercent: 0,
    message: 'النظام محدث وجاهز'
  };

  private listeners: Array<(status: DualOtaStatus) => void> = [];
  private isInitialized = false;
  private isChecking = false;

  /**
   * Initialize Dual OTA Engine on startup and bind online event listener
   */
  public async init(): Promise<void> {
    if (this.isInitialized || typeof window === 'undefined') return;
    this.isInitialized = true;

    // 1. Confirm bundle health to CapacitorUpdater so it doesn't rollback on Android
    if (Capacitor.isNativePlatform()) {
      try {
        await CapacitorUpdater.notifyAppReady();
        const stagedVer = localStorage.getItem(STORAGE_STAGED_BUNDLE_VER);
        if (stagedVer) {
          localStorage.setItem(STORAGE_ACTIVE_BUNDLE_VER, stagedVer);
          localStorage.setItem('jam_app_binary_version', stagedVer);
          (window as any).__JAM_APP_VERSION__ = stagedVer;
          localStorage.removeItem(STORAGE_STAGED_BUNDLE_VER);
        }
      } catch (err) {
        console.warn('[DualOTA] CapacitorUpdater.notifyAppReady notice:', err);
      }

      // Listen for CapacitorUpdater download progress events
      try {
        CapacitorUpdater.addListener('download', (info: any) => {
          const pct = Math.min(100, Math.max(0, Math.round(Number(info?.percent || 0))));
          this.updateStatus({
            state: 'downloading-bundle',
            progressPercent: pct,
            message: `جاري تحميل التحديث الهوائي في الخلفية... ${pct}%`
          });
        });
      } catch {}
    }

    // 2. Listen for Electron main-process auto-updater events if running on Desktop
    const winAny = window as any;
    if (winAny.electronAPI && typeof winAny.electronAPI.onElectronUpdateStatus === 'function') {
      winAny.electronAPI.onElectronUpdateStatus((electronPayload: any) => {
        if (!electronPayload) return;
        const pct = Math.round(Number(electronPayload.percent || 0));
        this.updateStatus({
          state:
            electronPayload.state === 'up-to-date'
              ? 'up-to-date'
              : electronPayload.state === 'error'
              ? 'error'
              : 'electron-updating',
          latestVersion: electronPayload.latestVersion || this.status.latestVersion,
          progressPercent: pct,
          message: electronPayload.message || this.status.message
        });
      });
    }

    // 3. Automatically check for updates when internet connection becomes available
    window.addEventListener('online', () => {
      setTimeout(() => {
        this.checkForUpdates({ silent: true }).catch(() => {});
      }, 3000);
    });

    // 4. Perform initial background check 5 seconds after startup
    setTimeout(() => {
      this.checkForUpdates({ silent: true }).catch(() => {});
    }, 5000);
  }

  public getStatus(): DualOtaStatus {
    return { ...this.status, currentVersion: this.getEffectiveCurrentVersion() };
  }

  public subscribe(listener: (status: DualOtaStatus) => void): () => void {
    this.listeners.push(listener);
    listener(this.getStatus());
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private updateStatus(partial: Partial<DualOtaStatus>): void {
    this.status = {
      ...this.status,
      ...partial,
      currentVersion: this.getEffectiveCurrentVersion()
    };
    const snapshot = this.getStatus();
    this.listeners.forEach((cb) => {
      try {
        cb(snapshot);
      } catch {}
    });
  }

  public getEffectiveCurrentVersion(): string {
    const baseVer = environmentService.getVersionInfo().version;
    if (typeof window === 'undefined') return baseVer;
    const otaVer = localStorage.getItem(STORAGE_ACTIVE_BUNDLE_VER);
    if (otaVer && VersionControlService.compareVersions(otaVer, baseVer) > 0) {
      return otaVer;
    }
    return baseVer;
  }

  /**
   * Fetch `version.json` from GitHub Releases / GitHub Pages (with cache-busting query string)
   */
  public async fetchRemoteVersionManifest(): Promise<GithubReleaseVersionManifest | null> {
    const cacheBuster = `?t=${Date.now()}`;
    const candidateUrls = [
      `${PRIMARY_PAGES_VERSION_JSON_URL}${cacheBuster}`,
      `${PRIMARY_RELEASE_VERSION_JSON_URL}${cacheBuster}`,
      `${GITHUB_RELEASE_VERSION_JSON_URL}${cacheBuster}`,
      `${GITHUB_PAGES_VERSION_JSON_URL}${cacheBuster}`,
      `${GITHUB_RAW_VERSION_JSON_FALLBACK}${cacheBuster}`
    ];

    for (const url of candidateUrls) {
      try {
        const response = await fetch(url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          cache: 'no-store'
        });
        if (response.ok) {
          const data = await response.json();
          if (data && typeof data.version === 'string') {
            return {
              version: data.version.trim(),
              bundleUrl: data.bundleUrl || GITHUB_RELEASE_BUNDLE_ZIP_URL,
              customerBundleUrl: data.customerBundleUrl || GITHUB_RELEASE_CUSTOMER_BUNDLE_ZIP_URL,
              forceFullInstall: Boolean(data.forceFullInstall),
              releaseNotes: data.releaseNotes || '',
              apkUrl: data.apkUrl || DEFAULT_MERCHANT_APK_URL,
              customerApkUrl: data.customerApkUrl || DEFAULT_CUSTOMER_APK_URL,
              exeUrl: data.exeUrl || DEFAULT_DESKTOP_EXE_URL,
              updatedAt: data.updatedAt
            };
          }
        }
      } catch {
        // try next fallback URL
      }
    }
    return null;
  }

  /**
   * Check for updates across Electron Desktop, Android Capacitor OTA, and Full Install fallback
   */
  public async checkForUpdates(options: { silent?: boolean } = {}): Promise<DualOtaStatus> {
    if (this.isChecking) return this.getStatus();
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.updateStatus({
        state: 'error',
        message: 'لا يوجد اتصال بالإنترنت لفحص التحديثات حالياً'
      });
      return this.getStatus();
    }

    this.isChecking = true;
    const currentVer = this.getEffectiveCurrentVersion();

    this.updateStatus({
      state: 'checking',
      progressPercent: 0,
      message: 'جاري فحص التحديثات من GitHub Releases...'
    });

    try {
      // 1. If running inside Electron Desktop, also trigger native electron-updater check
      const winAny = typeof window !== 'undefined' ? (window as any) : {};
      if (winAny.electronAPI && typeof winAny.electronAPI.checkForElectronUpdates === 'function') {
        winAny.electronAPI.checkForElectronUpdates().catch(() => {});
      }

      // 2. Fetch `version.json` manifest from GitHub Releases
      const manifest = await this.fetchRemoteVersionManifest();
      if (!manifest) {
        this.isChecking = false;
        this.updateStatus({
          state: 'up-to-date',
          latestVersion: currentVer,
          message: `أنت على أحدث إصدار متاح (v${currentVer})`
        });
        return this.getStatus();
      }

      const isNewer = VersionControlService.compareVersions(manifest.version, currentVer) > 0;
      const alreadyStagedVer =
        typeof window !== 'undefined' ? localStorage.getItem(STORAGE_STAGED_BUNDLE_VER) : null;

      if (!isNewer) {
        this.isChecking = false;
        this.updateStatus({
          state: 'up-to-date',
          latestVersion: manifest.version,
          forceFullInstall: false,
          progressPercent: 100,
          releaseNotes: manifest.releaseNotes,
          message: `أنت تستخدم أحدث إصدار (v${currentVer})`
        });
        return this.getStatus();
      }

      // 3. Full APK / EXE Release Required (`forceFullInstall: true`)
      if (manifest.forceFullInstall) {
        this.isChecking = false;
        this.updateStatus({
          state: 'full-install-required',
          latestVersion: manifest.version,
          forceFullInstall: true,
          releaseNotes: manifest.releaseNotes,
          apkUrl: manifest.apkUrl,
          customerApkUrl: manifest.customerApkUrl,
          exeUrl: manifest.exeUrl,
          message: `يتوفر إصدار نظام كامل جديد (v${manifest.version}) يتطلب تثبيت الحزمة الكاملة`
        });
        this.showFullInstallBanner(manifest);
        unifiedNotificationService
          .deliverLocalNotification({
            id: `ota_full_${manifest.version}`,
            channelId: 'ch_updates',
            audience: 'all',
            title: `🚀 يتوفر تحديث إصدار جديد (v${manifest.version})`,
            message:
              manifest.releaseNotes?.trim() ||
              `يتوفر إصدار نظام كامل جديد (v${manifest.version}) جاهز للتنزيل والتثبيت.`,
            severity: 'info'
          })
          .catch(() => {});
        return this.getStatus();
      }

      // 4. Live Bundle OTA (`dist.zip`) for Android Capacitor
      if (Capacitor.isNativePlatform()) {
        if (alreadyStagedVer === manifest.version) {
          this.isChecking = false;
          this.updateStatus({
            state: 'bundle-ready',
            latestVersion: manifest.version,
            progressPercent: 100,
            releaseNotes: manifest.releaseNotes,
            message: `تم تجهيز التحديث الجديد (v${manifest.version}) — سيُفعّل في الجلسة التالية`
          });
          if (!options.silent) {
            this.showGentleOtaReadyToast(manifest.version);
          }
          return this.getStatus();
        }

        await this.downloadAndStageCapacitorBundle(manifest);
        this.isChecking = false;
        return this.getStatus();
      }

      // 5. Web / Desktop fallback when newer version exists in version.json
      this.isChecking = false;
      this.updateStatus({
        state: 'bundle-ready',
        latestVersion: manifest.version,
        forceFullInstall: false,
        progressPercent: 100,
        releaseNotes: manifest.releaseNotes,
        bundleUrl: manifest.bundleUrl,
        apkUrl: manifest.apkUrl,
        customerApkUrl: manifest.customerApkUrl,
        exeUrl: manifest.exeUrl,
        message: `تم تجهيز تحديث جديد (v${manifest.version})`
      });
      this.showGentleOtaReadyToast(manifest.version);
      return this.getStatus();
    } catch (err: any) {
      this.isChecking = false;
      this.updateStatus({
        state: 'error',
        message: err?.message || 'تعذر التحقق من التحديثات حالياً'
      });
      return this.getStatus();
    }
  }

  /**
   * Silently download `dist.zip` in the background on Android and stage it for the next session
   */
  private async downloadAndStageCapacitorBundle(
    manifest: GithubReleaseVersionManifest
  ): Promise<void> {
    try {
      const isStorePro = unifiedNotificationService.getCurrentApp() === 'store_pro';
      const primaryBundleUrl =
        isStorePro && manifest.customerBundleUrl ? manifest.customerBundleUrl : manifest.bundleUrl;
      const fallbackBundleUrl = isStorePro
        ? GITHUB_RELEASE_CUSTOMER_BUNDLE_ZIP_URL
        : 'https://github.com/my-jam-pro/my-jam-pro.github.io/releases/latest/download/dist.zip';
      const candidateBundleUrls = Array.from(new Set([primaryBundleUrl, fallbackBundleUrl].filter(Boolean)));

      this.updateStatus({
        state: 'downloading-bundle',
        latestVersion: manifest.version,
        progressPercent: 5,
        releaseNotes: manifest.releaseNotes,
        bundleUrl: primaryBundleUrl,
        message: `جاري تحميل التحديث الجديد (v${manifest.version}) في الخلفية...`
      });

      let bundle: any = null;
      let lastErr: any = null;
      for (const candidateUrl of candidateBundleUrls) {
        try {
          bundle = await CapacitorUpdater.download({
            url: candidateUrl,
            version: manifest.version
          });
          if (bundle && bundle.id) break;
        } catch (dlErr) {
          lastErr = dlErr;
        }
      }
      if (!bundle || !bundle.id) {
        throw lastErr || new Error('فشل تنزيل حزمة التحديث الهوائي');
      }

      if (bundle && bundle.id) {
        // Stage bundle to activate automatically on next app session
        await CapacitorUpdater.next({ id: bundle.id });
        localStorage.setItem(STORAGE_STAGED_BUNDLE_VER, manifest.version);
        localStorage.setItem(STORAGE_STAGED_BUNDLE_ID, bundle.id);

        this.updateStatus({
          state: 'bundle-ready',
          latestVersion: manifest.version,
          progressPercent: 100,
          pendingBundleId: bundle.id,
          releaseNotes: manifest.releaseNotes,
          message: `تم تجهيز تحديث جديد (v${manifest.version}) — اضغط "تفعيل الآن" أو أعد فتح التطبيق`
        });

        this.showGentleOtaReadyToast(manifest.version, bundle.id);
        unifiedNotificationService
          .deliverLocalNotification({
            id: `ota_bundle_${manifest.version}`,
            channelId: 'ch_updates',
            audience: 'all',
            title: `✨ تم تجهيز التحديث الهوائي (v${manifest.version})`,
            message:
              'تم تنزيل التحديث الجديد بنجاح في الخلفية وسيُفعّل تلقائياً في الجلسة القادمة.',
            severity: 'success'
          })
          .catch(() => {});
      }
    } catch (err: any) {
      console.warn('[DualOTA] Background Capacitor bundle download failed:', err);
      this.updateStatus({
        state: 'error',
        message: `تعذر تحميل حزمة التحديث الهوائي: ${err?.message || 'خطأ اتصال'}`
      });
    }
  }

  /**
   * Activate staged OTA bundle immediately if the user clicks "تفعيل الآن"
   */
  public async applyStagedUpdateImmediately(): Promise<void> {
    const stagedId =
      this.status.pendingBundleId ||
      (typeof window !== 'undefined' ? localStorage.getItem(STORAGE_STAGED_BUNDLE_ID) : null);
    const stagedVer =
      this.status.latestVersion ||
      (typeof window !== 'undefined' ? localStorage.getItem(STORAGE_STAGED_BUNDLE_VER) : null);

    if (Capacitor.isNativePlatform() && stagedId) {
      try {
        if (stagedVer) {
          localStorage.setItem(STORAGE_ACTIVE_BUNDLE_VER, stagedVer);
          localStorage.removeItem(STORAGE_STAGED_BUNDLE_VER);
        }
        await CapacitorUpdater.set({ id: stagedId });
        return;
      } catch (err) {
        console.warn('[DualOTA] Immediate CapacitorUpdater.set failed, reloading:', err);
      }
    }

    if (typeof window !== 'undefined') {
      if (stagedVer) {
        localStorage.setItem(STORAGE_ACTIVE_BUNDLE_VER, stagedVer);
      }
      window.location.reload();
    }
  }

  /**
   * Non-intrusive Arabic toast notification: "تم تجهيز تحديث جديد"
   */
  private showGentleOtaReadyToast(version: string, bundleId?: string): void {
    if (typeof document === 'undefined') return;
    const existing = document.getElementById('jam-dual-ota-gentle-toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.id = 'jam-dual-ota-gentle-toast';
    toast.dir = 'rtl';
    toast.className =
      'fixed bottom-5 left-5 z-[99998] max-w-sm bg-slate-900/95 border border-amber-500/50 text-slate-100 rounded-2xl p-4 shadow-2xl backdrop-blur-md flex items-center justify-between gap-3 font-sans';

    const textWrap = document.createElement('div');
    textWrap.className = 'space-y-0.5 text-right';

    const title = document.createElement('div');
    title.className = 'text-xs font-black text-amber-400';
    title.textContent = `✨ تم تجهيز تحديث جديد (v${version})`;

    const subtitle = document.createElement('div');
    subtitle.className = 'text-[11px] text-slate-300';
    subtitle.textContent =
      'تم تنزيل التحديث في الخلفية وسيُفعّل تلقائياً في الجلسة القادمة أو فوراً.';

    textWrap.appendChild(title);
    textWrap.appendChild(subtitle);

    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'flex items-center gap-1.5 shrink-0';

    const applyBtn = document.createElement('button');
    applyBtn.type = 'button';
    applyBtn.className =
      'px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer transition-all';
    applyBtn.textContent = 'تفعيل الآن';
    applyBtn.onclick = () => {
      toast.remove();
      if (bundleId) {
        this.status.pendingBundleId = bundleId;
      }
      this.applyStagedUpdateImmediately();
    };

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className =
      'px-2 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs font-bold cursor-pointer';
    closeBtn.textContent = 'لاحقاً';
    closeBtn.onclick = () => toast.remove();

    actionsWrap.appendChild(applyBtn);
    actionsWrap.appendChild(closeBtn);

    toast.appendChild(textWrap);
    toast.appendChild(actionsWrap);
    document.body.appendChild(toast);

    setTimeout(() => {
      if (document.body.contains(toast)) {
        toast.remove();
      }
    }, 14000);
  }

  /**
   * Full APK / EXE Release notification when `forceFullInstall: true` in `version.json`
   */
  private showFullInstallBanner(manifest: GithubReleaseVersionManifest): void {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('jam-dual-ota-full-install', {
          detail: manifest
        })
      );
    }
  }
}

export const dualOtaUpdateService = new DualOtaUpdateService();

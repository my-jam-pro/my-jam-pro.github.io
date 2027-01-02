/**
 * 🚀 JAM System Pro & Store Pro — Automatic Idle OTA Updates Engine
 * ============================================================================
 * Automatically checks for updates in the background, downloads new bundles
 * silently, and activates them seamlessly during user idle time (وقت السكون)
 * without requiring manual button clicks or interrupting active work.
 * ============================================================================
 */

import { Capacitor } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { VersionControlService } from './versionControlService';
import { environmentService } from './environmentService';
import { unifiedNotificationService } from './UnifiedNotificationService';
import { globalAudioEngine } from './GlobalAudioEngine';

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
  lastCheckedAt?: number;
  autoIdleEnabled: boolean;
}

const PRIMARY_PAGES_VERSION_JSON_URL =
  'https://my-jam-pro.github.io/version.json';
const GITHUB_PAGES_VERSION_JSON_URL =
  'https://a777503191-web.github.io/Nambar1-Releases/version.json';
const PRIMARY_RAW_VERSION_JSON_FALLBACK =
  'https://raw.githubusercontent.com/my-jam-pro/my-jam-pro.github.io/main/version.json';
const GITHUB_RAW_VERSION_JSON_FALLBACK =
  'https://raw.githubusercontent.com/a777503191-web/Nambar1-Releases/main/version.json';
const PRIMARY_RELEASE_VERSION_JSON_URL =
  'https://github.com/my-jam-pro/my-jam-pro.github.io/releases/latest/download/version.json';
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
const SESSION_AUTO_APPLIED_VER = 'jam_ota_session_auto_applied_ver';

const FETCH_TIMEOUT_MS = 6500;
const CHECK_WATCHDOG_MS = 45000;
const PERIODIC_CHECK_INTERVAL_MS = 20 * 60 * 1000; // 20 minutes
const VISIBILITY_RECHECK_GAP_MS = 10 * 60 * 1000; // 10 minutes
const IDLE_AUTO_APPLY_MS = 25 * 1000; // 25 seconds of user inactivity

class DualOtaUpdateService {
  private status: DualOtaStatus = {
    state: 'idle',
    currentVersion: environmentService.getVersionInfo().version,
    latestVersion: environmentService.getVersionInfo().version,
    forceFullInstall: false,
    progressPercent: 0,
    message: 'التحديث التلقائي نشط ويعمل بهدوء في الخلفية',
    autoIdleEnabled: true
  };

  private listeners: Array<(status: DualOtaStatus) => void> = [];
  private isInitialized = false;
  private isChecking = false;
  private checkingStartedAt = 0;
  private lastCheckCompletedAt = 0;
  private lastUserActivityAt = Date.now();
  private isApplyingUpdate = false;
  private idleWatcherTimer: ReturnType<typeof setInterval> | null = null;
  private periodicCheckTimer: ReturnType<typeof setInterval> | null = null;

  /**
   * Initialize Automatic Idle OTA Engine on startup
   */
  public async init(): Promise<void> {
    if (this.isInitialized || typeof window === 'undefined') return;
    this.isInitialized = true;
    this.lastUserActivityAt = Date.now();

    // 1. Confirm running bundle health to CapacitorUpdater on native Android
    if (Capacitor.isNativePlatform()) {
      try {
        await CapacitorUpdater.notifyAppReady();
        const compiledVer = this.getEffectiveCurrentVersion();
        const stagedVer = localStorage.getItem(STORAGE_STAGED_BUNDLE_VER);
        // Clear staged flag once the running bundle has actually reached or exceeded it
        if (stagedVer && VersionControlService.compareVersions(compiledVer, stagedVer) >= 0) {
          localStorage.removeItem(STORAGE_STAGED_BUNDLE_VER);
          localStorage.removeItem(STORAGE_STAGED_BUNDLE_ID);
        }
        localStorage.setItem(STORAGE_ACTIVE_BUNDLE_VER, compiledVer);
        localStorage.setItem('jam_app_binary_version', compiledVer);
        (window as any).__JAM_APP_VERSION__ = compiledVer;
      } catch (err) {
        console.warn('[OTA] CapacitorUpdater.notifyAppReady notice:', err);
      }

      try {
        CapacitorUpdater.addListener('download', (info: any) => {
          const pct = Math.min(100, Math.max(0, Math.round(Number(info?.percent || 0))));
          this.updateStatus({
            state: 'downloading-bundle',
            progressPercent: pct,
            message: `جاري تنزيل التحديث في الخلفية... ${pct}%`
          });
        });
      } catch {}
    }

    // 2. Listen for Electron main-process auto-updater events on Desktop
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

    // 3. Track user activity passively to detect idle time (وقت السكون)
    this.bindUserActivityTrackers();

    // 4. Start idle auto-activation watcher (applies staged update when user is idle)
    this.startIdleAutoApplyWatcher();

    // 5. Auto-check on internet reconnect
    window.addEventListener('online', () => {
      setTimeout(() => {
        this.checkForUpdates({ silent: true }).catch(() => {});
      }, 2500);
    });

    // 6. Auto-check on app return to foreground + auto-apply staged native update when app goes to background
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          this.lastUserActivityAt = Date.now();
          if (Date.now() - this.lastCheckCompletedAt >= VISIBILITY_RECHECK_GAP_MS) {
            setTimeout(() => {
              this.checkForUpdates({ silent: true }).catch(() => {});
            }, 2500);
          }
        } else if (document.visibilityState === 'hidden') {
          this.tryApplyStagedUpdateInBackground();
        }
      });
    }

    // 7. Initial silent check 4 seconds after startup
    setTimeout(() => {
      this.checkForUpdates({ silent: true }).catch(() => {});
    }, 4000);

    // 8. Periodic silent background check every 20 minutes
    if (this.periodicCheckTimer) clearInterval(this.periodicCheckTimer);
    this.periodicCheckTimer = setInterval(() => {
      if (typeof navigator === 'undefined' || navigator.onLine) {
        this.checkForUpdates({ silent: true }).catch(() => {});
      }
    }, PERIODIC_CHECK_INTERVAL_MS);
  }

  private bindUserActivityTrackers(): void {
    if (typeof window === 'undefined') return;
    const markActive = () => {
      this.lastUserActivityAt = Date.now();
    };
    const events: Array<keyof WindowEventMap> = [
      'pointerdown',
      'keydown',
      'touchstart',
      'wheel',
      'click'
    ];
    events.forEach((evt) => {
      window.addEventListener(evt, markActive, { passive: true });
    });
  }

  private isUserActivelyEditingOrListening(): boolean {
    if (typeof document !== 'undefined') {
      const el = document.activeElement as HTMLElement | null;
      if (el) {
        const tag = el.tagName?.toUpperCase();
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) {
          return true;
        }
      }
    }
    try {
      const mediaState = globalAudioEngine.getState();
      if (mediaState?.isPlaying) {
        return true;
      }
    } catch {}
    return false;
  }

  private startIdleAutoApplyWatcher(): void {
    if (this.idleWatcherTimer) clearInterval(this.idleWatcherTimer);
    this.idleWatcherTimer = setInterval(() => {
      if (this.status.state !== 'bundle-ready' || this.isApplyingUpdate) return;
      const idleDuration = Date.now() - this.lastUserActivityAt;
      if (idleDuration < IDLE_AUTO_APPLY_MS) return;
      if (this.isUserActivelyEditingOrListening()) return;

      const targetVer = this.status.latestVersion;
      if (targetVer && this.wasAutoAppliedThisSession(targetVer)) return;

      this.markAutoAppliedThisSession(targetVer);
      this.applyStagedUpdateImmediately().catch(() => {});
    }, 5000);
  }

  private tryApplyStagedUpdateInBackground(): void {
    if (this.status.state !== 'bundle-ready' || this.isApplyingUpdate) return;
    if (!Capacitor.isNativePlatform()) return;
    try {
      if (globalAudioEngine.getState()?.isPlaying) return;
    } catch {}
    const targetVer = this.status.latestVersion;
    if (targetVer && this.wasAutoAppliedThisSession(targetVer)) return;
    this.markAutoAppliedThisSession(targetVer);
    this.applyStagedUpdateImmediately().catch(() => {});
  }

  private wasAutoAppliedThisSession(version: string): boolean {
    try {
      return sessionStorage.getItem(SESSION_AUTO_APPLIED_VER) === version;
    } catch {
      return false;
    }
  }

  private markAutoAppliedThisSession(version: string): void {
    try {
      if (version) {
        sessionStorage.setItem(SESSION_AUTO_APPLIED_VER, version);
      }
    } catch {}
  }

  public getStatus(): DualOtaStatus {
    return {
      ...this.status,
      currentVersion: this.getEffectiveCurrentVersion(),
      autoIdleEnabled: true
    };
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
      currentVersion: this.getEffectiveCurrentVersion(),
      autoIdleEnabled: true
    };
    const snapshot = this.getStatus();
    this.listeners.forEach((cb) => {
      try {
        cb(snapshot);
      } catch {}
    });
  }

  /**
   * Ground-truth version of the currently executing UI bundle.
   */
  public getEffectiveCurrentVersion(): string {
    return environmentService.getVersionInfo().version;
  }

  private async fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: controller.signal
      });
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Fetch remote version manifest with fast timeouts and CORS-safe endpoints first.
   */
  public async fetchRemoteVersionManifest(): Promise<GithubReleaseVersionManifest | null> {
    const cacheBuster = `?t=${Date.now()}`;
    const candidateUrls = [
      `${PRIMARY_PAGES_VERSION_JSON_URL}${cacheBuster}`,
      `${GITHUB_PAGES_VERSION_JSON_URL}${cacheBuster}`,
      `${PRIMARY_RAW_VERSION_JSON_FALLBACK}${cacheBuster}`,
      `${GITHUB_RAW_VERSION_JSON_FALLBACK}${cacheBuster}`
    ];

    // Native apps can also follow direct release redirects if all Pages/Raw mirrors fail
    if (Capacitor.isNativePlatform()) {
      candidateUrls.push(`${PRIMARY_RELEASE_VERSION_JSON_URL}${cacheBuster}`);
    }

    for (const url of candidateUrls) {
      try {
        const response = await this.fetchWithTimeout(url, FETCH_TIMEOUT_MS);
        if (response.ok) {
          const data = await response.json();
          if (data && typeof data.version === 'string' && data.version.trim()) {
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
        // try next mirror
      }
    }
    return null;
  }

  /**
   * Check for updates automatically or manually.
   */
  public async checkForUpdates(options: { silent?: boolean } = {}): Promise<DualOtaStatus> {
    // Watchdog: unlock if a previous check got stuck for more than 45 seconds
    if (this.isChecking && Date.now() - this.checkingStartedAt > CHECK_WATCHDOG_MS) {
      this.isChecking = false;
    }
    if (this.isChecking) return this.getStatus();

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (!options.silent) {
        this.updateStatus({
          state: 'error',
          message: 'لا يوجد اتصال بالإنترنت لفحص التحديثات حالياً'
        });
      }
      return this.getStatus();
    }

    this.isChecking = true;
    this.checkingStartedAt = Date.now();
    const currentVer = this.getEffectiveCurrentVersion();

    if (!options.silent || this.status.state !== 'bundle-ready') {
      this.updateStatus({
        state: 'checking',
        progressPercent: 0,
        message: 'جاري التحقق من توفر تحديثات جديدة...'
      });
    }

    try {
      // 1. Desktop Electron updater trigger
      const winAny = typeof window !== 'undefined' ? (window as any) : {};
      if (winAny.electronAPI && typeof winAny.electronAPI.checkForElectronUpdates === 'function') {
        winAny.electronAPI.checkForElectronUpdates().catch(() => {});
      }

      // 2. Fetch latest version manifest
      const manifest = await this.fetchRemoteVersionManifest();
      this.lastCheckCompletedAt = Date.now();

      if (!manifest) {
        this.isChecking = false;
        if (!options.silent) {
          this.updateStatus({
            state: 'error',
            lastCheckedAt: this.lastCheckCompletedAt,
            message: 'تعذر الوصول إلى خادم التحديثات حالياً، يرجى المحاولة بعد قليل'
          });
        } else if (this.status.state === 'checking') {
          this.updateStatus({
            state: 'idle',
            lastCheckedAt: this.lastCheckCompletedAt,
            message: 'التحديث التلقائي نشط ويعمل بهدوء في الخلفية'
          });
        }
        return this.getStatus();
      }

      const isNewer = VersionControlService.compareVersions(manifest.version, currentVer) > 0;
      const alreadyStagedVer =
        typeof window !== 'undefined' ? localStorage.getItem(STORAGE_STAGED_BUNDLE_VER) : null;
      const alreadyStagedId =
        typeof window !== 'undefined' ? localStorage.getItem(STORAGE_STAGED_BUNDLE_ID) : null;

      if (!isNewer) {
        this.isChecking = false;
        this.updateStatus({
          state: 'up-to-date',
          latestVersion: manifest.version,
          forceFullInstall: false,
          progressPercent: 100,
          releaseNotes: manifest.releaseNotes,
          lastCheckedAt: this.lastCheckCompletedAt,
          message: `التطبيق محدث على أحدث إصدار (v${currentVer})`
        });
        return this.getStatus();
      }

      // 3. Full Package Release Required (`forceFullInstall: true`)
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
          lastCheckedAt: this.lastCheckCompletedAt,
          message: `يتوفر إصدار رئيسي جديد (v${manifest.version}) جاهز للتثبيت`
        });
        this.showFullInstallBanner(manifest);
        unifiedNotificationService
          .deliverLocalNotification({
            id: `ota_full_${manifest.version}`,
            channelId: 'ch_updates',
            audience: 'all',
            title: `يتوفر إصدار جديد (v${manifest.version})`,
            message:
              manifest.releaseNotes?.trim() ||
              `يتوفر إصدار جديد للنظام (v${manifest.version}) جاهز للتنزيل والتثبيت.`,
            severity: 'info'
          })
          .catch(() => {});
        return this.getStatus();
      }

      // 4. Native Android OTA Bundle Download & Idle Auto-Activation
      if (Capacitor.isNativePlatform()) {
        if (alreadyStagedVer === manifest.version && alreadyStagedId) {
          this.isChecking = false;
          this.updateStatus({
            state: 'bundle-ready',
            latestVersion: manifest.version,
            progressPercent: 100,
            pendingBundleId: alreadyStagedId,
            releaseNotes: manifest.releaseNotes,
            lastCheckedAt: this.lastCheckCompletedAt,
            message: `التحديث الجديد (v${manifest.version}) جاهز وسيُفعّل تلقائياً عند السكون`
          });
          if (!options.silent) {
            this.showGentleOtaReadyToast(manifest.version, alreadyStagedId);
          }
          return this.getStatus();
        }

        await this.downloadAndStageCapacitorBundle(manifest, options.silent);
        this.isChecking = false;
        return this.getStatus();
      }

      // 5. Web / PWA: Clear stale SW caches silently & stage for idle auto-refresh
      this.clearWebRuntimeCaches().catch(() => {});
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
        lastCheckedAt: this.lastCheckCompletedAt,
        message: `التحديث الجديد (v${manifest.version}) جاهز وسيُفعّل تلقائياً عند السكون`
      });
      if (!options.silent) {
        this.showGentleOtaReadyToast(manifest.version);
      }
      return this.getStatus();
    } catch (err: any) {
      this.isChecking = false;
      this.lastCheckCompletedAt = Date.now();
      if (!options.silent) {
        this.updateStatus({
          state: 'error',
          lastCheckedAt: this.lastCheckCompletedAt,
          message: err?.message || 'تعذر التحقق من التحديثات حالياً'
        });
      }
      return this.getStatus();
    }
  }

  private async clearWebRuntimeCaches(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => {})));
      }
    } catch {}
  }

  /**
   * Silently download OTA bundle on Android and stage it for automatic activation
   */
  private async downloadAndStageCapacitorBundle(
    manifest: GithubReleaseVersionManifest,
    silent?: boolean
  ): Promise<void> {
    try {
      const isStorePro = unifiedNotificationService.getCurrentApp() === 'store_pro';
      const primaryBundleUrl =
        isStorePro && manifest.customerBundleUrl ? manifest.customerBundleUrl : manifest.bundleUrl;
      const pagesDirectUrl = `${GITHUB_RELEASE_BUNDLE_ZIP_URL}?v=${encodeURIComponent(manifest.version)}`;
      const fallbackBundleUrl = isStorePro
        ? GITHUB_RELEASE_CUSTOMER_BUNDLE_ZIP_URL
        : 'https://github.com/my-jam-pro/my-jam-pro.github.io/releases/latest/download/dist.zip';

      const candidateBundleUrls = Array.from(
        new Set(
          isStorePro
            ? [primaryBundleUrl, fallbackBundleUrl, pagesDirectUrl]
            : [pagesDirectUrl, primaryBundleUrl, fallbackBundleUrl]
        ).values()
      ).filter(Boolean);

      this.updateStatus({
        state: 'downloading-bundle',
        latestVersion: manifest.version,
        progressPercent: 5,
        releaseNotes: manifest.releaseNotes,
        bundleUrl: candidateBundleUrls[0],
        message: `جاري تنزيل التحديث الجديد (v${manifest.version}) في الخلفية...`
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
        throw lastErr || new Error('تعذر تنزيل التحديث حالياً');
      }

      // Stage for next open AND prepare for idle auto-activation
      await CapacitorUpdater.next({ id: bundle.id });
      localStorage.setItem(STORAGE_STAGED_BUNDLE_VER, manifest.version);
      localStorage.setItem(STORAGE_STAGED_BUNDLE_ID, bundle.id);

      this.updateStatus({
        state: 'bundle-ready',
        latestVersion: manifest.version,
        progressPercent: 100,
        pendingBundleId: bundle.id,
        releaseNotes: manifest.releaseNotes,
        lastCheckedAt: this.lastCheckCompletedAt,
        message: `تم تنزيل التحديث (v${manifest.version}) وسيُفعّل تلقائياً عند السكون`
      });

      if (!silent) {
        this.showGentleOtaReadyToast(manifest.version, bundle.id);
      }

      unifiedNotificationService
        .deliverLocalNotification({
          id: `ota_bundle_${manifest.version}`,
          channelId: 'ch_updates',
          audience: 'all',
          title: `تم تجهيز التحديث الجديد (v${manifest.version})`,
          message: 'سيتم تفعيل التحديث تلقائياً أثناء وقت السكون دون مقاطعة عملك.',
          severity: 'success'
        })
        .catch(() => {});
    } catch (err: any) {
      console.warn('[OTA] Background Capacitor bundle download failed:', err);
      this.updateStatus({
        state: 'error',
        lastCheckedAt: this.lastCheckCompletedAt,
        message: 'تعذر تنزيل التحديث حالياً، سيعاود التطبيق المحاولة تلقائياً'
      });
    }
  }

  /**
   * Activate staged update immediately (called automatically during idle time or manually by user)
   */
  public async applyStagedUpdateImmediately(): Promise<void> {
    if (this.isApplyingUpdate) return;
    this.isApplyingUpdate = true;

    const stagedId =
      this.status.pendingBundleId ||
      (typeof window !== 'undefined' ? localStorage.getItem(STORAGE_STAGED_BUNDLE_ID) : null);

    if (Capacitor.isNativePlatform() && stagedId) {
      try {
        await CapacitorUpdater.set({ id: stagedId });
        return;
      } catch (err) {
        console.warn('[OTA] CapacitorUpdater.set notice:', err);
        this.isApplyingUpdate = false;
        return;
      }
    }

    if (typeof window !== 'undefined') {
      await this.clearWebRuntimeCaches().catch(() => {});
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('v', this.status.latestVersion || String(Date.now()));
        window.location.replace(url.toString());
      } catch {
        window.location.reload();
      }
    }
  }

  /**
   * Non-intrusive Arabic toast notification when user checks manually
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
    title.textContent = `تم تجهيز التحديث الجديد (v${version})`;

    const subtitle = document.createElement('div');
    subtitle.className = 'text-[11px] text-slate-300';
    subtitle.textContent = 'سيُفعّل تلقائياً أثناء وقت السكون أو يمكنك تفعيله الآن.';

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
    closeBtn.textContent = 'تلقائياً';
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
    }, 12000);
  }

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

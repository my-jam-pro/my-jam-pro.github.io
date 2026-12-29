import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShieldAlert,
  Download,
  RefreshCw,
  Smartphone,
  Monitor,
  Sparkles,
  X,
  CheckCircle2,
  Globe,
  ArrowUpRight,
  Send,
  MessageCircle,
  Video,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { VersionControlService, VersionCheckResult } from '../services/versionControlService';
import { environmentService } from '../services/environmentService';
import { performPreUpdateLocalBackup, getBackupScheduleConfig } from '../services/backupService';
import { useAppLinks, OFFICIAL_PROJECT_LINKS } from '../services/appLinksService';

export default function AppVersionEnforcerModal() {
  const [versionStatus, setVersionStatus] = useState<VersionCheckResult | null>(null);
  const [isChecking, setIsChecking] = useState(true);
  const [isDismissed, setIsDismissed] = useState(false);
  const [preUpdateBackupDone, setPreUpdateBackupDone] = useState(false);
  const [isBackingUpForUpdate, setIsBackingUpForUpdate] = useState(false);
  const [showOfficialChannelsMenu, setShowOfficialChannelsMenu] = useState(false);
  const currentLocalVersion = environmentService.getVersionInfo().version;
  const { links: officialLinks } = useAppLinks();

  const officialChannels = [
    {
      id: 'whatsapp',
      label: 'قناة ومجموعة واتساب الرسمية',
      desc: 'متابعة التحديثات والدعم المباشر عبر واتساب',
      url: officialLinks.whatsappChannelUrl || OFFICIAL_PROJECT_LINKS.whatsapp,
      icon: MessageCircle,
      colorClass: 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300',
    },
    {
      id: 'telegram',
      label: 'قناة تيليجرام الرسمية',
      desc: 'تنزيل أحدث ملفات APK و EXE مباشرة من تيليجرام',
      url: officialLinks.telegramChannelUrl || OFFICIAL_PROJECT_LINKS.telegram,
      icon: Send,
      colorClass: 'bg-sky-500/15 hover:bg-sky-500/25 border-sky-500/40 text-sky-300',
    },
    {
      id: 'facebook',
      label: 'صفحة فيسبوك الرسمية',
      desc: 'أخبار وإصدارات وعروض JAM System Pro',
      url: officialLinks.facebookPageUrl || OFFICIAL_PROJECT_LINKS.facebook,
      icon: Globe,
      colorClass: 'bg-blue-500/15 hover:bg-blue-500/25 border-blue-500/40 text-blue-300',
    },
    {
      id: 'youtube',
      label: 'قناة يوتيوب الرسمية للشروحات',
      desc: 'شروحات الفيديو التفصيلية لكافة مميزات النظام',
      url: officialLinks.youtubeTutorialsUrl || OFFICIAL_PROJECT_LINKS.youtube,
      icon: Video,
      colorClass: 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/40 text-rose-300',
    },
  ];

  const triggerUpdateSafetyBackup = async (targetVer: string, forceDownload = false) => {
    const activeShopId = localStorage.getItem('jam_active_shop_id') || 'master';
    const cfg = getBackupScheduleConfig(activeShopId);
    if (!cfg.backupOnSystemUpdate && !forceDownload) return;
    setIsBackingUpForUpdate(true);
    try {
      const ok = await performPreUpdateLocalBackup(activeShopId, targetVer, forceDownload);
      if (ok) setPreUpdateBackupDone(true);
    } catch (e) {
      console.warn('Pre-update backup warning:', e);
    } finally {
      setIsBackingUpForUpdate(false);
    }
  };

  const applyVersionResult = (res: VersionCheckResult) => {
    if (!res) return;

    const liveLocalVer = environmentService.getVersionInfo().version;
    const isAlreadyUpToDate =
      VersionControlService.compareVersions(liveLocalVer, res.latestVersion) >= 0 &&
      VersionControlService.compareVersions(liveLocalVer, res.minSupportedVersion) >= 0;

    if (isAlreadyUpToDate) {
      setIsDismissed(true);
      setVersionStatus({
        ...res,
        isSupported: true,
        requiresUpdate: false,
        isForceUpdate: false
      });
      setIsChecking(false);
      return;
    }

    if (res.isForceUpdate || res.requiresUpdate) {
      triggerUpdateSafetyBackup(res.latestVersion || 'latest', false);
    }

    // ⚠️ Mandatory Stop of Old Versions: NEVER allow dismissal or snooze when isForceUpdate is true!
    if (res.isForceUpdate) {
      try {
        localStorage.removeItem('jam_snoozed_update_until');
        localStorage.removeItem('jam_dismissed_update_version');
        localStorage.removeItem('jam_installed_update_version');
      } catch {}
      setIsDismissed(false);
      setVersionStatus(res);
      setIsChecking(false);
      return;
    }

    if (typeof window !== 'undefined') {
      const dismissedVer = localStorage.getItem('jam_dismissed_update_version');
      const installedVer = localStorage.getItem('jam_installed_update_version');
      const snoozedUntilStr = localStorage.getItem('jam_snoozed_update_until');
      const snoozedUntil = snoozedUntilStr ? parseInt(snoozedUntilStr, 10) : 0;
      const now = Date.now();

      if (snoozedUntil > now) {
        setIsDismissed(true);
        setVersionStatus(res);
        setIsChecking(false);
        return;
      }

      if (installedVer && VersionControlService.compareVersions(installedVer, res.latestVersion) >= 0) {
        setIsDismissed(true);
        setVersionStatus(res);
        setIsChecking(false);
        return;
      }

      if (dismissedVer && dismissedVer === res.latestVersion) {
        setIsDismissed(true);
        setVersionStatus(res);
        setIsChecking(false);
        return;
      }
    }

    setVersionStatus(res);
    setIsChecking(false);
  };

  const performCheck = async () => {
    setIsChecking(true);
    try {
      const res = await VersionControlService.checkAppVersion();
      applyVersionResult(res);
    } catch (e) {
      console.error('Failed version check:', e);
      setIsChecking(false);
    }
  };

  useEffect(() => {
    performCheck();
    const unsub = VersionControlService.subscribeToVersionEnforcement((liveRes) => {
      applyVersionResult(liveRes);
    });

    const handleDualOtaFullInstall = (event: Event) => {
      const customEvt = event as CustomEvent;
      const manifest = customEvt?.detail;
      if (manifest && manifest.version) {
        applyVersionResult({
          currentVersion: currentLocalVersion,
          latestVersion: manifest.version,
          minSupportedVersion: manifest.version,
          isSupported: false,
          requiresUpdate: true,
          isForceUpdate: Boolean(manifest.forceFullInstall),
          releaseNotes:
            manifest.releaseNotes ||
            'تحديث حزمة نظام كاملة (Full APK / EXE Release) مطلوب من مستودع التحديثات الرسمي.',
          updateUrlApk: manifest.apkUrl,
          updateUrlExe: manifest.exeUrl
        });
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('jam-dual-ota-full-install', handleDualOtaFullInstall);
    }

    return () => {
      unsub();
      if (typeof window !== 'undefined') {
        window.removeEventListener('jam-dual-ota-full-install', handleDualOtaFullInstall);
      }
    };
  }, []);

  const handleMarkAsInstalled = () => {
    if (versionStatus?.isForceUpdate) return;
    if (typeof window !== 'undefined' && versionStatus) {
      try {
        const targetVer = versionStatus.latestVersion || currentLocalVersion;
        triggerUpdateSafetyBackup(targetVer, false);
        localStorage.setItem('jam_installed_update_version', targetVer);
        localStorage.setItem('jam_dismissed_update_version', targetVer);
        localStorage.removeItem('jam_snoozed_update_until');
        window.dispatchEvent(new Event('storage'));
      } catch (e) {}
    }
    setIsDismissed(true);
  };

  const handleSnooze = (days: number = 7) => {
    if (versionStatus?.isForceUpdate) return;
    if (typeof window !== 'undefined' && versionStatus) {
      try {
        const targetVer = versionStatus.latestVersion || currentLocalVersion;
        const snoozeUntil = Date.now() + days * 24 * 60 * 60 * 1000;
        localStorage.setItem('jam_snoozed_update_until', snoozeUntil.toString());
        localStorage.setItem('jam_dismissed_update_version', targetVer);
      } catch (e) {}
    }
    setIsDismissed(true);
  };

  if (isChecking || !versionStatus || (isDismissed && !versionStatus.isForceUpdate)) {
    return null;
  }

  const isCustomerStoreProVariant =
    environmentService.isCustomerAppVariant() ||
    (typeof window !== 'undefined' &&
      (window.location.pathname.startsWith('/portal') ||
        window.location.pathname.startsWith('/order') ||
        window.location.pathname.startsWith('/shop') ||
        window.location.pathname.startsWith('/store') ||
        window.location.pathname.startsWith('/self-order') ||
        window.location.pathname.startsWith('/cp')));

  const isMobileRuntime =
    typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  const apkDownloadUrl = isCustomerStoreProVariant
    ? OFFICIAL_PROJECT_LINKS.customerApkDirectUrl
    : versionStatus.updateUrlApk || OFFICIAL_PROJECT_LINKS.merchantApkDirectUrl;
  const customerApkDownloadUrl = OFFICIAL_PROJECT_LINKS.customerApkDirectUrl;
  const exeDownloadUrl =
    versionStatus.updateUrlExe || OFFICIAL_PROJECT_LINKS.desktopExeDirectUrl;
  const showDesktopExeButton = !isCustomerStoreProVariant && !isMobileRuntime;

  const renderOfficialChannelsDropdown = () => (
    <div className="bg-slate-950/95 border border-amber-500/40 rounded-2xl p-3 space-y-2 shadow-2xl">
      <div className="flex items-center justify-between pb-1.5 border-b border-white/10">
        <span className="text-xs font-black text-amber-300">
          قنوات ومجموعات البرنامج الرسمية للتحديث والتنزيل:
        </span>
        <button
          type="button"
          onClick={() => setShowOfficialChannelsMenu(false)}
          className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {officialChannels.map((ch) => {
          const IconComp = ch.icon;
          return (
            <a
              key={ch.id}
              href={ch.url}
              target="_blank"
              rel="noreferrer"
              onClick={() => triggerUpdateSafetyBackup(versionStatus.latestVersion || 'latest', false)}
              className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-all active:scale-95 cursor-pointer ${ch.colorClass}`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <IconComp className="w-4 h-4 shrink-0" />
                <div className="min-w-0 text-right">
                  <div className="text-xs font-black truncate">{ch.label}</div>
                  <div className="text-[10px] opacity-80 truncate">{ch.desc}</div>
                </div>
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </a>
          );
        })}
      </div>
    </div>
  );

  // Case 1: Mandatory Force Update Required (Previous Version Stopped)
  if (versionStatus.isForceUpdate) {
    return (
      <div className="fixed inset-0 z-[999999] bg-slate-950/98 backdrop-blur-2xl flex items-center justify-center p-4 dir-rtl text-right font-sans select-none overflow-y-auto">
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="max-w-xl w-full bg-slate-900 border-2 border-rose-500/70 rounded-3xl p-6 sm:p-8 shadow-2xl shadow-rose-950/80 text-slate-100 space-y-5 relative overflow-hidden my-auto"
        >
          {/* Top Decorative Glow */}
          <div className="absolute top-0 right-0 left-0 h-2.5 bg-gradient-to-r from-rose-600 via-amber-400 to-rose-600" />

          {/* Header */}
          <div className="flex items-start gap-4">
            <div className="p-3.5 bg-rose-500/15 border border-rose-500/40 rounded-2xl text-rose-400 shrink-0">
              <ShieldAlert className="w-10 h-10 animate-pulse" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/40">
                  ⛔ تم إيقاف النسخ السابقة — تحديث إلزامي مطلوب
                </span>
                <span className="text-xs text-slate-400 font-mono">نسختك: v{currentLocalVersion}</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-white leading-snug">
                تم إيقاف العمل بالنسخة السابقة • يرجى التحديث للإصدار v{versionStatus.latestVersion}
              </h2>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed bg-rose-950/35 p-4 rounded-xl border border-rose-500/30 font-bold">
            حرصاً على <strong>حماية حساباتك وأموالك وتأمين بوابة الدخول</strong>، تم إيقاف كافة النسخ السابقة وإطلاق الإصدار المؤمّن بالكامل <strong>v{versionStatus.latestVersion}</strong>. يرجى تنزيل التحديث الجديد أو اختيار إحدى القنوات الرسمية لمتابعة العمل (كافة بياناتك محفوظة بالكامل).
          </p>

          {/* Pre-Update Local Backup Assurance Banner */}
          <div className="flex items-center justify-between gap-2 bg-emerald-950/40 border border-emerald-500/30 rounded-xl px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-2 text-emerald-300 font-bold">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                {isBackingUpForUpdate
                  ? 'جاري حفظ نسخة احتياطية محلية إضافية تلقائياً قبل التحديث...'
                  : preUpdateBackupDone
                  ? 'تم حفظ نسخة احتياطية محلية إضافية ومشفرة تلقائياً لحماية بياناتك قبل التحديث'
                  : 'الحماية التلقائية مفعلة: يتم حفظ نسخة محلية إضافية عند تحديث النظام'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => triggerUpdateSafetyBackup(versionStatus.latestVersion || 'latest', true)}
              className="px-2.5 py-1 bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-200 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer"
            >
              تنزيل النسخة الاحتياطية
            </button>
          </div>

          {/* Version Stats */}
          <div className="grid grid-cols-2 gap-3 bg-slate-950/80 p-3.5 rounded-xl border border-slate-800 text-xs">
            <div>
              <span className="text-slate-400 block">إصدارك الحالي (متوقف):</span>
              <strong className="text-rose-400 font-mono text-sm">v{currentLocalVersion}</strong>
            </div>
            <div>
              <span className="text-slate-400 block">الإصدار الإلزامي المطلوب:</span>
              <strong className="text-emerald-400 font-mono text-sm">v{versionStatus.latestVersion}</strong>
            </div>
          </div>

          {/* Release Notes */}
          {versionStatus.releaseNotes && (
            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>مميزات وإصلاحات التحديث الجديد:</span>
              </div>
              <div className="text-xs text-slate-300 bg-slate-950/40 p-3 rounded-xl border border-slate-800 max-h-24 overflow-y-auto whitespace-pre-line">
                {versionStatus.releaseNotes}
              </div>
            </div>
          )}

          {/* Primary Action: Official Channels Menu + Direct APK & EXE Buttons */}
          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowOfficialChannelsMenu((prev) => !prev)}
              className="w-full flex items-center justify-center gap-2.5 p-4 bg-gradient-to-r from-[#DEB238] via-[#F2C94C] to-[#DEB238] hover:brightness-105 text-slate-950 rounded-xl text-sm font-black shadow-xl shadow-amber-500/25 transition-all active:scale-95 cursor-pointer"
            >
              <Globe className="w-5 h-5" />
              <span>🌐 فتح الموقع الرسمي للتحديث والتنزيل</span>
              {showOfficialChannelsMenu ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {showOfficialChannelsMenu && renderOfficialChannelsDropdown()}

            {isCustomerStoreProVariant ? (
              <a
                href={customerApkDownloadUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => triggerUpdateSafetyBackup(versionStatus.latestVersion || 'latest', false)}
                className="w-full flex items-center justify-center gap-2 p-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-black shadow-lg transition-all active:scale-95 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>تنزيل تحديث تطبيق الزبائن (Store-Pro APK)</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            ) : (
              <>
                <div className={`grid grid-cols-1 ${showDesktopExeButton ? 'sm:grid-cols-2' : ''} gap-2.5`}>
                  {/* Merchant Android APK Link */}
                  <a
                    href={apkDownloadUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => triggerUpdateSafetyBackup(versionStatus.latestVersion || 'latest', false)}
                    className="flex items-center justify-center gap-2 p-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-black shadow-lg transition-all active:scale-95 cursor-pointer"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>تنزيل تطبيق التجار (Jam-Store APK)</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </a>

                  {/* Windows EXE Link (Desktop only) */}
                  {showDesktopExeButton && (
                    <a
                      href={exeDownloadUrl}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => triggerUpdateSafetyBackup(versionStatus.latestVersion || 'latest', false)}
                      className="flex items-center justify-center gap-2 p-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-black shadow-lg transition-all active:scale-95 cursor-pointer"
                    >
                      <Monitor className="w-4 h-4" />
                      <span>تنزيل نسخة الكمبيوتر (Windows EXE)</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                <a
                  href={customerApkDownloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full flex items-center justify-center gap-2 p-3 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 rounded-xl text-xs font-black transition-all cursor-pointer"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>تنزيل تطبيق الزبائن والمواطنين (Store-Pro APK)</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              </>
            )}

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تحديث الصفحة / إعادة التحقق بعد التثبيت</span>
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // Case 2: Optional Update Notification Banner (Current < Latest, but >= Min and not mandatory)
  if (versionStatus.requiresUpdate) {
    return (
      <AnimatePresence>
        <motion.div
          initial={{ y: -50, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -50, opacity: 0 }}
          className="fixed top-3 right-3 left-3 z-[9999] max-w-4xl mx-auto bg-gradient-to-r from-cyan-900/95 via-slate-900/95 to-blue-900/95 border border-cyan-500/40 backdrop-blur-md rounded-2xl p-4 shadow-2xl text-slate-100 dir-rtl text-right font-sans space-y-3"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-cyan-500/20 rounded-xl text-cyan-400 border border-cyan-500/30 shrink-0">
                <Sparkles className="w-5 h-5 animate-bounce" />
              </div>
              <div className="text-xs space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-white text-sm">يتوفر تحديث جديد للبرنامج (v{versionStatus.latestVersion})</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    نسختك الحالية v{currentLocalVersion}
                  </span>
                </div>
                <p className="text-slate-300 line-clamp-1">
                  {versionStatus.releaseNotes || 'تحديثات هامة لتحسين السرعة والأمان المحاسبي والعزل.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto flex-wrap">
              <button
                type="button"
                onClick={() => setShowOfficialChannelsMenu((prev) => !prev)}
                className="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs rounded-xl flex items-center gap-1 shadow-md transition-all cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>فتح الموقع الرسمي للتحديث والتنزيل</span>
                {showOfficialChannelsMenu ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              <a
                href={apkDownloadUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1 shadow-md transition-all cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isCustomerStoreProVariant ? 'تحديث Store pro (APK)' : 'APK'}</span>
              </a>

              {showDesktopExeButton && (
                <a
                  href={exeDownloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl flex items-center gap-1 shadow-md transition-all cursor-pointer"
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>EXE</span>
                </a>
              )}

              <button
                type="button"
                onClick={handleMarkAsInstalled}
                className="px-2.5 py-1.5 bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-300 border border-emerald-500/40 text-xs font-bold rounded-xl flex items-center gap-1 transition-all cursor-pointer"
                title="تأكيد التثبيت وعدم التنبيه مرة أخرى"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>تم التثبيت</span>
              </button>

              <button
                type="button"
                onClick={() => handleSnooze(7)}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-all cursor-pointer"
                title="إغلاق التنبيه نهائياً لهذا الإصدار"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {showOfficialChannelsMenu && renderOfficialChannelsDropdown()}
        </motion.div>
      </AnimatePresence>
    );
  }

  return null;
}

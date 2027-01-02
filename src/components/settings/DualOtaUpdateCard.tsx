import React, { useEffect, useState } from 'react';
import {
  RefreshCw,
  CheckCircle2,
  Download,
  Sparkles,
  Smartphone,
  Monitor,
  AlertCircle,
  Cloud
} from 'lucide-react';
import { dualOtaUpdateService, DualOtaStatus } from '../../services/dualOtaUpdateService';

export default function DualOtaUpdateCard() {
  const [otaStatus, setOtaStatus] = useState<DualOtaStatus>(() =>
    dualOtaUpdateService.getStatus()
  );

  useEffect(() => {
    dualOtaUpdateService.init().catch(() => {});
    const unsubscribe = dualOtaUpdateService.subscribe((nextStatus) => {
      setOtaStatus(nextStatus);
    });
    return () => unsubscribe();
  }, []);

  const isCheckingOrDownloading =
    otaStatus.state === 'checking' ||
    otaStatus.state === 'downloading-bundle' ||
    otaStatus.state === 'electron-updating';

  const handleManualCheck = async () => {
    await dualOtaUpdateService.checkForUpdates({ silent: false });
  };

  const handleApplyNow = async () => {
    await dualOtaUpdateService.applyStagedUpdateImmediately();
  };

  return (
    <div
      dir="rtl"
      className="bg-white dark:bg-navy-800 p-5 md:p-6 rounded-3xl border border-amber-500/30 dark:border-amber-500/25 shadow-lg space-y-4"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center shrink-0">
            <Cloud className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-base md:text-lg font-black text-navy-900 dark:text-white">
                تحديثات النظام التلقائية
              </h4>
              <span className="px-2.5 py-0.5 rounded-lg text-xs font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 font-mono">
                الإصدار الحالي: v{otaStatus.currentVersion}
              </span>
              {otaStatus.latestVersion && otaStatus.latestVersion !== otaStatus.currentVersion && (
                <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 font-mono">
                  الإصدار الجديد: v{otaStatus.latestVersion}
                </span>
              )}
              <span className="px-2.5 py-0.5 rounded-lg text-[11px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-300 border border-sky-500/25">
                التحديث التلقائي عند السكون: نشط
              </span>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 font-bold">
              يفحص التطبيق التحديثات تلقائياً في الخلفية ويُفعّلها بهدوء أثناء وقت السكون دون مقاطعة عملك.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {otaStatus.state === 'bundle-ready' && (
            <button
              type="button"
              onClick={handleApplyNow}
              className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-2 shadow-md transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>تفعيل الآن (v{otaStatus.latestVersion})</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleManualCheck}
            disabled={isCheckingOrDownloading}
            className="px-5 py-2.5 rounded-2xl bg-brand-primary hover:opacity-95 disabled:opacity-60 text-white text-xs md:text-sm font-black flex items-center gap-2 shadow-md transition-all cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${isCheckingOrDownloading ? 'animate-spin' : ''}`} />
            <span>{isCheckingOrDownloading ? 'جاري التحقق...' : 'تحقق الآن'}</span>
          </button>
        </div>
      </div>

      {/* Live Status & Progress Bar */}
      <div className="bg-gray-50 dark:bg-navy-900/90 rounded-2xl p-3.5 border border-gray-200/70 dark:border-navy-700 space-y-2.5">
        <div className="flex items-center justify-between gap-2 text-xs font-bold">
          <div className="flex items-center gap-2">
            {(otaStatus.state === 'up-to-date' || otaStatus.state === 'idle') && (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            )}
            {otaStatus.state === 'bundle-ready' && (
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            )}
            {(otaStatus.state === 'error' || otaStatus.state === 'full-install-required') && (
              <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
            )}
            {isCheckingOrDownloading && (
              <RefreshCw className="w-4 h-4 text-amber-500 animate-spin shrink-0" />
            )}
            <span className="text-navy-900 dark:text-slate-200">{otaStatus.message}</span>
          </div>

          {(otaStatus.state === 'downloading-bundle' ||
            otaStatus.state === 'electron-updating' ||
            otaStatus.state === 'bundle-ready') && (
            <span className="font-mono font-black text-amber-500">
              {Math.round(otaStatus.progressPercent)}%
            </span>
          )}
        </div>

        {(otaStatus.state === 'downloading-bundle' ||
          otaStatus.state === 'electron-updating') && (
          <div className="w-full h-2.5 bg-gray-200 dark:bg-navy-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-emerald-500 transition-all duration-300"
              style={{ width: `${Math.max(4, Math.min(100, otaStatus.progressPercent))}%` }}
            />
          </div>
        )}

        {otaStatus.state === 'full-install-required' && (
          <div className="flex items-center gap-2 pt-1 flex-wrap">
            <a
              href={
                otaStatus.apkUrl ||
                'https://github.com/my-jam-pro/my-jam-pro.github.io/releases/latest/download/Jam-Store.apk'
              }
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>تحديث تطبيق التجار</span>
            </a>
            <a
              href={
                otaStatus.customerApkUrl ||
                'https://github.com/my-jam-pro/my-jam-pro.github.io/releases/latest/download/Store-Pro.apk'
              }
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تحديث تطبيق الزبائن</span>
            </a>
            <a
              href={
                otaStatus.exeUrl ||
                'https://github.com/my-jam-pro/my-jam-pro.github.io/releases/latest/download/Jam-Store-Setup.exe'
              }
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black flex items-center gap-1.5"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>تحديث نسخة الكمبيوتر</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

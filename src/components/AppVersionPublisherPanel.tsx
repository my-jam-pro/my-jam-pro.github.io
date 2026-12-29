import React, { useState, useEffect } from 'react';
import {
  Rocket,
  Save,
  RefreshCw,
  Smartphone,
  Monitor,
  Globe,
  ShieldAlert,
  CheckCircle2,
  Sparkles,
  Code,
  Zap,
  Lock
} from 'lucide-react';
import { VersionControlService, VersionCheckResult } from '../services/versionControlService';
import { environmentService } from '../services/environmentService';
import { liveHotFixEngine } from '../services/LiveHotFixEngine';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import LiveHotFixPublisherModal from './LiveHotFixPublisherModal';

export default function AppVersionPublisherPanel() {
  const localVersionInfo = environmentService.getVersionInfo();
  const [latestVersion, setLatestVersion] = useState(localVersionInfo.version);
  const [minSupportedVersion, setMinSupportedVersion] = useState(localVersionInfo.minSupported);
  const [isForceUpdate, setIsForceUpdate] = useState(false);
  const [releaseNotes, setReleaseNotes] = useState(
    `✅ الإصدار الرسمي v${localVersionInfo.version} إصلاح التحديث: توحيد قراءة رقم الإصدار وإصلاح التحديث الهوائي.`
  );
  const [updateUrlApk, setUpdateUrlApk] = useState(
    'https://github.com/a777503191-web/Nambar1-Releases/releases/latest/download/Jam-Store.apk'
  );
  const [updateUrlExe, setUpdateUrlExe] = useState(
    'https://github.com/a777503191-web/Nambar1-Releases/releases/latest/download/Jam-Store-Setup.exe'
  );
  const [updateUrlWeb, setUpdateUrlWeb] = useState(
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://ais-pre-cpravmzzzjg3jsiayido7z-320469830981.europe-west1.run.app'
  );

  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [currentStatus, setCurrentStatus] = useState<VersionCheckResult | null>(null);
  const [isHotFixModalOpen, setIsHotFixModalOpen] = useState(false);

  const fetchServerConfig = async () => {
    const res = await VersionControlService.checkAppVersion();
    setCurrentStatus(res);
    if (res) {
      setLatestVersion(res.latestVersion || localVersionInfo.version);
      setMinSupportedVersion(res.minSupportedVersion || localVersionInfo.minSupported);
      setIsForceUpdate(res.isForceUpdate !== undefined ? res.isForceUpdate : false);
      setReleaseNotes(res.releaseNotes || '');
      if (res.updateUrlApk) setUpdateUrlApk(res.updateUrlApk);
      if (res.updateUrlExe) setUpdateUrlExe(res.updateUrlExe);
      if (res.updateUrlWeb) setUpdateUrlWeb(res.updateUrlWeb);
    }
  };

  useEffect(() => {
    fetchServerConfig();
  }, []);

  const [isQuickPushing, setIsQuickPushing] = useState(false);

  const broadcastVersionEnforcement = async (
    targetLatest: string,
    targetMin: string,
    forceMandatory: boolean
  ) => {
    const nowIso = new Date().toISOString();
    const customerApkUrl = 'https://github.com/a777503191-web/Nambar1-Releases/releases/latest/download/Store-Pro.apk';

    const success = await VersionControlService.updateServerVersionConfig({
      latestVersion: targetLatest,
      minSupportedVersion: targetMin,
      isForceUpdate: forceMandatory,
      releaseNotes,
      updateUrlApk,
      updateUrlExe,
      updateUrlWeb,
    });

    await setDoc(
      doc(db, 'settings', 'app_config'),
      {
        latestVersion: targetLatest,
        latestVersion_apk: targetLatest,
        latestVersion_exe: targetLatest,
        latestVersion_web: targetLatest,
        minSupportedVersion: targetMin,
        isMandatory: forceMandatory,
        isMandatory_apk: forceMandatory,
        isMandatory_exe: forceMandatory,
        isMandatory_web: forceMandatory,
        whatsNew: releaseNotes,
        whatsNew_apk: releaseNotes,
        whatsNew_exe: releaseNotes,
        whatsNew_web: releaseNotes,
        updateUrl: updateUrlWeb,
        updateUrl_apk: updateUrlApk,
        updateUrl_exe: updateUrlExe,
        updateUrl_web: updateUrlWeb,
        mobileDownloadUrl: updateUrlApk,
        desktopDownloadUrl: updateUrlExe,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    if (forceMandatory) {
      const legacyStopScript = `(function(){try{var v=window.__JAM_APP_VERSION__||localStorage.getItem('jam_app_binary_version')||'1.0.5';var p1=String(v).split('.').map(function(n){return parseInt(n,10)||0;});var p2=String('${targetMin}').split('.').map(function(n){return parseInt(n,10)||0;});var isBelow=false;for(var i=0;i<Math.max(p1.length,p2.length);i++){if((p1[i]||0)<(p2[i]||0)){isBelow=true;break;}if((p1[i]||0)>(p2[i]||0)){break;}}if(!isBelow){var el=document.getElementById('jam-mandatory-v105-lock-overlay');if(el)el.remove();return;}try{localStorage.removeItem('jam_snoozed_update_until');localStorage.removeItem('jam_ota_snooze_until');localStorage.removeItem('jam_dismissed_update_version');localStorage.removeItem('jam_installed_update_version');}catch(_){}if(document.getElementById('jam-mandatory-v105-lock-overlay'))return;var d=document.createElement('div');d.id='jam-mandatory-v105-lock-overlay';d.setAttribute('dir','rtl');d.style.cssText='position:fixed;inset:0;z-index:2147483647;background:rgba(2,6,23,0.98);backdrop-filter:blur(16px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif;color:#fff;text-align:right;user-select:none;';d.innerHTML='<div style="max-width:540px;width:100%;background:#0f172a;border:2px solid #f43f5e;border-radius:24px;padding:26px;box-shadow:0 25px 50px -12px rgba(244,63,94,0.45);"><div style="display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(244,63,94,0.2);color:#fda4af;font-size:12px;font-weight:900;margin-bottom:10px;">⛔ تم إيقاف النسخ السابقة — تحديث إلزامي مطلوب</div><h2 style="font-size:20px;font-weight:900;margin:0 0 10px 0;color:#fff;">تم إيقاف العمل بالنسخة السابقة • يرجى التحديث للإصدار v${targetLatest}</h2><p style="font-size:13px;line-height:1.7;color:#cbd5e1;margin:0 0 16px 0;font-weight:700;">تم إيقاف جميع النسخ السابقة وإطلاق الإصدار المؤمّن v${targetLatest}. يرجى فتح الموقع الرسمي أو تنزيل التحديث الجديد الآن لمتابعة العمل (جميع بياناتك محفوظة).</p><div style="display:grid;gap:10px;"><a href="${updateUrlWeb}" target="_blank" rel="noreferrer" style="display:block;text-align:center;padding:14px;border-radius:14px;background:linear-gradient(135deg,#DEB238,#F2C94C);color:#0f172a;font-weight:900;font-size:15px;text-decoration:none;">🌐 فتح الموقع الرسمي للتحديث والتنزيل</a><a href="${updateUrlApk}" target="_blank" rel="noreferrer" style="display:block;text-align:center;padding:13px;border-radius:14px;background:#059669;color:#fff;font-weight:900;font-size:14px;text-decoration:none;">📱 تنزيل تحديث تطبيق التجار (Jam-Store.apk v${targetLatest})</a><a href="${updateUrlExe}" target="_blank" rel="noreferrer" style="display:block;text-align:center;padding:13px;border-radius:14px;background:#2563eb;color:#fff;font-weight:900;font-size:14px;text-decoration:none;">💻 تنزيل تحديث نسخة الكمبيوتر (Jam-Store-Setup.exe v${targetLatest})</a><a href="${customerApkUrl}" target="_blank" rel="noreferrer" style="display:block;text-align:center;padding:11px;border-radius:14px;background:rgba(245,158,11,0.18);border:1px solid rgba(245,158,11,0.4);color:#fcd34d;font-weight:900;font-size:13px;text-decoration:none;">📱 تنزيل تحديث تطبيق الزبائن (Store-Pro.apk v${targetLatest})</a></div></div>';document.body.appendChild(d);}catch(_){}})();`;

      await setDoc(
        doc(db, 'emergency_hotfixes', 'global_patch'),
        {
          patchId: `force_stop_legacy_below_${targetMin.replace(/\./g, '_')}`,
          version: targetLatest,
          timestamp: nowIso,
          title: `⛔ إيقاف النسخ السابقة والترقية الإلزامية للإصدار المؤمّن v${targetLatest}`,
          description: releaseNotes,
          isMandatory: true,
          active: true,
          forceReload: false,
          dynamicBundleCode: legacyStopScript,
        },
        { merge: true }
      );
    }

    return success;
  };

  const handleStopAllPreviousVersionsNow = async () => {
    setIsSaving(true);
    setSaveStatus(null);
    try {
      const targetVer = latestVersion || localVersionInfo.version;
      setMinSupportedVersion(targetVer);
      setIsForceUpdate(true);
      await broadcastVersionEnforcement(targetVer, targetVer, true);
      setSaveStatus({
        type: 'success',
        message: `⛔ تم إيقاف كافة النسخ السابقة الأقدم من (v${targetVer}) فوراً! سيظهر لجميع المستخدمين على النسخ القديمة نافذة التحديث الإلزامي مع زر فتح الموقع الرسمي للتنزيل.`,
      });
      fetchServerConfig();
    } catch (err: any) {
      setSaveStatus({
        type: 'error',
        message: err?.message || 'تعذر إيقاف النسخ السابقة. تحقق من الاتصال بالإنترنت.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleQuickPushAll = async () => {
    setIsQuickPushing(true);
    setSaveStatus(null);
    try {
      const res = await liveHotFixEngine.quickPushCurrentState(
        `تحديث شامل فوري v${latestVersion}`,
        releaseNotes
      );
      if (res.success) {
        setSaveStatus({
          type: 'success',
          message: `⚡ تم دفع التحديثات بنجاح خلال (${res.durationMs}ms)! تم بث التحديث فورياً لكافة أجهزة وتطبيقات العملاء والمحلات (APK / EXE / Web).`,
        });
        fetchServerConfig();
      } else {
        setSaveStatus({
          type: 'error',
          message: res.errorMessage || 'فشل دفع التحديث الفوري. يرجى التحقق من الاتصال.',
        });
      }
    } catch (err: any) {
      setSaveStatus({
        type: 'error',
        message: err?.message || 'تعذر استكمال الدفع الفوري.',
      });
    } finally {
      setIsQuickPushing(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveStatus(null);

    try {
      const success = await broadcastVersionEnforcement(latestVersion, minSupportedVersion, isForceUpdate);
      if (success) {
        setSaveStatus({
          type: 'success',
          message:
            'تم نشر إعدادات الإصدارات الجديدة وحفظها في السيرفر بنجاح! سيتم تطبيق القواعد فوراً على كافة الـ APK و EXE والويب عند العملاء.',
        });
        fetchServerConfig();
      } else {
        setSaveStatus({
          type: 'error',
          message: 'فشل حفظ الإعدادات على السيرفر. يرجى التحقق من الاتصال بالإنترنت وصلاحيات الأدمين.',
        });
      }
    } catch (err: any) {
      setSaveStatus({
        type: 'error',
        message: err?.message || 'فشل حفظ الإعدادات على السيرفر.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-slate-100 shadow-2xl space-y-6 dir-rtl text-right font-sans">
      <div className="flex items-center justify-between border-b border-slate-800 pb-4 flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-cyan-500/10 border border-cyan-500/30 rounded-xl text-cyan-400">
            <Rocket className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">
              إدارة إصدارات التطبيق وإيقاف النسخ السابقة (APK & EXE Release Manager)
            </h3>
            <p className="text-xs text-slate-400">
              نشر النسخ المعتمدة وإيقاف النسخ السابقة بنافذة التحديث الإلزامي وزر فتح الموقع الرسمي للتنزيل
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleStopAllPreviousVersionsNow}
            disabled={isSaving}
            className="px-4 py-2 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-black text-xs rounded-xl shadow-lg shadow-rose-600/30 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Lock className="w-4 h-4" />
            <span>⛔ إيقاف كافة النسخ السابقة فوراً وإلزام التحديث</span>
          </button>

          <button
            type="button"
            onClick={handleQuickPushAll}
            disabled={isQuickPushing}
            className="px-4 py-2 bg-gradient-to-r from-[#DEB238] via-[#F2C94C] to-[#DEB238] hover:brightness-110 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Zap className={`w-4 h-4 ${isQuickPushing ? 'animate-spin' : 'animate-bounce'}`} />
            <span>{isQuickPushing ? 'جاري الدفع السحابي...' : '⚡ دفع فوري شامل لكافة التطبيقات الآن'}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsHotFixModalOpen(true)}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 border border-emerald-500/40 text-emerald-400 hover:text-emerald-300 font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Code className="w-4 h-4" />
            <span>تخصيص الحزمة (Advanced)</span>
          </button>

          <button
            type="button"
            onClick={fetchServerConfig}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition-all cursor-pointer"
            title="تحديث البيانات"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Local vs Server Info */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-400 block mb-1">نسخة التطبيق المحلية (Local Code)</span>
          <strong className="text-lg font-mono text-cyan-400">v{localVersionInfo.version}</strong>
          <p className="text-[11px] text-slate-500 mt-1">تاريخ البناء: {localVersionInfo.buildDate}</p>
        </div>

        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-400 block mb-1">أحدث إصدار معتمد لدى العملاء</span>
          <strong className="text-lg font-mono text-emerald-400">
            v{currentStatus?.latestVersion || latestVersion}
          </strong>
          <p className="text-[11px] text-slate-500 mt-1">المسجل في Firestore app_version_config</p>
        </div>

        <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4">
          <span className="text-xs text-slate-400 block mb-1">الحد الأدنى المسموح به (Min Supported)</span>
          <strong className="text-lg font-mono text-rose-400">
            v{currentStatus?.minSupportedVersion || minSupportedVersion}
          </strong>
          <p className="text-[11px] text-slate-500 mt-1">
            أي نسخة أقدم من هذا تتوقف فوراً وتعرض نافذة التحديث والموقع
          </p>
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSaveConfig} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>رقم أحدث إصدار منشور (Latest Version):</span>
            </label>
            <input
              type="text"
              value={latestVersion}
              onChange={(e) => setLatestVersion(e.target.value)}
              placeholder="مثال: 1.0.5"
              required
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm font-mono text-emerald-400 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4 text-rose-400" />
              <span>أقل إصدار مسموح به (Min Supported):</span>
            </label>
            <input
              type="text"
              value={minSupportedVersion}
              onChange={(e) => setMinSupportedVersion(e.target.value)}
              placeholder="مثال: 1.0.5"
              required
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-sm font-mono text-rose-400 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-amber-400" />
              <span>إيقاف النسخ السابقة وإلزام التحديث:</span>
            </label>
            <button
              type="button"
              onClick={() => setIsForceUpdate(!isForceUpdate)}
              className={`w-full px-4 py-2.5 rounded-xl border text-xs font-black flex items-center justify-between transition-all cursor-pointer ${
                isForceUpdate
                  ? 'bg-rose-500/20 border-rose-500/50 text-rose-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400'
              }`}
            >
              <span>{isForceUpdate ? '⛔ مفعّل: إيقاف النسخ السابقة إجبارياً' : 'تنبيه اختياري فقط'}</span>
              <span className="px-2 py-0.5 rounded bg-black/40 text-[10px]">
                {isForceUpdate ? 'FORCE STOP' : 'OPTIONAL'}
              </span>
            </button>
          </div>
        </div>

        {/* Download URLs */}
        <div className="space-y-3 pt-2">
          <div className="text-xs font-bold text-slate-200">
            روابط الموقع الرسمي وتنزيل التحديث للعملاء (Official Website & Binary URLs):
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] text-slate-400 flex items-center gap-1">
                <Globe className="w-3.5 h-3.5 text-amber-400" />
                <span>رابط الموقع الرسمي للتنزيل (Official Website URL):</span>
              </label>
              <input
                type="url"
                value={updateUrlWeb}
                onChange={(e) => setUpdateUrlWeb(e.target.value)}
                placeholder="https://..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-300 ltr text-left focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-slate-400 flex items-center gap-1">
                <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
                <span>رابط تنزيل تطبيق أندرويد (APK Download URL):</span>
              </label>
              <input
                type="url"
                value={updateUrlApk}
                onChange={(e) => setUpdateUrlApk(e.target.value)}
                placeholder="https://.../Jam-Store.apk"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-300 ltr text-left focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-slate-400 flex items-center gap-1">
                <Monitor className="w-3.5 h-3.5 text-blue-400" />
                <span>رابط تنزيل تطبيق الويندوز (EXE Download URL):</span>
              </label>
              <input
                type="url"
                value={updateUrlExe}
                onChange={(e) => setUpdateUrlExe(e.target.value)}
                placeholder="https://.../Jam-Store-Setup.exe"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-300 ltr text-left focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>
        </div>

        {/* Release Notes */}
        <div className="space-y-1.5 pt-2">
          <label className="text-xs font-bold text-slate-300">
            رسالة نافذة التحديث الإلزامي للعملاء (Release Notes):
          </label>
          <textarea
            rows={3}
            value={releaseNotes}
            onChange={(e) => setReleaseNotes(e.target.value)}
            placeholder="اكتب التغييرات والميزات الجديدة ليراها العميل..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-slate-300 focus:outline-none focus:border-cyan-500 leading-relaxed"
          />
        </div>

        {saveStatus && (
          <div
            className={`p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
              saveStatus.type === 'success'
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
            }`}
          >
            {saveStatus.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            )}
            <span>{saveStatus.message}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isSaving}
          className="w-full py-3 bg-gradient-to-r from-emerald-600 to-cyan-600 hover:from-emerald-500 hover:to-cyan-500 text-white font-bold text-xs rounded-xl shadow-lg transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          <span>{isSaving ? 'جاري نشر الإعدادات للعملاء...' : 'حفظ ونشر إعدادات الإصدار فوراً'}</span>
        </button>
      </form>

      <LiveHotFixPublisherModal isOpen={isHotFixModalOpen} onClose={() => setIsHotFixModalOpen(false)} />
    </div>
  );
}

import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  Music,
  Bell,
  Lock,
  Play,
  VolumeX,
  LogOut,
  X,
  CheckCircle2,
  ShieldCheck,
  Sliders,
  Radio,
  FolderOpen,
  ExternalLink,
  RefreshCw,
  AlertTriangle
} from 'lucide-react';
import { globalAudioEngine, GlobalAudioState } from '../services/GlobalAudioEngine';
import { DevicePermissionsService } from '../services/DevicePermissionsService';

interface MediaPlayerSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type RealPermStatus = 'granted' | 'denied' | 'prompt';

export const MediaPlayerSettingsModal: React.FC<MediaPlayerSettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [audioState, setAudioState] = useState<GlobalAudioState>(globalAudioEngine.getState());
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'info' | 'warning'; text: string } | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [shadeEnabled, setShadeEnabled] = useState<boolean>(
    () => localStorage.getItem('jam_media_notification_shade') !== 'false'
  );
  const [realPerms, setRealPerms] = useState<{
    backgroundPlay: RealPermStatus;
    notifications: RealPermStatus;
    mediaAudio: RealPermStatus;
    lockScreen: RealPermStatus;
  }>({
    backgroundPlay: 'prompt',
    notifications: 'prompt',
    mediaAudio: 'prompt',
    lockScreen: 'prompt',
  });

  const refreshRealStatuses = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [backgroundPlay, notifications, mediaAudio, lockScreen] = await Promise.all([
        DevicePermissionsService.checkRealPermissionStatus('background_play'),
        DevicePermissionsService.checkRealPermissionStatus('notifications'),
        DevicePermissionsService.checkRealPermissionStatus('media_audio'),
        DevicePermissionsService.checkRealPermissionStatus('lock_screen'),
      ]);
      setRealPerms({ backgroundPlay, notifications, mediaAudio, lockScreen });

      // Sync globalAudioEngine flags strictly with genuine OS statuses
      globalAudioEngine.setAllowBackground(backgroundPlay === 'granted');
      globalAudioEngine.setAllowLockScreen(lockScreen === 'granted');
      if (notifications === 'granted') {
        localStorage.setItem('jam_media_notification_shade', 'true');
      }
    } catch (_) {
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const unsub = globalAudioEngine.subscribe((newState) => {
      setAudioState(newState);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    refreshRealStatuses();

    const onRefresh = () => refreshRealStatuses();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshRealStatuses();
    };

    window.addEventListener('focus', onRefresh);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('jam-native-permissions-changed', onRefresh);
    return () => {
      window.removeEventListener('focus', onRefresh);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('jam-native-permissions-changed', onRefresh);
    };
  }, [isOpen, refreshRealStatuses]);

  if (!isOpen || typeof document === 'undefined') return null;

  const showNotice = (type: 'success' | 'info' | 'warning', text: string) => {
    setStatusNotice({ type, text });
    setTimeout(() => {
      setStatusNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const handleToggleBackgroundOption = async () => {
    const next = !audioState.allowBackground;
    if (next) {
      const res = await DevicePermissionsService.requestRealPermission('background_play', {
        openSettingsIfGrantedOrDenied: false,
      });
      await refreshRealStatuses();
      const realNow = await DevicePermissionsService.checkRealPermissionStatus('background_play');
      const isActuallyGranted = realNow === 'granted';
      globalAudioEngine.setAllowBackground(isActuallyGranted);
      showNotice(
        isActuallyGranted ? 'success' : 'warning',
        isActuallyGranted
          ? 'تم تفعيل صلاحية التشغيل في الخلفية فعلياً من النظام.'
          : res.message || 'يتطلب التشغيل المستمر بالخلفية استثناء التطبيق من توفير البطارية في إعدادات الهاتف.'
      );
      return;
    }
    globalAudioEngine.setAllowBackground(false);
    showNotice('info', 'تم إيقاف التشغيل في الخلفية داخل المشغل.');
  };

  const handleToggleNotificationShadeOption = async () => {
    const next = !shadeEnabled;
    if (next) {
      const res = await DevicePermissionsService.requestRealPermission('notifications', {
        openSettingsIfGrantedOrDenied: false,
      });
      await refreshRealStatuses();
      const realNow = await DevicePermissionsService.checkRealPermissionStatus('notifications');
      const isActuallyGranted = realNow === 'granted';
      setShadeEnabled(isActuallyGranted);
      localStorage.setItem('jam_media_notification_shade', String(isActuallyGranted));
      if (isActuallyGranted) {
        const st = globalAudioEngine.getState();
        if (st.hasMedia) {
          globalAudioEngine.syncExternalMediaNotification(st.fileName, '', st.isPlaying);
        }
      }
      showNotice(
        isActuallyGranted ? 'success' : 'warning',
        isActuallyGranted
          ? 'تم تفعيل إذن الإشعارات الحقيقي وتشغيل شريط التحكم في الستارة.'
          : res.message || 'لم يتم منح إذن الإشعارات من أندرويد بعد — يرجى السماح بالإشعارات لتظهر أدوات المشغل في الستارة.'
      );
      return;
    }
    setShadeEnabled(false);
    localStorage.setItem('jam_media_notification_shade', 'false');
    globalAudioEngine.stopNativeMediaNotification();
    showNotice('info', 'تم إيقاف شريط التحكم في ستارة الإشعارات.');
  };

  const handleRequestMediaAudioOption = async () => {
    const res = await DevicePermissionsService.requestRealPermission('media_audio', {
      openSettingsIfGrantedOrDenied: false,
    });
    await refreshRealStatuses();
    showNotice(res.granted ? 'success' : 'warning', res.message);
  };

  const handleToggleLockScreenOption = async () => {
    const next = !audioState.allowLockScreen;
    if (next) {
      const res = await DevicePermissionsService.requestRealPermission('lock_screen', {
        openSettingsIfGrantedOrDenied: false,
      });
      await refreshRealStatuses();
      const realNow = await DevicePermissionsService.checkRealPermissionStatus('lock_screen');
      const isActuallyGranted = realNow === 'granted';
      globalAudioEngine.setAllowLockScreen(isActuallyGranted);
      showNotice(
        isActuallyGranted ? 'success' : 'warning',
        isActuallyGranted
          ? 'تم تفعيل التحكم من شاشة القفل عبر MediaSession وخدمة التشغيل الحقيقية.'
          : res.message || 'يرجى منح إذن الإشعارات من نظام الهاتف ليعمل المشغل على شاشة القفل.'
      );
      return;
    }
    globalAudioEngine.setAllowLockScreen(false);
    showNotice('info', 'تم إيقاف التحكم من شاشة القفل.');
  };

  const handleOpenPhoneAppSettings = () => {
    const res = DevicePermissionsService.openSystemAppSettings('app');
    showNotice(res.opened ? 'info' : 'warning', res.message);
    setTimeout(() => refreshRealStatuses(), 1200);
  };

  const handleRequestAllRealPermissions = async () => {
    showNotice('info', 'جاري التحقق الفعلي من أذونات النظام للمشغل والستارة...');
    await DevicePermissionsService.requestRealPermission('notifications', { openSettingsIfGrantedOrDenied: false });
    await DevicePermissionsService.requestRealPermission('media_audio', { openSettingsIfGrantedOrDenied: false });
    await DevicePermissionsService.requestRealPermission('background_play', { openSettingsIfGrantedOrDenied: false });
    await refreshRealStatuses();
    const [notifSt, bgSt, lockSt] = await Promise.all([
      DevicePermissionsService.checkRealPermissionStatus('notifications'),
      DevicePermissionsService.checkRealPermissionStatus('background_play'),
      DevicePermissionsService.checkRealPermissionStatus('lock_screen'),
    ]);
    const shadeOk = notifSt === 'granted';
    setShadeEnabled(shadeOk);
    localStorage.setItem('jam_media_notification_shade', String(shadeOk));
    globalAudioEngine.setAllowBackground(bgSt === 'granted');
    globalAudioEngine.setAllowLockScreen(lockSt === 'granted');

    if (shadeOk && bgSt === 'granted') {
      showNotice('success', 'تم التحقق: جميع أذونات الستارة وشاشة القفل والتشغيل الخلفي ممنوحة من أندرويد.');
    } else {
      showNotice(
        'warning',
        'بعض الأذونات لم تُمنح من نظام الهاتف بعد — اضغط "إعدادات أذونات الهاتف" لتفعيلها.'
      );
    }
  };

  const renderStatusPill = (status: RealPermStatus, isEnabledInApp = true) => {
    if (!isEnabledInApp) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-500/20 text-slate-300 border border-slate-500/35">
          متوقف من التطبيق
        </span>
      );
    }
    if (status === 'granted') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
          <CheckCircle2 size={11} />
          مفعل ✓
        </span>
      );
    }
    if (status === 'denied') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/40">
          <AlertTriangle size={11} />
          بحاجة للسماح من الهاتف
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/15 text-amber-300 border border-amber-500/35">
        بانتظار السماح
      </span>
    );
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[10000010] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-3xl bg-gradient-to-b from-[#0c182e] via-[#071020] to-[#030712] border-2 border-[#d4af37]/45 shadow-[0_25px_80px_rgba(0,0,0,0.95)] p-4 sm:p-6 text-white space-y-4 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5 gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center text-[#d4af37] shadow-inner shrink-0">
              <Sliders size={19} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-black text-white truncate">إعدادات وأذونات المشغل</h3>
              <p className="text-[11px] text-gray-400 font-bold">
                التحكم المباشر بالتشغيل في الخلفية والستارة وشاشة القفل داخل التطبيق
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={refreshRealStatuses}
              className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-amber-300 flex items-center justify-center transition cursor-pointer"
              title="تحديث حالة الأذونات"
            >
              <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {statusNotice && (
          <div
            className={`px-3.5 py-2.5 rounded-2xl text-xs font-black flex items-start gap-2 border ${
              statusNotice.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : statusNotice.type === 'warning'
                ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                : 'bg-sky-500/15 border-sky-500/40 text-sky-200'
            }`}
          >
            <CheckCircle2 size={15} className="shrink-0 mt-0.5" />
            <span className="leading-relaxed">{statusNotice.text}</span>
          </div>
        )}

        {/* In-App Media Player Control Rows */}
        <div className="space-y-2.5">
          {/* 1. Background Playback */}
          <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0 mt-0.5">
                <Radio size={16} />
              </div>
              <div className="min-w-0 space-y-1">
                <h4 className="text-xs font-black text-white">التشغيل في الخلفية</h4>
                <p className="text-[10px] text-gray-400 font-bold leading-relaxed">
                  استمرار الصوت والمقاطع عند تصغير التطبيق أو التنقل بين الصفحات
                </p>
                <div>{renderStatusPill(realPerms.backgroundPlay, audioState.allowBackground)}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleBackgroundOption}
              className={`px-3 py-2 rounded-xl text-[11px] font-black transition cursor-pointer shrink-0 border ${
                audioState.allowBackground
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50 hover:bg-emerald-500/30'
                  : 'bg-[#d4af37] text-slate-950 border-amber-300 hover:brightness-110'
              }`}
            >
              {audioState.allowBackground ? 'مفعل ✓' : 'تفعيل'}
            </button>
          </div>

          {/* 2. Notification Shade Controls */}
          <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0 mt-0.5">
                <Bell size={16} />
              </div>
              <div className="min-w-0 space-y-1">
                <h4 className="text-xs font-black text-white">إشعارات المشغل والستارة</h4>
                <p className="text-[10px] text-gray-400 font-bold leading-relaxed">
                  إظهار شريط التحكم وأزرار التشغيل والإيقاف والتبديل في ستارة الإشعارات
                </p>
                <div>{renderStatusPill(realPerms.notifications, shadeEnabled)}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleNotificationShadeOption}
              className={`px-3 py-2 rounded-xl text-[11px] font-black transition cursor-pointer shrink-0 border ${
                shadeEnabled
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50 hover:bg-emerald-500/30'
                  : 'bg-[#d4af37] text-slate-950 border-amber-300 hover:brightness-110'
              }`}
            >
              {shadeEnabled ? 'مفعل ✓' : 'تفعيل'}
            </button>
          </div>

          {/* 3. Media Audio / Video Storage Access */}
          <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-purple-500/15 text-purple-300 border border-purple-500/30 shrink-0 mt-0.5">
                <FolderOpen size={16} />
              </div>
              <div className="min-w-0 space-y-1">
                <h4 className="text-xs font-black text-white">الوصول لملفات الصوت والفيديو</h4>
                <p className="text-[10px] text-gray-400 font-bold leading-relaxed">
                  قراءة الصوتيات والفيديوهات من ذاكرة الهاتف لتشغيل قوائمك المحلية
                </p>
                <div>{renderStatusPill(realPerms.mediaAudio, true)}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRequestMediaAudioOption}
              className={`px-3 py-2 rounded-xl text-[11px] font-black transition cursor-pointer shrink-0 border ${
                realPerms.mediaAudio === 'granted'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
                  : 'bg-[#d4af37] text-slate-950 border-amber-300 hover:brightness-110'
              }`}
            >
              {realPerms.mediaAudio === 'granted' ? 'مسموح ✓' : 'طلب الإذن'}
            </button>
          </div>

          {/* 4. Lock Screen Controls */}
          <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="p-2 rounded-xl bg-cyan-500/15 text-cyan-400 border border-cyan-500/30 shrink-0 mt-0.5">
                <Lock size={16} />
              </div>
              <div className="min-w-0 space-y-1">
                <h4 className="text-xs font-black text-white">التحكم من شاشة القفل</h4>
                <p className="text-[10px] text-gray-400 font-bold leading-relaxed">
                  عرض أزرار التشغيل والإيقاف والتبديل مباشرة على شاشة القفل
                </p>
                <div>{renderStatusPill(realPerms.lockScreen, audioState.allowLockScreen)}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleLockScreenOption}
              className={`px-3 py-2 rounded-xl text-[11px] font-black transition cursor-pointer shrink-0 border ${
                audioState.allowLockScreen
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50 hover:bg-emerald-500/30'
                  : 'bg-[#d4af37] text-slate-950 border-amber-300 hover:brightness-110'
              }`}
            >
              {audioState.allowLockScreen ? 'مفعل ✓' : 'تفعيل'}
            </button>
          </div>
        </div>

        {/* Actions */}
        <div className="pt-1 space-y-2">
          <button
            type="button"
            onClick={handleRequestAllRealPermissions}
            className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#d4af37] via-amber-400 to-[#d4af37] text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-amber-500/20 hover:brightness-110 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck size={17} />
            <span>تفعيل جميع خيارات المشغل فوراً</span>
          </button>

          <button
            type="button"
            onClick={handleOpenPhoneAppSettings}
            className="w-full py-2.5 px-4 rounded-2xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 font-black text-xs transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <ExternalLink size={14} />
            <span>فتح إعدادات التطبيق يدوياً في نظام أندرويد</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 font-bold text-xs transition cursor-pointer"
          >
            إغلاق ({audioState.isPlaying ? 'المشغل يعمل الآن' : 'تم الحفظ'})
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

interface AppExitConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmExit: (options: { keepAudioInBackground: boolean }) => void;
  appTitle?: string;
  isMediaPlayingOverride?: boolean;
  activeMediaTitleOverride?: string;
}

export const AppExitConfirmModal: React.FC<AppExitConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirmExit,
  appTitle = 'التطبيق',
  isMediaPlayingOverride,
  activeMediaTitleOverride,
}) => {
  const [audioState, setAudioState] = useState<GlobalAudioState>(globalAudioEngine.getState());
  const [liveDomPlaying, setLiveDomPlaying] = useState(false);

  useEffect(() => {
    const unsub = globalAudioEngine.subscribe((s) => setAudioState(s));
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const checkNow = () => {
      setLiveDomPlaying(globalAudioEngine.isAnyMediaCurrentlyPlaying());
    };
    checkNow();
    const interval = setInterval(checkNow, 500);
    return () => clearInterval(interval);
  }, [isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  // Strictly show background continuation ONLY when media is actively playing right now
  const isPlayingNow = Boolean(
    isMediaPlayingOverride !== undefined
      ? isMediaPlayingOverride || liveDomPlaying
      : liveDomPlaying
  );

  const trackTitle =
    activeMediaTitleOverride ||
    audioState.fileName ||
    globalAudioEngine.getActiveMediaTrackTitle();

  const handleStopAudioAndExit = () => {
    globalAudioEngine.stopAllMediaPlayback();
    onConfirmExit({ keepAudioInBackground: false });
  };

  const handleKeepAudioInBackgroundAndExit = async () => {
    await globalAudioEngine.enableBackgroundPlaybackForExit();
    onConfirmExit({ keepAudioInBackground: true });
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[10000005] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
      dir="rtl"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-3xl bg-gradient-to-b from-[#0d182c] via-[#081020] to-[#030712] border-2 border-[#d4af37]/45 shadow-[0_25px_90px_rgba(0,0,0,0.95)] p-5 sm:p-6 text-white space-y-5 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-500/15 border border-rose-500/35 flex items-center justify-center text-rose-400 shrink-0">
              <LogOut size={20} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white">
                تأكيد الخروج من {appTitle}
              </h3>
              <p className="text-[11px] text-gray-400 font-bold">
                هل أنت متأكد من رغبتك في تسجيل الخروج أو إغلاق الواجهة؟
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white flex items-center justify-center transition cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Active Media Playback Prompt — ONLY shown when audio/video is actively playing */}
        {isPlayingNow ? (
          <div className="space-y-3.5">
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-[#d4af37]/40 space-y-2">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-[#d4af37]/20 text-[#d4af37] flex items-center justify-center shrink-0 animate-pulse">
                  <Music size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-black text-[#d4af37]">
                    يوجد مقطع صوتي / فيديو قيد التشغيل حالياً
                  </p>
                  <p className="text-[11px] text-gray-300 font-bold truncate" title={trackTitle}>
                    {trackTitle}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-gray-300 font-bold leading-relaxed">
                اختر ما إذا كنت ترغب في إيقاف الصوت عند الخروج أو مواصلة التشغيل في الخلفية مع شريط التحكم في ستارة الإشعارات:
              </p>
            </div>

            {/* Option 1: Continue Playing in Background & Exit */}
            <button
              type="button"
              onClick={handleKeepAudioInBackgroundAndExit}
              className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 active:scale-[0.98] text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-emerald-500/20 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play size={16} className="fill-current" />
              <span>مواصلة التشغيل في الخلفية والخروج</span>
            </button>

            {/* Option 2: Stop Audio & Exit */}
            <button
              type="button"
              onClick={handleStopAudioAndExit}
              className="w-full py-3.5 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white font-black text-xs sm:text-sm shadow-lg shadow-rose-600/25 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <VolumeX size={16} />
              <span>إيقاف الصوت عند الخروج</span>
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs sm:text-sm text-gray-300 font-bold leading-relaxed bg-white/[0.03] border border-white/10 p-3.5 rounded-2xl">
              سيتم تأمين جلستك الحالية وحفظ بياناتك. يمكنك العودة في أي وقت.
            </p>

            <button
              type="button"
              onClick={handleStopAudioAndExit}
              className="w-full py-3.5 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 active:scale-[0.98] text-white font-black text-xs sm:text-sm shadow-lg shadow-rose-600/25 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut size={16} />
              <span>تأكيد الخروج الآن</span>
            </button>
          </div>
        )}

        {/* Cancel / Stay in App */}
        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 font-black text-xs transition cursor-pointer"
        >
          إلغاء والبقاء في التطبيق
        </button>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

/**
 * 🔔 UnifiedNotificationChannelsPanel.tsx
 * =========================================================================
 * Structured Android Notification Channels, Per-Channel Sound Customization
 * & All-Yemen Governorates Adhan Scheduler Control Panel
 * =========================================================================
 * - Works inside BOTH Jam store (Merchant) and Store pro (Customer)
 *   with strict audience filtering (merchant categories NEVER shown in Store pro).
 * - Lets Store pro & Jam store users control every notification channel,
 *   pick any sound/ringtone per category, toggle vibration, adjust master volume,
 *   and test sounds live right inside the app.
 * - Includes accurate offline Prayer Times for ALL 22 Yemeni Governorates + Adhan Tone selector & live preview.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  MapPin,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Square,
  Vibrate,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AppTargetId,
  calculatePrayerTimesForDate,
  detectCurrentAppTarget,
  PRAYER_CITY_PRESETS,
  PRAYER_LABELS_AR,
  PrayerNameKey,
  UnifiedNotificationChannelId,
  unifiedNotificationService,
} from '../../services/UnifiedNotificationService';
import {
  AVAILABLE_RINGTONES,
  notificationAudioEngine,
  REAL_HUMAN_ADHAN_URLS,
  RingtoneId,
} from '../../services/notificationAudioEngine';
import {
  DevicePermissionsService,
  RealPermissionStatus,
} from '../../services/DevicePermissionsService';

interface UnifiedNotificationChannelsPanelProps {
  appTarget?: AppTargetId;
  compact?: boolean;
  onShowToast?: (message: string, type: 'success' | 'error') => void;
}

const ADHAN_TONE_OPTIONS: { id: RingtoneId; label: string }[] = [
  { id: 'adhan_yemeni', label: 'أذان روحاني بصوت بشري (مشاري العفاسي)' },
  { id: 'adhan_makkah', label: 'أذان الحرم المكي الشريف (صوت حقيقي)' },
  { id: 'adhan_madinah', label: 'أذان المسجد النبوي الشريف (صوت حقيقي)' },
  { id: 'adhan_aqsa', label: 'أذان المسجد الأقصى المبارك (صوت حقيقي)' },
  { id: 'adhan_fajr', label: 'أذان الفجر — الصلاة خير من النوم (صوت حقيقي)' },
  { id: 'adhan_short', label: 'تكبيرة الأذان المختصرة (صوت حقيقي 18ث)' },
  { id: 'silent', label: 'صامت (إشعار فقط بدون صوت)' },
];

export const UnifiedNotificationChannelsPanel: React.FC<UnifiedNotificationChannelsPanelProps> = ({
  appTarget,
  compact = false,
  onShowToast,
}) => {
  const effectiveApp = detectCurrentAppTarget(appTarget);
  const [prefs, setPrefs] = useState(() => unifiedNotificationService.getPrefs());
  const [osPermStatus, setOsPermStatus] = useState<RealPermissionStatus>('prompt');
  const [checkingPerm, setCheckingPerm] = useState(false);
  const [isPlayingAdhan, setIsPlayingAdhan] = useState(() => notificationAudioEngine.isAdhanPlaying());
  const [isSelectedAdhanCached, setIsSelectedAdhanCached] = useState(false);
  const [adhanDownloadPct, setAdhanDownloadPct] = useState<number | null>(null);

  const visibleChannels = useMemo(
    () => unifiedNotificationService.getChannelsForApp(effectiveApp),
    [effectiveApp]
  );

  const sharedChannels = useMemo(
    () => visibleChannels.filter((c) => c.audience === 'all'),
    [visibleChannels]
  );

  const specificChannels = useMemo(
    () =>
      visibleChannels.filter((c) =>
        effectiveApp === 'store_pro' ? c.audience === 'customer' : c.audience === 'merchant'
      ),
    [visibleChannels, effectiveApp]
  );

  const yemenCities = useMemo(
    () => PRAYER_CITY_PRESETS.filter((c) => c.region === 'yemen'),
    []
  );
  const arabCities = useMemo(
    () => PRAYER_CITY_PRESETS.filter((c) => c.region === 'arab'),
    []
  );

  const todayPrayerSchedule = useMemo(
    () =>
      calculatePrayerTimesForDate(
        new Date(),
        prefs.prayer.cityId,
        prefs.prayer.minuteOffset
      ),
    [prefs.prayer.cityId, prefs.prayer.minuteOffset]
  );

  const nextPrayerInfo = useMemo(() => {
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const keys: PrayerNameKey[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
    for (const k of keys) {
      const [hh, mm] = todayPrayerSchedule[k].split(':').map((n) => parseInt(n, 10));
      const pMins = hh * 60 + mm;
      if (pMins > nowMins) {
        const diff = pMins - nowMins;
        const hrs = Math.floor(diff / 60);
        const mins = diff % 60;
        return {
          key: k,
          label: PRAYER_LABELS_AR[k],
          time: todayPrayerSchedule[k],
          remaining: hrs > 0 ? `${hrs} س و ${mins} د` : `${mins} دقيقة`,
        };
      }
    }
    return {
      key: 'fajr' as PrayerNameKey,
      label: PRAYER_LABELS_AR.fajr,
      time: todayPrayerSchedule.fajr,
      remaining: 'غداً بإذن الله',
    };
  }, [todayPrayerSchedule]);

  const refreshOsPermission = async () => {
    setCheckingPerm(true);
    try {
      const status = await DevicePermissionsService.checkRealPermissionStatus('notifications');
      setOsPermStatus(status);
    } catch {
      setOsPermStatus('prompt');
    } finally {
      setCheckingPerm(false);
    }
  };

  useEffect(() => {
    refreshOsPermission();
    const onNativeChange = () => refreshOsPermission();
    const onPrefsUpdated = () => setPrefs({ ...unifiedNotificationService.getPrefs() });
    const onPlaybackChanged = () => setIsPlayingAdhan(notificationAudioEngine.isAdhanPlaying());
    window.addEventListener('jam-native-permissions-changed', onNativeChange);
    window.addEventListener('focus', onNativeChange);
    window.addEventListener('jam-notification-prefs-updated', onPrefsUpdated);
    window.addEventListener('jam-audio-playback-changed', onPlaybackChanged);
    return () => {
      window.removeEventListener('jam-native-permissions-changed', onNativeChange);
      window.removeEventListener('focus', onNativeChange);
      window.removeEventListener('jam-notification-prefs-updated', onPrefsUpdated);
      window.removeEventListener('jam-audio-playback-changed', onPlaybackChanged);
    };
  }, []);

  useEffect(() => {
    const tone = (prefs.prayer.adhanTone || 'adhan_yemeni') as RingtoneId;
    let alive = true;
    notificationAudioEngine.isAdhanCachedOffline(tone).then((cached) => {
      if (alive) setIsSelectedAdhanCached(cached);
    });
    return () => {
      alive = false;
    };
  }, [prefs.prayer.adhanTone]);

  const handleDownloadAdhanOffline = async () => {
    const tone = (prefs.prayer.adhanTone || 'adhan_yemeni') as RingtoneId;
    if (!REAL_HUMAN_ADHAN_URLS[tone]) return;
    setAdhanDownloadPct(1);
    const res = await notificationAudioEngine.downloadAdhanForOffline(tone, (pct) => {
      setAdhanDownloadPct(pct);
    });
    setAdhanDownloadPct(null);
    if (res.ok) {
      setIsSelectedAdhanCached(true);
      onShowToast?.('تم حفظ صوت الأذان الحقيقي بنجاح — سيعمل الآن بدون إنترنت!', 'success');
    } else {
      onShowToast?.(res.error || 'تعذر حفظ الأذان حالياً، يرجى التأكد من الاتصال بالإنترنت.', 'error');
    }
  };

  const handleRequestOsPermission = async () => {
    setCheckingPerm(true);
    try {
      const res = await DevicePermissionsService.requestRealPermission('notifications', {
        openSettingsIfGrantedOrDenied: false,
      });
      setOsPermStatus(res.status);
      if (onShowToast) {
        onShowToast(
          res.status === 'granted'
            ? 'تم تفعيل إذن الإشعارات الحقيقي بنجاح!'
            : 'يرجى منح إذن الإشعارات من نافذة النظام أو عبر زر إعدادات الهاتف.',
          res.status === 'granted' ? 'success' : 'error'
        );
      }
    } finally {
      setCheckingPerm(false);
    }
  };

  const handleOpenAndroidChannelSettings = (channelId?: UnifiedNotificationChannelId) => {
    const bridge = (window as any)?.AndroidNativeBridge;
    if (channelId && bridge && typeof bridge.openChannelSettings === 'function') {
      bridge.openChannelSettings(channelId);
      return;
    }
    if (bridge && typeof bridge.openNotificationSettings === 'function') {
      bridge.openNotificationSettings();
      return;
    }
    handleRequestOsPermission();
  };

  const handleToggleChannel = (channelId: UnifiedNotificationChannelId) => {
    unifiedNotificationService.toggleChannel(channelId);
    setPrefs({ ...unifiedNotificationService.getPrefs() });
  };

  const handleChangeChannelSound = (channelId: UnifiedNotificationChannelId, tone: RingtoneId) => {
    unifiedNotificationService.setChannelSound(channelId, tone);
    setPrefs({ ...unifiedNotificationService.getPrefs() });
    if (tone !== 'silent') {
      unifiedNotificationService.previewChannelSound(channelId);
    }
  };

  const handleToggleChannelVibration = (channelId: UnifiedNotificationChannelId) => {
    unifiedNotificationService.toggleChannelVibration(channelId);
    setPrefs({ ...unifiedNotificationService.getPrefs() });
  };

  const handleTogglePrayerMaster = () => {
    unifiedNotificationService.updatePrayerConfig({ enabled: !prefs.prayer.enabled });
    setPrefs({ ...unifiedNotificationService.getPrefs() });
  };

  const handleToggleSinglePrayer = (key: PrayerNameKey) => {
    unifiedNotificationService.updatePrayerConfig({
      prayers: {
        ...prefs.prayer.prayers,
        [key]: !prefs.prayer.prayers[key],
      },
    });
    setPrefs({ ...unifiedNotificationService.getPrefs() });
  };

  const renderChannelRow = (ch: (typeof visibleChannels)[number]) => {
    const isEnabled = prefs.channels[ch.id] !== false;
    const isAndroidNative = Boolean((window as any)?.AndroidNativeBridge?.openChannelSettings);
    const currentSound = unifiedNotificationService.getChannelSound(ch.id);
    const vibEnabled = prefs.channelVibration?.[ch.id] !== false;

    return (
      <div
        key={ch.id}
        className={`p-3.5 rounded-2xl border transition-all space-y-3 ${
          isEnabled
            ? 'bg-slate-900/65 border-white/10 hover:border-amber-500/35'
            : 'bg-slate-950/50 border-white/5 opacity-65'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 border"
              style={{
                backgroundColor: `${ch.accentColor}1a`,
                borderColor: `${ch.accentColor}45`,
              }}
            >
              <span>{ch.icon}</span>
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-xs sm:text-sm font-black text-white">{ch.nameAr}</h4>
                <span className="text-[11px] font-bold text-slate-400">
                  · {isEnabled ? 'مفعّلة' : 'موقفة'}
                  {ch.strictLastSession ? ' · آخر جلسة دخول فقط' : ''}
                </span>
              </div>
              <p className="text-[11px] text-slate-300/80 leading-relaxed">{ch.descriptionAr}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            {isAndroidNative && (
              <button
                type="button"
                onClick={() => handleOpenAndroidChannelSettings(ch.id)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 transition cursor-pointer"
                title="فتح إعدادات هذه القناة في نظام أندرويد"
              >
                <ExternalLink size={14} />
              </button>
            )}

            <label className="relative inline-flex items-center cursor-pointer min-h-[40px] px-1">
              <input
                type="checkbox"
                checked={isEnabled}
                onChange={() => handleToggleChannel(ch.id)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[10px] after:right-[6px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500" />
            </label>
          </div>
        </div>

        {/* In-App Sound & Vibration Control per Category */}
        {isEnabled && ch.id !== 'media_playback_channel' && (
          <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 flex-1 min-w-[180px]">
              <Volume2 size={14} className="text-amber-400 shrink-0" />
              <select
                value={currentSound}
                onChange={(e) => handleChangeChannelSound(ch.id, e.target.value as RingtoneId)}
                className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-950 border border-white/15 text-[11px] font-bold text-white focus:outline-none focus:border-amber-400 cursor-pointer"
                aria-label={`اختر صوت إشعار ${ch.nameAr}`}
              >
                {AVAILABLE_RINGTONES.map((tone) => (
                  <option key={tone.id} value={tone.id}>
                    {tone.icon} {tone.arabicName}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => unifiedNotificationService.previewChannelSound(ch.id)}
              disabled={currentSound === 'silent'}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-40 text-amber-200 border border-amber-400/30 text-[11px] font-black flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play size={12} />
              <span>تجربة الصوت</span>
            </button>

            <button
              type="button"
              onClick={() => handleToggleChannelVibration(ch.id)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-[11px] font-black flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 ${
                vibEnabled
                  ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                  : 'bg-slate-900 border-white/10 text-slate-400'
              }`}
              title="تفعيل أو إيقاف الاهتزاز لهذه القناة"
            >
              <Vibrate size={12} />
              <span>{vibEnabled ? 'اهتزاز مفعل' : 'بدون اهتزاز'}</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5 text-right" dir="rtl">
      {/* Real OS Permission Banner */}
      <div
        className={`p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          osPermStatus === 'granted'
            ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
            : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="p-2 rounded-xl bg-black/25 shrink-0 mt-0.5">
            {osPermStatus === 'granted' ? (
              <ShieldCheck size={20} className="text-emerald-400" />
            ) : (
              <ShieldAlert size={20} className="text-rose-400" />
            )}
          </div>
          <div className="space-y-0.5">
            <h3 className="text-xs sm:text-sm font-black text-white">
              {osPermStatus === 'granted'
                ? 'إذن الإشعارات الحقيقي مفعّل على الجهاز'
                : 'إذن الإشعارات غير ممنوح من نظام الهاتف'}
            </h3>
            <p className="text-[11px] opacity-90 leading-relaxed">
              {osPermStatus === 'granted'
                ? 'يمكنك التحكم بكل فئة وتغيير نغمة كل إشعار من داخل التطبيق أو من إعدادات قنوات أندرويد.'
                : 'لن تظهر الإشعارات في ستارة الهاتف حتى تمنح إذن الإشعارات الحقيقي من النظام.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={refreshOsPermission}
            disabled={checkingPerm}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            title="إعادة فحص الإذن من النظام"
          >
            <RefreshCw size={14} className={checkingPerm ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={
              osPermStatus === 'granted'
                ? () => handleOpenAndroidChannelSettings()
                : handleRequestOsPermission
            }
            className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-black transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              osPermStatus === 'granted'
                ? 'bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-200 border border-emerald-400/40'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-lg'
            }`}
          >
            {osPermStatus === 'granted' ? (
              <>
                <Sliders size={13} />
                <span>إعدادات قنوات أندرويد</span>
              </>
            ) : (
              <>
                <Bell size={13} />
                <span>منح إذن الإشعارات الآن</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Master In-App Audio Control */}
      <div className="p-4 rounded-2xl bg-slate-900/75 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              unifiedNotificationService.setMasterSound(!prefs.masterSoundEnabled);
              setPrefs({ ...unifiedNotificationService.getPrefs() });
            }}
            className={`min-h-[44px] px-3.5 rounded-xl font-black text-xs flex items-center gap-2 border transition cursor-pointer ${
              prefs.masterSoundEnabled
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                : 'bg-rose-500/15 border-rose-400/35 text-rose-200'
            }`}
          >
            {prefs.masterSoundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span>{prefs.masterSoundEnabled ? 'الأصوات مفعّلة' : 'كتم جميع الأصوات'}</span>
          </button>
          <div>
            <div className="text-xs font-black text-white">مستوى صوت التنبيهات والأذان</div>
            <div className="text-[11px] text-slate-400 font-bold tabular-nums">
              {Math.round((prefs.masterVolume || 0.9) * 100)}%
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-1 max-w-xs">
          <input
            type="range"
            min={10}
            max={100}
            step={5}
            value={Math.round((prefs.masterVolume || 0.9) * 100)}
            onChange={(e) => {
              const v = parseInt(e.target.value, 10) / 100;
              unifiedNotificationService.setMasterSound(true, v);
              setPrefs({ ...unifiedNotificationService.getPrefs() });
            }}
            className="w-full accent-amber-400 cursor-pointer"
          />
        </div>
      </div>

      {/* Group 3 Promoted Up: All-Yemen Governorates Prayer Times & Adhan Tone */}
      <div
        className={`rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/45 via-slate-900/90 to-slate-950 space-y-4 ${
          compact ? 'p-4' : 'p-5'
        }`}
      >
        <div className="flex items-center justify-between gap-3 flex-wrap border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-xl">
              🕌
            </div>
            <div>
              <h3 className="text-sm font-black text-white">
                نغمة الأذان ومواقيت الصلاة الدقيقة (جميع محافظات اليمن)
              </h3>
              <p className="text-[11px] text-emerald-200/80 font-bold">
                الصلاة القادمة: {nextPrayerInfo.label} الساعة{' '}
                <span className="font-mono tabular-nums text-amber-300">{nextPrayerInfo.time}</span> · متبقي {nextPrayerInfo.remaining}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isPlayingAdhan ? (
              <button
                type="button"
                onClick={() => notificationAudioEngine.stopCurrentAudio()}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/50 text-rose-100 text-xs font-black flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <Square size={12} />
                <span>إيقاف الأذان</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => unifiedNotificationService.previewAdhan()}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/45 text-amber-200 text-xs font-black flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <Play size={13} />
                <span>تشغيل الأذان الحقيقي</span>
              </button>
            )}

            {REAL_HUMAN_ADHAN_URLS[(prefs.prayer.adhanTone || 'adhan_yemeni') as RingtoneId] && (
              <button
                type="button"
                onClick={handleDownloadAdhanOffline}
                disabled={adhanDownloadPct !== null}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer border whitespace-nowrap ${
                  isSelectedAdhanCached
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                    : 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border-cyan-400/40'
                }`}
              >
                {isSelectedAdhanCached ? <CheckCircle2 size={13} /> : <Download size={13} />}
                <span>
                  {adhanDownloadPct !== null
                    ? `جاري الحفظ ${adhanDownloadPct}%`
                    : isSelectedAdhanCached
                    ? 'محفوظ أوفلاين ✓'
                    : 'حفظ للأوفلاين'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleTogglePrayerMaster}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer border whitespace-nowrap ${
                prefs.prayer.enabled && prefs.channels.ch_prayer_times
                  ? 'bg-emerald-500/25 text-emerald-200 border-emerald-400/50'
                  : 'bg-slate-800 text-slate-300 border-white/10'
              }`}
            >
              {prefs.prayer.enabled && prefs.channels.ch_prayer_times ? (
                <>
                  <CheckCircle2 size={14} />
                  <span>الأذان مفعل</span>
                </>
              ) : (
                <>
                  <BellOff size={14} />
                  <span>الأذان موقف</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Yemen Governorate, Adhan Tone, Pre-alert & Minute Offset Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] font-black text-slate-300 flex items-center gap-1">
              <MapPin size={12} className="text-emerald-400" />
              <span>المحافظة اليمنية / المدينة</span>
            </label>
            <select
              value={prefs.prayer.cityId}
              onChange={(e) => {
                unifiedNotificationService.updatePrayerConfig({ cityId: e.target.value });
                setPrefs({ ...unifiedNotificationService.getPrefs() });
              }}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs font-black text-white focus:outline-none focus:border-emerald-400"
            >
              <optgroup label="🇾🇪 المحافظات اليمنية (22 محافظة)">
                {yemenCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameAr}
                  </option>
                ))}
              </optgroup>
              <optgroup label="🌍 مدن عربية إضافية">
                {arabCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameAr}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-black text-slate-300 flex items-center gap-1">
              <Volume2 size={12} className="text-amber-400" />
              <span>نغمة الأذان</span>
            </label>
            <select
              value={prefs.prayer.adhanTone || 'adhan_yemeni'}
              onChange={(e) => {
                const tone = e.target.value as RingtoneId;
                unifiedNotificationService.updatePrayerConfig({ adhanTone: tone });
                setPrefs({ ...unifiedNotificationService.getPrefs() });
                if (tone !== 'silent') {
                  unifiedNotificationService.previewAdhan();
                }
              }}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs font-black text-white focus:outline-none focus:border-amber-400"
            >
              {ADHAN_TONE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-black text-slate-300 flex items-center gap-1">
              <Clock size={12} className="text-emerald-400" />
              <span>توقيت التنبيه</span>
            </label>
            <select
              value={prefs.prayer.preAlertMinutes}
              onChange={(e) => {
                unifiedNotificationService.updatePrayerConfig({
                  preAlertMinutes: parseInt(e.target.value, 10) || 0,
                });
                setPrefs({ ...unifiedNotificationService.getPrefs() });
              }}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-950 border border-white/15 text-xs font-black text-white focus:outline-none focus:border-emerald-400"
            >
              <option value={0}>عند وقت الأذان تماماً</option>
              <option value={5}>قبل الأذان بـ 5 دقائق</option>
              <option value={10}>قبل الأذان بـ 10 دقائق</option>
              <option value={15}>قبل الأذان بـ 15 دقيقة</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-black text-slate-300 flex items-center gap-1">
              <Sliders size={12} className="text-emerald-400" />
              <span className="tabular-nums">
                تدقيق فرق الدقائق ({prefs.prayer.minuteOffset >= 0 ? `+${prefs.prayer.minuteOffset}` : prefs.prayer.minuteOffset} د)
              </span>
            </label>
            <input
              type="range"
              min={-10}
              max={10}
              step={1}
              value={prefs.prayer.minuteOffset}
              onChange={(e) => {
                unifiedNotificationService.updatePrayerConfig({
                  minuteOffset: parseInt(e.target.value, 10) || 0,
                });
                setPrefs({ ...unifiedNotificationService.getPrefs() });
              }}
              className="w-full accent-emerald-400 mt-3 cursor-pointer"
            />
          </div>
        </div>

        {/* Today's 5 Prayers Grid with Individual Toggles */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {(Object.keys(PRAYER_LABELS_AR) as PrayerNameKey[]).map((key) => {
            const active = prefs.prayer.enabled && prefs.prayer.prayers[key];
            const isNext = nextPrayerInfo.key === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleToggleSinglePrayer(key)}
                className={`p-2.5 min-h-[72px] rounded-2xl border text-center transition cursor-pointer ${
                  active
                    ? isNext
                      ? 'bg-emerald-500/25 border-amber-400/60 text-white'
                      : 'bg-emerald-500/15 border-emerald-400/45 text-white'
                    : 'bg-slate-950/60 border-white/10 text-slate-400 opacity-65'
                }`}
              >
                <div className="text-[11px] font-black">{PRAYER_LABELS_AR[key]}</div>
                <div className="text-sm font-black font-mono tabular-nums text-emerald-300 mt-0.5">
                  {todayPrayerSchedule[key]}
                </div>
                <div className="text-[10px] font-bold mt-1 text-slate-300">
                  {active ? (isNext ? 'القادمة · مفعل' : 'تنبيه مفعل') : 'موقف'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Group 1: Shared Channels (All Apps) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-xs sm:text-sm font-black text-amber-300 flex items-center gap-2">
            <Sparkles size={15} />
            <span>١. إشعارات عامة للجميع ({sharedChannels.length} قنوات)</span>
          </h3>
          <span className="text-[10px] font-bold text-slate-400">
            تحكم كامل بالتفعيل وتغيير النغمة
          </span>
        </div>
        <div className="space-y-2">{sharedChannels.map(renderChannelRow)}</div>
      </div>

      {/* Group 2: Audience-Specific Channels */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between px-1 flex-wrap gap-1">
          <h3 className="text-xs sm:text-sm font-black text-cyan-300 flex items-center gap-2">
            <Bell size={15} />
            <span>
              {effectiveApp === 'store_pro'
                ? `٢. إشعارات وأصوات تطبيق الزبائن (${specificChannels.length} قنوات)`
                : `٢. إشعارات خاصة بالتجار والموظفين والإدارة (${specificChannels.length} قنوات)`}
            </span>
          </h3>
          <span className="text-[10px] font-bold text-emerald-400">
            {effectiveApp === 'store_pro'
              ? 'معزولة تماماً عن إشعارات التاجر الداخلية'
              : 'محمية ومعزولة حصراً لتطبيق التجار'}
          </span>
        </div>
        <div className="space-y-2">{specificChannels.map(renderChannelRow)}</div>
      </div>
    </div>
  );
};

export default UnifiedNotificationChannelsPanel;

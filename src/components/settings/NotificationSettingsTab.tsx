/**
 * 🔔 NotificationSettingsTab.tsx
 * =========================================================================
 * JAM System Pro - Notification & Ringtone Control Center
 * =========================================================================
 * - 10 Category notification toggles (defaulted to True).
 * - Multi-Ringtone selector powered by Web AudioContext API (Zero download).
 * - Live sound preview and category-specific tone assignment.
 * - LocalStorage + Firestore cloud persistence.
 */

import React, { useState, useEffect } from 'react';
import { 
  Bell, Volume2, VolumeX, Play, Check, ShieldCheck, Sparkles, 
  RotateCcw, Save, Smartphone, Radio, Sliders, CheckCircle2,
  AlertTriangle, HelpCircle, RefreshCw
} from 'lucide-react';
import { motion } from 'motion/react';
import { 
  notificationAudioEngine, 
  AVAILABLE_RINGTONES, 
  DEFAULT_CATEGORY_CONFIGS, 
  NotificationCategory, 
  RingtoneId, 
  NotificationAudioSettings 
} from '../../services/notificationAudioEngine';
import { UserProfile } from '../../types';
import { UnifiedNotificationChannelsPanel } from './UnifiedNotificationChannelsPanel';

interface NotificationSettingsTabProps {
  profile: UserProfile | null;
  onShowToast?: (message: string, type: 'success' | 'error') => void;
}

export const NotificationSettingsTab: React.FC<NotificationSettingsTabProps> = ({
  profile,
  onShowToast
}) => {
  const shopId = profile?.ownerId || profile?.shopId || profile?.uid || 'master';

  const [settings, setSettings] = useState<NotificationAudioSettings>(() => 
    notificationAudioEngine.getSettings()
  );
  const [playingRingtone, setPlayingRingtone] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    notificationAudioEngine.setShopId(shopId);
    setSettings(notificationAudioEngine.getSettings());
  }, [shopId]);

  const handleTestRingtone = async (ringtoneId: RingtoneId) => {
    setPlayingRingtone(ringtoneId);
    await notificationAudioEngine.playRingtone(ringtoneId);
    setTimeout(() => {
      setPlayingRingtone(null);
    }, 1200);
  };

  const handleToggleCategory = (categoryKey: NotificationCategory) => {
    setSettings(prev => ({
      ...prev,
      categories: {
        ...prev.categories,
        [categoryKey]: {
          ...prev.categories[categoryKey],
          enabled: !prev.categories[categoryKey]?.enabled
        }
      }
    }));
  };

  const handleChangeCategoryRingtone = (categoryKey: NotificationCategory, ringtone: RingtoneId) => {
    setSettings(prev => ({
      ...prev,
      categories: {
        ...prev.categories,
        [categoryKey]: {
          ...prev.categories[categoryKey],
          ringtone
        }
      }
    }));
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await notificationAudioEngine.saveSettings(settings, shopId);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
      if (onShowToast) {
        onShowToast('تم حفظ وتثبيت إعدادات الإشعارات والنغمات الصوتية بنجاح!', 'success');
      }
    } catch (err: any) {
      if (onShowToast) {
        onShowToast('فشل حفظ إعدادات الإشعارات: ' + err.message, 'error');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = () => {
    if (!window.confirm('هل تود استعادة الإعدادات الافتراضية لكافة النغمات وتفعيل جميع الإشعارات؟')) return;
    
    const defaultCategories: any = {};
    (Object.keys(DEFAULT_CATEGORY_CONFIGS) as NotificationCategory[]).forEach(k => {
      defaultCategories[k] = {
        enabled: true,
        ringtone: DEFAULT_CATEGORY_CONFIGS[k].ringtone
      };
    });

    const resetSettings: NotificationAudioSettings = {
      masterEnabled: true,
      masterVolume: 0.85,
      defaultRingtone: 'chime',
      categories: defaultCategories,
      lastUpdated: new Date().toISOString()
    };

    setSettings(resetSettings);
    notificationAudioEngine.saveSettings(resetSettings, shopId);
    if (onShowToast) {
      onShowToast('تمت استعادة الضبط الافتراضي للإشعارات بنجاح.', 'success');
    }
  };

  const categoryKeys = Object.keys(DEFAULT_CATEGORY_CONFIGS) as NotificationCategory[];

  return (
    <div className="space-y-6 text-right" dir="rtl">
      {/* Header Banner */}
      <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-r from-navy-950 via-slate-900 to-navy-900 border border-gold-500/30 text-white shadow-xl relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 text-gold-400 border border-amber-500/40 flex items-center justify-center font-bold text-xl shadow-inner">
              <Bell size={24} className="animate-pulse" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
                <span>مركز الإشعارات والتحكم الصوتي والنغمات</span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Web Audio API
                </span>
              </h2>
              <p className="text-xs text-slate-300 font-medium mt-0.5">
                تخصيص نغمات التنبيه التفاعلية للهواتف، تفعيل فئات الإشعارات، وضبط الصوت الفوري بصفر حجم ملفات.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white border border-white/10 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
              title="استعادة الضبط الافتراضي"
            >
              <RotateCcw size={14} />
              <span>استعادة الافتراضي</span>
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 hover:brightness-110 text-slate-950 text-xs font-black shadow-lg shadow-amber-500/20 flex items-center gap-2 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? (
                <>
                  <RefreshCw size={14} className="animate-spin text-slate-950" />
                  <span>جاري الحفظ...</span>
                </>
              ) : saveSuccess ? (
                <>
                  <CheckCircle2 size={15} className="text-slate-950" />
                  <span>تم التثبيت ✓</span>
                </>
              ) : (
                <>
                  <Save size={15} className="text-slate-950" />
                  <span>حفظ وتثبيت التفضيلات</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Structured Android Notification Channels & Prayer Times Control Center */}
      <UnifiedNotificationChannelsPanel appTarget="jam_store" onShowToast={onShowToast} />

      {/* Master Audio Controller Card */}
      <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl ${settings.masterEnabled ? 'bg-amber-500/10 text-amber-500' : 'bg-slate-100 dark:bg-slate-800 text-slate-400'}`}>
              {settings.masterEnabled ? <Volume2 size={20} /> : <VolumeX size={20} />}
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                مفتاح الصوت العام للتنبيهات (Master Sound Switch)
              </h3>
              <p className="text-[11px] text-slate-400 font-medium">
                تشغيل أو كتم كافة النغمات الصوتية في النظام بضغطة زر واحدة
              </p>
            </div>
          </div>

          <label className="relative inline-flex items-center cursor-pointer">
            <input 
              type="checkbox" 
              checked={settings.masterEnabled} 
              onChange={(e) => setSettings(prev => ({ ...prev, masterEnabled: e.target.checked }))}
              className="sr-only peer"
            />
            <div className="w-12 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:right-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-amber-500"></div>
          </label>
        </div>

        {/* Volume Level Slider */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center pt-1">
          <div className="space-y-1.5">
            <div className="flex justify-between items-center text-xs font-bold text-slate-700 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <Sliders size={14} className="text-amber-500" />
                <span>مستوى الصوت العام:</span>
              </span>
              <span className="font-mono text-amber-500 font-black">
                {Math.round(settings.masterVolume * 100)}%
              </span>
            </div>
            <input 
              type="range"
              min="0.05"
              max="1.0"
              step="0.05"
              value={settings.masterVolume}
              onChange={(e) => setSettings(prev => ({ ...prev, masterVolume: parseFloat(e.target.value) }))}
              disabled={!settings.masterEnabled}
              className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-500 disabled:opacity-40"
            />
          </div>

          <div className="flex items-center justify-end gap-2">
            <span className="text-xs text-slate-400 font-medium hidden sm:inline">
              النغمة الافتراضية للنظام:
            </span>
            <select
              value={settings.defaultRingtone}
              onChange={(e) => setSettings(prev => ({ ...prev, defaultRingtone: e.target.value as RingtoneId }))}
              disabled={!settings.masterEnabled}
              className="px-3 py-1.5 rounded-xl text-xs font-black bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 cursor-pointer disabled:opacity-40"
            >
              {AVAILABLE_RINGTONES.map(r => (
                <option key={r.id} value={r.id}>
                  {r.icon} {r.arabicName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => handleTestRingtone(settings.defaultRingtone)}
              disabled={!settings.masterEnabled}
              className="px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-500 border border-amber-500/30 text-xs font-bold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-40"
              title="تجربة النغمة الافتراضية"
            >
              <Play size={12} className={playingRingtone === settings.defaultRingtone ? 'animate-spin' : ''} />
              <span>تجربة</span>
            </button>
          </div>
        </div>
      </div>

      {/* Ringtones Showcase Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-gold-400 animate-pulse" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              قائمة النغمات الصوتية المدمجة (Ringtone Showcase)
            </h3>
          </div>
          <span className="text-[11px] text-slate-400 font-bold">
            صوتيات عالية النقاوة مولدة برمجياً بصفر ميجابايت
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {AVAILABLE_RINGTONES.map((ringtone) => {
            const isDefault = settings.defaultRingtone === ringtone.id;
            const isPlaying = playingRingtone === ringtone.id;

            return (
              <div 
                key={ringtone.id}
                className={`p-3.5 rounded-2xl border transition-all duration-200 relative flex flex-col justify-between gap-3 ${
                  isDefault 
                    ? 'bg-amber-500/5 dark:bg-amber-950/20 border-amber-500/50 shadow-sm' 
                    : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-2xl">{ringtone.icon}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-md font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                      {ringtone.tag}
                    </span>
                  </div>
                  <h4 className="text-xs font-black text-slate-900 dark:text-white mt-2">
                    {ringtone.arabicName}
                  </h4>
                  <p className="text-[10px] text-slate-400 line-clamp-2 mt-1 leading-relaxed">
                    {ringtone.description}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80">
                  <button
                    type="button"
                    onClick={() => handleTestRingtone(ringtone.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                      isPlaying
                        ? 'bg-amber-500 text-slate-950 animate-pulse'
                        : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Play size={12} className={isPlaying ? 'animate-spin' : ''} />
                    <span>{isPlaying ? 'جاري العزف...' : 'استماع'}</span>
                  </button>

                  {isDefault ? (
                    <span className="text-[10px] font-black text-amber-500 flex items-center gap-1">
                      <Check size={12} /> افتراضي
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSettings(prev => ({ ...prev, defaultRingtone: ringtone.id }))}
                      className="text-[10px] font-bold text-slate-400 hover:text-amber-500 transition-colors cursor-pointer"
                    >
                      تعيين كافتراضي
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 10 Category Switches & Tone Assignation Table */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              فئات الإشعارات والتحكم بالنغمات المخصصة (10 فئات تشغيلية)
            </h3>
          </div>
          <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
            مفعلة مسبقاً بنسبة 100% افتراضياً (Default: True)
          </span>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm divide-y divide-slate-100 dark:divide-slate-800/60">
          {categoryKeys.map((categoryKey, index) => {
            const config = DEFAULT_CATEGORY_CONFIGS[categoryKey];
            const currentCatState = settings.categories[categoryKey] || {
              enabled: true,
              ringtone: config.ringtone
            };
            const isEnabled = currentCatState.enabled;
            const currentRingtoneId = currentCatState.ringtone;
            const isPlaying = playingRingtone === currentRingtoneId;

            return (
              <div 
                key={categoryKey}
                className={`p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center justify-between gap-3.5 transition-colors ${
                  isEnabled 
                    ? 'hover:bg-slate-50/50 dark:hover:bg-slate-800/30' 
                    : 'bg-slate-50/60 dark:bg-slate-950/40 opacity-60'
                }`}
              >
                {/* Left: Info */}
                <div className="flex items-start sm:items-center gap-3 min-w-0">
                  <div 
                    className="w-10 h-10 rounded-2xl flex items-center justify-center text-lg shrink-0 shadow-inner"
                    style={{ backgroundColor: `${config.badgeColor}15`, color: config.badgeColor, border: `1px solid ${config.badgeColor}30` }}
                  >
                    <span>{config.icon}</span>
                  </div>

                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono font-bold text-slate-400">#{index + 1}</span>
                      <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                        {config.title}
                      </h4>
                      <span 
                        className="text-[9px] font-bold px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: `${config.badgeColor}15`, color: config.badgeColor }}
                      >
                        {isEnabled ? 'مفعل' : 'معطل'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed truncate max-w-xl">
                      {config.description}
                    </p>
                  </div>
                </div>

                {/* Right: Ringtone Selector + Toggle */}
                <div className="flex items-center gap-3 shrink-0 self-end md:self-center">
                  {/* Assigned Ringtone Dropdown */}
                  <div className="flex items-center gap-1.5">
                    <select
                      value={currentRingtoneId}
                      onChange={(e) => handleChangeCategoryRingtone(categoryKey, e.target.value as RingtoneId)}
                      disabled={!isEnabled || !settings.masterEnabled}
                      className="px-2.5 py-1.5 rounded-xl text-xs font-black bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-amber-500 cursor-pointer disabled:opacity-40"
                      title="النغمة المخصصة لهذه الفئة"
                    >
                      {AVAILABLE_RINGTONES.map(r => (
                        <option key={r.id} value={r.id}>
                          {r.icon} {r.arabicName}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => handleTestRingtone(currentRingtoneId)}
                      disabled={!isEnabled || !settings.masterEnabled}
                      className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-amber-500 transition-colors cursor-pointer disabled:opacity-30"
                      title="تجربة النغمة المحددة لهذه الفئة"
                    >
                      <Play size={13} className={isPlaying ? 'animate-spin' : ''} />
                    </button>
                  </div>

                  {/* Category Switch Toggle */}
                  <label className="relative inline-flex items-center cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={isEnabled} 
                      onChange={() => handleToggleCategory(categoryKey)}
                      className="sr-only peer"
                    />
                    <div className="w-11 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:right-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default NotificationSettingsTab;

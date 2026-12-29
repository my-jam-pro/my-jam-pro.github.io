import React, { useEffect, useState } from 'react';
import {
  Palette,
  Sun,
  Moon,
  Sparkles,
  CheckCircle2,
  FileText,
  Wallet,
  Receipt,
  UserCheck,
  MapPin
} from 'lucide-react';
import {
  userThemeService,
  UserIsolatedThemeConfig,
  UserThemeMode
} from '../../services/userThemeService';
import { UserProfile } from '../../types';

interface UserThemeSettingsCardProps {
  profile: UserProfile | null;
  city: string;
  onChangeCity: (city: string) => void;
}

export default function UserThemeSettingsCard({
  profile,
  city,
  onChangeCity
}: UserThemeSettingsCardProps) {
  const uid = profile?.uid || 'guest';
  const [themeConfig, setThemeConfig] = useState<UserIsolatedThemeConfig>(() =>
    userThemeService.getUserTheme(uid, profile)
  );
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setThemeConfig(userThemeService.getUserTheme(uid, profile));
    const handleSync = () => {
      setThemeConfig(userThemeService.getUserTheme(uid, profile));
    };
    window.addEventListener('jam:user-theme-changed', handleSync);
    return () => window.removeEventListener('jam:user-theme-changed', handleSync);
  }, [uid, profile?.uid]);

  const handleUpdateTheme = async (patch: Partial<UserIsolatedThemeConfig>) => {
    const updated = await userThemeService.saveUserTheme(uid, patch);
    setThemeConfig(updated);
    setSavedNotice('تم حفظ الثيم والألوان الافتراضية لحسابك بشكل معزول بنجاح');
    setTimeout(() => setSavedNotice(null), 3000);
  };

  const themes: Array<{
    id: UserThemeMode;
    title: string;
    subtitle: string;
    badge: string;
    icon: React.ComponentType<any>;
    previewBg: string;
    previewCard: string;
    previewText: string;
    previewBorder: string;
    previewAccent: string;
  }> = [
    {
      id: 'standard-white',
      title: 'الثيم العادي الأبيض القياسي',
      subtitle: 'صفحات بيضاء نقية مثل كل البرامج المحاسبية مع خطوط وعناوين فواتير وأدراج وسندات عالية الوضوح',
      badge: 'أبيض قياسي (موصى به)',
      icon: Sun,
      previewBg: '#F8FAFC',
      previewCard: '#FFFFFF',
      previewText: '#0F172A',
      previewBorder: '#CBD5E1',
      previewAccent: '#DEB238'
    },
    {
      id: 'luxury-dark',
      title: 'الثيم الداكن الفاخر (ذهبي فاتح)',
      subtitle: 'خلفية كحلية داكنة مع اللون الذهبي الفاتح المشرق وتباين مريح للعمل الليلي',
      badge: 'داكن ذهبي فاتح',
      icon: Moon,
      previewBg: '#0B1120',
      previewCard: '#111827',
      previewText: '#F8FAFC',
      previewBorder: '#DEB238',
      previewAccent: '#F2C94C'
    },
    {
      id: 'classic-warm',
      title: 'الثيم الكلاسيكي الدافئ',
      subtitle: 'صفحات ورقية فاتحة مريحة للعين مع ألوان خطوط وفواتير وسندات متوازنة',
      badge: 'كلاسيكي مريح',
      icon: Sparkles,
      previewBg: '#FCFBF7',
      previewCard: '#FFFFFF',
      previewText: '#1E293B',
      previewBorder: '#E2D9C5',
      previewAccent: '#DEB238'
    }
  ];

  const accents: Array<{
    id: UserIsolatedThemeConfig['primaryAccent'];
    label: string;
    desc: string;
    swatch: string;
  }> = [
    {
      id: 'gold-light',
      label: 'الذهبي الفاتح المشرق',
      desc: 'لون ذهبي فاتح متوازن للأزرار والأيقونات والشريط',
      swatch: '#DEB238'
    },
    {
      id: 'ocean-blue',
      label: 'الأزرق المحاسبي الرسمي',
      desc: 'أزرق واضح للعناوين والأزرار والفواتير القياسية',
      swatch: '#2563EB'
    },
    {
      id: 'emerald-green',
      label: 'الأخضر الزمردي المالي',
      desc: 'أخضر مصرفي للأدراج النقدية والسندات المحاسبية',
      swatch: '#059669'
    }
  ];

  return (
    <div className="md:col-span-2 bg-white dark:bg-navy-800 p-6 md:p-8 rounded-[2.5rem] border border-slate-200 dark:border-navy-700 shadow-lg space-y-6">
      {/* Header & Isolation Badge */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-navy-700 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-500 flex items-center justify-center shrink-0">
            <Palette size={24} />
          </div>
          <div>
            <h4 className="text-lg md:text-xl font-black text-slate-900 dark:text-white">
              إعدادات اللون والثيم الموحدة (معزولة لكل مستخدم)
            </h4>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">
              اختر نوع الثيم الافتراضي الخاص بك وألوان الصفحات والخطوط والأدراج والسندات والفواتير والأزرار
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-black shrink-0">
          <UserCheck size={16} className="shrink-0" />
          <span>معزول لحسابك فقط: {profile?.name || 'المستخدم الحالي'}</span>
        </div>
      </div>

      {savedNotice && (
        <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-black flex items-center gap-2">
          <CheckCircle2 size={16} className="shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* 1. Theme Mode Cards */}
      <div className="space-y-3">
        <label className="text-xs font-black text-slate-700 dark:text-slate-300 block">
          ١. اختر الثيم الافتراضي الخاص بحسابك (منعزل تماماً عن بقية المستخدمين):
        </label>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {themes.map((t) => {
            const isSelected = themeConfig.themeMode === t.id;
            const IconComp = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleUpdateTheme({ themeMode: t.id })}
                className={`text-right p-4 rounded-2xl border-2 transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                  isSelected
                    ? 'border-[#DEB238] bg-amber-500/10 shadow-md ring-2 ring-[#DEB238]/30'
                    : 'border-slate-200 dark:border-navy-700 bg-slate-50/70 dark:bg-navy-900/60 hover:border-slate-300'
                }`}
              >
                <div className="space-y-2 w-full">
                  <div className="flex items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                      {t.badge}
                    </span>
                    <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                      <IconComp size={18} />
                    </div>
                  </div>

                  <h5 className="text-sm font-black text-slate-900 dark:text-white">
                    {t.title}
                  </h5>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 leading-relaxed">
                    {t.subtitle}
                  </p>
                </div>

                {/* Mini Visual Preview of Page, Invoice, Drawer, and Button */}
                <div
                  className="w-full p-2.5 rounded-xl border space-y-1.5"
                  style={{
                    backgroundColor: t.previewBg,
                    borderColor: t.previewBorder
                  }}
                >
                  <div className="flex items-center justify-between px-2 py-1 rounded bg-[#0F172A] text-white text-[9px] font-black">
                    <span>الشريط العلوي الموحد</span>
                    <span style={{ color: '#F2C94C' }}>● ذهبي فاتح</span>
                  </div>
                  <div
                    className="p-2 rounded border flex items-center justify-between text-[10px] font-black"
                    style={{
                      backgroundColor: t.previewCard,
                      borderColor: t.previewBorder,
                      color: t.previewText
                    }}
                  >
                    <span>فاتورة / سند / درج</span>
                    <span
                      className="px-2 py-0.5 rounded text-[9px]"
                      style={{
                        backgroundColor: t.previewAccent,
                        color: '#0F172A'
                      }}
                    >
                      زر واضـح
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Accent Color & Invoice/Voucher/Drawer Harmonization */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
        <div className="space-y-2.5">
          <label className="text-xs font-black text-slate-700 dark:text-slate-300 block">
            ٢. لون الأزرار والأيقونات والعناوين البارزة:
          </label>
          <div className="grid grid-cols-1 gap-2.5">
            {accents.map((acc) => {
              const active = themeConfig.primaryAccent === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onClick={() => handleUpdateTheme({ primaryAccent: acc.id })}
                  className={`p-3 rounded-xl border text-right flex items-center justify-between gap-3 transition-all cursor-pointer ${
                    active
                      ? 'border-[#DEB238] bg-amber-500/10'
                      : 'border-slate-200 dark:border-navy-700 bg-slate-50 dark:bg-navy-900'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-6 h-6 rounded-lg border border-black/15 shrink-0 shadow-sm"
                      style={{ backgroundColor: acc.swatch }}
                    />
                    <div>
                      <div className="text-xs font-black text-slate-900 dark:text-white">
                        {acc.label}
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                        {acc.desc}
                      </div>
                    </div>
                  </div>
                  {active && <CheckCircle2 size={16} className="text-amber-500 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Invoices, Vouchers, Cash Drawers & City */}
        <div className="space-y-4">
          <div className="space-y-2.5">
            <label className="text-xs font-black text-slate-700 dark:text-slate-300 block">
              ٣. تنسيق ألوان الفواتير والسندات والأدراج والخطوط:
            </label>
            <div className="p-4 rounded-2xl border border-slate-200 dark:border-navy-700 bg-slate-50 dark:bg-navy-900 space-y-3">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-700">
                  <FileText size={16} className="mx-auto text-blue-600 dark:text-blue-400 mb-1" />
                  <span className="text-[11px] font-black text-slate-900 dark:text-white block">الفواتير</span>
                  <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">عناوين وخطوط واضحة</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-700">
                  <Receipt size={16} className="mx-auto text-amber-600 dark:text-amber-400 mb-1" />
                  <span className="text-[11px] font-black text-slate-900 dark:text-white block">الإسناد والسندات</span>
                  <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">تباين رسمي متناسق</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-700">
                  <Wallet size={16} className="mx-auto text-emerald-600 dark:text-emerald-400 mb-1" />
                  <span className="text-[11px] font-black text-slate-900 dark:text-white block">الأدراج والصناديق</span>
                  <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">أرقام وأزرار بارزة</span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-navy-700">
                <div>
                  <p className="text-xs font-black text-slate-900 dark:text-white">
                    تباين عالٍ لعناوين وخطوط الفواتير والسندات
                  </p>
                  <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    يضمن وضوح كافة الأرقام والبيانات في الشاشة والطباعة
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateTheme({
                      fontContrast: themeConfig.fontContrast === 'high' ? 'normal' : 'high'
                    })
                  }
                  className={`w-12 h-6 rounded-full transition-colors relative cursor-pointer ${
                    themeConfig.fontContrast === 'high'
                      ? 'bg-emerald-500'
                      : 'bg-slate-300 dark:bg-navy-700'
                  }`}
                >
                  <div
                    className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${
                      themeConfig.fontContrast === 'high' ? 'left-7' : 'left-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* City Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <MapPin size={14} className="text-amber-500" />
              <span>المدينة (للمواقيت الفلكية والتقارير المحلية):</span>
            </label>
            <select
              className="w-full bg-slate-50 dark:bg-navy-900 border border-slate-200 dark:border-navy-700 px-4 py-3 rounded-xl font-black text-xs text-slate-900 dark:text-white focus:outline-none focus:border-amber-500"
              value={city}
              onChange={(e) => onChangeCity(e.target.value)}
            >
              <option value="Sanaa">صنعاء</option>
              <option value="Aden">عدن</option>
              <option value="Taiz">تعز</option>
              <option value="Ibb">إب</option>
              <option value="Hodeidah">الحديدة</option>
              <option value="Mukalla">المكلا</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}

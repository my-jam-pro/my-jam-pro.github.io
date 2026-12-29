/**
 * 🔗 AppLinksManagerModal.tsx
 * ----------------------------------------------------
 * واجهة إدارة وتحديث جميع روابط المنظومة وقنوات التواصل والتحميل لمرة واحدة
 */

import React, { useState } from 'react';
import { 
  Link2, 
  Smartphone, 
  Monitor, 
  Globe, 
  ExternalLink, 
  Save, 
  X, 
  CheckCircle2, 
  AlertCircle, 
  Crown, 
  Video, 
  Send, 
  MessageCircle, 
  PhoneCall, 
  Gift, 
  RefreshCw 
} from 'lucide-react';
import { useAppLinks, AppLinksConfig, DEFAULT_APP_LINKS } from '../services/appLinksService';

interface AppLinksManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  userEmail?: string;
}

export const AppLinksManagerModal: React.FC<AppLinksManagerModalProps> = ({
  isOpen,
  onClose,
  userEmail
}) => {
  const { links, saveLinks } = useAppLinks();
  const [formData, setFormData] = useState<AppLinksConfig>(links);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Sync state when modal opens
  React.useEffect(() => {
    if (isOpen) {
      setFormData(links);
      setToast(null);
    }
  }, [isOpen, links]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setToast(null);
    try {
      const result = await saveLinks(formData, userEmail);
      if (result.success) {
        setToast({ type: 'success', message: '✅ تم حفظ الروابط بنجاح! تم تعميمها فورياً في كافة كروت التفعيل ورسائل الواتساب والتطبيقات.' });
        setTimeout(() => {
          setToast(null);
        }, 4000);
      } else {
        setToast({ type: 'error', message: result.message || 'فشل حفظ الروابط' });
      }
    } catch (err: any) {
      setToast({ type: 'error', message: err.message || 'حدث خطأ أثناء الحفظ' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = () => {
    if (window.confirm('هل تريد استعادة الروابط الافتراضية الموصى بها للمنظومة؟')) {
      setFormData({ ...DEFAULT_APP_LINKS });
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
      <div 
        className="relative w-full max-w-3xl bg-slate-900 border border-amber-500/30 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col animate-in fade-in zoom-in-95 duration-200"
      >
          {/* Header */}
          <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-transparent border-b border-amber-500/20 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-600 text-slate-950 flex items-center justify-center font-black shadow-lg shadow-amber-500/20">
                <Link2 size={22} className="stroke-[2.5]" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                  <span>إدارة روابط المنظومة والتحميلات والقنوات الرسمية</span>
                  <span className="text-[10px] bg-amber-500 text-slate-950 font-black px-2 py-0.5 rounded-full">
                    تحديث لمرة واحدة
                  </span>
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  أدخل الروابط هنا مرة واحدة ليتم تحديثها تلقائياً في كروت التفعيل، ورسائل الواتساب، والتحميلات لكافة المشتركين.
                </p>
              </div>
            </div>

            <button 
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>

          {/* Form */}
          <form onSubmit={handleSave} className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1">
            {toast && (
              <div className={`p-3.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-2.5 ${
                toast.type === 'success' 
                  ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300' 
                  : 'bg-red-500/15 border border-red-500/30 text-red-300'
              }`}>
                {toast.type === 'success' ? <CheckCircle2 size={18} className="shrink-0" /> : <AlertCircle size={18} className="shrink-0" />}
                <span>{toast.message}</span>
              </div>
            )}

            {/* القسم الأول: روابط تحميل وتثبيت النسخ */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/5 pb-2">
                <span className="text-xs font-black text-amber-400 flex items-center gap-1.5">
                  <Smartphone size={15} /> 1. روابط تحميل وتثبيت نسخ النظام
                </span>
                <span className="text-[10px] text-slate-400">تصل للمشترك في كرت التفعيل ورسائل الواتساب</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* رابط تحميل الأندرويد */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span className="flex items-center gap-1.5"><Smartphone size={13} className="text-emerald-400" /> رابط تحميل تطبيق الجوال (Android APK)</span>
                    {formData.apkDownloadUrl && (
                      <a href={formData.apkDownloadUrl} target="_blank" rel="noreferrer" className="text-[10px] text-sky-400 hover:underline flex items-center gap-0.5">
                        تجربة <ExternalLink size={10} />
                      </a>
                    )}
                  </label>
                  <input 
                    type="url"
                    value={formData.apkDownloadUrl}
                    onChange={(e) => setFormData({ ...formData, apkDownloadUrl: e.target.value })}
                    placeholder="https://.../app-release.apk"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700/60 rounded-xl text-xs font-mono text-emerald-300 outline-none focus:border-amber-400"
                    dir="ltr"
                  />
                </div>

                {/* رابط تحميل الكمبيوتر */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span className="flex items-center gap-1.5"><Monitor size={13} className="text-blue-400" /> رابط تحميل برنامج الكمبيوتر (Windows EXE)</span>
                    {formData.exeDownloadUrl && (
                      <a href={formData.exeDownloadUrl} target="_blank" rel="noreferrer" className="text-[10px] text-sky-400 hover:underline flex items-center gap-0.5">
                        تجربة <ExternalLink size={10} />
                      </a>
                    )}
                  </label>
                  <input 
                    type="url"
                    value={formData.exeDownloadUrl}
                    onChange={(e) => setFormData({ ...formData, exeDownloadUrl: e.target.value })}
                    placeholder="https://.../JAM-System-Pro-Setup.exe"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700/60 rounded-xl text-xs font-mono text-blue-300 outline-none focus:border-amber-400"
                    dir="ltr"
                  />
                </div>

                {/* رابط الدخول السحابي المباشر */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span className="flex items-center gap-1.5"><Globe size={13} className="text-cyan-400" /> رابط الدخول السحابي المباشر (Web App URL)</span>
                    {formData.webAppUrl && (
                      <a href={formData.webAppUrl} target="_blank" rel="noreferrer" className="text-[10px] text-sky-400 hover:underline flex items-center gap-0.5">
                        تجربة <ExternalLink size={10} />
                      </a>
                    )}
                  </label>
                  <input 
                    type="url"
                    value={formData.webAppUrl}
                    onChange={(e) => setFormData({ ...formData, webAppUrl: e.target.value })}
                    placeholder="https://ais-..."
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700/60 rounded-xl text-xs font-mono text-cyan-300 outline-none focus:border-amber-400"
                    dir="ltr"
                  />
                </div>

                {/* رابط بوابة الزبائن والارتباط */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span className="flex items-center gap-1.5"><Crown size={13} className="text-amber-400" /> رابط بوابة الزبائن والارتباط المباشر (VIP Portal)</span>
                    {formData.customerPortalUrl && (
                      <a href={formData.customerPortalUrl} target="_blank" rel="noreferrer" className="text-[10px] text-sky-400 hover:underline flex items-center gap-0.5">
                        تجربة <ExternalLink size={10} />
                      </a>
                    )}
                  </label>
                  <input 
                    type="url"
                    value={formData.customerPortalUrl}
                    onChange={(e) => setFormData({ ...formData, customerPortalUrl: e.target.value })}
                    placeholder="https://...?mode=customer_b2c"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700/60 rounded-xl text-xs font-mono text-amber-300 outline-none focus:border-amber-400"
                    dir="ltr"
                  />
                </div>
              </div>
            </div>

            {/* القسم الثاني: قنوات المتابعة والشروحات والدعم */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-white/5 pb-2">
                <span className="text-xs font-black text-amber-400 flex items-center gap-1.5">
                  <Video size={15} className="text-red-400" /> 2. قنوات الشروحات والدعم والتواصل الرسمية
                </span>
                <span className="text-[10px] text-slate-400">تظهر في كرت التفعيل ورسائل المشتركين</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* رابط قناة اليوتيوب */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span className="flex items-center gap-1.5"><Video size={13} className="text-red-400" /> رابط قناة اليوتيوب لمشاهدة الشروحات</span>
                    {formData.youtubeTutorialsUrl && (
                      <a href={formData.youtubeTutorialsUrl} target="_blank" rel="noreferrer" className="text-[10px] text-sky-400 hover:underline flex items-center gap-0.5">
                        فتح <ExternalLink size={10} />
                      </a>
                    )}
                  </label>
                  <input 
                    type="url"
                    value={formData.youtubeTutorialsUrl}
                    onChange={(e) => setFormData({ ...formData, youtubeTutorialsUrl: e.target.value })}
                    placeholder="https://www.youtube.com/@jamstore-h1c"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700/60 rounded-xl text-xs font-mono text-red-300 outline-none focus:border-amber-400"
                    dir="ltr"
                  />
                </div>

                {/* رابط قناة التلجرام */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span className="flex items-center gap-1.5"><Send size={13} className="text-sky-400" /> رابط قناة التلجرام الرسمية</span>
                    {formData.telegramChannelUrl && (
                      <a href={formData.telegramChannelUrl} target="_blank" rel="noreferrer" className="text-[10px] text-sky-400 hover:underline flex items-center gap-0.5">
                        فتح <ExternalLink size={10} />
                      </a>
                    )}
                  </label>
                  <input 
                    type="url"
                    value={formData.telegramChannelUrl}
                    onChange={(e) => setFormData({ ...formData, telegramChannelUrl: e.target.value })}
                    placeholder="https://t.me/jampronet"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700/60 rounded-xl text-xs font-mono text-sky-300 outline-none focus:border-amber-400"
                    dir="ltr"
                  />
                </div>

                {/* رابط قناة الواتساب */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span className="flex items-center gap-1.5"><MessageCircle size={13} className="text-emerald-400" /> رابط قناة الواتساب الرسمية</span>
                    {formData.whatsappChannelUrl && (
                      <a href={formData.whatsappChannelUrl} target="_blank" rel="noreferrer" className="text-[10px] text-sky-400 hover:underline flex items-center gap-0.5">
                        فتح <ExternalLink size={10} />
                      </a>
                    )}
                  </label>
                  <input 
                    type="url"
                    value={formData.whatsappChannelUrl}
                    onChange={(e) => setFormData({ ...formData, whatsappChannelUrl: e.target.value })}
                    placeholder="https://whatsapp.com/channel/0029VbE4Jzk8KMqgIy0UdM3B"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700/60 rounded-xl text-xs font-mono text-emerald-300 outline-none focus:border-amber-400"
                    dir="ltr"
                  />
                </div>

                {/* رابط صفحة الفيسبوك الرسمية */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span className="flex items-center gap-1.5"><Globe size={13} className="text-blue-400" /> رابط صفحة الفيسبوك الرسمية</span>
                    {formData.facebookPageUrl && (
                      <a href={formData.facebookPageUrl} target="_blank" rel="noreferrer" className="text-[10px] text-sky-400 hover:underline flex items-center gap-0.5">
                        فتح <ExternalLink size={10} />
                      </a>
                    )}
                  </label>
                  <input 
                    type="url"
                    value={formData.facebookPageUrl || ''}
                    onChange={(e) => setFormData({ ...formData, facebookPageUrl: e.target.value })}
                    placeholder="https://www.facebook.com/share/1A56EEyqL6/"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700/60 rounded-xl text-xs font-mono text-blue-300 outline-none focus:border-amber-400"
                    dir="ltr"
                  />
                </div>

                {/* رقم هاتف مالك المشروع */}
                <div className="space-y-1 sm:col-span-2">
                  <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                    <PhoneCall size={13} className="text-amber-400" /> رقم هاتف التواصل المعتمد لمالك المشروع والدعم
                  </label>
                  <input 
                    type="text"
                    value={formData.ownerPhone}
                    onChange={(e) => setFormData({ ...formData, ownerPhone: e.target.value })}
                    placeholder="772315106"
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700/60 rounded-xl text-xs font-mono font-bold text-amber-300 outline-none focus:border-amber-400"
                    dir="ltr"
                  />
                </div>
              </div>
            </div>

            {/* القسم الثالث: نص العرض الترويجي الحصري */}
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-white/5 pb-2">
                <span className="text-xs font-black text-amber-400 flex items-center gap-1.5">
                  <Gift size={15} /> 3. نص العرض الترويجي الحصري للإحالات (يظهر في كرت التفعيل)
                </span>
              </div>
              <textarea 
                rows={2}
                value={formData.referralOfferText}
                onChange={(e) => setFormData({ ...formData, referralOfferText: e.target.value })}
                placeholder="عند دعوة 5 من أصحاب المحلات للاشتراك..."
                className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700/60 rounded-xl text-xs font-bold text-slate-200 outline-none focus:border-amber-400"
              />
            </div>

            {/* Actions */}
            <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleResetDefaults}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw size={14} />
                <span>استعادة الافتراضي</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-300 text-xs font-bold transition cursor-pointer"
                >
                  إلغاء
                </button>

                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 text-slate-950 text-xs sm:text-sm font-black shadow-lg shadow-amber-500/20 hover:scale-105 active:scale-95 transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Save size={16} />
                  <span>{isSaving ? 'جاري الحفظ والتعميم...' : '💾 حفظ وتحديث الروابط في كامل المنظومة'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
  );
};

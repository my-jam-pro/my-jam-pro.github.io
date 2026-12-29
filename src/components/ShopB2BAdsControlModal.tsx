import React, { useState, useEffect } from 'react';
import { 
  X, 
  Megaphone, 
  ShieldCheck, 
  Calendar, 
  Clock, 
  Image as ImageIcon, 
  Layers, 
  Save, 
  AlertCircle, 
  CheckCircle, 
  Sparkles,
  ToggleLeft,
  ToggleRight
} from 'lucide-react';
import { 
  StoreAdConfig, 
  getStoreAdConfig, 
  saveStoreAdConfig, 
  ShopTier, 
  getDefaultAllowedTargetTiers 
} from '../services/b2bAdsService';

interface ShopB2BAdsControlModalProps {
  isOpen: boolean;
  onClose: () => void;
  shop: any;
  onUpdated?: () => void;
}

export default function ShopB2BAdsControlModal({
  isOpen,
  onClose,
  shop,
  onUpdated
}: ShopB2BAdsControlModalProps) {
  const [config, setConfig] = useState<StoreAdConfig | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const storeId = shop?.id || shop?.ownerId || shop?.user?.uid || shop?.uid || '';
  const storeName = shop?.shopName || shop?.name || 'المحل';

  useEffect(() => {
    if (!isOpen || !storeId) return;

    setIsLoading(true);
    setStatusMessage(null);

    getStoreAdConfig(storeId).then((loaded) => {
      // If store classification differs, sync tier
      const shopTier = (shop?.businessType || shop?.user?.businessType || loaded.tier) as ShopTier;
      setConfig({
        ...loaded,
        tier: shopTier,
        storeName
      });
      setIsLoading(false);
    }).catch(err => {
      console.error(err);
      setIsLoading(false);
    });
  }, [isOpen, storeId, shop, storeName]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!config || !storeId) return;

    setIsSaving(true);
    setStatusMessage(null);

    try {
      await saveStoreAdConfig(storeId, config);
      setStatusMessage({ type: 'success', text: 'تم حفظ وتحديث إعدادات وصلاحيات الإعلانات للمحل بنجاح!' });
      setIsSaving(false);
      if (onUpdated) onUpdated();
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err: any) {
      console.error(err);
      setStatusMessage({ type: 'error', text: `فشل الحفظ: ${err.message || 'خطأ'}` });
      setIsSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[220] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 overflow-y-auto" dir="rtl">
      <div className="relative w-full max-w-xl bg-slate-900 border border-amber-500/40 rounded-3xl shadow-2xl overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-950 via-slate-900 to-amber-950/40 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-slate-950 flex items-center justify-center font-black shadow-lg shadow-amber-500/20">
              <Megaphone size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black text-white">ضبط صلاحيات وباقة الإعلانات</h3>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  لوحة المطور
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5 font-bold">
                المحل: <span className="text-amber-300">{storeName}</span>
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Form Body */}
        {isLoading || !config ? (
          <div className="p-12 text-center text-slate-400 text-xs">
            جاري تحميل إعدادات الإعلانات للمحل...
          </div>
        ) : (
          <form onSubmit={handleSave} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto custom-scrollbar">
            
            {statusMessage && (
              <div className={`p-3.5 rounded-2xl flex items-center gap-2 text-xs font-bold border ${
                statusMessage.type === 'success' 
                  ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' 
                  : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
              }`}>
                {statusMessage.type === 'success' ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
                <span>{statusMessage.text}</span>
              </div>
            )}

            {/* 1. Toggle Advertising Permission */}
            <div className="bg-slate-950/70 p-4 rounded-2xl border border-white/5 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <ShieldCheck size={16} className="text-amber-400" />
                  <span>تفعيل صلاحية نشر الإعلانات لهذا المحل</span>
                </h4>
                <p className="text-xs text-slate-400 mt-1">
                  عند التفعيل، سيظهر زر "إنشاء إعلان B2B" في مخزن هذا المحل ويتاح له النشر.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setConfig(prev => prev ? ({ ...prev, canAdvertise: !prev.canAdvertise }) : prev)}
                className={`p-1 rounded-2xl transition-colors cursor-pointer flex items-center ${
                  config.canAdvertise ? 'text-amber-400' : 'text-slate-600'
                }`}
              >
                {config.canAdvertise ? (
                  <ToggleRight size={38} className="text-amber-400" />
                ) : (
                  <ToggleLeft size={38} className="text-slate-600" />
                )}
              </button>
            </div>

            {/* 2. Store Tier & Allowed Targets */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-black text-slate-300 mb-1.5">
                  رتبة المحل التجارية
                </label>
                <select
                  value={config.tier}
                  onChange={(e) => {
                    const newTier = e.target.value as ShopTier;
                    setConfig(prev => prev ? ({
                      ...prev,
                      tier: newTier,
                      allowedTargetTiers: getDefaultAllowedTargetTiers(newTier)
                    }) : prev);
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 font-bold cursor-pointer"
                >
                  <option value="importer">🚢 مستورد (يعلن للجملة وجملة الجملة والتجزئة)</option>
                  <option value="mega_wholesale">🏛️ جملة الجملة (يعلن للجملة والتجزئة)</option>
                  <option value="wholesale">📦 جملة (يعلن للتجزئة)</option>
                  <option value="retailer">🏪 تجزئة (محل بيع مباشر)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <Calendar size={14} className="text-amber-400" />
                  <span>تاريخ انتهاء اشتراك باقة الإعلانات</span>
                </label>
                <input
                  type="date"
                  value={config.adSubscriptionExpiry || ''}
                  onChange={(e) => setConfig(prev => prev ? ({ ...prev, adSubscriptionExpiry: e.target.value }) : prev)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 font-mono font-bold cursor-pointer"
                />
              </div>
            </div>

            {/* 3. Daily Ads Limit & Max Images Per Ad */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-black text-slate-300 mb-1.5">
                  كم له إعلانات في اليوم؟ (الحد اليومي)
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={config.dailyAdsLimit}
                  onChange={(e) => setConfig(prev => prev ? ({ ...prev, dailyAdsLimit: Number(e.target.value) || 1 }) : prev)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 font-mono font-bold"
                />
                <span className="text-[10px] text-slate-500 mt-1 block">مثلاً: 3 أو 5 أو 10 إعلانات جديدة يومياً.</span>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <ImageIcon size={14} className="text-indigo-400" />
                  <span>الحد الأقصى للصور لكل إعلان</span>
                </label>
                <select
                  value={config.maxImagesPerAd}
                  onChange={(e) => setConfig(prev => prev ? ({ ...prev, maxImagesPerAd: Number(e.target.value) }) : prev)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 font-bold cursor-pointer"
                >
                  <option value={1}>صورة واحدة فقط (1)</option>
                  <option value={2}>صورتين للمنتج (2)</option>
                  <option value={3}>ثلاث صور (3)</option>
                  <option value={4}>أربع صور (4 كحد أقصى)</option>
                </select>
              </div>
            </div>

            {/* 4. Display Duration & Schedule */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-black text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <Clock size={14} className="text-amber-400" />
                  <span>مدة ظهور صورة المنتج (صلاحية الإعلان)</span>
                </label>
                <select
                  value={config.adDisplayDurationHours}
                  onChange={(e) => setConfig(prev => prev ? ({ ...prev, adDisplayDurationHours: Number(e.target.value) }) : prev)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 font-bold cursor-pointer"
                >
                  <option value={12}>12 ساعة (نصف يوم)</option>
                  <option value={24}>24 ساعة (يوم كامل)</option>
                  <option value={48}>48 ساعة (يومين)</option>
                  <option value={72}>72 ساعة (3 أيام)</option>
                  <option value={168}>أسبوع كامل (7 أيام)</option>
                  <option value={720}>شهر كامل (30 يوم)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-300 mb-1.5">
                  توقيت وجدولة الظهور للمحلات
                </label>
                <select
                  value={config.displaySchedule}
                  onChange={(e) => setConfig(prev => prev ? ({ ...prev, displaySchedule: e.target.value as any }) : prev)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 font-bold cursor-pointer"
                >
                  <option value="always">طوال الوقت (24/7 دون توقف)</option>
                  <option value="hourly">كل ساعة (في أوقات معينة من كل ساعة)</option>
                  <option value="business_hours">أوقات العمل فقط (8:00 صباحاً - 10:00 مساءً)</option>
                </select>
              </div>
            </div>

            {/* 5. Target Tiers Checkboxes */}
            <div className="bg-slate-950/70 p-4 rounded-2xl border border-white/5 space-y-2">
              <label className="text-xs font-black text-slate-300 block">
                الطبقات المستهدفة التي تظهر لها إعلانات هذا المحل:
              </label>
              <div className="flex flex-wrap gap-2 pt-1">
                {[
                  { id: 'mega_wholesale', label: '🏛️ جملة الجملة' },
                  { id: 'wholesale', label: '📦 تجار الجملة' },
                  { id: 'retailer', label: '🏪 محلات التجزئة' }
                ].map(tierOption => {
                  const isChecked = config.allowedTargetTiers?.includes(tierOption.id as ShopTier);
                  return (
                    <button
                      key={tierOption.id}
                      type="button"
                      onClick={() => {
                        setConfig(prev => {
                          if (!prev) return prev;
                          const current = prev.allowedTargetTiers || [];
                          const updated = current.includes(tierOption.id as ShopTier)
                            ? current.filter(t => t !== tierOption.id)
                            : [...current, tierOption.id as ShopTier];
                          return { ...prev, allowedTargetTiers: updated };
                        });
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer flex items-center gap-1.5 ${
                        isChecked 
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' 
                          : 'bg-slate-900 text-slate-500 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <span>{isChecked ? '✓' : '○'}</span>
                      <span>{tierOption.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-black cursor-pointer"
              >
                إغلاق
              </button>

              <button
                type="submit"
                disabled={isSaving}
                className="px-6 py-2.5 bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-amber-500/25 hover:brightness-110 active:scale-95 cursor-pointer flex items-center gap-2"
              >
                <Save size={16} />
                <span>{isSaving ? 'جاري الحفظ...' : 'حفظ الصلاحيات والباقة 💾'}</span>
              </button>
            </div>

          </form>
        )}

      </div>
    </div>
  );
}

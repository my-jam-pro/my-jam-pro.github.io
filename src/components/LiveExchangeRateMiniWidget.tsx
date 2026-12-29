/**
 * 💹 LiveExchangeRateMiniWidget.tsx
 * =========================================================================
 * JAM System Pro - Digital Live Currency Clock & Dual-Rate Switcher
 * =========================================================================
 * - Dual Yemeni Pricing (Sanaa / Aden) switcher at one click.
 * - Dual Update Modes: Direct Manual Edit + Online Auto-Sync.
 * - Digital clock aesthetics with blinking colons, trend badges, and instant sync.
 */

import React, { useState, useEffect } from 'react';
import { 
  TrendingUp, 
  TrendingDown, 
  RefreshCw, 
  Wifi, 
  Coins, 
  Edit3, 
  Check, 
  X, 
  Sparkles,
  ChevronDown,
  Building2,
  Anchor,
  Clock,
  Save,
  CheckCircle2,
  Zap
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { LiveExchangeRateState, YemenExchangeRegion } from '../types';
import { 
  currencyRateService, 
  SANAA_DEFAULT_RATES, 
  ADEN_DEFAULT_RATES 
} from '../services/currencyRateService';

interface LiveExchangeRateMiniWidgetProps {
  ownerId?: string;
  isDark?: boolean;
  compact?: boolean;
  className?: string;
}

export default function LiveExchangeRateMiniWidget({
  ownerId = 'master',
  isDark = true,
  compact = false,
  className = ''
}: LiveExchangeRateMiniWidgetProps) {
  const [rates, setRates] = useState<LiveExchangeRateState>(currencyRateService.getCurrentRates());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [colonBlink, setColonBlink] = useState(true);
  const [activeTab, setActiveTab] = useState<'quick_switch' | 'manual_edit'>('manual_edit');

  // Form edit states for selected region
  const [editRegion, setEditRegion] = useState<YemenExchangeRegion>('sanaa');
  const [editSarBuy, setEditSarBuy] = useState<number>(SANAA_DEFAULT_RATES.sarBuy);
  const [editSarSell, setEditSarSell] = useState<number>(SANAA_DEFAULT_RATES.sarSell);
  const [editUsdBuy, setEditUsdBuy] = useState<number>(SANAA_DEFAULT_RATES.usdBuy);
  const [editUsdSell, setEditUsdSell] = useState<number>(SANAA_DEFAULT_RATES.usdSell);

  const [isSaving, setIsSaving] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncSuccessToast, setSyncSuccessToast] = useState(false);

  // Subscribe to live dual rates
  useEffect(() => {
    const unsub = currencyRateService.subscribeRates(ownerId, (newRates) => {
      setRates(newRates);
      const activeReg = newRates.region || 'sanaa';
      setEditRegion(activeReg);

      const pair = activeReg === 'aden' 
        ? (newRates.adenRates || ADEN_DEFAULT_RATES)
        : (newRates.sanaaRates || SANAA_DEFAULT_RATES);

      setEditSarBuy(pair.sarBuy);
      setEditSarSell(pair.sarSell);
      setEditUsdBuy(pair.usdBuy);
      setEditUsdSell(pair.usdSell);
    });
    return () => unsub();
  }, [ownerId]);

  // Digital clock colon blink every 1000ms
  useEffect(() => {
    const interval = setInterval(() => {
      setColonBlink(prev => !prev);
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleSwitchRegion = async (targetRegion: YemenExchangeRegion) => {
    const updated = await currencyRateService.switchRegion(ownerId, targetRegion);
    setRates(updated);
    setEditRegion(targetRegion);
    const pair = targetRegion === 'aden' 
      ? (updated.adenRates || ADEN_DEFAULT_RATES)
      : (updated.sanaaRates || SANAA_DEFAULT_RATES);
    setEditSarBuy(pair.sarBuy);
    setEditSarSell(pair.sarSell);
    setEditUsdBuy(pair.usdBuy);
    setEditUsdSell(pair.usdSell);

    setSyncSuccessToast(true);
    setTimeout(() => setSyncSuccessToast(false), 2500);
  };

  const handleSaveManualRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const updated = await currencyRateService.updateRegionRates(ownerId, editRegion, {
        sarBuy: Number(editSarBuy),
        sarSell: Number(editSarSell),
        usdBuy: Number(editUsdBuy),
        usdSell: Number(editUsdSell)
      });
      setRates(updated);
      setSyncSuccessToast(true);
      setTimeout(() => setSyncSuccessToast(false), 2500);
      setIsModalOpen(false);
    } catch (err) {
      console.error('Failed to update exchange rates:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleAutoSync = async () => {
    setIsSyncing(true);
    try {
      const updated = await currencyRateService.autoSyncOnlineRates(ownerId);
      setRates(updated);
      setSyncSuccessToast(true);
      setTimeout(() => setSyncSuccessToast(false), 2500);
    } catch (err) {
      console.error('Auto sync failed:', err);
    } finally {
      setIsSyncing(false);
    }
  };

  const isAden = rates.region === 'aden';

  return (
    <div className={`relative inline-block ${className}`} dir="rtl">
      {/* 🌟 شريط الساعة الرقمية لأسعار الصرف في الهيدر (Clickable Header Widget) */}
      <button
        type="button"
        id="btn-live-exchange-rate-widget"
        onClick={() => setIsModalOpen(true)}
        className="group relative flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-1 rounded-2xl cursor-pointer select-none transition-all duration-200 border shadow-md bg-gradient-to-r from-navy-950 via-slate-900 to-navy-900 border-gold-500/30 hover:border-gold-400 hover:shadow-gold-500/20 text-white active:scale-95"
        title="شريط أسعار الصرف الحية (صنعاء / عدن) - انقر للتبديل أو التعديل الفوري"
      >
        {/* شارة المنطقة النشطة: صنعاء أو عدن */}
        <span className={`px-1.5 py-0.5 rounded-lg text-[9px] font-black flex items-center gap-1 border ${
          isAden 
            ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' 
            : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
        }`}>
          {isAden ? <Anchor size={10} /> : <Building2 size={10} />}
          <span>{isAden ? 'عدن' : 'صنعاء'}</span>
        </span>

        {/* فاصل رقمي */}
        <span className={`text-gold-500/70 font-mono font-bold transition-opacity duration-300 ${colonBlink ? 'opacity-100' : 'opacity-25'}`}>
          |
        </span>

        {/* 🇸🇦 سعر الريال السعودي */}
        <div className="flex items-center gap-1">
          <span className="text-[10px] font-black">🇸🇦</span>
          <span className="font-mono text-xs sm:text-sm font-black text-amber-300 tracking-tight">
            {rates.sarBuy}
          </span>
          <span className="text-[8px] text-slate-400 font-bold hidden xs:inline">ر.ي</span>
        </div>

        {/* نقطتان رقميتان وامضتان */}
        <span className={`text-gold-500/60 font-mono text-xs font-bold transition-opacity duration-300 ${colonBlink ? 'opacity-100' : 'opacity-20'}`}>
          :
        </span>

        {/* 🇺🇸 سعر الدولار الأمريكي */}
        <div className="flex items-center gap-1">
          <span className="text-[10px] font-black">🇺🇸</span>
          <span className="font-mono text-xs sm:text-sm font-black text-emerald-400 tracking-tight">
            {rates.usdBuy.toLocaleString()}
          </span>
          <span className="text-[8px] text-slate-400 font-bold hidden xs:inline">ر.ي</span>
        </div>

        {/* مؤشر حركة السعر */}
        <div className="mr-0.5">
          {rates.trend === 'up' ? (
            <TrendingUp size={12} className="text-emerald-400 animate-pulse" />
          ) : rates.trend === 'down' ? (
            <TrendingDown size={12} className="text-rose-400 animate-pulse" />
          ) : (
            <span className="text-[9px] text-slate-500 font-mono">━</span>
          )}
        </div>

        <ChevronDown size={11} className="text-slate-400 group-hover:text-gold-400 transition-colors" />
      </button>

      {/* 🌟 Modal: نافذة التحكم بأسعار الصرف المزدوجة (صنعاء / عدن) والتحديث التلقائي واليدوي */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="w-full max-w-lg bg-slate-900 border border-gold-500/40 rounded-3xl p-5 sm:p-6 shadow-2xl text-white space-y-5"
              dir="rtl"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/20 text-gold-400 border border-amber-500/30 flex items-center justify-center font-bold">
                    <Coins size={20} />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                      <span>محرك أسعار الصرف اليمني (صنعاء / عدن)</span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                        مباشر
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      تحديد التسعيرة المعتمدة للفواتير والحوالات والصناديق النقدية للمتجر
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Toast Feedback */}
              {syncSuccessToast && (
                <div className="p-3 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fade-in">
                  <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
                  <span>تم اعتماد وتحديث أسعار الصرف وتثبيتها لكافة فواتير النظام بنجاح!</span>
                </div>
              )}

              {/* Section 1: 🏛️ Sanaa vs 🌊 Aden 1-Click Fast Switcher */}
              <div className="space-y-2">
                <label className="text-xs font-black text-slate-300 flex items-center justify-between">
                  <span>اختر التسعيرة المعتمدة للمتجر حالياً:</span>
                  <span className="text-[10px] text-gold-400">
                    التسعيرة الحالية: <strong>{isAden ? 'عدن والمحافظات الجنوبية' : 'عاصمة صنعاء'}</strong>
                  </span>
                </label>

                <div className="grid grid-cols-2 gap-3">
                  {/* Option 1: Sanaa */}
                  <button
                    type="button"
                    onClick={() => handleSwitchRegion('sanaa')}
                    className={`p-3.5 rounded-2xl border transition-all text-right cursor-pointer relative overflow-hidden ${
                      !isAden
                        ? 'bg-gradient-to-br from-amber-500/25 via-slate-800 to-amber-500/10 border-amber-400 ring-2 ring-amber-400/30 shadow-lg'
                        : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-black text-white flex items-center gap-1.5">
                        <Building2 size={15} className="text-amber-400" />
                        <span>تسعيرة صنعاء (العاصمة)</span>
                      </span>
                      {!isAden && (
                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black">
                          معتمد الآن ✓
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono space-y-0.5 text-slate-300">
                      <div>🇸🇦 السعودي: شراء <strong className="text-amber-300">{rates.sanaaRates?.sarBuy || SANAA_DEFAULT_RATES.sarBuy}</strong> / بيع <strong className="text-amber-200">{rates.sanaaRates?.sarSell || SANAA_DEFAULT_RATES.sarSell}</strong></div>
                      <div>🇺🇸 الدولار: شراء <strong className="text-emerald-400">{(rates.sanaaRates?.usdBuy || SANAA_DEFAULT_RATES.usdBuy).toLocaleString()}</strong> / بيع <strong className="text-emerald-300">{(rates.sanaaRates?.usdSell || SANAA_DEFAULT_RATES.usdSell).toLocaleString()}</strong></div>
                    </div>
                  </button>

                  {/* Option 2: Aden */}
                  <button
                    type="button"
                    onClick={() => handleSwitchRegion('aden')}
                    className={`p-3.5 rounded-2xl border transition-all text-right cursor-pointer relative overflow-hidden ${
                      isAden
                        ? 'bg-gradient-to-br from-cyan-500/25 via-slate-800 to-cyan-500/10 border-cyan-400 ring-2 ring-cyan-400/30 shadow-lg'
                        : 'bg-slate-800/60 hover:bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-black text-white flex items-center gap-1.5">
                        <Anchor size={15} className="text-cyan-400" />
                        <span>تسعيرة عدن (الجنوب)</span>
                      </span>
                      {isAden && (
                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-cyan-400 text-slate-950 font-black">
                          معتمد الآن ✓
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] font-mono space-y-0.5 text-slate-300">
                      <div>🇸🇦 السعودي: شراء <strong className="text-cyan-300">{rates.adenRates?.sarBuy || ADEN_DEFAULT_RATES.sarBuy}</strong> / بيع <strong className="text-cyan-200">{rates.adenRates?.sarSell || ADEN_DEFAULT_RATES.sarSell}</strong></div>
                      <div>🇺🇸 الدولار: شراء <strong className="text-emerald-400">{(rates.adenRates?.usdBuy || ADEN_DEFAULT_RATES.usdBuy).toLocaleString()}</strong> / بيع <strong className="text-emerald-300">{(rates.adenRates?.usdSell || ADEN_DEFAULT_RATES.usdSell).toLocaleString()}</strong></div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Section 2: Dual Mode Tabs [التحديث التلقائي الحي vs التعديل اليدوي المباشر] */}
              <div className="bg-slate-950/80 p-4 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('quick_switch')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        activeTab === 'quick_switch'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      التحديث التلقائي الحي 🔄
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('manual_edit')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        activeTab === 'manual_edit'
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      التعديل اليدوي المباشر ✏️
                    </button>
                  </div>

                  <span className="text-[10px] text-slate-400 font-mono">
                    آخر تحديث: {new Date(rates.lastUpdated).toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>

                {/* Sub-view 1: Auto Sync */}
                {activeTab === 'quick_switch' && (
                  <div className="space-y-3 pt-1">
                    <p className="text-xs text-slate-300 leading-relaxed">
                      يقوم خيار <strong>التحديث التلقائي</strong> بجلب ورصد مؤشرات أسعار الصرف في السوق اليمني وتحديث الفروقات السعرية فورياً دون الحاجة لإدخال يدوي مستمر.
                    </p>

                    <div className="flex items-center justify-between gap-3 pt-2">
                      <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                        <Wifi size={14} className="text-emerald-400 animate-pulse" />
                        <span>مصدر البيانات: مزامنة البنك المركزي والسوق اللحظي</span>
                      </div>

                      <button
                        type="button"
                        onClick={handleAutoSync}
                        disabled={isSyncing}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black flex items-center gap-2 shadow-md transition-all active:scale-95 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw size={13} className={isSyncing ? 'animate-spin' : ''} />
                        <span>{isSyncing ? 'جاري المزامنة...' : 'مزامنة السوق الآن ⚡'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Sub-view 2: Manual Direct Edit */}
                {activeTab === 'manual_edit' && (
                  <form onSubmit={handleSaveManualRates} className="space-y-3 pt-1">
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span>تعديل تسعيرة:</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditRegion('sanaa');
                            const p = rates.sanaaRates || SANAA_DEFAULT_RATES;
                            setEditSarBuy(p.sarBuy);
                            setEditSarSell(p.sarSell);
                            setEditUsdBuy(p.usdBuy);
                            setEditUsdSell(p.usdSell);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                            editRegion === 'sanaa' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          صنعاء
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditRegion('aden');
                            const p = rates.adenRates || ADEN_DEFAULT_RATES;
                            setEditSarBuy(p.sarBuy);
                            setEditSarSell(p.sarSell);
                            setEditUsdBuy(p.usdBuy);
                            setEditUsdSell(p.usdSell);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                            editRegion === 'aden' ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          عدن
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {/* SAR Buy & Sell */}
                      <div className="space-y-1.5 p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                        <span className="text-[11px] font-black text-amber-300 block">🇸🇦 الريال السعودي (SAR)</span>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-slate-400 block mb-0.5">شراء (Buy):</label>
                            <input
                              type="number"
                              step="0.1"
                              value={editSarBuy}
                              onChange={(e) => setEditSarBuy(parseFloat(e.target.value) || 0)}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-1.5 text-xs font-mono font-bold text-white text-center focus:border-amber-400 outline-none"
                              required
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-400 block mb-0.5">بيع (Sell):</label>
                            <input
                              type="number"
                              step="0.1"
                              value={editSarSell}
                              onChange={(e) => setEditSarSell(parseFloat(e.target.value) || 0)}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-1.5 text-xs font-mono font-bold text-white text-center focus:border-amber-400 outline-none"
                              required
                            />
                          </div>
                        </div>
                      </div>

                      {/* USD Buy & Sell */}
                      <div className="space-y-1.5 p-2.5 rounded-xl bg-slate-900 border border-slate-800">
                        <span className="text-[11px] font-black text-emerald-400 block">🇺🇸 الدولار الأمريكي (USD)</span>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-slate-400 block mb-0.5">شراء (Buy):</label>
                            <input
                              type="number"
                              step="1"
                              value={editUsdBuy}
                              onChange={(e) => setEditUsdBuy(parseFloat(e.target.value) || 0)}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-1.5 text-xs font-mono font-bold text-white text-center focus:border-emerald-400 outline-none"
                              required
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-400 block mb-0.5">بيع (Sell):</label>
                            <input
                              type="number"
                              step="1"
                              value={editUsdSell}
                              onChange={(e) => setEditUsdSell(parseFloat(e.target.value) || 0)}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg p-1.5 text-xs font-mono font-bold text-white text-center focus:border-emerald-400 outline-none"
                              required
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Quick Realistic Yemen Rate Presets */}
                    <div className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-xl bg-slate-900/60 border border-slate-800 text-[11px]">
                      <span className="text-slate-400 font-bold">الأسعار الواقعية المعتمدة:</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditRegion('sanaa');
                            setEditSarBuy(140.0);
                            setEditSarSell(140.5);
                            setEditUsdBuy(535.0);
                            setEditUsdSell(538.0);
                          }}
                          className="px-2 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold cursor-pointer transition-all"
                        >
                          تعبئة واقعي صنعاء (140 / 535)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditRegion('aden');
                            setEditSarBuy(535.0);
                            setEditSarSell(537.0);
                            setEditUsdBuy(2040.0);
                            setEditUsdSell(2055.0);
                          }}
                          className="px-2 py-1 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[10px] font-bold cursor-pointer transition-all"
                        >
                          تعبئة واقعي عدن (535 / 2040)
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <span className="text-[10px] text-slate-400">
                        ⚡ تطبق الأسعار فوراً على كافة فواتير وصناديق النظام دون إعادة تشغيل
                      </span>
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
                      >
                        <Save size={14} className={isSaving ? 'animate-spin' : ''} />
                        <span>{isSaving ? 'جاري الحفظ...' : 'حفظ واعتماد الأسعار فوراً ✓'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

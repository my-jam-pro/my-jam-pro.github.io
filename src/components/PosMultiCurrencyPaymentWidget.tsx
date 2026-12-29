import React, { useState, useEffect } from 'react';
import { 
  Coins, 
  ArrowLeftRight, 
  Check, 
  AlertCircle, 
  DollarSign, 
  Lock, 
  Sparkles,
  Calculator
} from 'lucide-react';
import { MultiCurrencyPaymentSplit } from '../types';
import { 
  OFFICIAL_EXCHANGE_RATES, 
  calculateMultiCurrencySplit 
} from '../services/multiCurrencyCashDeskService';

interface PosMultiCurrencyPaymentWidgetProps {
  totalAmount: number; // in base currency (YER)
  baseCurrency?: 'YER' | 'SAR' | 'USD';
  onSplitChange: (split: MultiCurrencyPaymentSplit) => void;
  currencyRates?: Record<string, any>;
}

export default function PosMultiCurrencyPaymentWidget({
  totalAmount,
  baseCurrency = 'YER',
  onSplitChange,
  currencyRates
}: PosMultiCurrencyPaymentWidgetProps) {
  const [paymentMode, setPaymentMode] = useState<'standard_yer' | 'standard_sar' | 'standard_usd' | 'mixed'>('standard_yer');
  
  // Custom amounts
  const [yerAmount, setYerAmount] = useState<number>(totalAmount);
  const [sarAmount, setSarAmount] = useState<number>(0);
  const [usdAmount, setUsdAmount] = useState<number>(0);

  // Exchange Rates
  const [sarRate, setSarRate] = useState<number>(() => {
    return (currencyRates?.['SAR'] as any)?.sell || (currencyRates?.['SAR'] as any)?.buy || OFFICIAL_EXCHANGE_RATES.SAR_TO_YER;
  });
  const [usdRate, setUsdRate] = useState<number>(() => {
    return (currencyRates?.['USD'] as any)?.sell || (currencyRates?.['USD'] as any)?.buy || OFFICIAL_EXCHANGE_RATES.USD_TO_YER;
  });

  // Mode changes
  useEffect(() => {
    if (paymentMode === 'standard_yer') {
      setYerAmount(totalAmount);
      setSarAmount(0);
      setUsdAmount(0);
    } else if (paymentMode === 'standard_sar') {
      const neededSar = Math.ceil((totalAmount / sarRate) * 100) / 100;
      setYerAmount(0);
      setSarAmount(neededSar);
      setUsdAmount(0);
    } else if (paymentMode === 'standard_usd') {
      const neededUsd = Math.ceil((totalAmount / usdRate) * 100) / 100;
      setYerAmount(0);
      setSarAmount(0);
      setUsdAmount(neededUsd);
    } else if (paymentMode === 'mixed') {
      // Default to half in SAR, half in YER
      const halfYer = Math.floor(totalAmount / 2);
      const halfInSar = Math.ceil(((totalAmount - halfYer) / sarRate) * 100) / 100;
      setYerAmount(halfYer);
      setSarAmount(halfInSar);
      setUsdAmount(0);
    }
  }, [paymentMode, totalAmount, sarRate, usdRate]);

  // Recalculate split whenever inputs change
  useEffect(() => {
    const split = calculateMultiCurrencySplit({
      baseTotal: totalAmount,
      baseCurrency,
      yerAmount,
      sarAmount,
      usdAmount,
      lockedSarRate: sarRate,
      lockedUsdRate: usdRate,
      officialSarRate: OFFICIAL_EXCHANGE_RATES.SAR_TO_YER,
      officialUsdRate: OFFICIAL_EXCHANGE_RATES.USD_TO_YER
    });
    onSplitChange(split);
  }, [totalAmount, baseCurrency, yerAmount, sarAmount, usdAmount, sarRate, usdRate, onSplitChange]);

  const activeSplit = calculateMultiCurrencySplit({
    baseTotal: totalAmount,
    baseCurrency,
    yerAmount,
    sarAmount,
    usdAmount,
    lockedSarRate: sarRate,
    lockedUsdRate: usdRate,
    officialSarRate: OFFICIAL_EXCHANGE_RATES.SAR_TO_YER,
    officialUsdRate: OFFICIAL_EXCHANGE_RATES.USD_TO_YER
  });

  return (
    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-navy-900/80 border border-gold-500/30 space-y-3" dir="rtl">
      {/* Payment Mode Selector Tabs */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-navy-700/80 pb-2">
        <span className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-1.5">
          <Coins className="w-4 h-4 text-gold-500" />
          عملة السداد وتوجيه الأدراج النقدية:
        </span>
        <span className="text-[10px] font-bold text-slate-400">
          المطلوب: {totalAmount.toLocaleString()} ر.ي
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => setPaymentMode('standard_yer')}
          className={`py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 ${paymentMode === 'standard_yer' ? 'bg-emerald-500 text-white shadow-sm' : 'bg-white dark:bg-navy-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-navy-700'}`}
        >
          <span>🇾🇪 يمني كامل</span>
        </button>

        <button
          type="button"
          onClick={() => setPaymentMode('standard_sar')}
          className={`py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 ${paymentMode === 'standard_sar' ? 'bg-amber-500 text-navy-950 shadow-sm font-black' : 'bg-white dark:bg-navy-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-navy-700'}`}
        >
          <span>🇸🇦 سعودي كامل</span>
        </button>

        <button
          type="button"
          onClick={() => setPaymentMode('standard_usd')}
          className={`py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 ${paymentMode === 'standard_usd' ? 'bg-blue-500 text-white shadow-sm font-black' : 'bg-white dark:bg-navy-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-navy-700'}`}
        >
          <span>🇺🇸 دولار كامل</span>
        </button>

        <button
          type="button"
          onClick={() => setPaymentMode('mixed')}
          className={`py-1.5 px-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1 ${paymentMode === 'mixed' ? 'bg-gradient-to-r from-gold-500 to-amber-500 text-navy-950 font-black shadow-sm' : 'bg-white dark:bg-navy-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-navy-700'}`}
        >
          <Sparkles size={12} />
          <span>💵 سداد مختلط</span>
        </button>
      </div>

      {/* Mode Specific Input Fields */}
      {paymentMode === 'mixed' && (
        <div className="p-3 rounded-xl bg-white dark:bg-navy-950/80 border border-gold-500/20 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mb-1">
                المبلغ بالريال اليمني (YER):
              </label>
              <input
                type="number"
                value={yerAmount}
                onChange={(e) => setYerAmount(Math.max(0, Number(e.target.value)))}
                className="w-full px-2.5 py-1.5 text-xs font-black font-mono bg-slate-50 dark:bg-navy-900 border border-emerald-500/30 rounded-lg outline-none text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                  المبلغ بالسعودي (SAR):
                </label>
                <span className="text-[9px] font-mono text-slate-400">سعر الصرف: {sarRate}</span>
              </div>
              <input
                type="number"
                value={sarAmount}
                onChange={(e) => setSarAmount(Math.max(0, Number(e.target.value)))}
                className="w-full px-2.5 py-1.5 text-xs font-black font-mono bg-slate-50 dark:bg-navy-900 border border-amber-500/30 rounded-lg outline-none text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-[10px] font-bold text-blue-600 dark:text-blue-400">
                  المبلغ بالدولار (USD):
                </label>
                <span className="text-[9px] font-mono text-slate-400">سعر الصرف: {usdRate}</span>
              </div>
              <input
                type="number"
                value={usdAmount}
                onChange={(e) => setUsdAmount(Math.max(0, Number(e.target.value)))}
                className="w-full px-2.5 py-1.5 text-xs font-black font-mono bg-slate-50 dark:bg-navy-900 border border-blue-500/30 rounded-lg outline-none text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* Quick Rate Adjustments */}
          <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 pt-1 border-t border-slate-100 dark:border-navy-800">
            <span className="flex items-center gap-1">
              <Lock size={10} className="text-gold-500" />
              <span>تثبيت سعر الصرف للعملية:</span>
            </span>
            <div className="flex items-center gap-2">
              <span>السعودي: <strong className="text-amber-500 font-mono">{sarRate}</strong></span>
              <span>الدولار: <strong className="text-blue-500 font-mono">{usdRate}</strong></span>
            </div>
          </div>
        </div>
      )}

      {/* Foreign Full Payments summary */}
      {paymentMode === 'standard_sar' && (
        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-xs">
          <span className="font-bold text-amber-700 dark:text-amber-300">
            المبلغ المطلوب بالسعودي:
          </span>
          <span className="text-sm font-black text-amber-500 font-mono">
            {sarAmount} SAR <span className="text-[10px] text-slate-400 font-normal">(بسعر صرف {sarRate})</span>
          </span>
        </div>
      )}

      {paymentMode === 'standard_usd' && (
        <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-between text-xs">
          <span className="font-bold text-blue-700 dark:text-blue-300">
            المبلغ المطلوب بالدولار:
          </span>
          <span className="text-sm font-black text-blue-500 font-mono">
            ${usdAmount} USD <span className="text-[10px] text-slate-400 font-normal">(بسعر صرف {usdRate})</span>
          </span>
        </div>
      )}

      {/* Auto Direction to Cash Desks Result */}
      <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-navy-950 border border-slate-200 dark:border-navy-800 space-y-1.5 text-xs">
        <div className="flex items-center justify-between font-bold">
          <span className="text-slate-500">الإجمالي المستلم (مكافئ ر.ي):</span>
          <span className="font-mono font-black text-slate-900 dark:text-white">
            {activeSplit.totalEquivalentPaidInBase.toLocaleString()} ر.ي
          </span>
        </div>

        {activeSplit.changeAmount > 0 && (
          <div className="flex items-center justify-between font-bold text-emerald-600 dark:text-emerald-400">
            <span>المتبقي للعميل (الفكة المستردة):</span>
            <span className="font-mono font-black">
              {activeSplit.changeAmount.toLocaleString()} ر.ي
            </span>
          </div>
        )}

        <div className="flex items-center justify-between text-[11px] font-bold pt-1 border-t border-slate-200 dark:border-navy-800">
          <span className="text-gold-500">التوجيه التلقائي للأدراج:</span>
          <span className="font-mono text-slate-700 dark:text-slate-300">
            {yerAmount > 0 ? `+${yerAmount} YER ` : ''}
            {sarAmount > 0 ? `| +${sarAmount} SAR ` : ''}
            {usdAmount > 0 ? `| +${usdAmount} USD` : ''}
          </span>
        </div>

        {activeSplit.fxGainLossType !== 'none' && activeSplit.fxGainLossAmount > 0 && (
          <div className="flex items-center justify-between text-[10px] font-bold text-purple-600 dark:text-purple-300 pt-0.5">
            <span>قيد فروقات العملة التلقائي:</span>
            <span className="font-mono font-black">
              {activeSplit.fxGainLossType === 'gain' ? `+${activeSplit.fxGainLossAmount} (أرباح فروق)` : `-${activeSplit.fxGainLossAmount} (خسائر فروق)`}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

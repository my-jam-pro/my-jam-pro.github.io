import React, { useState, useEffect } from 'react';
import { 
  Coins, 
  DollarSign, 
  ArrowLeftRight, 
  TrendingUp, 
  TrendingDown, 
  Check, 
  X, 
  RefreshCw, 
  ShieldCheck, 
  Plus, 
  Minus, 
  Calculator,
  Building2,
  Lock,
  Wallet
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MultiCurrencyCashDesk, CashDeskLedgerEntry } from '../types';
import { 
  subscribeToMultiCurrencyDesks, 
  ensureMultiCurrencyDesks, 
  recordCashDeskMovement,
  OFFICIAL_EXCHANGE_RATES,
  calculateMultiCurrencySplit 
} from '../services/multiCurrencyCashDeskService';
import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

interface MultiCurrencyCashDeskModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownerId: string;
  shopId?: string;
  performedBy?: string;
}

export default function MultiCurrencyCashDeskModal({
  isOpen,
  onClose,
  ownerId,
  shopId = '',
  performedBy = 'الكاشير'
}: MultiCurrencyCashDeskModalProps) {
  const [desks, setDesks] = useState<MultiCurrencyCashDesk[]>([]);
  const [activeCurrencyTab, setActiveCurrencyTab] = useState<'YER' | 'SAR' | 'USD'>('YER');
  const [ledgerEntries, setLedgerEntries] = useState<CashDeskLedgerEntry[]>([]);
  const [loading, setLoading] = useState(false);

  // Manual Adjustment Form
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustType, setAdjustType] = useState<'inflow' | 'outflow'>('inflow');
  const [adjustAmount, setAdjustAmount] = useState<string>('');
  const [adjustNotes, setAdjustNotes] = useState<string>('');

  // Interactive Live Currency Split Simulator
  const [simBaseBill, setSimBaseBill] = useState<number>(50000);
  const [simYerPaid, setSimYerPaid] = useState<number>(10000);
  const [simSarPaid, setSimSarPaid] = useState<number>(100);
  const [simUsdPaid, setSimUsdPaid] = useState<number>(0);
  const [simSarRate, setSimSarRate] = useState<number>(OFFICIAL_EXCHANGE_RATES.SAR_TO_YER);
  const [simUsdRate, setSimUsdRate] = useState<number>(OFFICIAL_EXCHANGE_RATES.USD_TO_YER);

  // Subscribe to the 3 cash desks
  useEffect(() => {
    if (!isOpen || !ownerId) return;
    ensureMultiCurrencyDesks(ownerId, shopId).catch(console.warn);

    const unsub = subscribeToMultiCurrencyDesks(ownerId, (list) => {
      setDesks(list);
    });

    return () => unsub();
  }, [isOpen, ownerId, shopId]);

  // Subscribe to ledger entries for active cash desk
  useEffect(() => {
    if (!isOpen || !ownerId) return;
    const deskId = `${ownerId}_cash_desk_${activeCurrencyTab.toLowerCase()}`;
    const q = query(
      collection(db, 'cash_desk_ledger'),
      where('ownerId', '==', ownerId),
      where('cashDeskId', '==', deskId),
      limit(25)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as CashDeskLedgerEntry));
      setLedgerEntries(items);
    }, (err) => console.warn('Ledger listener notice:', err));

    return () => unsub();
  }, [isOpen, ownerId, activeCurrencyTab]);

  if (!isOpen) return null;

  const yerDesk = desks.find(d => d.currency === 'YER') || { balance: 0, name: 'صندوق الريال اليمني (YER)' };
  const sarDesk = desks.find(d => d.currency === 'SAR') || { balance: 0, name: 'صندوق الريال السعودي (SAR)' };
  const usdDesk = desks.find(d => d.currency === 'USD') || { balance: 0, name: 'صندوق الدولار الأمريكي (USD)' };

  // Calculate live split preview
  const splitResult = calculateMultiCurrencySplit({
    baseTotal: simBaseBill,
    baseCurrency: 'YER',
    yerAmount: simYerPaid,
    sarAmount: simSarPaid,
    usdAmount: simUsdPaid,
    lockedSarRate: simSarRate,
    lockedUsdRate: simUsdRate,
    officialSarRate: OFFICIAL_EXCHANGE_RATES.SAR_TO_YER,
    officialUsdRate: OFFICIAL_EXCHANGE_RATES.USD_TO_YER
  });

  const handleExecuteAdjustment = async () => {
    const val = Number(adjustAmount);
    if (!val || val <= 0) {
      alert('⚠️ يرجى إدخال مبلغ صحيح');
      return;
    }

    try {
      setLoading(true);
      await recordCashDeskMovement({
        ownerId,
        shopId,
        currency: activeCurrencyTab,
        amount: val,
        type: adjustType,
        sourceType: 'transfer',
        referenceId: `ADJ-${Date.now().toString().slice(-6)}`,
        exchangeRate: 1,
        notes: adjustNotes || `حركة تسوية يدوية (${adjustType === 'inflow' ? 'إيداع' : 'صرف'}) بالوردية`,
        performedBy
      });

      alert(`✅ تم قيد حركة الـ ${adjustType === 'inflow' ? 'إيداع' : 'صرف'} بنجاح في صندوق الـ ${activeCurrencyTab}!`);
      setIsAdjustModalOpen(false);
      setAdjustAmount('');
      setAdjustNotes('');
    } catch (err: any) {
      alert('❌ فشل تنفيذ الحركة: ' + (err.message || 'خطأ'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-5xl bg-white dark:bg-navy-900 border border-gold-500/30 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        dir="rtl"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-navy-950 via-navy-900 to-navy-950 text-white border-b border-gold-500/30 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-gold-500/20 text-gold-400 border border-gold-500/40 shadow-inner">
              <Coins className="w-6 h-6 text-gold-400" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-2">
                الرقابة النقدية الذكية وتعدد صناديق العملات
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-gold-500/20 text-gold-300 font-mono border border-gold-500/30">
                  Multi-Currency Cash Desks
                </span>
              </h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                3 صناديق نقدية حقيقية ومعزولة لكل وردية (يمني / سعودي / دولار) مع الفرز التلقائي وقيد فروقات الصرف
              </p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Section 1: The 3 Isolated Currency Desks Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. YER Cash Desk */}
            <div 
              onClick={() => setActiveCurrencyTab('YER')}
              className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${activeCurrencyTab === 'YER' ? 'bg-emerald-500/10 border-emerald-500 ring-2 ring-emerald-500/20 shadow-lg' : 'bg-slate-50 dark:bg-navy-800/60 border-slate-200 dark:border-navy-700 hover:border-emerald-500/50'}`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <span className="text-base">🇾🇪</span>
                  صندوق الريال اليمني
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 font-black">
                  YER
                </span>
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
                {yerDesk.balance.toLocaleString()} <span className="text-xs font-bold text-slate-400">ر.ي</span>
              </div>
              <p className="text-[10px] text-slate-400 mt-1 font-bold">الدرج النقدي الرئيسي للمبيعات المحلية</p>
            </div>

            {/* 2. SAR Cash Desk */}
            <div 
              onClick={() => setActiveCurrencyTab('SAR')}
              className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${activeCurrencyTab === 'SAR' ? 'bg-amber-500/10 border-amber-500 ring-2 ring-amber-500/20 shadow-lg' : 'bg-slate-50 dark:bg-navy-800/60 border-slate-200 dark:border-navy-700 hover:border-amber-500/50'}`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <span className="text-base">🇸🇦</span>
                  صندوق الريال السعودي
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 font-black">
                  SAR
                </span>
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
                {sarDesk.balance.toLocaleString()} <span className="text-xs font-bold text-slate-400">ر.س</span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1 font-bold">
                <span>سعر الصرف المعتمد:</span>
                <span className="text-amber-500 font-mono font-black">1 = {OFFICIAL_EXCHANGE_RATES.SAR_TO_YER} ر.ي</span>
              </div>
            </div>

            {/* 3. USD Cash Desk */}
            <div 
              onClick={() => setActiveCurrencyTab('USD')}
              className={`p-4 rounded-2xl border transition-all cursor-pointer relative overflow-hidden ${activeCurrencyTab === 'USD' ? 'bg-blue-500/10 border-blue-500 ring-2 ring-blue-500/20 shadow-lg' : 'bg-slate-50 dark:bg-navy-800/60 border-slate-200 dark:border-navy-700 hover:border-blue-500/50'}`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <span className="text-base">🇺🇸</span>
                  صندوق الدولار الأمريكي
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-600 dark:text-blue-400 font-black">
                  USD
                </span>
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
                {usdDesk.balance.toLocaleString()} <span className="text-xs font-bold text-slate-400">$</span>
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1 font-bold">
                <span>سعر الصرف المعتمد:</span>
                <span className="text-blue-500 font-mono font-black">1 = {OFFICIAL_EXCHANGE_RATES.USD_TO_YER} ر.ي</span>
              </div>
            </div>
          </div>

          {/* Section 2: Interactive Live POS Split Payment Engine & FX Variance */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-navy-950 via-navy-900 to-navy-950 border border-gold-500/30 text-white space-y-4">
            <div className="flex items-center justify-between border-b border-gold-500/20 pb-3">
              <div className="flex items-center gap-2 text-gold-400">
                <Calculator className="w-5 h-5 text-gold-400" />
                <span className="text-sm font-black">
                  محاكي السداد المختلط متعدد العملات والفرز التلقائي للأدراج
                </span>
              </div>
              <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-gold-500/20 text-gold-300 font-bold border border-gold-500/30">
                فرز فوري للأدراج وقيد فروق الصرف
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed font-medium">
              عند إتمام الدفع المختلط، يوزع المحرك النقد فورياً: المبلغ السعودي يدخل صندوق السعودي، واليمني يدخل صندوق اليمني، مع تثبيت سعر الصرف وقيد أي انحراف تلقائياً في حساب <strong>أرباح/خسائر فروق العملة</strong>.
            </p>

            {/* Split Simulator Inputs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <label className="block text-[10px] font-bold text-slate-400 mb-1">
                  فاتورة الزبون (ر.ي)
                </label>
                <input 
                  type="number" 
                  value={simBaseBill}
                  onChange={(e) => setSimBaseBill(Number(e.target.value))}
                  className="w-full bg-transparent text-sm font-black text-white outline-none font-mono"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <label className="block text-[10px] font-bold text-emerald-400 mb-1">
                  المدفوع يمني (YER)
                </label>
                <input 
                  type="number" 
                  value={simYerPaid}
                  onChange={(e) => setSimYerPaid(Number(e.target.value))}
                  className="w-full bg-transparent text-sm font-black text-emerald-400 outline-none font-mono"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <label className="block text-[10px] font-bold text-amber-400 mb-1">
                  المدفوع سعودي (SAR)
                </label>
                <input 
                  type="number" 
                  value={simSarPaid}
                  onChange={(e) => setSimSarPaid(Number(e.target.value))}
                  className="w-full bg-transparent text-sm font-black text-amber-400 outline-none font-mono"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <label className="block text-[10px] font-bold text-amber-300 mb-1">
                  صرف السعودي المعتمد
                </label>
                <input 
                  type="number" 
                  value={simSarRate}
                  onChange={(e) => setSimSarRate(Number(e.target.value))}
                  className="w-full bg-transparent text-sm font-black text-amber-300 outline-none font-mono"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <label className="block text-[10px] font-bold text-blue-400 mb-1">
                  المدفوع دولار (USD)
                </label>
                <input 
                  type="number" 
                  value={simUsdPaid}
                  onChange={(e) => setSimUsdPaid(Number(e.target.value))}
                  className="w-full bg-transparent text-sm font-black text-blue-400 outline-none font-mono"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <label className="block text-[10px] font-bold text-blue-300 mb-1">
                  صرف الدولار المعتمد
                </label>
                <input 
                  type="number" 
                  value={simUsdRate}
                  onChange={(e) => setSimUsdRate(Number(e.target.value))}
                  className="w-full bg-transparent text-sm font-black text-blue-300 outline-none font-mono"
                />
              </div>
            </div>

            {/* Split Results Preview Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-black/40 border border-gold-500/20 text-center">
              <div>
                <span className="block text-[10px] text-slate-400 font-bold">المجموع المقبوض (مكافئ ر.ي)</span>
                <span className="text-base font-black text-white font-mono">
                  {splitResult.totalEquivalentPaidInBase.toLocaleString()} ر.ي
                </span>
              </div>

              <div>
                <span className="block text-[10px] text-emerald-400 font-bold">المتبقي للزبون (الفكة)</span>
                <span className="text-base font-black text-emerald-400 font-mono">
                  {splitResult.changeAmount.toLocaleString()} ر.ي
                </span>
              </div>

              <div>
                <span className="block text-[10px] text-gold-400 font-bold">توجيه الصناديق فورياً</span>
                <span className="text-xs font-black text-gold-300 font-mono block mt-1">
                  +{simYerPaid} YER | +{simSarPaid} SAR | +{simUsdPaid} USD
                </span>
              </div>

              <div>
                <span className="block text-[10px] text-purple-300 font-bold">أرباح/خسائر فروق العملة</span>
                <span className={`text-base font-black font-mono ${splitResult.fxGainLossType === 'gain' ? 'text-emerald-400' : splitResult.fxGainLossType === 'loss' ? 'text-rose-400' : 'text-slate-400'}`}>
                  {splitResult.fxGainLossType === 'gain' ? `+${splitResult.fxGainLossAmount} (ربح صرف)` : splitResult.fxGainLossType === 'loss' ? `-${splitResult.fxGainLossAmount} (خسارة صرف)` : 'مطابق دفترياً'}
                </span>
              </div>
            </div>
          </div>

          {/* Section 3: Ledger Movement for Selected Desk */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-navy-700 pb-2">
              <span className="text-xs font-black text-navy-900 dark:text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-gold-500" />
                سجل حركات المقبوضات والمدفوعات لصندوق: ({activeCurrencyTab})
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAdjustType('inflow');
                    setIsAdjustModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-black text-xs transition-all shadow-sm"
                >
                  <Plus size={14} />
                  <span>سند إيداع نقدي</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setAdjustType('outflow');
                    setIsAdjustModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-black text-xs transition-all shadow-sm"
                >
                  <Minus size={14} />
                  <span>سند صرف نقدي</span>
                </button>
              </div>
            </div>

            {ledgerEntries.length === 0 ? (
              <div className="text-center py-10 bg-slate-50 dark:bg-navy-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-navy-700">
                <Coins className="w-10 h-10 text-slate-400 mx-auto mb-2 opacity-50" />
                <p className="text-xs font-bold text-slate-500">لا توجد حركات مسجلة على هذا الصندوق في الوردية الحالية.</p>
                <p className="text-[11px] text-slate-400 mt-1">تُرحل حركات البيع، المشتريات، وسندات الصرف والقبض تلقائياً هنا فورياً.</p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-navy-700">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-100 dark:bg-navy-800 text-slate-700 dark:text-slate-300 font-black">
                    <tr>
                      <th className="p-3">نوع الحركة</th>
                      <th className="p-3">المصدر</th>
                      <th className="p-3">المبلغ</th>
                      <th className="p-3">الرصيد بعد الحركة</th>
                      <th className="p-3">المنفذ</th>
                      <th className="p-3">البيان</th>
                      <th className="p-3">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-navy-750">
                    {ledgerEntries.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50 dark:hover:bg-navy-800/50 transition-colors">
                        <td className="p-3">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[10px] ${entry.type === 'inflow' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-500 border border-rose-500/20'}`}>
                            {entry.type === 'inflow' ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
                            {entry.type === 'inflow' ? 'قبض / إيداع' : 'صرف / سحب'}
                          </span>
                        </td>
                        <td className="p-3 font-mono font-bold text-slate-600 dark:text-slate-300">
                          {entry.sourceType}
                        </td>
                        <td className="p-3 font-mono font-black text-slate-900 dark:text-white">
                          {entry.amount.toLocaleString()} {entry.currency}
                        </td>
                        <td className="p-3 font-mono font-bold text-gold-500">
                          {entry.balanceAfter.toLocaleString()} {entry.currency}
                        </td>
                        <td className="p-3 font-bold text-slate-600 dark:text-slate-300">
                          {entry.performedBy}
                        </td>
                        <td className="p-3 text-slate-500 max-w-xs truncate">
                          {entry.notes}
                        </td>
                        <td className="p-3 text-slate-400 font-mono text-[10px]">
                          {entry.createdAt?.seconds ? new Date(entry.createdAt.seconds * 1000).toLocaleTimeString('ar-YE') : 'الآن'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 bg-slate-50 dark:bg-navy-950 border-t border-slate-200 dark:border-navy-800 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-navy-800 hover:bg-navy-700 text-white font-bold text-xs transition-colors"
          >
            إغلاق
          </button>
        </div>
      </motion.div>

      {/* Manual Deposit/Withdrawal Sub-Modal */}
      {isAdjustModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white dark:bg-navy-900 border border-gold-500/30 rounded-2xl p-5 shadow-2xl space-y-4" dir="rtl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-navy-800 pb-2">
              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                {adjustType === 'inflow' ? <Plus size={16} className="text-emerald-500" /> : <Minus size={16} className="text-rose-500" />}
                {adjustType === 'inflow' ? `سند إيداع نقدي لصندوق (${activeCurrencyTab})` : `سند صرف نقدي من صندوق (${activeCurrencyTab})`}
              </h4>
              <button 
                type="button" 
                onClick={() => setIsAdjustModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  المبلغ المراد {adjustType === 'inflow' ? 'إيداعه' : 'صرفه'} ({activeCurrencyTab}) *
                </label>
                <input
                  type="number"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full px-3 py-2 text-xs font-mono font-bold bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-700 rounded-xl outline-none focus:border-gold-500 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  البيان والملاحظات (سبب السند) *
                </label>
                <input
                  type="text"
                  value={adjustNotes}
                  onChange={(e) => setAdjustNotes(e.target.value)}
                  placeholder="مثال: توريد سيولة نقدية أول الوردية"
                  className="w-full px-3 py-2 text-xs font-bold bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-700 rounded-xl outline-none focus:border-gold-500 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-navy-800">
              <button
                type="button"
                onClick={() => setIsAdjustModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-navy-800"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleExecuteAdjustment}
                disabled={loading}
                className={`px-5 py-2 rounded-xl text-white font-black text-xs shadow-md disabled:opacity-50 ${adjustType === 'inflow' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'}`}
              >
                {loading ? 'جاري القيد...' : 'تأكيد السند'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

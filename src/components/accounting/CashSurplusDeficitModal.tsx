/**
 * 💰 CashSurplusDeficitModal.tsx
 * ----------------------------------------------------
 * واجهة إدارة الفائض والعجز النقدي ومطابقة الدرج (Cash Surplus & Deficit Hub)
 * 
 * تتيح تدوين أي "زلط فايضة" أو "عجز" عند إغلاق الوردية أو اليومية
 * مع مراجعة الكاميرات وترحيل القيود المحاسبية تلقائياً.
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  DollarSign, 
  TrendingUp, 
  TrendingDown, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  User, 
  Camera, 
  Save, 
  X, 
  RefreshCw, 
  FileText, 
  Share2, 
  Printer, 
  ShieldCheck, 
  Archive,
  Layers,
  ArrowRightLeft
} from 'lucide-react';
import { cashAuditService, CashAuditRecord } from '../../services/CashAuditService';
import { UserProfile } from '../../types';

interface CashSurplusDeficitModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile | null;
}

export const CashSurplusDeficitModal: React.FC<CashSurplusDeficitModalProps> = ({
  isOpen,
  onClose,
  profile
}) => {
  const storeId = profile?.ownerId || profile?.storeId || profile?.uid || 'main_store';

  const [bookBalance, setBookBalance] = useState<number>(0);
  const [actualCounted, setActualCounted] = useState<string>('');
  const [shiftName, setShiftName] = useState<string>('إغلاق اليومية الكامل');
  const [boxName, setBoxName] = useState<string>('الصندوق الرئيسي (الدرج)');
  const [boxId, setBoxId] = useState<string>('CASH_BOX');
  const [supervisorNotes, setSupervisorNotes] = useState<string>('');
  const [cameraAuditChecked, setCameraAuditChecked] = useState<boolean>(true);
  const [currency, setCurrency] = useState<string>('YER');

  const [loading, setLoading] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [records, setRecords] = useState<CashAuditRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'new_audit' | 'history'>('new_audit');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Load estimated balance and history on open
  useEffect(() => {
    if (isOpen) {
      loadInitialData();
    }
  }, [isOpen, storeId]);

  const loadInitialData = async () => {
    setLoading(true);
    try {
      const bBalance = await cashAuditService.calculateBookBalance(storeId, boxId);
      setBookBalance(bBalance);
      const auditList = await cashAuditService.getCashAudits(storeId);
      setRecords(auditList);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
    }
  };

  const countedNum = parseFloat(actualCounted) || 0;
  const difference = actualCounted ? parseFloat((countedNum - bookBalance).toFixed(2)) : 0;
  const isSurplus = difference > 0.01;
  const isDeficit = difference < -0.01;
  const isBalanced = actualCounted !== '' && Math.abs(difference) <= 0.01;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actualCounted && actualCounted !== '0') {
      alert('يرجى إدخال المبلغ الفعلي الموجود في الدرج.');
      return;
    }

    setIsSubmitting(true);
    setToast(null);

    try {
      const result = await cashAuditService.recordCashAudit({
        storeId,
        boxId,
        boxName,
        employeeName: profile?.name || profile?.displayName || 'المحاسب المسؤول',
        employeeId: profile?.uid,
        shiftName,
        bookBalance,
        actualCounted: countedNum,
        supervisorNotes,
        cameraAuditChecked,
        currency,
        dateStr: new Date().toISOString().split('T')[0]
      });

      if (result.success) {
        setToast({ 
          type: 'success', 
          message: isSurplus 
            ? `🎉 تم تسجيل الفائض بنجاح (+${difference} ${currency}) وترحيل قيد التسوية للصندوق!`
            : isDeficit 
            ? `⚠️ تم توثيق العجز بنجاح (${difference} ${currency}) وترحيل قيد معالجة الفروقات!`
            : '✅ تم توثيق مطابقة الدرج بالرصيد الدفتري 100% بنجاح!' 
        });
        setActualCounted('');
        setSupervisorNotes('');
        loadInitialData();
        setTimeout(() => setActiveTab('history'), 1500);
      } else {
        setToast({ type: 'error', message: result.error || 'فشل حفظ عملية الجرد' });
      }
    } catch (err: any) {
      setToast({ type: 'error', message: err.message || 'حدث خطأ غير متوقع' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // WhatsApp Drawer Closing Report
  const handleShareWhatsApp = (rec: CashAuditRecord) => {
    const text = `📊 *تقرير جرد ومطابقة الدرج اليومي - ${rec.boxName}*\n` +
      `🏢 المتجر: ${profile?.shopName || 'المنظومة'}\n` +
      `📅 التاريخ: ${rec.dateStr} | الوردية: ${rec.shiftName}\n` +
      `👤 الموظف المسؤول: ${rec.employeeName}\n` +
      `---------------------------------\n` +
      `📖 الرصيد الدفتري (النظام): ${rec.bookBalance.toLocaleString()} ${rec.currency}\n` +
      `💵 النقد الفعلي (المعدود باليد): ${rec.actualCounted.toLocaleString()} ${rec.currency}\n` +
      `⚖️ نتيجة المطابقة: ${rec.status === 'surplus' ? `فائض (زيادة زلط): +${rec.difference}` : rec.status === 'deficit' ? `عجز (نقص نقدية): ${rec.difference}` : 'مطابق 100%'}\n` +
      `${rec.supervisorNotes ? `📹 ملاحظات الرقابة والكاميرات: ${rec.supervisorNotes}\n` : ''}` +
      `---------------------------------\n` +
      `✅ تم التوثيق والترحيل في دفاتر المحاسبة سحابياً.`;

    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          className="relative w-full max-w-4xl bg-slate-900 border border-amber-500/30 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        >
          {/* Header */}
          <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-transparent border-b border-amber-500/20 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-600 text-slate-950 flex items-center justify-center font-black shadow-lg shadow-amber-500/20">
                <ArrowRightLeft size={24} className="stroke-[2.5]" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                  <span>إدارة الفائض والعجز النقدي (جرد الصندوق والدرج)</span>
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold px-2 py-0.5 rounded-full">
                    مطابقة فورية
                  </span>
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  تدوين ومطابقة النقدية الفعلية بالدرج مع رصيد النظام، ورصد الفائض (زلط زايدة) أو العجز مع تدقيق الكاميرات والترحيل الآلي.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>

          {/* Navigation Tabs */}
          <div className="p-2.5 bg-slate-950/60 border-b border-white/5 flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('new_audit')}
              className={`flex-1 py-2.5 px-4 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
                activeTab === 'new_audit'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-md font-black'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <DollarSign size={16} />
              <span>جرد وإغلاق وردية جديد</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`flex-1 py-2.5 px-4 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-md font-black'
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Archive size={16} />
              <span>سجل الجرد وأرشيف الفروقات ({records.length})</span>
            </button>
          </div>

          {/* Content Body */}
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-5">
            {toast && (
              <div className={`p-3.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-2.5 ${
                toast.type === 'success' 
                  ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300' 
                  : 'bg-red-500/15 border border-red-500/30 text-red-300'
              }`}>
                {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                <span>{toast.message}</span>
              </div>
            )}

            {activeTab === 'new_audit' ? (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Visual Balances Comparison Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  {/* الرصيد الدفتري */}
                  <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-700/60 space-y-1">
                    <span className="text-xs font-bold text-slate-400 flex items-center gap-1.5">
                      <FileText size={14} className="text-sky-400" /> الرصيد الدفتري للنظام (المبيعات والمقبوضات)
                    </span>
                    <div className="text-xl sm:text-2xl font-black text-white font-mono">
                      {loading ? (
                        <RefreshCw size={18} className="animate-spin text-amber-400" />
                      ) : (
                        `${bookBalance.toLocaleString()} ${currency}`
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 block">المسجل في حركة المبيعات والصناديق لليوم</span>
                  </div>

                  {/* النقد الفعلي المعدود */}
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-1">
                    <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <DollarSign size={14} className="text-amber-400" /> النقد الفعلي في الدرج (المعدود باليد)
                    </span>
                    <div className="text-xl sm:text-2xl font-black text-amber-400 font-mono">
                      {countedNum > 0 ? `${countedNum.toLocaleString()} ${currency}` : '---'}
                    </div>
                    <span className="text-[10px] text-amber-400/80 block">المبلغ الذي قمت بعده يدوياً الآن</span>
                  </div>

                  {/* الفارق والنتيجة */}
                  <div className={`p-4 rounded-2xl border space-y-1 ${
                    isSurplus 
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' 
                      : isDeficit 
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300' 
                      : isBalanced 
                      ? 'bg-teal-500/15 border-teal-500/40 text-teal-300'
                      : 'bg-slate-950/60 border-slate-800 text-slate-400'
                  }`}>
                    <span className="text-xs font-bold flex items-center gap-1.5">
                      {isSurplus ? <TrendingUp size={14} /> : isDeficit ? <TrendingDown size={14} /> : <ShieldCheck size={14} />}
                      نتيجة المطابقة (الفارق المحسوب)
                    </span>
                    <div className="text-xl sm:text-2xl font-black font-mono">
                      {actualCounted === '' ? 'بانتظار العد' : (
                        isSurplus ? `+${difference.toLocaleString()} ${currency} (فائض)` :
                        isDeficit ? `${difference.toLocaleString()} ${currency} (عجز)` :
                        'مطابق 100% ✅'
                      )}
                    </div>
                    <span className="text-[10px] block opacity-80">
                      {isSurplus ? 'يوجد زلط فايضة سيتم قيدها كإيراد تسوية' : isDeficit ? 'يوجد نقص في الدرج يتطلب تبريراً وفحصاً' : 'الأرقام الدفترية متطابقة تماماً مع الدرج'}
                    </span>
                  </div>
                </div>

                {/* Main Inputs Form */}
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-950/60 border border-white/5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    {/* إدخال النقد الفعلي */}
                    <div className="space-y-1 sm:col-span-1">
                      <label className="text-xs font-black text-amber-300 block">
                        💵 أدخل المبلغ الفعلي الموجود في الدرج الآن *
                      </label>
                      <input 
                        type="number" 
                        step="any"
                        required
                        value={actualCounted}
                        onChange={(e) => setActualCounted(e.target.value)}
                        placeholder="مثال: 154000"
                        className="w-full px-4 py-2.5 bg-slate-900 border border-amber-500/40 rounded-xl text-base font-black text-amber-300 font-mono outline-none focus:ring-2 focus:ring-amber-400"
                        dir="ltr"
                      />
                    </div>

                    {/* الوردية */}
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-300 block">الوردية / وقت الإغلاق</label>
                      <select 
                        value={shiftName}
                        onChange={(e) => setShiftName(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-white outline-none focus:border-amber-400"
                      >
                        <option value="الوردية الصباحية">☀️ الوردية الصباحية</option>
                        <option value="الوردية المسائية">🌙 الوردية المسائية</option>
                        <option value="إغلاق اليومية الكامل">👑 إغلاق اليومية الكامل</option>
                        <option value="تسليم عهدة مؤقت">🔄 تسليم عهدة مؤقت لكاشير</option>
                      </select>
                    </div>

                    {/* الصندوق */}
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-slate-300 block">الصندوق المستهدف</label>
                      <select 
                        value={boxId}
                        onChange={(e) => {
                          setBoxId(e.target.value);
                          setBoxName(e.target.value === 'CASH_BOX' ? 'الصندوق الرئيسي (الدرج)' : 'خزينة الفرع');
                        }}
                        className="w-full px-3.5 py-2.5 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-white outline-none focus:border-amber-400"
                      >
                        <option value="CASH_BOX">الصندوق الرئيسي (الدرج)</option>
                        <option value="POS_BOX_1">نقطة البيع 1 (POS 1)</option>
                        <option value="MAIN_VAULT">الخزينة الاحتياطية للمحل</option>
                      </select>
                    </div>
                  </div>

                  {/* قسم مراقبة الكاميرات والرقابة والملاحظات */}
                  <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-slate-200 flex items-center gap-1.5">
                        <Camera size={15} className="text-amber-400" /> تدقيق الكاميرات والملاحظات الرقابية
                      </span>
                      <label className="flex items-center gap-2 text-xs font-bold text-slate-300 cursor-pointer">
                        <input 
                          type="checkbox" 
                          checked={cameraAuditChecked}
                          onChange={(e) => setCameraAuditChecked(e.target.checked)}
                          className="rounded text-amber-500 focus:ring-0"
                        />
                        <span>تمت مراجعة كاميرات الدرج وتطابق حركة الصرف</span>
                      </label>
                    </div>

                    <textarea 
                      rows={2}
                      value={supervisorNotes}
                      onChange={(e) => setSupervisorNotes(e.target.value)}
                      placeholder="اكتب هنا أي تفاصيل أو مبررات: مثل سبب وجود زلط فايزة (عميل نسي الباقي، عملية إلغاء سابقة) أو سبب العجز، أو أي توجيه للمحاسب..."
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700/60 rounded-xl text-xs text-white placeholder-slate-500 outline-none focus:border-amber-400"
                    />
                  </div>
                </div>

                {/* Submit Action */}
                <div className="flex items-center justify-between pt-2">
                  <span className="text-[11px] text-slate-400">
                    الموظف القائم بالجرد: <strong>{profile?.name || 'المحاسب'}</strong>
                  </span>

                  <button
                    type="submit"
                    disabled={isSubmitting || !actualCounted}
                    className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 text-slate-950 text-xs sm:text-sm font-black shadow-lg shadow-amber-500/20 hover:scale-105 active:scale-95 transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <Save size={16} />
                    <span>{isSubmitting ? 'جاري الترحيل والحفظ...' : '💾 اعتماد جرد الدرج وترحيل التسوية المحاسبية'}</span>
                  </button>
                </div>
              </form>
            ) : (
              /* History Log View */
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-slate-300">
                    أرشيف عمليات جرد الدرج وإغلاقات الورديات المسجلة:
                  </span>
                  <button 
                    type="button" 
                    onClick={loadInitialData}
                    className="text-xs text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw size={12} className={loading ? 'animate-spin' : ''} /> تحديث القائمة
                  </button>
                </div>

                {records.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 rounded-2xl bg-slate-950/40 border border-white/5 space-y-2">
                    <Archive size={32} className="mx-auto text-slate-600" />
                    <p className="text-sm font-bold">لا توجد عمليات جرد مسجلة بعد.</p>
                    <p className="text-xs text-slate-500">قم بإغلاق الوردية الأولى لتدوين الفائض أو العجز ومطابقة الدرج.</p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {records.map((rec) => (
                      <div 
                        key={rec.id || Math.random().toString()}
                        className="p-4 rounded-2xl bg-slate-950/70 border border-white/5 hover:border-amber-500/30 transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-white text-sm">{rec.boxName}</span>
                            <span className="text-slate-400 font-mono">({rec.shiftName})</span>
                            <span className={`px-2 py-0.5 rounded-full font-black text-[10px] ${
                              rec.status === 'surplus' 
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' 
                                : rec.status === 'deficit'
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                : 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                            }`}>
                              {rec.status === 'surplus' ? `فائض: +${rec.difference}` : rec.status === 'deficit' ? `عجز: ${rec.difference}` : 'مطابق 100%'}
                            </span>
                          </div>

                          <div className="text-[11px] text-slate-400 flex items-center gap-3 flex-wrap">
                            <span>📅 {rec.dateStr}</span>
                            <span>👤 الجارد: {rec.employeeName}</span>
                            <span>📖 الدفتري: {rec.bookBalance.toLocaleString()}</span>
                            <span>💵 الفعلي: {rec.actualCounted.toLocaleString()}</span>
                          </div>

                          {rec.supervisorNotes && (
                            <p className="text-[11px] text-amber-300/90 bg-amber-500/5 p-1.5 rounded-lg border border-amber-500/15">
                              📹 ملاحظات الكاميرات: {rec.supervisorNotes}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                          <button
                            type="button"
                            onClick={() => handleShareWhatsApp(rec)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-bold flex items-center gap-1.5 transition cursor-pointer"
                          >
                            <Share2 size={13} />
                            <span>مشاركة واتساب</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

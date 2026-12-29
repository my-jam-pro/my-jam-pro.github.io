import React, { useState, useMemo } from 'react';
import { Lock, CheckCircle2, Calendar, Printer, X } from 'lucide-react';
import { UserProfile, NetworkOrder } from '../types';
import { printVoucherReceipt } from '../utils/voucherPrintShare';

interface DailyShiftCloseModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  orders?: NetworkOrder[];
  onConfirmShiftClose: (closeData: ShiftCloseReport) => void;
}

export interface ShiftCloseReport {
  id: string;
  closedAt: string;
  closedBy: string;
  closedByName: string;
  ownerId: string;
  shiftType: 'morning' | 'evening' | 'full_day';
  expectedCash: number;
  actualCash: number;
  difference: number;
  totalSales: number;
  totalDebtSales: number;
  totalExpenses: number;
  notes: string;
}

export default function DailyShiftCloseModal({
  isOpen,
  onClose,
  currentUser,
  orders = [],
  onConfirmShiftClose
}: DailyShiftCloseModalProps) {
  const [shiftType, setShiftType] = useState<'morning' | 'evening' | 'full_day'>('morning');
  const [actualCash, setActualCash] = useState<number>(0);
  const [expenses, setExpenses] = useState<number>(0);
  const [notes, setNotes] = useState<string>('');
  const [isSuccess, setIsSuccess] = useState<boolean>(false);
  const [summaryReport, setSummaryReport] = useState<ShiftCloseReport | null>(null);

  const voucherNo = useMemo(() => `SHF-${Math.floor(10000 + Math.random() * 90000)}`, [isOpen]);
  const todayStr = new Date().toISOString().split('T')[0];
  const userOrders = orders.filter(o => {
    const isToday = o.createdAt && typeof o.createdAt === 'string' && o.createdAt.startsWith(todayStr);
    const isOwner = o.ownerId === currentUser.ownerId || o.ownerId === currentUser.uid;
    return isToday && isOwner && o.status !== 'cancelled';
  });

  const totalSales = userOrders.reduce((sum, o) => sum + (o.total || 0), 0);
  const totalDebtSales = userOrders.filter(o => o.paymentType === 'debt').reduce((sum, o) => sum + (o.total || 0), 0);
  const totalCashSales = totalSales - totalDebtSales;
  const expectedCash = Math.max(0, totalCashSales - expenses);
  const difference = actualCash - expectedCash;

  const handleExecuteClose = (e: React.FormEvent) => {
    e.preventDefault();
    const report: ShiftCloseReport = {
      id: `shift-${Date.now()}`,
      closedAt: new Date().toLocaleString('ar-YE'),
      closedBy: currentUser.uid,
      closedByName: currentUser.name,
      ownerId: currentUser.ownerId || currentUser.uid,
      shiftType,
      expectedCash,
      actualCash: Number(actualCash) || 0,
      difference: (Number(actualCash) || 0) - expectedCash,
      totalSales,
      totalDebtSales,
      totalExpenses: Number(expenses) || 0,
      notes
    };

    setSummaryReport(report);
    setIsSuccess(true);
    onConfirmShiftClose(report);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-2 sm:p-4 bg-black/25 animate-fade-in"
      dir="rtl"
      onClick={onClose}
    >
      {/* سند مطابقة الصندوق والفايدة والعجز (بأسلوب السند المالي التقليدي المدمج) */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[500px] max-h-[86vh] flex flex-col bg-[#0f141e] text-white rounded-2xl border-2 border-[#d4af37] shadow-[0_20px_60px_rgba(0,0,0,0.75)] overflow-hidden"
      >
        <div className="m-1.5 flex flex-col flex-1 min-h-0 border border-dashed border-[#d4af37]/45 rounded-xl overflow-hidden bg-[#131926]">
          {/* ترويسة السند */}
          <div className="px-3.5 py-2.5 bg-gradient-to-l from-[#1a2234] via-[#151c2c] to-[#1a2234] border-b-2 border-[#d4af37]/40 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#d4af37]/15 border border-[#d4af37]/50 flex items-center justify-center text-[#d4af37] shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-[#d4af37]">سند جرد الصندوق (الفايدة والعجز)</h3>
                  <span className="px-1.5 py-0.5 rounded bg-[#d4af37]/15 border border-[#d4af37]/30 text-[#d4af37] font-mono text-[10px] font-black">
                    #{voucherNo}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 mt-0.5">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-[#d4af37]/80" />
                    التاريخ: {todayStr}
                  </span>
                  <span className="text-slate-600">|</span>
                  <span className="text-emerald-400 font-black">تسوية الدرج واليومية</span>
                </div>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-7 h-7 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/30 flex items-center justify-center text-rose-400 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3.5 overflow-y-auto flex-1 custom-scrollbar">
            {!isSuccess ? (
              <form onSubmit={handleExecuteClose} className="space-y-3 text-xs">
                {/* Shift Type selection */}
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1.5 font-black">نطاق التسوية والوردية:</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'morning', label: 'الوردية الصباحية' },
                      { id: 'evening', label: 'الوردية المسائية' },
                      { id: 'full_day', label: 'إغلاق اليوم كاملاً' }
                    ].map(st => (
                      <button
                        type="button"
                        key={st.id}
                        onClick={() => setShiftType(st.id as any)}
                        className={`py-2 px-2 rounded-lg border font-black text-[11px] text-center transition ${
                          shiftType === st.id
                            ? 'bg-[#d4af37] border-[#d4af37] text-slate-950 shadow-sm'
                            : 'bg-[#0b0f17] border-slate-700 text-slate-300 hover:border-[#d4af37]/50'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Stats Summary */}
                <div className="p-3 bg-[#0b0f17] border border-slate-800 rounded-xl space-y-2">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2 bg-slate-900/70 rounded-lg border border-slate-800">
                      <span className="text-slate-400 text-[10px] font-bold block">إجمالي المبيعات</span>
                      <span className="font-black text-[#d4af37] font-mono text-sm">{totalSales.toLocaleString()} YER</span>
                    </div>
                    <div className="p-2 bg-slate-900/70 rounded-lg border border-slate-800">
                      <span className="text-slate-400 text-[10px] font-bold block">مبيعات الآجل (ديون)</span>
                      <span className="font-black text-rose-400 font-mono text-sm">{totalDebtSales.toLocaleString()} YER</span>
                    </div>
                    <div className="p-2.5 bg-slate-900/90 rounded-lg border border-emerald-500/25 col-span-2 flex justify-between items-center">
                      <div>
                        <span className="text-slate-300 text-[11px] font-black block">النقد المتوقع في درج الكاشير</span>
                        <span className="text-[10px] text-slate-500">(مبيعات الكاش - المصاريف)</span>
                      </div>
                      <span className="font-black text-emerald-400 font-mono text-base">{expectedCash.toLocaleString()} YER</span>
                    </div>
                  </div>
                </div>

                {/* Inputs */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-300 mb-1 font-bold">مصاريف ونثريات الدرج</label>
                    <input
                      type="number"
                      value={expenses || ''}
                      onChange={(e) => setExpenses(Number(e.target.value) || 0)}
                      placeholder="0"
                      className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 rounded-lg text-white font-mono text-center font-bold focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[#d4af37] mb-1 font-black">الجرد الفعلي بالدرج *</label>
                    <input
                      type="number"
                      required
                      value={actualCash || ''}
                      onChange={(e) => setActualCash(Number(e.target.value) || 0)}
                      placeholder="المبلغ الفعلي"
                      className="w-full p-2.5 bg-[#0b0f17] border border-[#d4af37]/60 rounded-lg text-[#d4af37] font-mono text-center font-black text-sm focus:outline-none focus:border-[#d4af37]"
                    />
                  </div>
                </div>

                {/* Difference calculation feedback */}
                <div className={`p-2.5 rounded-lg border flex items-center justify-between text-xs font-black ${
                  difference === 0 
                    ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300' 
                    : difference > 0 
                    ? 'bg-blue-950/40 border-blue-500/40 text-blue-300' 
                    : 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                }`}>
                  <span>نتيجة المطابقة (الفايدة / العجز):</span>
                  <span className="font-mono text-sm">
                    {difference > 0 ? `+${difference.toLocaleString()} (فايدة)` : difference < 0 ? `${difference.toLocaleString()} (عجز)` : 'مطابق تماماً'}
                  </span>
                </div>

                {/* Notes */}
                <div>
                  <label className="block text-[11px] text-slate-300 mb-1 font-bold">بيان / ملاحظات التسوية</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="بيان حول الفارق أو التسليم..."
                    className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 rounded-lg text-white text-xs font-bold focus:outline-none focus:border-[#d4af37]"
                  />
                </div>

                {/* Submit button */}
                <div className="pt-1 flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 bg-gradient-to-r from-[#d4af37] to-amber-500 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs rounded-xl transition shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lock size={15} />
                    اعتماد سند التسوية وحفظ الجرد
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              </form>
            ) : (
              /* Success Summary Receipt */
              <div className="space-y-3 text-center py-2">
                <div className="w-11 h-11 bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 rounded-xl flex items-center justify-center mx-auto">
                  <CheckCircle2 size={24} />
                </div>

                <h4 className="text-sm font-black text-white">تم اعتماد سند التسوية والجرد بنجاح</h4>

                {summaryReport && (
                  <div className="bg-[#0b0f17] p-3 border border-[#d4af37]/30 rounded-xl text-right space-y-1.5 font-mono text-xs">
                    <div className="flex justify-between border-b border-slate-800 pb-1">
                      <span className="text-slate-400">المسؤول:</span>
                      <span className="text-white font-bold">{summaryReport.closedByName}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-800 pb-1">
                      <span className="text-slate-400">التاريخ:</span>
                      <span className="text-slate-300">{summaryReport.closedAt}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-800 pb-1">
                      <span className="text-slate-400">النقد الفعلي:</span>
                      <span className="text-[#d4af37] font-black">{summaryReport.actualCash.toLocaleString()} YER</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">الفايدة / العجز:</span>
                      <span className={summaryReport.difference >= 0 ? 'text-emerald-400 font-black' : 'text-rose-400 font-black'}>
                        {summaryReport.difference.toLocaleString()} YER
                      </span>
                    </div>
                  </div>
                )}

                <div className="pt-1 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!summaryReport) return;
                      printVoucherReceipt({
                        voucherNo,
                        voucherType: 'report',
                        title: 'سند إغلاق الوردية ومطابقة الصندوق اليومي',
                        partyLabel: 'المسؤول عن الوردية',
                        partyName: summaryReport.closedByName || currentUser.name,
                        date: summaryReport.closedAt,
                        statusBadge: summaryReport.difference === 0 ? 'مطابق 100%' : summaryReport.difference > 0 ? 'فائض' : 'عجز',
                        fields: [
                          { label: 'نوع الوردية', value: summaryReport.shiftType === 'morning' ? 'صباحية' : summaryReport.shiftType === 'evening' ? 'مسائية' : 'يوم كامل' },
                          { label: 'إجمالي المبيعات', value: `${summaryReport.totalSales.toLocaleString('en-US')} ر.ي` },
                          { label: 'المبيعات الآجلة', value: `${summaryReport.totalDebtSales.toLocaleString('en-US')} ر.ي` },
                          { label: 'المصروفات', value: `${summaryReport.totalExpenses.toLocaleString('en-US')} ر.ي` },
                          { label: 'النقد المتوقع دفترياً', value: `${summaryReport.expectedCash.toLocaleString('en-US')} ر.ي` },
                          { label: 'النقد الفعلي بالدرج', value: `${summaryReport.actualCash.toLocaleString('en-US')} ر.ي` },
                          { label: 'الفائض / العجز', value: `${summaryReport.difference.toLocaleString('en-US')} ر.ي` }
                        ],
                        totalAmount: summaryReport.actualCash,
                        currency: 'ر.ي',
                        notes: summaryReport.notes || 'تمت مطابقة وإغلاق الوردية رسمياً'
                      });
                    }}
                    className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Printer size={14} />
                    طباعة السند
                  </button>
                  <button
                    onClick={() => {
                      setIsSuccess(false);
                      onClose();
                    }}
                    className="flex-1 py-2.5 bg-[#d4af37] hover:bg-amber-400 text-slate-950 font-black text-xs rounded-xl cursor-pointer"
                  >
                    تم
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

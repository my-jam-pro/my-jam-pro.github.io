/**
 * 💵 CashDrawerReconciliationTab.tsx
 * ----------------------------------------------------
 * صفحة وقسم "الفايدة والعجز" (تسوية وإغلاق الدرج واليومية)
 * تشمل فلاتر المالك (حسب الموظف، اليوم، يوم محدد، شهر محدد)
 * وصلاحيات المالك لسحب الفائض (الزلط الفايز) وتعديل السجلات بسجل تدقيق كامل.
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  DollarSign,
  Coins,
  CheckCircle2,
  AlertTriangle,
  Camera,
  Calendar,
  User,
  Save,
  Printer,
  Search,
  TrendingUp,
  TrendingDown,
  Lock,
  Sparkles,
  Eye,
  Edit3,
  Wallet,
  History,
  Filter,
  X
} from 'lucide-react';
import { UserProfile } from '../types';
import { unifiedNotificationService } from '../services/UnifiedNotificationService';
import { printVoucherReceipt } from '../utils/voucherPrintShare';
import {
  CashDrawerReconciliation,
  saveDrawerReconciliation,
  subscribeToDrawerReconciliations,
  withdrawSurplusByOwner,
  adjustDrawerReconciliationByOwner,
  DrawerStatus,
  ShiftType,
  SettlementAction
} from '../services/commissionsAndDrawerService';

interface CashDrawerReconciliationTabProps {
  profile: UserProfile | null;
  combinedBoxesForSelect?: any[];
}

type DateFilterMode = 'all' | 'today' | 'day' | 'month';

export const CashDrawerReconciliationTab: React.FC<CashDrawerReconciliationTabProps> = ({
  profile,
  combinedBoxesForSelect = []
}) => {
  const storeCode = profile?.ownerId || profile?.storeCode || (profile as any)?.shopId || 'default_store';

  const isOwner = useMemo(() => {
    if (!profile) return false;
    const role = String(profile.role || '').toLowerCase().trim();
    const isStaffOnly = [
      'store_manager', 'manager', 'branch_manager', 'admin',
      'cashier', 'sales', 'treasury', 'accountant',
      'warehouse', 'inventory_manager', 'packer', 'staff', 'employee',
      'engineer', 'technician', 'delivery_courier', 'delivery_agent', 'driver',
      'consignment_office', 'customer'
    ].includes(role);
    if (isStaffOnly && !(profile as any).isOwner && !(profile as any).isSuperAdmin) {
      return false;
    }
    return (
      role === 'owner' ||
      role === 'superadmin' ||
      role === 'importer' ||
      role === 'mega_wholesale' ||
      role === 'wholesaler' ||
      role === 'retailer' ||
      Boolean((profile as any).isOwner) ||
      Boolean((profile as any).isSuperAdmin) ||
      (Boolean(profile.uid) && profile.uid === profile.ownerId)
    );
  }, [profile]);

  const todayIso = useMemo(() => new Date().toISOString().split('T')[0], []);
  const currentMonthIso = useMemo(() => todayIso.slice(0, 7), [todayIso]);

  const [records, setRecords] = useState<CashDrawerReconciliation[]>([]);
  const [filterStatus, setFilterStatus] = useState<'all' | DrawerStatus>('all');
  const [filterEmployee, setFilterEmployee] = useState<string>('all');
  const [dateFilterMode, setDateFilterMode] = useState<DateFilterMode>('all');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthIso);
  const [searchTerm, setSearchTerm] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // إشعارات حالة داخل الصفحة بدون window.alert
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // النوافذ المنبثقة
  const [showNewReconciliationModal, setShowNewReconciliationModal] = useState(false);
  const [selectedRecordForView, setSelectedRecordForView] = useState<CashDrawerReconciliation | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<CashDrawerReconciliation | null>(null);
  const [withdrawAmount, setWithdrawAmount] = useState<string>('');
  const [withdrawNote, setWithdrawNote] = useState<string>('');
  const [isWithdrawing, setIsWithdrawing] = useState(false);

  const [editTarget, setEditTarget] = useState<CashDrawerReconciliation | null>(null);
  const [editBookBalance, setEditBookBalance] = useState<string>('');
  const [editActualBalance, setEditActualBalance] = useState<string>('');
  const [editCameraNotes, setEditCameraNotes] = useState<string>('');
  const [editNotes, setEditNotes] = useState<string>('');
  const [editReason, setEditReason] = useState<string>('');
  const [isEditing, setIsEditing] = useState(false);

  // فورم المطابقة والإغلاق الجديد
  const [currency, setCurrency] = useState<'YER' | 'SAR' | 'USD'>('YER');
  const [shiftType, setShiftType] = useState<ShiftType>('full_day');
  const [systemBookBalance, setSystemBookBalance] = useState<number>(0);
  const [actualCountedBalance, setActualCountedBalance] = useState<string>('');
  const [cameraNotes, setCameraNotes] = useState('');
  const [settlementAction, setSettlementAction] = useState<SettlementAction>('transfer_to_surplus_fund');
  const [notes, setNotes] = useState('');
  const [cashierName, setCashierName] = useState(profile?.name || profile?.username || 'أمين الصندوق');

  useEffect(() => {
    const unsub = subscribeToDrawerReconciliations(storeCode, (data) => {
      setRecords(data);
    });
    return () => unsub();
  }, [storeCode]);

  useEffect(() => {
    if (combinedBoxesForSelect && combinedBoxesForSelect.length > 0) {
      const primaryBox = combinedBoxesForSelect.find(b => b.isPrimary || b.id === 'CASH_BOX') || combinedBoxesForSelect[0];
      if (primaryBox && typeof primaryBox.balance === 'number') {
        setSystemBookBalance(primaryBox.balance);
      }
    }
  }, [combinedBoxesForSelect]);

  // قائمة الموظفين الفريدة للفلتر
  const employeeOptions = useMemo(() => {
    const map = new Map<string, string>();
    records.forEach((r) => {
      const key = (r.cashierId || r.cashierName || '').trim();
      const label = (r.cashierName || r.cashierId || '').trim();
      if (key && label && !map.has(label)) {
        map.set(label, label);
      }
    });
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'ar'));
  }, [records]);

  // تطبيق جميع الفلاتر (الموظف + التاريخ + الحالة + البحث)
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (filterStatus !== 'all' && r.status !== filterStatus) return false;

      if (filterEmployee !== 'all') {
        const recCashier = (r.cashierName || r.cashierId || '').trim();
        if (recCashier !== filterEmployee) return false;
      }

      const recDate = String(r.date || '').slice(0, 10);
      if (dateFilterMode === 'today' && recDate !== todayIso) return false;
      if (dateFilterMode === 'day' && selectedDate && recDate !== selectedDate) return false;
      if (dateFilterMode === 'month' && selectedMonth && !recDate.startsWith(selectedMonth)) return false;

      if (searchTerm.trim()) {
        const term = searchTerm.trim().toLowerCase();
        return (
          r.cashierName?.toLowerCase().includes(term) ||
          r.receiptNumber?.toLowerCase().includes(term) ||
          r.cameraNotes?.toLowerCase().includes(term) ||
          r.notes?.toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [records, filterStatus, filterEmployee, dateFilterMode, selectedDate, selectedMonth, searchTerm, todayIso]);

  // حساب الفارق الحي في نموذج الإغلاق الجديد
  const parsedActual = parseFloat(actualCountedBalance) || 0;
  const rawDiff = parsedActual - systemBookBalance;
  const isSurplus = rawDiff > 0.001;
  const isDeficit = rawDiff < -0.001;
  const isBalanced = !isSurplus && !isDeficit;
  const surplusVal = isSurplus ? Math.abs(rawDiff) : 0;
  const deficitVal = isDeficit ? Math.abs(rawDiff) : 0;

  // الإحصائيات الديناميكية وفق الفلاتر النشطة
  const { totalSurplus, totalWithdrawnSurplus, availableSurplus, totalDeficit } = useMemo(() => {
    const currencyMatches = filteredRecords.filter((r) => (r.currency || 'YER') === currency);
    let surplus = 0;
    let withdrawn = 0;
    let deficit = 0;
    currencyMatches.forEach((r) => {
      if (r.status === 'surplus') {
        const s = Number(r.surplusAmount || 0);
        const w = Math.min(s, Number(r.withdrawnAmount || 0));
        surplus += s;
        withdrawn += w;
      } else if (r.status === 'deficit') {
        deficit += Number(r.deficitAmount || 0);
      }
    });
    return {
      totalSurplus: surplus,
      totalWithdrawnSurplus: withdrawn,
      availableSurplus: Math.max(0, surplus - withdrawn),
      totalDeficit: deficit
    };
  }, [filteredRecords, currency]);

  const showStatus = (type: 'success' | 'error', message: string) => {
    setBanner({ type, message });
    setTimeout(() => {
      setBanner((prev) => (prev?.message === message ? null : prev));
    }, 6500);
  };

  const handleCreateReconciliation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (actualCountedBalance === '') {
      showStatus('error', 'يرجى إدخال المبلغ الفعلي المعدود في الدرج قبل الحفظ.');
      return;
    }

    setIsSubmitting(true);
    try {
      const status: DrawerStatus = isSurplus ? 'surplus' : isDeficit ? 'deficit' : 'balanced';

      const result = await saveDrawerReconciliation({
        storeCode,
        date: todayIso,
        timestamp: new Date().toISOString(),
        cashierId: profile?.uid || 'staff_1',
        cashierName: cashierName || profile?.name || 'أمين الصندوق',
        currency,
        systemBookBalance,
        actualCountedBalance: parsedActual,
        difference: rawDiff,
        status,
        surplusAmount: surplusVal,
        deficitAmount: deficitVal,
        shiftType,
        cameraNotes: cameraNotes.trim() || 'تمت المطابقة والتدقيق الرقابي للدرج',
        settlementAction: isSurplus ? settlementAction : isDeficit ? 'hold_on_cashier' : 'operational_adjustment',
        settled: true,
        notes: notes.trim()
      });

      if (result.success) {
        const ownerTargetId = profile?.ownerId || storeCode;
        const employeeDisplay = cashierName || profile?.name || 'أمين الصندوق';
        const diffSummary = isSurplus
          ? `فائض (+${surplusVal.toLocaleString()} ${currency})`
          : isDeficit
          ? `عجز (-${deficitVal.toLocaleString()} ${currency})`
          : 'مطابقة تامة 100% بدون فارق';

        if (ownerTargetId) {
          unifiedNotificationService.dispatchMerchantNotification({
            channelId: 'ch_merchant_daily_closing',
            ownerId: ownerTargetId,
            title: `📊 كشف إغلاق اليومية التفصيلي — ${employeeDisplay}`,
            message: `الموظف: ${employeeDisplay} | الوردية: ${shiftType} | الدفتري: ${systemBookBalance.toLocaleString()} ${currency} | الفعلي المعدود: ${parsedActual.toLocaleString()} ${currency} | النتيجة: ${diffSummary}.`,
            severity: isDeficit ? 'error' : isSurplus ? 'warning' : 'success',
            alsoTriggerLocalIfSameDevice: true,
            meta: {
              cashierId: profile?.uid || 'staff_1',
              cashierName: employeeDisplay,
              shiftType,
              currency,
              systemBookBalance,
              actualCountedBalance: parsedActual,
              difference: rawDiff,
              status
            }
          }).catch(() => {});
        }

        showStatus(
          'success',
          isSurplus
            ? `تم توثيق إغلاق الدرج بنجاح — زلط فايز: +${surplusVal.toLocaleString()} ${currency}`
            : isDeficit
            ? `تم توثيق إغلاق الدرج — عجز مسجل: -${deficitVal.toLocaleString()} ${currency}`
            : 'تم توثيق إغلاق الدرج بنجاح — مطابقة تامة 100%'
        );
        setShowNewReconciliationModal(false);
        setActualCountedBalance('');
        setCameraNotes('');
        setNotes('');
      } else {
        showStatus('error', 'تعذر حفظ الإغلاق: ' + (result.error || 'خطأ غير متوقع'));
      }
    } catch (err: any) {
      showStatus('error', 'حدث خطأ أثناء الحفظ: ' + (err?.message || ''));
    } finally {
      setIsSubmitting(false);
    }
  };

  const openWithdrawModal = (rec: CashDrawerReconciliation) => {
    const remaining = Math.max(0, Number(rec.surplusAmount || 0) - Number(rec.withdrawnAmount || 0));
    setWithdrawTarget(rec);
    setWithdrawAmount(String(remaining));
    setWithdrawNote('');
  };

  const handleConfirmWithdrawSurplus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!withdrawTarget || !isOwner) return;
    const amt = parseFloat(withdrawAmount);
    if (!amt || amt <= 0) {
      showStatus('error', 'يرجى إدخال مبلغ صحيح لسحب الفائض.');
      return;
    }

    setIsWithdrawing(true);
    try {
      const res = await withdrawSurplusByOwner({
        storeCode,
        record: withdrawTarget,
        amount: amt,
        ownerUid: profile?.uid || storeCode,
        ownerName: profile?.name || profile?.username || 'مالك المحل',
        note: withdrawNote
      });
      if (res.success) {
        showStatus(
          'success',
          `تم سحب الفائض بنجاح (+${amt.toLocaleString()} ${withdrawTarget.currency}) وترحيل السند آلياً للصندوق.`
        );
        setWithdrawTarget(null);
      } else {
        showStatus('error', res.error || 'تعذر تنفيذ سحب الفائض');
      }
    } finally {
      setIsWithdrawing(false);
    }
  };

  const openEditModal = (rec: CashDrawerReconciliation) => {
    setEditTarget(rec);
    setEditBookBalance(String(rec.systemBookBalance ?? 0));
    setEditActualBalance(String(rec.actualCountedBalance ?? 0));
    setEditCameraNotes(rec.cameraNotes || '');
    setEditNotes(rec.notes || '');
    setEditReason('');
  };

  const handleConfirmEditRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget || !isOwner) return;
    if (!editReason.trim()) {
      showStatus('error', 'يرجى كتابة سبب التعديل لتوثيقه في سجل التدقيق الرقابي.');
      return;
    }

    const newBook = parseFloat(editBookBalance);
    const newActual = parseFloat(editActualBalance);
    if (Number.isNaN(newBook) || Number.isNaN(newActual)) {
      showStatus('error', 'يرجى إدخال أرقام صحيحة للرصيد الدفتري والمعدود الفعلي.');
      return;
    }

    setIsEditing(true);
    try {
      const res = await adjustDrawerReconciliationByOwner({
        storeCode,
        record: editTarget,
        newSystemBookBalance: newBook,
        newActualCountedBalance: newActual,
        cameraNotes: editCameraNotes,
        notes: editNotes,
        reason: editReason,
        ownerUid: profile?.uid || storeCode,
        ownerName: profile?.name || profile?.username || 'مالك المحل'
      });
      if (res.success) {
        showStatus('success', `تم تعديل سند الإغلاق #${editTarget.receiptNumber} وتحديث الفارق والصندوق بنجاح.`);
        setEditTarget(null);
      } else {
        showStatus('error', res.error || 'تعذر تعديل السجل');
      }
    } finally {
      setIsEditing(false);
    }
  };

  const resetAllFilters = () => {
    setFilterStatus('all');
    setFilterEmployee('all');
    setDateFilterMode('all');
    setSearchTerm('');
  };

  const hasActiveFilters =
    filterStatus !== 'all' || filterEmployee !== 'all' || dateFilterMode !== 'all' || searchTerm.trim() !== '';

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 rounded-3xl border border-indigo-500/20 text-white shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-400 via-teal-500 to-emerald-600 text-slate-950 flex items-center justify-center font-black shadow-lg shadow-emerald-500/20 shrink-0">
            <Coins size={30} className="stroke-[2.2]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-white">
                منظومة الفائض والعجز (الفايدة والعجز في الدرج)
              </h2>
              <span className="text-[11px] bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold px-2.5 py-0.5 rounded-lg">
                جرد ومطابقة اليومية
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              فلترة دقيقة لكل موظف ولكل يوم أو شهر، مع صلاحية المالك لسحب الفائض (الزلط الفايز) وتعديل السجلات بسجل تدقيق موثق.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto">
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as 'YER' | 'SAR' | 'USD')}
            className="px-3 py-3 rounded-2xl bg-white/10 border border-white/15 text-white text-xs font-bold focus:outline-none"
            title="العملة المعروضة في الإحصائيات"
          >
            <option value="YER" className="text-slate-900">YER</option>
            <option value="SAR" className="text-slate-900">SAR</option>
            <option value="USD" className="text-slate-900">USD</option>
          </select>

          <button
            type="button"
            onClick={() => setShowNewReconciliationModal(true)}
            className="flex-1 md:flex-none px-5 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 hover:from-emerald-400 hover:to-teal-500 text-slate-950 font-black text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <Lock size={18} />
            <span>إغلاق اليومية ومطابقة الدرج</span>
          </button>
        </div>
      </div>

      {/* إشعار حالة داخل الصفحة */}
      {banner && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold ${
            banner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 rounded-lg hover:bg-black/10 transition"
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Quick Summary Cards (تعكس الفلاتر النشطة بدقة) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* رصيد الصندوق الدفتري الحالي */}
        <div className="bg-white dark:bg-navy-800 p-5 rounded-2xl border border-gray-100 dark:border-navy-700 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 block">
              الرصيد الدفتري للنظام
            </span>
            <span className="text-xl font-black text-navy-900 dark:text-white mt-1 block tabular-nums">
              {systemBookBalance.toLocaleString()} {currency}
            </span>
            <span className="text-[10px] text-gray-400 block mt-0.5">الصندوق النقدي الرئيسي</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
            <DollarSign size={24} />
          </div>
        </div>

        {/* الفائض المتاح للسحب / الإجمالي */}
        <div className="bg-white dark:bg-navy-800 p-5 rounded-2xl border border-emerald-500/20 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <TrendingUp size={14} /> الفائض (زلط فايز)
            </span>
            <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1 block tabular-nums">
              +{totalSurplus.toLocaleString()} {currency}
            </span>
            <span className="text-[10px] text-gray-500 dark:text-gray-400 block mt-0.5 tabular-nums">
              متاح للسحب: {availableSurplus.toLocaleString()} | مسحوب: {totalWithdrawnSurplus.toLocaleString()}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
            <Sparkles size={24} />
          </div>
        </div>

        {/* إجمالي العجز */}
        <div className="bg-white dark:bg-navy-800 p-5 rounded-2xl border border-red-500/20 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-red-600 dark:text-red-400 flex items-center gap-1">
              <TrendingDown size={14} /> إجمالي العجز الموثق
            </span>
            <span className="text-xl font-black text-red-600 dark:text-red-400 mt-1 block tabular-nums">
              -{totalDeficit.toLocaleString()} {currency}
            </span>
            <span className="text-[10px] text-gray-400 block mt-0.5">فوارق نقص وفق الفلتر الحالي</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-red-500/10 text-red-500 flex items-center justify-center shrink-0">
            <AlertTriangle size={24} />
          </div>
        </div>

        {/* صافي الفارق وعدد الإغلاقات */}
        <div className="bg-white dark:bg-navy-800 p-5 rounded-2xl border border-gray-100 dark:border-navy-700 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 block">
              عدد الإغلاقات المعروضة
            </span>
            <span className="text-xl font-black text-navy-900 dark:text-white mt-1 block tabular-nums">
              {filteredRecords.length} إغلاق
            </span>
            <span className="text-[10px] text-indigo-500 font-bold block mt-0.5 tabular-nums">
              صافي الفارق: {(totalSurplus - totalDeficit).toLocaleString()} {currency}
            </span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center shrink-0">
            <Camera size={24} />
          </div>
        </div>
      </div>

      {/* جدول وسجل التسويات السابقة + شريط الفلترة المتقدم للمالك */}
      <div className="bg-white dark:bg-navy-800 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-sm overflow-hidden">
        {/* شريط فلاتر المالك المتقدمة: الموظف + الفترة الزمنية (الكل / اليوم / يوم محدد / شهر محدد) */}
        <div className="p-4 sm:p-5 border-b border-gray-100 dark:border-navy-700 space-y-3 bg-gray-50/60 dark:bg-navy-900/40">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-black text-navy-900 dark:text-white flex items-center gap-1.5">
                <Filter size={14} className="text-indigo-500" />
                فلترة السجل:
              </span>

              {/* فلتر الموظف / الكاشير */}
              <select
                value={filterEmployee}
                onChange={(e) => setFilterEmployee(e.target.value)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-navy-800 border border-gray-200 dark:border-navy-600 text-navy-900 dark:text-white focus:outline-none focus:border-indigo-500"
              >
                <option value="all">جميع الموظفين ({employeeOptions.length})</option>
                {employeeOptions.map((emp) => (
                  <option key={emp} value={emp}>
                    {emp}
                  </option>
                ))}
              </select>

              {/* أزرار الفترة الزمنية */}
              <div className="inline-flex items-center rounded-xl bg-gray-200/70 dark:bg-navy-800 p-0.5 border border-gray-200 dark:border-navy-700">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'today', label: 'اليوم' },
                    { id: 'day', label: 'يوم محدد' },
                    { id: 'month', label: 'شهر محدد' }
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => setDateFilterMode(mode.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      dateFilterMode === mode.id
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-gray-600 dark:text-gray-300 hover:text-navy-900 dark:hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              {dateFilterMode === 'day' && (
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-navy-800 border border-indigo-400/50 text-navy-900 dark:text-white focus:outline-none"
                />
              )}

              {dateFilterMode === 'month' && (
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-bold bg-white dark:bg-navy-800 border border-indigo-400/50 text-navy-900 dark:text-white focus:outline-none"
                />
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20 transition cursor-pointer"
                >
                  إعادة ضبط الفلاتر
                </button>
              )}
            </div>

            <div className="relative w-full sm:w-64">
              <Search size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="بحث برقم السند، الكاشير، الملاحظات..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-3 pr-9 py-2 rounded-xl text-xs bg-white dark:bg-navy-900 border border-gray-200 dark:border-navy-700 text-right focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          {/* تصفية حسب الحالة */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterStatus('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filterStatus === 'all'
                  ? 'bg-navy-900 dark:bg-white text-white dark:text-navy-900'
                  : 'bg-gray-100 dark:bg-navy-700 text-gray-600 dark:text-gray-300'
              }`}
            >
              الكل ({records.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('surplus')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filterStatus === 'surplus'
                  ? 'bg-emerald-500 text-white'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              فائض (زلط زيادة)
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('deficit')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filterStatus === 'deficit'
                  ? 'bg-red-500 text-white'
                  : 'bg-red-500/10 text-red-600 dark:text-red-400'
              }`}
            >
              عجز (نقص)
            </button>
            <button
              type="button"
              onClick={() => setFilterStatus('balanced')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filterStatus === 'balanced'
                  ? 'bg-blue-500 text-white'
                  : 'bg-blue-500/10 text-blue-600 dark:text-blue-400'
              }`}
            >
              مطابق 100%
            </button>
          </div>
        </div>

        {/* الجدول */}
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-gray-50 dark:bg-navy-900/60 text-gray-400 font-bold border-b border-gray-100 dark:border-navy-700">
              <tr>
                <th className="p-3.5">رقم السند والتاريخ</th>
                <th className="p-3.5">الموظف / الكاشير</th>
                <th className="p-3.5">الوردية</th>
                <th className="p-3.5">الرصيد الدفتري</th>
                <th className="p-3.5">المعدود بالدرج</th>
                <th className="p-3.5">حالة المطابقة والفارق</th>
                <th className="p-3.5">الكاميرات والملاحظات</th>
                <th className="p-3.5 text-center">إجراءات المالك</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-navy-700">
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-gray-400">
                    لا توجد إغلاقات مطابقة للفلاتر المختارة.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((rec) => {
                  const isSur = rec.status === 'surplus';
                  const isDef = rec.status === 'deficit';
                  const isBal = rec.status === 'balanced';
                  const withdrawnAmt = Number(rec.withdrawnAmount || 0);
                  const remainingSurplus = isSur ? Math.max(0, Number(rec.surplusAmount || 0) - withdrawnAmt) : 0;
                  const editedCount = rec.adjustmentHistory?.length || 0;

                  return (
                    <tr key={rec.id} className="hover:bg-gray-50/50 dark:hover:bg-navy-700/50 transition">
                      <td className="p-3.5">
                        <div className="font-mono font-bold text-navy-900 dark:text-white">
                          {rec.receiptNumber || rec.id.slice(0, 10)}
                        </div>
                        <div className="text-[10px] text-gray-400 flex items-center gap-1 mt-0.5">
                          <Calendar size={11} /> {rec.date}
                        </div>
                      </td>

                      <td className="p-3.5">
                        <div className="font-bold text-navy-900 dark:text-white flex items-center gap-1.5">
                          <User size={13} className="text-gray-400" />
                          <span>{rec.cashierName}</span>
                        </div>
                      </td>

                      <td className="p-3.5">
                        <span className="text-[10px] bg-gray-100 dark:bg-navy-700 text-gray-600 dark:text-gray-300 px-2 py-0.5 rounded-lg font-bold">
                          {rec.shiftType === 'morning'
                            ? 'صباحي'
                            : rec.shiftType === 'evening'
                            ? 'مسائي'
                            : rec.shiftType === 'night'
                            ? 'ليلي'
                            : 'يوم كامل'}
                        </span>
                      </td>

                      <td className="p-3.5 font-bold text-gray-600 dark:text-gray-300 tabular-nums">
                        {rec.systemBookBalance.toLocaleString()} {rec.currency}
                      </td>

                      <td className="p-3.5 font-black text-navy-900 dark:text-white tabular-nums">
                        {rec.actualCountedBalance.toLocaleString()} {rec.currency}
                      </td>

                      <td className="p-3.5">
                        <div className="flex flex-col gap-1 items-start">
                          {isSur && (
                            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20 tabular-nums">
                              <TrendingUp size={13} />
                              <span>زلط فايز (+{rec.surplusAmount.toLocaleString()})</span>
                            </div>
                          )}
                          {isSur && withdrawnAmt > 0 && (
                            <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                              {remainingSurplus <= 0.001
                                ? '✓ تم سحب الفائض بالكامل'
                                : `مسحوب: ${withdrawnAmt.toLocaleString()} | متبقي: ${remainingSurplus.toLocaleString()}`}
                            </span>
                          )}
                          {isDef && (
                            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 font-bold border border-red-500/20 tabular-nums">
                              <TrendingDown size={13} />
                              <span>عجز (-{rec.deficitAmount.toLocaleString()})</span>
                            </div>
                          )}
                          {isBal && (
                            <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold border border-blue-500/20">
                              <CheckCircle2 size={13} />
                              <span>مطابق تماماً</span>
                            </div>
                          )}
                          {editedCount > 0 && (
                            <span className="text-[10px] text-indigo-500 font-bold flex items-center gap-1">
                              <History size={10} /> معدّل ({editedCount})
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="p-3.5 max-w-xs truncate">
                        <div className="text-gray-700 dark:text-gray-200 font-medium truncate flex items-center gap-1">
                          <Camera size={12} className="text-indigo-400 shrink-0" />
                          <span title={rec.cameraNotes}>{rec.cameraNotes || 'بدون ملاحظات'}</span>
                        </div>
                        {rec.notes && (
                          <div className="text-[10px] text-gray-400 truncate mt-0.5" title={rec.notes}>
                            {rec.notes}
                          </div>
                        )}
                      </td>

                      <td className="p-3.5">
                        <div className="flex items-center justify-center gap-1.5 flex-wrap">
                          {isOwner && isSur && remainingSurplus > 0.001 && (
                            <button
                              type="button"
                              onClick={() => openWithdrawModal(rec)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-700 dark:text-emerald-300 font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
                              title="سحب واستلام الفائض"
                            >
                              <Wallet size={13} />
                              <span>سحب الفائض</span>
                            </button>
                          )}

                          {isOwner && (
                            <button
                              type="button"
                              onClick={() => openEditModal(rec)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 font-bold text-[11px] flex items-center gap-1 transition cursor-pointer"
                              title="تعديل سجل الفائض/العجز"
                            >
                              <Edit3 size={13} />
                              <span>تعديل</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedRecordForView(rec)}
                            className="p-1.5 rounded-lg bg-gray-100 dark:bg-navy-700 hover:bg-gray-200 dark:hover:bg-navy-600 text-gray-600 dark:text-gray-300 transition cursor-pointer"
                            title="عرض وطباعة السند وسجل التدقيق"
                          >
                            <Eye size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* نافذة مودال: إغلاق اليومية ومطابقة الدرج الجديد */}
      {showNewReconciliationModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
          <div className="relative w-full max-w-2xl bg-white dark:bg-navy-900 border border-emerald-500/30 rounded-3xl shadow-2xl overflow-hidden my-auto">
            <div className="p-5 bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-transparent border-b border-emerald-500/20 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center font-black shadow-md">
                  <Coins size={22} />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-navy-900 dark:text-white">
                    إغلاق اليومية ومطابقة كاش الدرج (الفايدة والعجز)
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    أدخل النقدية المعدودة يدوياً لمطابقتها مع رصيد النظام واكتشاف أي فائض أو عجز
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowNewReconciliationModal(false)}
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-white rounded-xl transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateReconciliation} className="p-5 sm:p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">العملة</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as 'YER' | 'SAR' | 'USD')}
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                  >
                    <option value="YER">ريال يمني (YER)</option>
                    <option value="SAR">ريال سعودي (SAR)</option>
                    <option value="USD">دولار أمريكي (USD)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">الوردية</label>
                  <select
                    value={shiftType}
                    onChange={(e) => setShiftType(e.target.value as ShiftType)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                  >
                    <option value="full_day">إغلاق يوم كامل</option>
                    <option value="morning">وردية صباحية</option>
                    <option value="evening">وردية مسائية</option>
                    <option value="night">وردية ليلية</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">الكاشير / الموظف</label>
                  <input
                    type="text"
                    value={cashierName}
                    onChange={(e) => setCashierName(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="p-4 rounded-2xl bg-gray-50 dark:bg-navy-800/80 border border-gray-200 dark:border-navy-700">
                  <label className="block text-xs font-bold text-gray-500 dark:text-gray-400 mb-1">
                    الرصيد الدفتري المسجل في النظام
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="any"
                      value={systemBookBalance}
                      onChange={(e) => setSystemBookBalance(parseFloat(e.target.value) || 0)}
                      className="w-full p-3 rounded-xl bg-white dark:bg-navy-900 border border-gray-200 dark:border-navy-700 text-lg font-black text-navy-900 dark:text-white focus:outline-none tabular-nums"
                    />
                    <span className="text-xs font-bold text-gray-400">{currency}</span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-500/5 dark:bg-emerald-500/10 border-2 border-emerald-500/30">
                  <label className="text-xs font-black text-emerald-700 dark:text-emerald-300 mb-1 flex items-center justify-between">
                    <span>المبلغ الفعلي في الدرج</span>
                    <span className="text-[10px] bg-emerald-500 text-slate-950 px-2 py-0.5 rounded-md font-bold">مطلوب</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="any"
                      required
                      placeholder="أدخل ما وجدته في الدرج..."
                      value={actualCountedBalance}
                      onChange={(e) => setActualCountedBalance(e.target.value)}
                      className="w-full p-3 rounded-xl bg-white dark:bg-navy-900 border-2 border-emerald-500 text-lg font-black text-emerald-600 dark:text-emerald-400 focus:outline-none tabular-nums"
                    />
                    <span className="text-xs font-black text-emerald-500">{currency}</span>
                  </div>
                </div>
              </div>

              {actualCountedBalance !== '' && (
                <div className="p-4 rounded-2xl border border-gray-200 dark:border-navy-700">
                  {isSurplus && (
                    <div className="bg-emerald-500/10 p-4 rounded-xl text-emerald-700 dark:text-emerald-300 flex items-center justify-between">
                      <div>
                        <span className="text-sm font-black block">يوجد فائض نقدي في الدرج (زلط فايز)</span>
                        <span className="text-xs">أكبر من الدفتري بمقدار +{surplusVal.toLocaleString()} {currency}</span>
                      </div>
                      <span className="text-xl font-black tabular-nums">+{surplusVal.toLocaleString()} {currency}</span>
                    </div>
                  )}
                  {isDeficit && (
                    <div className="bg-red-500/10 p-4 rounded-xl text-red-700 dark:text-red-300 flex items-center justify-between">
                      <div>
                        <span className="text-sm font-black block">يوجد عجز نقدي في الدرج</span>
                        <span className="text-xs">أقل من الدفتري بمقدار -{deficitVal.toLocaleString()} {currency}</span>
                      </div>
                      <span className="text-xl font-black tabular-nums">-{deficitVal.toLocaleString()} {currency}</span>
                    </div>
                  )}
                  {isBalanced && (
                    <div className="bg-blue-500/10 p-4 rounded-xl text-blue-700 dark:text-blue-300 flex items-center justify-between">
                      <span className="text-sm font-black">الدرج متطابق تماماً 100%</span>
                      <span className="text-base font-black tabular-nums">0.00 {currency}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-3 pt-2">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    ملاحظات كاميرات المراقبة وتدقيق الفائض / العجز
                  </label>
                  <input
                    type="text"
                    placeholder="مثال: تم مراجعة الكاميرا فوق الكاشير..."
                    value={cameraNotes}
                    onChange={(e) => setCameraNotes(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs text-navy-900 dark:text-white focus:outline-none"
                  />
                </div>

                {isSurplus && (
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                      المعالجة المحاسبية للفائض
                    </label>
                    <select
                      value={settlementAction}
                      onChange={(e) => setSettlementAction(e.target.value as SettlementAction)}
                      className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                    >
                      <option value="transfer_to_surplus_fund">ترحيل لحساب أمانات فائض الصندوق</option>
                      <option value="operational_adjustment">قيد أرباح تسوية تشغيلية للمحل</option>
                      <option value="pending_investigation">معلق قيد المراجعة والتحقيق</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">ملاحظات إضافية</label>
                  <textarea
                    rows={2}
                    placeholder="أي ملاحظات إدارية..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs text-navy-900 dark:text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-gray-100 dark:border-navy-700 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowNewReconciliationModal(false)}
                  className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-navy-800 text-gray-600 dark:text-gray-300 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600 text-slate-950 text-xs font-black shadow-lg flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Save size={16} />
                  <span>{isSubmitting ? 'جاري التوثيق...' : 'تأكيد وحفظ الإغلاق'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة مودال: سحب الفائض (الزلط الفايز) بواسطة مالك المحل */}
      {withdrawTarget && isOwner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md" dir="rtl">
          <div className="w-full max-w-md bg-white dark:bg-navy-900 border border-emerald-500/30 rounded-3xl shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-navy-700 pb-3">
              <div className="flex items-center gap-2">
                <Wallet size={20} className="text-emerald-500" />
                <h3 className="text-base font-black text-navy-900 dark:text-white">
                  سحب واستلام الفائض (زلط فايز)
                </h3>
              </div>
              <button type="button" onClick={() => setWithdrawTarget(null)} className="text-gray-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmWithdrawSurplus} className="space-y-4 text-xs">
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 space-y-1">
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-300">السند / الكاشير:</span>
                  <span className="font-bold text-navy-900 dark:text-white">
                    #{withdrawTarget.receiptNumber} — {withdrawTarget.cashierName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500 dark:text-gray-300">الفائض المتاح للسحب:</span>
                  <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {Math.max(0, Number(withdrawTarget.surplusAmount || 0) - Number(withdrawTarget.withdrawnAmount || 0)).toLocaleString()} {withdrawTarget.currency}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-gray-300 mb-1">
                  المبلغ المراد سحبه ({withdrawTarget.currency})
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  className="w-full p-3 rounded-xl bg-gray-50 dark:bg-navy-800 border border-gray-200 dark:border-navy-700 text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-gray-300 mb-1">
                  ملاحظة السحب والتوثيق
                </label>
                <input
                  type="text"
                  placeholder="مثال: تم استلام الفائض وتوريده لخزنة المالك..."
                  value={withdrawNote}
                  onChange={(e) => setWithdrawNote(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-navy-800 border border-gray-200 dark:border-navy-700 text-navy-900 dark:text-white focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100 dark:border-navy-700">
                <button
                  type="button"
                  onClick={() => setWithdrawTarget(null)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-navy-800 font-bold text-gray-500 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isWithdrawing}
                  className="px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black cursor-pointer disabled:opacity-50"
                >
                  {isWithdrawing ? 'جاري الترحيل...' : 'تأكيد سحب الفائض'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة مودال: تعديل سجل الفائض/العجز بواسطة المالك مع سجل تدقيق */}
      {editTarget && isOwner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
          <div className="w-full max-w-lg bg-white dark:bg-navy-900 border border-amber-500/30 rounded-3xl shadow-2xl p-6 space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-navy-700 pb-3">
              <div className="flex items-center gap-2">
                <Edit3 size={20} className="text-amber-500" />
                <h3 className="text-base font-black text-navy-900 dark:text-white">
                  تعديل سجل الإغلاق #{editTarget.receiptNumber}
                </h3>
              </div>
              <button type="button" onClick={() => setEditTarget(null)} className="text-gray-400 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleConfirmEditRecord} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 dark:text-gray-300 mb-1">
                    الرصيد الدفتري ({editTarget.currency})
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={editBookBalance}
                    onChange={(e) => setEditBookBalance(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-navy-800 border border-gray-200 dark:border-navy-700 font-black text-navy-900 dark:text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 dark:text-gray-300 mb-1">
                    المبلغ المعدود الفعلي ({editTarget.currency})
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={editActualBalance}
                    onChange={(e) => setEditActualBalance(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-navy-800 border border-amber-500/50 font-black text-navy-900 dark:text-white tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-gray-300 mb-1">
                  ملاحظات الكاميرات
                </label>
                <input
                  type="text"
                  value={editCameraNotes}
                  onChange={(e) => setEditCameraNotes(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-navy-800 border border-gray-200 dark:border-navy-700 text-navy-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 dark:text-gray-300 mb-1">
                  ملاحظات إضافية
                </label>
                <input
                  type="text"
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-navy-800 border border-gray-200 dark:border-navy-700 text-navy-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-black text-amber-600 dark:text-amber-400 mb-1">
                  سبب التعديل (إلزامي لسجل التدقيق الرقابي) *
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="مثال: تصحيح عد نقدي بعد مراجعة الفواتير والكاميرات..."
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-amber-500/5 border border-amber-500/40 text-navy-900 dark:text-white focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-100 dark:border-navy-700">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-navy-800 font-bold text-gray-500 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isEditing}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black cursor-pointer disabled:opacity-50"
                >
                  {isEditing ? 'جاري الحفظ...' : 'حفظ التعديل وتحديث الصندوق'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* نافذة عرض وطباعة السند وسجل التدقيق */}
      {selectedRecordForView && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
          <div className="relative w-full max-w-lg bg-white dark:bg-navy-900 border border-gray-200 dark:border-navy-700 rounded-3xl shadow-2xl p-6 space-y-4 my-auto">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-navy-700 pb-3">
              <div className="flex items-center gap-2">
                <Coins size={22} className="text-emerald-500" />
                <h3 className="text-base font-black text-navy-900 dark:text-white">
                  سند مطابقة وإغلاق الدرج #{selectedRecordForView.receiptNumber}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecordForView(null)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3 text-xs max-h-[65vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-2 bg-gray-50 dark:bg-navy-800 p-3 rounded-xl">
                <div>
                  <span className="text-gray-400 block">التاريخ:</span>
                  <span className="font-bold text-navy-900 dark:text-white">{selectedRecordForView.date}</span>
                </div>
                <div>
                  <span className="text-gray-400 block">الكاشير:</span>
                  <span className="font-bold text-navy-900 dark:text-white">{selectedRecordForView.cashierName}</span>
                </div>
                <div>
                  <span className="text-gray-400 block">الرصيد الدفتري:</span>
                  <span className="font-bold text-navy-900 dark:text-white tabular-nums">
                    {selectedRecordForView.systemBookBalance.toLocaleString()} {selectedRecordForView.currency}
                  </span>
                </div>
                <div>
                  <span className="text-gray-400 block">المعدود بالدرج:</span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    {selectedRecordForView.actualCountedBalance.toLocaleString()} {selectedRecordForView.currency}
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl border border-gray-100 dark:border-navy-700">
                <span className="text-gray-400 block mb-1">النتيجة الرقابية:</span>
                <div className="font-black text-sm tabular-nums">
                  {selectedRecordForView.status === 'surplus' && (
                    <span className="text-emerald-500">
                      زلط فايز (زيادة): +{selectedRecordForView.surplusAmount.toLocaleString()} {selectedRecordForView.currency}
                    </span>
                  )}
                  {selectedRecordForView.status === 'deficit' && (
                    <span className="text-red-500">
                      عجز مسجل: -{selectedRecordForView.deficitAmount.toLocaleString()} {selectedRecordForView.currency}
                    </span>
                  )}
                  {selectedRecordForView.status === 'balanced' && (
                    <span className="text-blue-500">مطابقة تامة 100%</span>
                  )}
                </div>
                {Number(selectedRecordForView.withdrawnAmount || 0) > 0 && (
                  <div className="mt-2 pt-2 border-t border-gray-100 dark:border-navy-700 text-[11px] text-amber-600 dark:text-amber-400 space-y-0.5">
                    <div className="font-bold">
                      تم سحب فائض بمبلغ: {Number(selectedRecordForView.withdrawnAmount).toLocaleString()} {selectedRecordForView.currency}
                    </div>
                    <div>بواسطة: {selectedRecordForView.withdrawnByName || 'مالك المحل'}</div>
                    {selectedRecordForView.withdrawnNote && <div>ملاحظة السحب: {selectedRecordForView.withdrawnNote}</div>}
                  </div>
                )}
              </div>

              <div className="p-3 rounded-xl bg-gray-50 dark:bg-navy-800">
                <span className="text-gray-400 block mb-1">توثيق الكاميرات:</span>
                <p className="font-medium text-navy-900 dark:text-white">
                  {selectedRecordForView.cameraNotes || 'لا توجد ملاحظات كاميرات'}
                </p>
              </div>

              {selectedRecordForView.adjustmentHistory && selectedRecordForView.adjustmentHistory.length > 0 && (
                <div className="p-3 rounded-xl bg-indigo-500/5 border border-indigo-500/20 space-y-2">
                  <div className="font-black text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                    <History size={14} /> سجل تعديلات المالك (التدقيق الرقابي)
                  </div>
                  {selectedRecordForView.adjustmentHistory.map((h, idx) => (
                    <div key={idx} className="p-2 rounded-lg bg-white/70 dark:bg-navy-900/70 text-[11px] space-y-0.5">
                      <div className="flex justify-between font-bold text-navy-900 dark:text-white">
                        <span>{h.editedByName}</span>
                        <span className="text-gray-400">{new Date(h.editedAt).toLocaleString('ar-YE')}</span>
                      </div>
                      <div className="text-gray-600 dark:text-gray-300 tabular-nums">
                        الفعلي: {h.previousActual.toLocaleString()} ← {h.newActual.toLocaleString()} | الدفتري: {h.previousBookBalance.toLocaleString()} ← {h.newBookBalance.toLocaleString()}
                      </div>
                      <div className="text-amber-600 dark:text-amber-400 font-bold">السبب: {h.reason}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-gray-100 dark:border-navy-700 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  if (!selectedRecordForView) return;
                  printVoucherReceipt({
                    voucherNo: `CDR-${String(selectedRecordForView.id || '').slice(-6)}`,
                    voucherType: 'report',
                    title: 'سند تسوية ومطابقة درج النقدية (الفائض والعجز)',
                    partyLabel: 'الموظف / أمين الدرج',
                    partyName: selectedRecordForView.cashierName || profile?.name || 'المسؤول',
                    statusBadge:
                      selectedRecordForView.status === 'surplus'
                        ? 'فائض'
                        : selectedRecordForView.status === 'deficit'
                          ? 'عجز'
                          : 'مطابق 100%',
                    fields: [
                      { label: 'الرصيد الدفتري', value: `${Number(selectedRecordForView.expectedBookBalance || 0).toLocaleString('en-US')} ${selectedRecordForView.currency || 'ر.ي'}` },
                      { label: 'النقد المعدود فعلياً', value: `${Number(selectedRecordForView.actualCountedBalance || 0).toLocaleString('en-US')} ${selectedRecordForView.currency || 'ر.ي'}` },
                      ...(Number(selectedRecordForView.surplusAmount || 0) > 0
                        ? [{ label: 'قيمة الفائض', value: `+${Number(selectedRecordForView.surplusAmount).toLocaleString('en-US')} ${selectedRecordForView.currency || 'ر.ي'}` }]
                        : []),
                      ...(Number(selectedRecordForView.deficitAmount || 0) > 0
                        ? [{ label: 'قيمة العجز', value: `-${Number(selectedRecordForView.deficitAmount).toLocaleString('en-US')} ${selectedRecordForView.currency || 'ر.ي'}` }]
                        : []),
                      ...(selectedRecordForView.cameraNotes
                        ? [{ label: 'توثيق الكاميرات', value: selectedRecordForView.cameraNotes }]
                        : [])
                    ],
                    totalAmount: Number(selectedRecordForView.actualCountedBalance || 0),
                    currency: selectedRecordForView.currency || 'ر.ي',
                    notes: selectedRecordForView.notes || selectedRecordForView.cameraNotes
                  });
                }}
                className="px-4 py-2 rounded-xl bg-navy-900 text-white dark:bg-white dark:text-navy-900 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Printer size={15} />
                <span>طباعة السند</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedRecordForView(null)}
                className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-navy-800 text-xs font-bold text-gray-500 cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

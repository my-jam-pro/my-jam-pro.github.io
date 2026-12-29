import React, { useState, useEffect, useMemo } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Wrench,
  FileSpreadsheet,
  X,
  CheckCircle2,
  Package,
  Calculator,
  FileWarning,
  Search,
  Clock,
  ArrowUpDown,
  Sparkles,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {
  dailyFinancialIntegrityService,
  DailyFinancialIntegrityReport,
  IntegrityDiscrepancyItem,
  DiscrepancyCategory,
} from '../services/dailyFinancialIntegrityService';

interface DailyFinancialIntegrityReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownerId: string;
  operatorName?: string;
}

const CATEGORY_LABELS: Record<DiscrepancyCategory | 'ALL', string> = {
  ALL: 'جميع الفروقات',
  ROUNDING_ERROR: 'فروقات تقريب العملات',
  INVOICE_TOTAL_MISMATCH: 'عدم تطابق إجمالي الفاتورة',
  PROFIT_CALC_MISMATCH: 'انحراف حساب الربح والتكلفة',
  DATA_ENTRY_ANOMALY: 'أخطاء إدخال البيانات',
  INVENTORY_QTY_SHORTAGE: 'عجز كميات المخزون (سالب)',
  UNLINKED_INVENTORY_ITEM: 'أصناف غير مرتبطة بالمخزون',
  MISSING_GL_JOURNAL: 'قيود محاسبية مفقودة أو غير متوازنة',
};

export const DailyFinancialIntegrityReportModal: React.FC<DailyFinancialIntegrityReportModalProps> = ({
  isOpen,
  onClose,
  ownerId,
  operatorName = 'المحاسب الذكي',
}) => {
  const [periodMode, setPeriodMode] = useState<'today' | 'last_7_days' | 'last_30_days' | 'all_time'>('last_30_days');
  const [report, setReport] = useState<DailyFinancialIntegrityReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [repairing, setRepairing] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'discrepancies' | 'inventory_matching'>('discrepancies');
  const [selectedCategory, setSelectedCategory] = useState<DiscrepancyCategory | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const loadReport = async (mode: 'today' | 'last_7_days' | 'last_30_days' | 'all_time' = periodMode) => {
    if (!ownerId) return;
    setLoading(true);
    setStatusMessage(null);
    try {
      const result = await dailyFinancialIntegrityService.generateIntegrityReport(ownerId, mode, true);
      setReport(result);
    } catch (error: any) {
      setStatusMessage({
        type: 'error',
        text: error?.message || 'حدث خطأ أثناء فحص ومطابقة الفواتير مع سجلات المخزون.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && ownerId) {
      const cached = dailyFinancialIntegrityService.getLatestCachedReport(ownerId);
      if (cached && cached.periodMode === periodMode) {
        setReport(cached);
      }
      loadReport(periodMode);
    }
  }, [isOpen, ownerId, periodMode]);

  const filteredDiscrepancies = useMemo(() => {
    if (!report) return [];
    return report.discrepancies.filter((item) => {
      const matchesCat = selectedCategory === 'ALL' || item.category === selectedCategory;
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.invoiceNumber && item.invoiceNumber.toLowerCase().includes(q)) ||
        (item.productName && item.productName.toLowerCase().includes(q));
      return matchesCat && matchesSearch;
    });
  }, [report, selectedCategory, searchQuery]);

  const filteredInventoryMatches = useMemo(() => {
    if (!report) return [];
    const q = searchQuery.trim().toLowerCase();
    return report.inventoryMatching.filter(
      (item) => !q || item.productName.toLowerCase().includes(q) || item.productId.toLowerCase().includes(q)
    );
  }, [report, searchQuery]);

  const fixableDiscrepancies = useMemo(() => {
    return filteredDiscrepancies.filter((d) => d.autoFixable);
  }, [filteredDiscrepancies]);

  const handleAutoRepair = async (itemsToFix: IntegrityDiscrepancyItem[]) => {
    if (!ownerId || itemsToFix.length === 0) return;
    setRepairing(true);
    setStatusMessage({ type: 'info', text: `جاري معالجة وتصحيح ${itemsToFix.length} من الفروقات الحسابية والمخزنية...` });
    try {
      const res = await dailyFinancialIntegrityService.autoRepairDiscrepancies(ownerId, itemsToFix, operatorName);
      setStatusMessage({
        type: res.failedCount === 0 ? 'success' : 'info',
        text: `تم إصلاح ${res.repairedCount} حالة بنجاح${res.failedCount > 0 ? ` (تعذر إصلاح ${res.failedCount} حالة)` : ''}. تم تحديث السجلات وإعادة الفحص.`,
      });
      await loadReport(periodMode);
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'فشل الإصلاح الآلي للفروقات.',
      });
    } finally {
      setRepairing(false);
    }
  };

  const handleExportExcel = () => {
    if (!report) return;
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      { البند: 'معرف التقرير', القيمة: report.id },
      { البند: 'تاريخ الفحص', القيمة: new Date(report.generatedAt).toLocaleString('ar-YE') },
      { البند: 'مؤشر سلامة المطابقة المالية (%)', القيمة: `${report.healthScore}%` },
      { البند: 'إجمالي الفواتير المدققة', القيمة: report.totalInvoicesAudited },
      { البند: 'إجمالي المرتجعات المدققة', القيمة: report.totalReturnsAudited },
      { البند: 'إجمالي المشتريات المدققة', القيمة: report.totalPurchasesAudited },
      { البند: 'إجمالي أصناف المخزون المدققة', القيمة: report.totalInventoryItemsAudited },
      { البند: 'المبيعات المسجلة', القيمة: report.recordedSalesTotal },
      { البند: 'المبيعات المحسوبة بدقة', القيمة: report.calculatedSalesTotal },
      { البند: 'صافي انحراف المبيعات', القيمة: report.netSalesVariance },
      { البند: 'إجمالي فروقات التقريب', القيمة: report.totalRoundingDrift },
      { البند: 'عدد حالات عجز المخزون', القيمة: report.inventoryShortageCount },
      { البند: 'عدد أخطاء إدخال البيانات', القيمة: report.dataEntryAnomalyCount },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'ملخص التقرير');

    const discrepancyRows = report.discrepancies.map((d) => ({
      التصنيف: CATEGORY_LABELS[d.category] || d.category,
      الخطورة: d.severity === 'critical' ? 'حرج' : d.severity === 'warning' ? 'متوسط' : 'ملاحظة',
      العنوان: d.title,
      التفاصيل: d.description,
      'رقم الفاتورة': d.invoiceNumber || '-',
      الصنف: d.productName || '-',
      'القيمة المتوقعة': d.expectedValue,
      'القيمة المسجلة': d.actualValue,
      الفرق: d.variance,
      العملة: d.currency,
      'الإجراء المقترح': d.suggestedFix,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(discrepancyRows), 'الفروقات المكتشفة');

    const matchingRows = report.inventoryMatching.map((m) => ({
      'معرف الصنف': m.productId,
      'اسم الصنف': m.productName,
      'المخزون الحالي': m.currentStockInDb,
      'الكمية المباعة': m.totalSoldQtyInInvoices,
      'الكمية المرتجعة': m.totalReturnedQty,
      'الكمية المشتراة': m.totalPurchasedQty,
      'تكلفة الوحدة بالمخزون': m.unitCostInInventory,
      'متوسط التكلفة بالفواتير': m.avgCostInInvoices,
      'انحراف التكلفة الإجمالي': m.costVarianceTotal,
      الحالة:
        m.status === 'matched'
          ? 'متطابق'
          : m.status === 'shortage'
          ? 'عجز مخزني'
          : m.status === 'cost_drift'
          ? 'انحراف تكلفة'
          : 'غير مرتبط',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(matchingRows), 'مطابقة الفواتير والمخزون');

    XLSX.writeFile(wb, `Daily_Financial_Integrity_Report_${report.reportDate}.xlsx`);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 md:p-6 overflow-y-auto" dir="rtl">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-6xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-slate-800/90 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg md:text-xl font-bold text-white flex items-center gap-2">
                تقرير النزاهة والمطابقة المالية الدوري (Daily Financial Integrity Report)
              </h2>
              <p className="text-xs text-slate-400">
                مطابقة فواتير Firestore مع سجلات المخزون والقيود المحاسبية واكتشاف فروقات التقريب وأخطاء الإدخال
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value as any)}
              disabled={loading || repairing}
              className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2 focus:outline-none focus:border-emerald-500"
            >
              <option value="today">فواتير اليوم فقط</option>
              <option value="last_7_days">آخر 7 أيام</option>
              <option value="last_30_days">آخر 30 يوماً</option>
              <option value="all_time">كل الفترات (شامل)</option>
            </select>

            <button
              onClick={() => loadReport(periodMode)}
              disabled={loading || repairing}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-medium transition disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>إعادة الفحص</span>
            </button>

            <button
              onClick={handleExportExcel}
              disabled={!report || loading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600/20 border border-emerald-500/40 hover:bg-emerald-600/30 text-emerald-300 text-xs font-medium transition disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>تصدير Excel</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition"
              title="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status Banner */}
        {statusMessage && (
          <div
            className={`px-6 py-2.5 text-xs font-medium flex items-center justify-between border-b ${
              statusMessage.type === 'success'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : statusMessage.type === 'error'
                ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
            }`}
          >
            <span>{statusMessage.text}</span>
            <button onClick={() => setStatusMessage(null)} className="text-slate-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading && !report ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-400 space-y-3">
              <RefreshCw className="w-10 h-10 animate-spin text-emerald-400" />
              <p className="text-sm font-medium">جاري مطابقة الفواتير مع سجلات المخزون والقيود اليومية بدقة Big.js...</p>
            </div>
          ) : report ? (
            <>
              {/* Top KPI Cards */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3.5">
                  <div className="text-xs text-slate-400 mb-1 flex items-center justify-between">
                    <span>مؤشر سلامة المطابقة</span>
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div
                    className={`text-2xl font-extrabold ${
                      report.healthScore >= 95
                        ? 'text-emerald-400'
                        : report.healthScore >= 80
                        ? 'text-amber-400'
                        : 'text-rose-400'
                    }`}
                  >
                    {report.healthScore}%
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {report.discrepancies.length === 0 ? 'مطابقة تامة 100%' : `${report.discrepancies.length} ملاحظة مكتشفة`}
                  </div>
                </div>

                <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3.5">
                  <div className="text-xs text-slate-400 mb-1 flex items-center justify-between">
                    <span>الفواتير والمخزون</span>
                    <Package className="w-4 h-4 text-sky-400" />
                  </div>
                  <div className="text-xl font-bold text-white">{report.totalInvoicesAudited} فاتورة</div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {report.totalInventoryItemsAudited} صنف مخزني | {report.totalReturnsAudited} مرتجع
                  </div>
                </div>

                <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3.5">
                  <div className="text-xs text-slate-400 mb-1 flex items-center justify-between">
                    <span>صافي فرق المبيعات</span>
                    <Calculator className="w-4 h-4 text-indigo-400" />
                  </div>
                  <div
                    className={`text-xl font-bold ${
                      Math.abs(report.netSalesVariance) < 0.01 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {report.netSalesVariance.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    مسجل: {report.recordedSalesTotal.toLocaleString()}
                  </div>
                </div>

                <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3.5">
                  <div className="text-xs text-slate-400 mb-1 flex items-center justify-between">
                    <span>تراكم فروقات التقريب</span>
                    <ArrowUpDown className="w-4 h-4 text-amber-400" />
                  </div>
                  <div
                    className={`text-xl font-bold ${
                      report.totalRoundingDrift === 0 ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {report.totalRoundingDrift.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">انحراف التقريب العشري</div>
                </div>

                <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3.5">
                  <div className="text-xs text-slate-400 mb-1 flex items-center justify-between">
                    <span>عجز كميات المخزون</span>
                    <AlertTriangle className="w-4 h-4 text-rose-400" />
                  </div>
                  <div
                    className={`text-xl font-bold ${
                      report.inventoryShortageCount === 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {report.inventoryShortageCount} صنف
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">أصناف برصيد سالب أو ناقص</div>
                </div>

                <div className="bg-slate-800/70 border border-slate-700/80 rounded-xl p-3.5">
                  <div className="text-xs text-slate-400 mb-1 flex items-center justify-between">
                    <span>أخطاء الإدخال والقيود</span>
                    <FileWarning className="w-4 h-4 text-orange-400" />
                  </div>
                  <div
                    className={`text-xl font-bold ${
                      report.dataEntryAnomalyCount + report.unbalancedJournalCount === 0
                        ? 'text-emerald-400'
                        : 'text-orange-400'
                    }`}
                  >
                    {report.dataEntryAnomalyCount + report.unbalancedJournalCount}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    {report.dataEntryAnomalyCount} إدخال | {report.unbalancedJournalCount} قيد مفقود
                  </div>
                </div>
              </div>

              {/* Controls & Tabs Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-800/50 p-3 rounded-xl border border-slate-700/70">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setActiveTab('discrepancies')}
                    className={`px-4 py-2 rounded-lg text-xs font-bold transition ${
                      activeTab === 'discrepancies'
                        ? 'bg-emerald-600 text-white shadow'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    الفروقات والأخطاء المكتشفة ({report.discrepancies.length})
                  </button>
                  <button
                    onClick={() => setActiveTab('inventory_matching')}
                    className={`px-4 py-2 rounded-lg text-xs font-bold transition ${
                      activeTab === 'inventory_matching'
                        ? 'bg-emerald-600 text-white shadow'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    جدول مطابقة الفواتير والمخزون ({report.inventoryMatching.length})
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeTab === 'discrepancies' && (
                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value as any)}
                      className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-3 py-2"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
                        <option key={key} value={key}>
                          {label}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="بحث برقم الفاتورة أو الصنف..."
                      className="bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg pr-8 pl-3 py-2 w-52 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  {fixableDiscrepancies.length > 0 && (
                    <button
                      onClick={() => handleAutoRepair(fixableDiscrepancies)}
                      disabled={repairing}
                      className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs transition shadow disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>إصلاح آلي للفروقات ({fixableDiscrepancies.length})</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Tab 1: Discrepancies List */}
              {activeTab === 'discrepancies' && (
                <div className="space-y-3">
                  {filteredDiscrepancies.length === 0 ? (
                    <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-8 text-center space-y-2">
                      <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
                      <div className="text-base font-bold text-emerald-300">
                        سجلات الفواتير والمخزون والقيود المحاسبية متطابقة بالكامل
                      </div>
                      <p className="text-xs text-slate-400">
                        لم يتم رصد أي نقص أو زيادة في الكميات المالية أو أخطاء تقريب في هذا النطاق.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-700/80 rounded-xl">
                      <table className="w-full text-right text-xs">
                        <thead className="bg-slate-800/90 text-slate-300 border-b border-slate-700">
                          <tr>
                            <th className="py-3 px-3">الخطورة</th>
                            <th className="py-3 px-3">التصنيف</th>
                            <th className="py-3 px-3">البيان والتفاصيل</th>
                            <th className="py-3 px-3">القيمة المتوقعة</th>
                            <th className="py-3 px-3">القيمة المسجلة</th>
                            <th className="py-3 px-3">مقدار الفرق</th>
                            <th className="py-3 px-3">الإجراء</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800 bg-slate-900/60">
                          {filteredDiscrepancies.map((item) => (
                            <tr key={item.id} className="hover:bg-slate-800/40 transition">
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                    item.severity === 'critical'
                                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                                      : item.severity === 'warning'
                                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                      : 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                                  }`}
                                >
                                  {item.severity === 'critical'
                                    ? 'حرج'
                                    : item.severity === 'warning'
                                    ? 'تحذير'
                                    : 'ملاحظة'}
                                </span>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap font-medium text-slate-300">
                                {CATEGORY_LABELS[item.category]}
                              </td>
                              <td className="py-3 px-3 max-w-md">
                                <div className="font-bold text-white">{item.title}</div>
                                <div className="text-slate-400 text-[11px] mt-0.5">{item.description}</div>
                                <div className="text-emerald-400/90 text-[11px] mt-1">
                                  الحل المقترح: {item.suggestedFix}
                                </div>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap font-mono text-emerald-300">
                                {item.expectedValue.toLocaleString()} {item.currency}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap font-mono text-slate-300">
                                {item.actualValue.toLocaleString()} {item.currency}
                              </td>
                              <td
                                className={`py-3 px-3 whitespace-nowrap font-mono font-bold ${
                                  item.variance < 0 ? 'text-rose-400' : 'text-amber-400'
                                }`}
                              >
                                {item.variance > 0 ? `+${item.variance.toLocaleString()}` : item.variance.toLocaleString()}{' '}
                                {item.currency}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                {item.autoFixable ? (
                                  <button
                                    onClick={() => handleAutoRepair([item])}
                                    disabled={repairing}
                                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold transition disabled:opacity-50"
                                  >
                                    <Wrench className="w-3 h-3" />
                                    <span>تصحيح فوري</span>
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-slate-500">مراجعة يدوية</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Inventory Matching Table */}
              {activeTab === 'inventory_matching' && (
                <div className="overflow-x-auto border border-slate-700/80 rounded-xl">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-800/90 text-slate-300 border-b border-slate-700">
                      <tr>
                        <th className="py-3 px-3">اسم الصنف</th>
                        <th className="py-3 px-3">الرصيد الحالي بالمخزن</th>
                        <th className="py-3 px-3">إجمالي المباع بالفواتير</th>
                        <th className="py-3 px-3">إجمالي المرتجع</th>
                        <th className="py-3 px-3">إجمالي المشترى</th>
                        <th className="py-3 px-3">تكلفة الوحدة بالمخزن</th>
                        <th className="py-3 px-3">متوسط التكلفة بالفواتير</th>
                        <th className="py-3 px-3">انحراف التكلفة الإجمالي</th>
                        <th className="py-3 px-3">حالة المطابقة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800 bg-slate-900/60">
                      {filteredInventoryMatches.map((row) => (
                        <tr key={row.productId} className="hover:bg-slate-800/40 transition">
                          <td className="py-2.5 px-3 font-bold text-white">{row.productName}</td>
                          <td
                            className={`py-2.5 px-3 font-mono font-bold ${
                              row.currentStockInDb < 0 ? 'text-rose-400' : 'text-slate-200'
                            }`}
                          >
                            {row.currentStockInDb}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-sky-300">{row.totalSoldQtyInInvoices}</td>
                          <td className="py-2.5 px-3 font-mono text-amber-300">{row.totalReturnedQty}</td>
                          <td className="py-2.5 px-3 font-mono text-emerald-300">{row.totalPurchasedQty}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">
                            {row.unitCostInInventory.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">
                            {row.avgCostInInvoices.toLocaleString()}
                          </td>
                          <td
                            className={`py-2.5 px-3 font-mono font-bold ${
                              Math.abs(row.costVarianceTotal) > 0.05 ? 'text-amber-400' : 'text-slate-400'
                            }`}
                          >
                            {row.costVarianceTotal.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                                row.status === 'matched'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : row.status === 'shortage'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : row.status === 'cost_drift'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : 'bg-purple-500/20 text-purple-300'
                              }`}
                            >
                              {row.status === 'matched'
                                ? 'متطابق'
                                : row.status === 'shortage'
                                ? 'عجز مخزني'
                                : row.status === 'cost_drift'
                                ? 'تفاوت تكلفة'
                                : 'غير مرتبط'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-800/90 border-t border-slate-700 flex flex-wrap items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              آخر فحص دوري:{' '}
              {report ? new Date(report.generatedAt).toLocaleString('ar-YE') : 'لم يتم الفحص بعد'}
            </span>
          </div>
          <div>يتم تشغيل الفحص الدوري تلقائياً مرة كل 24 ساعة وحفظ نسخة في السحابة (financialIntegrityReports)</div>
        </div>
      </div>
    </div>
  );
};

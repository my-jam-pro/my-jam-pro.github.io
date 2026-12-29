import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Search,
  Printer,
  Eye,
  ShieldCheck,
  Lock,
  CheckSquare,
  Square,
  RefreshCw,
  Calendar,
  FileText,
  Loader2,
  FolderArchive,
  X
} from 'lucide-react';
import {
  ElectronicVoucherRecord,
  ElectronicVoucherKind,
  fetchArchivedElectronicVouchers,
  getVoucherKindLabelAr,
  triggerOpenElectronicVoucher,
  printBatchElectronicVouchers
} from '../services/electronicVoucherService';
import { normalizePhoneNumber } from '../utils/phoneNormalizer';

interface ElectronicVoucherArchiveVaultProps {
  appId: 'jam_store' | 'store_pro';
  storeId?: string;
  uid?: string;
  phone?: string;
  ownerDisplayName?: string;
  embedded?: boolean;
  onClose?: () => void;
}

type DocTypeFilter =
  | 'all'
  | 'sale'
  | 'purchase'
  | 'maintenance'
  | 'debt_payment'
  | 'return'
  | 'offer'
  | 'linkage';

type DateFilterMode = 'all' | 'single' | 'range';
type DirectionFilter = 'all' | 'outgoing' | 'incoming';

const DOC_TYPE_OPTIONS: Array<{ id: DocTypeFilter; label: string }> = [
  { id: 'all', label: 'كل الوثائق' },
  { id: 'sale', label: 'بيع' },
  { id: 'purchase', label: 'شراء / توريد B2B' },
  { id: 'maintenance', label: 'صيانة' },
  { id: 'debt_payment', label: 'سداد / دين' },
  { id: 'return', label: 'مرتجع' },
  { id: 'offer', label: 'عروض' },
  { id: 'linkage', label: 'ارتباطات' },
];

function matchesDocTypeFilter(kind: ElectronicVoucherKind, filter: DocTypeFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'sale') return kind === 'sale';
  if (filter === 'purchase') return kind === 'purchase' || kind === 'b2b_invoice';
  if (filter === 'maintenance') return kind === 'maintenance';
  if (filter === 'debt_payment') return kind === 'debt_payment' || kind === 'b2b_payment';
  if (filter === 'return') return kind === 'return' || kind === 'b2b_return';
  if (filter === 'offer') return kind === 'offer';
  if (filter === 'linkage') return kind === 'linkage';
  return true;
}

function getLocalIsoDate(ms: number): string {
  const d = new Date(ms || Date.now());
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const ElectronicVoucherArchiveVault: React.FC<ElectronicVoucherArchiveVaultProps> = ({
  appId,
  storeId,
  uid,
  phone,
  ownerDisplayName,
  embedded = true,
  onClose,
}) => {
  const [vouchers, setVouchers] = useState<ElectronicVoucherRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [docType, setDocType] = useState<DocTypeFilter>('all');
  const [directionFilter, setDirectionFilter] = useState<DirectionFilter>('all');
  const [dateMode, setDateMode] = useState<DateFilterMode>('all');
  const [singleDate, setSingleDate] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const resolvedStoreId = storeId || uid || '';

  const loadArchive = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchArchivedElectronicVouchers({
        appId,
        storeId: resolvedStoreId,
        uid,
        phone,
        maxResults: 200,
      });
      setVouchers(list);
    } catch (err) {
      console.warn('[ElectronicVoucherArchiveVault] loadArchive error:', err);
    } finally {
      setLoading(false);
    }
  }, [appId, resolvedStoreId, uid, phone]);

  useEffect(() => {
    loadArchive();
  }, [loadArchive]);

  const filteredVouchers = useMemo(() => {
    const rawQ = searchQuery.trim().toLowerCase();
    const normPhoneQ = normalizePhoneNumber(searchQuery);

    return vouchers.filter((v) => {
      if (!matchesDocTypeFilter(v.kind, docType)) return false;

      if (appId === 'jam_store' && directionFilter !== 'all') {
        const isOutgoing = v.senderStoreId === resolvedStoreId;
        if (directionFilter === 'outgoing' && !isOutgoing) return false;
        if (directionFilter === 'incoming' && isOutgoing) return false;
      }

      if (dateMode === 'single' && singleDate) {
        if (getLocalIsoDate(v.createdAtMs) !== singleDate) return false;
      } else if (dateMode === 'range') {
        const iso = getLocalIsoDate(v.createdAtMs);
        if (fromDate && iso < fromDate) return false;
        if (toDate && iso > toDate) return false;
      }

      if (rawQ) {
        const textHaystack = [
          v.voucherNo,
          v.title,
          v.summary,
          v.senderShopName,
          v.recipientName,
          v.recipientShopName,
          v.sourceBadge,
          v.syncKey,
          v.deviceInfo?.deviceName,
          v.deviceInfo?.imei,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        const phoneHit =
          normPhoneQ.length >= 4 &&
          (normalizePhoneNumber(v.recipientPhone).includes(normPhoneQ) ||
            normalizePhoneNumber(v.senderPhone).includes(normPhoneQ));

        if (!textHaystack.includes(rawQ) && !phoneHit) return false;
      }

      return true;
    });
  }, [
    vouchers,
    docType,
    appId,
    directionFilter,
    resolvedStoreId,
    dateMode,
    singleDate,
    fromDate,
    toDate,
    searchQuery,
  ]);

  const selectedVouchers = useMemo(
    () => filteredVouchers.filter((v) => selectedIds.has(v.id)),
    [filteredVouchers, selectedIds]
  );

  const allFilteredSelected =
    filteredVouchers.length > 0 && filteredVouchers.every((v) => selectedIds.has(v.id));

  const totalsSummary = useMemo(() => {
    const total = filteredVouchers.reduce((sum, v) => sum + Number(v.totalAmount || 0), 0);
    const paid = filteredVouchers.reduce((sum, v) => sum + Number(v.paidAmount || 0), 0);
    const remaining = filteredVouchers.reduce((sum, v) => sum + Number(v.remainingAmount || 0), 0);
    const currency = filteredVouchers[0]?.currency || 'ر.ي';
    return { total, paid, remaining, currency };
  }, [filteredVouchers]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredVouchers.map((v) => v.id)));
    }
  };

  const buildFilterSummaryText = () => {
    const parts: string[] = [];
    const docLabel = DOC_TYPE_OPTIONS.find((d) => d.id === docType)?.label;
    if (docType !== 'all' && docLabel) parts.push(`النوع: ${docLabel}`);
    if (dateMode === 'single' && singleDate) parts.push(`تاريخ: ${singleDate}`);
    if (dateMode === 'range' && (fromDate || toDate)) {
      parts.push(`الفترة: ${fromDate || '...'} إلى ${toDate || '...'}`);
    }
    if (searchQuery.trim()) parts.push(`بحث: "${searchQuery.trim()}"`);
    return parts.join(' · ') || 'كافة الوثائق المؤرشفة';
  };

  const handlePrintSelected = () => {
    if (selectedVouchers.length === 0) return;
    printBatchElectronicVouchers(selectedVouchers, {
      reportTitle: `كشف الوثائق المحددة (${selectedVouchers.length} وثيقة)`,
      ownerName: ownerDisplayName,
      filterSummary: buildFilterSummaryText(),
    });
  };

  const handlePrintAllFiltered = () => {
    if (filteredVouchers.length === 0) return;
    printBatchElectronicVouchers(filteredVouchers, {
      reportTitle: `أرشيف الوثائق والسندات الموثّقة (${filteredVouchers.length} وثيقة)`,
      ownerName: ownerDisplayName,
      filterSummary: buildFilterSummaryText(),
    });
  };

  const resetFilters = () => {
    setSearchQuery('');
    setDocType('all');
    setDirectionFilter('all');
    setDateMode('all');
    setSingleDate('');
    setFromDate('');
    setToDate('');
    setSelectedIds(new Set());
  };

  return (
    <div
      className={`w-full text-right ${
        embedded
          ? 'bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800'
          : 'min-h-screen bg-slate-50 dark:bg-slate-950'
      }`}
      dir="rtl"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FolderArchive size={18} className="text-amber-500 shrink-0" />
            <span className="truncate">مركز حفظ الفواتير والسندات والوثائق</span>
          </h2>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
              <Lock size={12} />
              <span>للقراءة فقط · محمي ضد التعديل والتزوير</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">إجمالي المؤرشف: {vouchers.length}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">نتائج التصفية: {filteredVouchers.length}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadArchive}
            className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            <span>تحديث الأرشيف</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق مركز الوثائق"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X size={20} />
            </button>
          )}
        </div>
      </div>

      <div className="p-4 sm:p-6 space-y-4">
        {/* Search & Advanced Filters */}
        <div className="space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Search by party name, merchant, normalized phone, or voucherNo */}
            <div className="lg:col-span-5 relative">
              <Search
                size={16}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث باسم العميل أو التاجر أو رقم الهاتف أو رقم الوثيقة..."
                className="w-full h-11 pr-10 pl-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-amber-500 transition-colors"
              />
            </div>

            {/* Date Filter Mode */}
            <div className="lg:col-span-4 flex items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
              {(
                [
                  { id: 'all', label: 'كل التواريخ' },
                  { id: 'single', label: 'تاريخ محدد' },
                  { id: 'range', label: 'فترة من / إلى' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setDateMode(m.id)}
                  className={`flex-1 min-h-[36px] px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    dateMode === m.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Direction Filter (Jam store merchants see sent vs incoming B2B synced) */}
            {appId === 'jam_store' ? (
              <div className="lg:col-span-3 flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                {(
                  [
                    { id: 'all', label: 'الكل' },
                    { id: 'outgoing', label: 'صادرة' },
                    { id: 'incoming', label: 'واردة B2B' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDirectionFilter(d.id)}
                    className={`flex-1 min-h-[36px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      directionFilter === d.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="lg:col-span-3 flex items-center justify-end">
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-[44px] w-full lg:w-auto px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  إعادة ضبط الفلاتر
                </button>
              </div>
            )}
          </div>

          {/* Date Pickers Row when active */}
          {dateMode === 'single' && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Calendar size={14} className="text-amber-500" />
                <span>اختر التاريخ:</span>
              </label>
              <input
                type="date"
                value={singleDate}
                onChange={(e) => setSingleDate(e.target.value)}
                className="h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums text-slate-900 dark:text-white outline-none focus:border-amber-500"
              />
            </div>
          )}

          {dateMode === 'range' && (
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">من:</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">إلى:</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="h-11 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-mono tabular-nums text-slate-900 dark:text-white outline-none focus:border-amber-500"
                />
              </div>
            </div>
          )}

          {/* Document Type Filter Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {DOC_TYPE_OPTIONS.map((opt) => {
              const active = docType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDocType(opt.id)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Summary Strip + Batch Print Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <button
              type="button"
              onClick={toggleSelectAllFiltered}
              disabled={filteredVouchers.length === 0}
              className="min-h-[40px] px-2.5 -mr-1 rounded-xl hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold flex items-center gap-2 whitespace-nowrap disabled:opacity-40 cursor-pointer"
            >
              {allFilteredSelected ? (
                <CheckSquare size={17} className="text-amber-500" />
              ) : (
                <Square size={17} className="text-slate-400" />
              )}
              <span>{allFilteredSelected ? 'إلغاء تحديد الكل' : `تحديد الكل (${filteredVouchers.length})`}</span>
            </button>

            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              الإجمالي:{' '}
              <strong className="font-mono text-slate-900 dark:text-white">
                {totalsSummary.total.toLocaleString()} {totalsSummary.currency}
              </strong>
            </span>
            {totalsSummary.remaining > 0 && (
              <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                المتبقي:{' '}
                <strong className="font-mono text-rose-600 dark:text-rose-400">
                  {totalsSummary.remaining.toLocaleString()} {totalsSummary.currency}
                </strong>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrintSelected}
              disabled={selectedVouchers.length === 0}
              className="min-h-[44px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-950 disabled:opacity-40 text-xs font-bold flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
            >
              <Printer size={15} />
              <span className="tabular-nums">طباعة المحدد ({selectedVouchers.length})</span>
            </button>

            <button
              type="button"
              onClick={handlePrintAllFiltered}
              disabled={filteredVouchers.length === 0}
              className="min-h-[44px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 disabled:opacity-40 text-xs font-bold flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
            >
              <Printer size={15} />
              <span className="tabular-nums">طباعة كل النتائج ({filteredVouchers.length})</span>
            </button>
          </div>
        </div>

        {/* Documents List */}
        {loading ? (
          <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-slate-400">
            <Loader2 size={24} className="animate-spin text-amber-500" />
            <span className="text-xs font-medium">جارٍ تحميل الوثائق والسندات الموثّقة...</span>
          </div>
        ) : filteredVouchers.length === 0 ? (
          <div className="py-12 text-center space-y-2 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
            <FileText size={28} className="mx-auto text-slate-400" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              لا توجد وثائق أو سندات مطابقة للبحث الحالي
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              تُحفظ هنا تلقائياً جميع الفواتير وسندات الصيانة والدين والوثائق المتبادلة بنسخة موثّقة غير قابلة للتعديل.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            {filteredVouchers.map((v) => {
              const isSelected = selectedIds.has(v.id);
              const isIncomingB2B =
                v.direction === 'merchant_to_merchant' &&
                appId === 'jam_store' &&
                v.recipientStoreId === resolvedStoreId;

              return (
                <div
                  key={v.id}
                  className={`p-4 transition-colors ${
                    isSelected
                      ? 'bg-amber-50/60 dark:bg-amber-500/[0.08]'
                      : 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => toggleSelect(v.id)}
                        aria-label={isSelected ? 'إلغاء تحديد الوثيقة' : 'تحديد الوثيقة للطباعة'}
                        className="min-h-[44px] min-w-[44px] -mt-1 -mr-1.5 flex items-center justify-center rounded-xl text-slate-500 hover:text-amber-500 transition-colors shrink-0 cursor-pointer"
                      >
                        {isSelected ? (
                          <CheckSquare size={20} className="text-amber-500" />
                        ) : (
                          <Square size={20} />
                        )}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <h3 className="text-sm font-bold text-slate-950 dark:text-white truncate">
                            {v.title || getVoucherKindLabelAr(v.kind)}
                          </h3>
                          <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            #{v.voucherNo}
                          </span>
                        </div>

                        {/* Unboxed Metadata Line */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <span>{getVoucherKindLabelAr(v.kind)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-700 dark:text-slate-300 font-medium">
                            {appId === 'store_pro'
                              ? `المتجر: ${v.senderShopName}`
                              : isIncomingB2B
                              ? `المرسل: ${v.senderShopName}`
                              : `المستلم: ${v.recipientName || v.recipientShopName || v.recipientPhone}`}
                          </span>
                          {v.recipientPhone && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums" dir="ltr">
                                {v.recipientPhone}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{v.dateStr}</span>
                        </div>

                        {/* B2B Sync Origin Clarity */}
                        {v.direction === 'merchant_to_merchant' && (
                          <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                            {v.sourceBadge || `وارد متزامن تلقائياً من متجر ${v.senderShopName}`}
                            {v.syncKey && (
                              <span className="mr-2 font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400" dir="ltr">
                                ({v.syncKey})
                              </span>
                            )}
                          </div>
                        )}

                        {/* Read-Only Integrity Seal Line */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                            <ShieldCheck size={12} />
                            <span>نسخة موثّقة للقراءة فقط</span>
                          </span>
                          {v.integrityHash && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums" dir="ltr">
                                {v.integrityAlgorithm || 'SHA-256'}: {v.integrityHash.slice(0, 12).toUpperCase()}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Amount + Read-Only Actions (View & Print Only — No Edit/Delete) */}
                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pr-10 sm:pr-0">
                      {typeof v.totalAmount === 'number' && (
                        <div className="text-left">
                          <div className="text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                            {v.totalAmount.toLocaleString()} {v.currency || 'ر.ي'}
                          </div>
                          {typeof v.remainingAmount === 'number' && v.remainingAmount > 0 && (
                            <div className="text-[11px] font-mono tabular-nums text-rose-600 dark:text-rose-400">
                              متبقي: {v.remainingAmount.toLocaleString()}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => triggerOpenElectronicVoucher(v.id, v.kind)}
                          className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Eye size={15} />
                          <span>عرض</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            printBatchElectronicVouchers([v], {
                              reportTitle: `${v.title || getVoucherKindLabelAr(v.kind)} #${v.voucherNo}`,
                              ownerName: ownerDisplayName || v.senderShopName,
                            })
                          }
                          aria-label="طباعة الوثيقة"
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 transition-colors cursor-pointer"
                        >
                          <Printer size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default ElectronicVoucherArchiveVault;

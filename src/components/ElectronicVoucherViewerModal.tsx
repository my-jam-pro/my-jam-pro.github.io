import React, { useEffect, useState, useCallback } from 'react';
import { X, Printer, Check, AlertCircle, Loader2, RefreshCw, ShieldCheck, ShieldAlert, Lock } from 'lucide-react';
import {
  ElectronicVoucherRecord,
  fetchElectronicVoucherById,
  markElectronicVoucherViewed,
  getVoucherKindLabelAr,
  capturePendingVoucherDeepLink,
  consumePendingVoucherDeepLinkWhenReady,
  verifyVoucherIntegrity,
  printBatchElectronicVouchers
} from '../services/electronicVoucherService';

interface ElectronicVoucherViewerModalProps {
  /**
   * When false (e.g., while auth/session is still initializing on cold start),
   * incoming voucherId & voucherType are safely queued instead of dropped,
   * and automatically open the moment isSessionReady becomes true.
   */
  isSessionReady?: boolean;
}

export const ElectronicVoucherViewerModal: React.FC<ElectronicVoucherViewerModalProps> = ({
  isSessionReady = true,
}) => {
  const [voucherId, setVoucherId] = useState<string | null>(null);
  const [voucher, setVoucher] = useState<ElectronicVoucherRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [integrityStatus, setIntegrityStatus] = useState<'verifying' | 'valid' | 'tampered' | 'legacy'>('verifying');

  const loadVoucher = useCallback(async (id: string) => {
    if (!id) return;
    setVoucherId(id);
    setLoading(true);
    setError(null);
    setVoucher(null);
    setIntegrityStatus('verifying');
    try {
      const data = await fetchElectronicVoucherById(id);
      if (!data) {
        setError('تعذر العثور على تفاصيل هذا السند أو لم تكتمل مزامنته بعد.');
      } else {
        setVoucher(data);
        const check = await verifyVoucherIntegrity(data);
        if (check.legacy) setIntegrityStatus('legacy');
        else setIntegrityStatus(check.valid ? 'valid' : 'tampered');
        markElectronicVoucherViewed(id).catch(() => {});
      }
    } catch {
      setError('حدث خطأ أثناء تحميل السند الإلكتروني — تأكد من اتصالك بالإنترنت.');
    } finally {
      setLoading(false);
    }
  }, []);

  // Capture events at all times; open immediately if session is ready, otherwise keep queued safely
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOpenEvent = (ev: Event) => {
      const detail = (ev as CustomEvent)?.detail;
      const incomingId = detail?.voucherId ? String(detail.voucherId).trim() : '';
      const incomingType = detail?.voucherType || detail?.voucherKind || '';
      if (!incomingId) return;

      if (!isSessionReady) {
        capturePendingVoucherDeepLink({
          voucherId: incomingId,
          voucherType: incomingType,
          channelId: detail?.channelId || '',
        });
        return;
      }

      // Consume pending queue cleanly and open right away
      consumePendingVoucherDeepLinkWhenReady();
      loadVoucher(incomingId);
    };

    window.addEventListener('jam-open-electronic-voucher', handleOpenEvent);
    return () => {
      window.removeEventListener('jam-open-electronic-voucher', handleOpenEvent);
    };
  }, [isSessionReady, loadVoucher]);

  // Flush any cold-start pending PendingIntent voucher ONLY once session/login initialization completes
  useEffect(() => {
    if (!isSessionReady || typeof window === 'undefined') return;
    const pending = consumePendingVoucherDeepLinkWhenReady();
    if (pending?.voucherId) {
      loadVoucher(pending.voucherId);
    }
  }, [isSessionReady, loadVoucher]);

  const handleClose = () => {
    setVoucherId(null);
    setVoucher(null);
    setError(null);
  };

  const handlePrint = () => {
    if (!voucher) return;
    printBatchElectronicVouchers([voucher], {
      reportTitle: `${voucher.title || getVoucherKindLabelAr(voucher.kind)} #${voucher.voucherNo}`,
      ownerName: voucher.senderShopName,
    });
  };

  if (!voucherId) return null;

  return (
    <div
      className="fixed inset-0 z-[9998] bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="عارض السند الإلكتروني الموثّق"
    >
      <div className="w-full sm:max-w-lg max-h-[92vh] bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        {/* Mobile grab handle */}
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 mb-1 shrink-0" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
              {voucher ? voucher.title : 'السند الإلكتروني الموثّق'}
            </h3>
            {voucher && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">{voucher.senderShopName}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">#{voucher.voucherNo}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{voucher.dateStr}</span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="إغلاق السند"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {loading && (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
              <Loader2 size={28} className="animate-spin text-amber-500" />
              <p className="text-sm font-medium">جارٍ تحميل والتحقق من بصمة السند الإلكتروني...</p>
            </div>
          )}

          {!loading && error && (
            <div className="py-8 text-center space-y-3">
              <AlertCircle size={32} className="mx-auto text-rose-500" />
              <p className="text-sm font-medium text-rose-600 dark:text-rose-400">{error}</p>
              <button
                type="button"
                onClick={() => loadVoucher(voucherId)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw size={14} />
                <span>إعادة المحاولة</span>
              </button>
            </div>
          )}

          {!loading && voucher && (
            <>
              {/* Cryptographic Integrity & Read-Only Seal */}
              <div
                className={`flex items-start gap-2.5 py-2.5 px-3.5 rounded-xl border text-xs ${
                  integrityStatus === 'tampered'
                    ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-300'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {integrityStatus === 'tampered' ? (
                  <ShieldAlert size={16} className="shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                ) : (
                  <ShieldCheck size={16} className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                )}
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <Lock size={12} className="shrink-0" />
                    <span>
                      {integrityStatus === 'tampered'
                        ? 'تنبيه أمني: تعارض في بصمة التحقق لهذه الوثيقة'
                        : 'وثيقة موثّقة للقراءة فقط · محمية ضد التعديل والتزوير'}
                    </span>
                  </div>
                  {voucher.integrityHash && (
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate" dir="ltr">
                      {voucher.integrityAlgorithm || 'SHA-256'}: {voucher.integrityHash.slice(0, 20).toUpperCase()}...{voucher.integrityHash.slice(-8).toUpperCase()}
                    </div>
                  )}
                </div>
              </div>

              {/* B2B Sync Origin Clarity Banner */}
              {voucher.direction === 'merchant_to_merchant' && (
                <div className="flex items-start gap-2.5 py-2.5 px-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200 text-xs">
                  <Check size={16} className="shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-bold">
                      {voucher.sourceBadge || `وارد متزامن تلقائياً من متجر ${voucher.senderShopName}`}
                    </div>
                    {voucher.syncKey && (
                      <div className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400/90 truncate" dir="ltr">
                        syncKey: {voucher.syncKey}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Summary */}
              {voucher.summary && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {getVoucherKindLabelAr(voucher.kind)}
                  </p>
                  <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    {voucher.summary}
                  </p>
                </div>
              )}

              {/* Parties Metadata */}
              <div className="border-t border-b border-slate-200 dark:border-slate-800 py-3 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">المتجر / الجهة المرسلة</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{voucher.senderShopName}</span>
                </div>
                {voucher.senderPhone && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">هاتف المتجر</span>
                    <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200" dir="ltr">
                      {voucher.senderPhone}
                    </span>
                  </div>
                )}
                {(voucher.recipientName || voucher.recipientShopName) && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">
                      {voucher.direction === 'merchant_to_merchant' ? 'التاجر المستقبل' : 'الزبون'}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {voucher.recipientName || voucher.recipientShopName}
                    </span>
                  </div>
                )}
                {voucher.recipientPhone && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400">رقم الهاتف المسجّل</span>
                    <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200" dir="ltr">
                      {voucher.recipientPhone}
                    </span>
                  </div>
                )}
              </div>

              {/* Maintenance Device Section */}
              {voucher.deviceInfo && (
                <div className="space-y-2 text-xs border-b border-slate-200 dark:border-slate-800 pb-3">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">تفاصيل جهاز الصيانة</h4>
                  {voucher.deviceInfo.deviceName && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">الجهاز / الموديل</span>
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {voucher.deviceInfo.deviceName}
                        {voucher.deviceInfo.model ? ` ${voucher.deviceInfo.model}` : ''}
                      </span>
                    </div>
                  )}
                  {voucher.deviceInfo.imei && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">الرقم التسلسلي / IMEI</span>
                      <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200" dir="ltr">
                        {voucher.deviceInfo.imei}
                      </span>
                    </div>
                  )}
                  {voucher.deviceInfo.issue && (
                    <div className="flex items-start justify-between gap-3">
                      <span className="text-slate-500 dark:text-slate-400 shrink-0">العطل المبلّغ</span>
                      <span className="text-slate-800 dark:text-slate-200 text-left">{voucher.deviceInfo.issue}</span>
                    </div>
                  )}
                  {voucher.deviceInfo.status && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">حالة الصيانة</span>
                      <span className="font-semibold text-amber-600 dark:text-amber-400">{voucher.deviceInfo.status}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Offer / Discount Section */}
              {voucher.offerInfo && (
                <div className="space-y-2 text-xs border-b border-slate-200 dark:border-slate-800 pb-3">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">تفاصيل العرض والتخفيض</h4>
                  {typeof voucher.offerInfo.discountPercent === 'number' && voucher.offerInfo.discountPercent > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">نسبة الخصم</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                        {voucher.offerInfo.discountPercent}%
                      </span>
                    </div>
                  )}
                  {typeof voucher.offerInfo.discountAmount === 'number' && voucher.offerInfo.discountAmount > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">قيمة الخصم</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                        {voucher.offerInfo.discountAmount.toLocaleString()} {voucher.currency || 'ر.ي'}
                      </span>
                    </div>
                  )}
                  {voucher.offerInfo.validUntil && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">ساري حتى</span>
                      <span className="tabular-nums font-medium">{voucher.offerInfo.validUntil}</span>
                    </div>
                  )}
                  {voucher.offerInfo.promoCode && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500 dark:text-slate-400">رمز العرض</span>
                      <span className="font-mono font-bold text-amber-600 dark:text-amber-400">{voucher.offerInfo.promoCode}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Items Table (Strictly Read-Only) */}
              {voucher.items && voucher.items.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">الأصناف والتفاصيل</h4>
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
                    <table className="w-full text-xs text-right">
                      <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                        <tr>
                          <th className="py-2 px-3 font-semibold">الصنف</th>
                          <th className="py-2 px-2 font-semibold text-center">الكمية</th>
                          <th className="py-2 px-3 font-semibold text-left">الإجمالي</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {voucher.items.map((item, idx) => (
                          <tr key={idx}>
                            <td className="py-2 px-3">
                              <div className="font-medium text-slate-900 dark:text-slate-100">{item.name}</div>
                              {item.imei && (
                                <div className="text-[11px] font-mono tabular-nums text-slate-500" dir="ltr">
                                  IMEI: {item.imei}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-2 text-center font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {item.quantity ?? 1}
                            </td>
                            <td className="py-2 px-3 text-left font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                              {Number(item.total ?? Number(item.price || 0) * Number(item.quantity || 1)).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Financial Totals */}
              {(typeof voucher.totalAmount === 'number' ||
                typeof voucher.paidAmount === 'number' ||
                typeof voucher.remainingAmount === 'number') && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                  {typeof voucher.totalAmount === 'number' && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-600 dark:text-slate-400 font-medium">الإجمالي</span>
                      <span className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                        {voucher.totalAmount.toLocaleString()} {voucher.currency || 'ر.ي'}
                      </span>
                    </div>
                  )}
                  {typeof voucher.paidAmount === 'number' && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-600 dark:text-slate-400">المدفوع</span>
                      <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400">
                        {voucher.paidAmount.toLocaleString()} {voucher.currency || 'ر.ي'}
                      </span>
                    </div>
                  )}
                  {typeof voucher.remainingAmount === 'number' && voucher.remainingAmount > 0 && (
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200 dark:border-slate-700">
                      <span className="text-slate-600 dark:text-slate-400">المتبقي</span>
                      <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                        {voucher.remainingAmount.toLocaleString()} {voucher.currency || 'ر.ي'}
                      </span>
                    </div>
                  )}
                  {voucher.paymentMethod && (
                    <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>طريقة الدفع</span>
                      <span>{voucher.paymentMethod}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Notes */}
              {voucher.notes && (
                <div className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">ملاحظات: </span>
                  {voucher.notes}
                </div>
              )}
            </>
          )}
        </div>

        {/* Sticky Bottom Thumb-Zone Action Bar */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 grid grid-cols-2 gap-3 shrink-0">
          <button
            type="button"
            onClick={handlePrint}
            disabled={!voucher}
            className="h-12 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer size={16} />
            <span>حفظ / طباعة السند</span>
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="h-12 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 font-bold text-xs flex items-center justify-center transition-colors whitespace-nowrap cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};

export default ElectronicVoucherViewerModal;

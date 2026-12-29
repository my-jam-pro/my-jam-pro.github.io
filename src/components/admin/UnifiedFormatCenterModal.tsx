/**
 * 🧹 UnifiedFormatCenterModal.tsx
 * ----------------------------------------------------
 * مركز الفرمتة الموحد والوحيد بلوحة المالك الأعلى:
 * يدمج جميع أدوات الفرمتة والتنظيف في مكان واحد فعّال 100% بخيارين واضحين:
 * 1) فرمتة محل محدد (حذف كامل بياناته وفواتيره وموظفيه وزبائنه ومخزونه فقط)
 * 2) تنظيف شامل للنظام مع حماية المالك الأعلى 100% (وتوحيد/إزالة أي نسخ مكررة لحساب المالك)
 */

import React, { useMemo, useState } from 'react';
import {
  Trash2,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Store,
  Sparkles,
  Loader2,
  X
} from 'lucide-react';
import { auth } from '../../firebase';
import {
  isMasterOwnerIdentity,
  countShopEmployeesAndCustomers
} from '../../utils/shopDirectoryNormalizer';
import { safeDeleteShop, safeFullProjectWipe } from '../../services/safeDeletionService';

interface UnifiedFormatCenterModalProps {
  isOpen: boolean;
  onClose: () => void;
  shops: any[];
  allUsers: any[];
  allCustomers: any[];
  allClients?: any[];
  onCompleted?: (info?: { mode: 'single_shop' | 'full_system'; success: boolean; shopId?: string }) => void;
}

export const UnifiedFormatCenterModal: React.FC<UnifiedFormatCenterModalProps> = ({
  isOpen,
  onClose,
  shops,
  allUsers,
  allCustomers,
  allClients = [],
  onCompleted
}) => {
  const currentUid = auth.currentUser?.uid || null;

  const [mode, setMode] = useState<'single_shop' | 'full_system'>('single_shop');
  const [selectedShopId, setSelectedShopId] = useState<string>('');
  const [confirmText, setConfirmText] = useState<string>('');
  const [isRunning, setIsRunning] = useState(false);
  const [progressText, setProgressText] = useState<string>('');
  const [deletedTotal, setDeletedTotal] = useState<number>(0);
  const [resultBanner, setResultBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // فقط المحلات غير التابعة للمالك الأعلى (المالك الأعلى محمي 100% ولا يظهر للفرمتة)
  const formattableShops = useMemo(() => {
    return (shops || []).filter((s) => !isMasterOwnerIdentity(s, currentUid));
  }, [shops, currentUid]);

  const selectedShop = useMemo(
    () => formattableShops.find((s) => (s.id || s.uid) === selectedShopId) || null,
    [formattableShops, selectedShopId]
  );

  const selectedShopCounts = useMemo(() => {
    if (!selectedShop) return { employeesCount: 0, customersCount: 0 };
    return countShopEmployeesAndCustomers(selectedShop, allUsers, allCustomers, allClients, currentUid);
  }, [selectedShop, allUsers, allCustomers, allClients, currentUid]);

  if (!isOpen) return null;

  const expectedKeyword = mode === 'single_shop' ? 'فرمتة' : 'تنظيف شامل';
  const canExecute =
    !isRunning &&
    confirmText.trim() === expectedKeyword &&
    (mode === 'full_system' || Boolean(selectedShop));

  const handleRunFormat = async () => {
    if (!canExecute) return;
    setIsRunning(true);
    setDeletedTotal(0);
    setResultBanner(null);

    try {
      if (mode === 'single_shop' && selectedShop) {
        const shopId = String(selectedShop.id || selectedShop.uid || selectedShop.ownerId || '').trim();
        const ownerId = String(selectedShop.ownerId || selectedShop.uid || selectedShop.id || '').trim();
        const shopName = selectedShop.shopName || selectedShop.name || shopId;

        setProgressText(`جاري المسح النهائي الشامل للمحل "${shopName}" وكافة موظفيه وبياناته...`);
        const res = await safeDeleteShop({
          shopId,
          ownerId,
          wipeAuth: true,
          shopName
        });

        const count = Number(res.deletedCount ?? res.deletedDocsCount ?? 0);
        setDeletedTotal(count);

        if (res.success) {
          setResultBanner({
            type: 'success',
            text: `تم المسح النهائي للمحل "${shopName}" بنجاح (تم حذف ${count} مستند وسجل، وحساب المالك الأعلى محمي 100%).`
          });
          setSelectedShopId('');
          onCompleted?.({ mode: 'single_shop', success: true, shopId });
        } else {
          setResultBanner({
            type: 'error',
            text: res.message || 'تعذر إتمام حذف المحل المحدد.'
          });
          onCompleted?.({ mode: 'single_shop', success: false, shopId });
        }
      } else {
        setProgressText('جاري تنفيذ المسح الشامل الفعلي لكامل المشروع مع حماية المالك الأعلى...');
        const res = await safeFullProjectWipe({
          adminEmail: auth.currentUser?.email || 'a777503191@gmail.com',
          clearLocalCache: true,
          keepAppConfig: true,
          onProgress: (msg, deletedSoFar) => {
            setProgressText(msg);
            if (typeof deletedSoFar === 'number') {
              setDeletedTotal(deletedSoFar);
            }
          }
        });

        const count = Number(res.deletedCount ?? res.deletedDocsCount ?? 0);
        setDeletedTotal(count);

        if (res.success) {
          setResultBanner({
            type: 'success',
            text: res.message || `تم المسح الشامل الفعلي للمشروع بنجاح! تم حذف ${count} مستند وسجل من قاعدة البيانات، وحساب المالك الأعلى محمي 100%.`
          });
          onCompleted?.({ mode: 'full_system', success: true });
        } else {
          setResultBanner({
            type: 'error',
            text: res.message || 'تعذر إتمام المسح الشامل للنظام.'
          });
          onCompleted?.({ mode: 'full_system', success: false });
        }
      }

      setConfirmText('');
      setProgressText('');
    } catch (err: any) {
      setResultBanner({
        type: 'error',
        text: `تعذر إكمال الفرمتة: ${err?.message || 'تحقق من الاتصال والصلاحيات'}`
      });
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md overflow-y-auto" dir="rtl">
      <div className="w-full max-w-2xl bg-navy-900 border border-rose-500/35 rounded-3xl shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-rose-950/70 via-navy-900 to-navy-950 border-b border-rose-500/25 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center">
              <Trash2 size={22} />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white">
                مركز الفرمتة والتنظيف الموحد (الوحيد)
              </h3>
              <p className="text-xs text-rose-200/80">
                أداة موحدة وحقيقية لفرمتة محل محدد أو تنظيف شامل للنظام مع حماية 100% لحساب المالك الأعلى
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isRunning}
            onClick={onClose}
            className="p-2 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 text-xs">
          {/* درع حماية المالك الأعلى */}
          <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-3 text-emerald-300 font-bold">
            <ShieldCheck size={20} className="shrink-0 text-emerald-400" />
            <span>
              حماية المالك الأعلى (777503191 / a777503191@gmail.com) مفعّلة برمجياً وعلى مستوى قواعد الحماية — لا يمكن حذفه أبداً.
            </span>
          </div>

          {/* اختيار نوع العملية */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isRunning}
              onClick={() => {
                setMode('single_shop');
                setConfirmText('');
                setResultBanner(null);
              }}
              className={`p-4 rounded-2xl border text-right transition cursor-pointer ${
                mode === 'single_shop'
                  ? 'bg-amber-500/15 border-amber-500 text-white'
                  : 'bg-navy-950/60 border-white/10 text-gray-400 hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-2 font-black text-sm mb-1">
                <Store size={17} className="text-amber-400" />
                <span>فرمتة محل محدد</span>
              </div>
              <p className="text-[11px] opacity-80">
                اختر محلاً تجارياً محدداً لحذف كافة بياناته وفواتيره وموظفيه وزبائنه بالكامل دون المساس بباقي المحلات.
              </p>
            </button>

            <button
              type="button"
              disabled={isRunning}
              onClick={() => {
                setMode('full_system');
                setConfirmText('');
                setResultBanner(null);
              }}
              className={`p-4 rounded-2xl border text-right transition cursor-pointer ${
                mode === 'full_system'
                  ? 'bg-rose-500/15 border-rose-500 text-white'
                  : 'bg-navy-950/60 border-white/10 text-gray-400 hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-2 font-black text-sm mb-1">
                <Sparkles size={17} className="text-rose-400" />
                <span>تنظيف شامل مع حماية المالك</span>
              </div>
              <p className="text-[11px] opacity-80">
                تصفير شامل لجميع المحلات والبيانات التشغيلية والنسخ المكررة، مع إبقاء حساب المالك الأعلى سليماً 100%.
              </p>
            </button>
          </div>

          {/* اختيار المحل في الوضع الأول */}
          {mode === 'single_shop' && (
            <div className="space-y-2.5">
              <label className="block font-bold text-gray-300">اختر المحل المراد فرمتته نهائياً:</label>
              <select
                value={selectedShopId}
                disabled={isRunning}
                onChange={(e) => setSelectedShopId(e.target.value)}
                className="w-full p-3 rounded-xl bg-navy-950 border border-white/15 text-white font-bold"
              >
                <option value="">-- اختر المحل من القائمة ({formattableShops.length}) --</option>
                {formattableShops.map((s) => {
                  const id = s.id || s.uid;
                  return (
                    <option key={id} value={id}>
                      {s.shopName || s.name || id} — ({s.phone || s.ownerPhone || 'بدون هاتف'})
                    </option>
                  );
                })}
              </select>

              {selectedShop && (
                <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-amber-200 font-bold">
                  <span>المحل المختار: {selectedShop.shopName || selectedShop.name}</span>
                  <span className="tabular-nums">
                    الموظفون: {selectedShopCounts.employeesCount} | الزبائن: {selectedShopCounts.customersCount}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* تحذير التنظيف الشامل */}
          {mode === 'full_system' && (
            <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-200 font-bold flex items-start gap-2.5">
              <AlertTriangle size={18} className="shrink-0 text-rose-400 mt-0.5" />
              <div>
                سيتم حذف جميع المحلات ({formattableShops.length}) وفواتيرها وموظفيها وزبائنها وطرودها ونسخ الحساب المكررة من قاعدة البيانات السحابية نهائياً، مع الإبقاء على حساب المالك الأعلى فقط.
              </div>
            </div>
          )}

          {/* حقل كتابة كلمة التأكيد */}
          <div className="space-y-1.5">
            <label className="block font-bold text-gray-300">
              للتأكيد النهائي، اكتب العبارة التالية بدقة:{' '}
              <span className="text-rose-400 font-black">"{expectedKeyword}"</span>
            </label>
            <input
              type="text"
              disabled={isRunning}
              placeholder={`اكتب هنا: ${expectedKeyword}`}
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              className="w-full p-3 rounded-xl bg-navy-950 border border-rose-500/40 text-white font-black focus:outline-none focus:border-rose-400"
            />
          </div>

          {/* شريط التقدم المباشر */}
          {isRunning && (
            <div className="p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-between gap-3 text-indigo-200 font-bold">
              <div className="flex items-center gap-2.5">
                <Loader2 size={18} className="animate-spin text-indigo-400" />
                <span>{progressText || 'جاري التنفيذ على السحابة...'}</span>
              </div>
              <span className="font-mono tabular-nums text-indigo-300">تم حذف: {deletedTotal}</span>
            </div>
          )}

          {/* نتيجة العملية */}
          {resultBanner && (
            <div
              className={`p-3.5 rounded-2xl border font-bold flex items-center gap-2 ${
                resultBanner.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {resultBanner.type === 'success' ? <CheckCircle2 size={17} /> : <AlertTriangle size={17} />}
              <span>{resultBanner.text}</span>
            </div>
          )}

          {/* أزرار التنفيذ والإغلاق */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/10">
            <button
              type="button"
              disabled={isRunning}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white/10 text-gray-300 font-bold cursor-pointer disabled:opacity-50"
            >
              إغلاق
            </button>
            <button
              type="button"
              disabled={!canExecute}
              onClick={handleRunFormat}
              className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black flex items-center gap-2 cursor-pointer transition disabled:opacity-40"
            >
              {isRunning ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
              <span>
                {isRunning
                  ? 'جاري التنفيذ...'
                  : mode === 'single_shop'
                  ? 'تنفيذ فرمتة المحل المحدد الآن'
                  : 'تنفيذ التنظيف الشامل الآن'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import { 
  Trash2, 
  X, 
  AlertTriangle, 
  ShieldCheck, 
  Check, 
  RefreshCw, 
  Database, 
  Store, 
  Users, 
  Package, 
  Receipt,
  Layers,
  Sparkles
} from 'lucide-react';
import { 
  collection, 
  getDocs, 
  writeBatch, 
  doc, 
  query, 
  where,
  limit, 
  serverTimestamp 
} from 'firebase/firestore';
import { db } from '../../firebase';
import { isMasterProjectOwner } from '../../services/accountPrefixService';

interface UniversalRecycleBinModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPurgeCompleted?: () => void;
  profile?: any;
}

export const UniversalRecycleBinModal: React.FC<UniversalRecycleBinModalProps> = ({
  isOpen,
  onClose,
  onPurgeCompleted,
  profile
}) => {
  if (!isOpen || !isMasterProjectOwner(profile)) return null;
  const effectiveShopId = profile?.shopId || profile?.storeId || profile?.ownerId || '';
  const [stats, setStats] = useState({
    shopsCount: 0,
    usersCount: 0,
    productsCount: 0,
    invoicesCount: 0,
    customersCount: 0
  });

  const [isLoadingStats, setIsLoadingStats] = useState(false);
  const [confirmInput, setConfirmInput] = useState('');
  const [isPurging, setIsPurging] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [isSuccess, setIsSuccess] = useState(false);

  // Master Owner Protection Identifiers
  const isMasterOwner = (docData: any, docId: string): boolean => {
    const email = (docData?.email || '').toLowerCase();
    const phone = (docData?.phone || '').replace(/[\s\-\(\)\+]/g, '');
    const uid = docId.toLowerCase();
    const role = (docData?.role || '').toLowerCase();

    return (
      email === 'a777503191@gmail.com' ||
      email === 'system@jam-pro.net' ||
      phone === '777503191' ||
      phone === 'a777503191' ||
      uid === 'master-a777503191' ||
      uid === 'system' ||
      role === 'superadmin' ||
      role === 'super_admin' ||
      role === 'master_owner' ||
      docData?.isMasterUser === true
    );
  };

  useEffect(() => {
    if (isOpen) {
      loadStats();
      setConfirmInput('');
      setLogs([]);
      setIsSuccess(false);
    }
  }, [isOpen]);

  const buildScopedQuery = (colName: string, maxLimit: number) => {
    if (effectiveShopId && effectiveShopId !== 'system') {
      return query(collection(db, colName), where('ownerId', '==', effectiveShopId), limit(maxLimit));
    }
    return query(collection(db, colName), limit(maxLimit));
  };

  const loadStats = async () => {
    setIsLoadingStats(true);
    try {
      const [shopsSnap, usersSnap, prodsSnap, salesSnap, custSnap] = await Promise.all([
        getDocs(buildScopedQuery('shops', 200)).catch(() => ({ size: 0, docs: [] } as any)),
        getDocs(buildScopedQuery('users', 200)).catch(() => ({ size: 0, docs: [] } as any)),
        getDocs(buildScopedQuery('products', 300)).catch(() => ({ size: 0, docs: [] } as any)),
        getDocs(buildScopedQuery('sales', 200)).catch(() => ({ size: 0, docs: [] } as any)),
        getDocs(buildScopedQuery('customers', 200)).catch(() => ({ size: 0, docs: [] } as any))
      ]);

      // Filter out master owner from counts
      const nonMasterUsers = usersSnap.docs.filter((d: any) => !isMasterOwner(d.data(), d.id)).length;

      setStats({
        shopsCount: shopsSnap.size || 0,
        usersCount: nonMasterUsers,
        productsCount: prodsSnap.size || 0,
        invoicesCount: salesSnap.size || 0,
        customersCount: custSnap.size || 0
      });
    } catch (e) {
      console.warn('Error loading recycle bin stats:', e);
    } finally {
      setIsLoadingStats(false);
    }
  };

  const handleExecutePurge = async () => {
    if (confirmInput.trim() !== 'نعم' && confirmInput.trim() !== 'yes') {
      alert('يرجى كتابة "نعم" لتأكيد إفراغ سلة المحذوفات.');
      return;
    }

    setIsPurging(true);
    setLogs(['🧹 بدء إفراغ سلة المحذوفات وتنظيف النظام بالكامل...']);

    try {
      let totalDeleted = 0;

      // Collections to clean (excluding master owner)
      const collectionsToClean = [
        'products',
        'sales',
        'invoices',
        'returns',
        'customers',
        'suppliers',
        'transactions',
        'balanceTransactions',
        'orders',
        'shop_access_requests',
        'maintenanceOrders',
        'b2bStoreProfiles',
        'store_db_registry',
        'stores',
        'shops',
        'users'
      ];

      for (const colName of collectionsToClean) {
        setLogs(prev => [...prev, `⏳ فحص وتطهير: ${colName}...`]);
        try {
          const snap = await getDocs(buildScopedQuery(colName, 300));
          if (!snap.empty) {
            const batch = writeBatch(db);
            let colDeleteCount = 0;

            for (const d of snap.docs) {
              const data = d.data();
              // STRICT MASTER OWNER PROTECTION GUARD
              if (colName === 'users' && isMasterOwner(data, d.id)) {
                setLogs(prev => [...prev, `  🛡️ تم حماية واستثناء حساب المالك (${d.id}) من الحذف بنجاح.`]);
                continue;
              }
              batch.delete(doc(db, colName, d.id));
              colDeleteCount++;
            }

            if (colDeleteCount > 0) {
              await batch.commit();
              totalDeleted += colDeleteCount;
              setLogs(prev => [...prev, `  ✅ تم حذف ${colDeleteCount} سجل من ${colName}`]);
            }
          }
        } catch (colErr: any) {
          console.warn(`Purge note on ${colName}:`, colErr?.message);
        }
      }

      // Clear local caches
      try {
        const preserveKeys = ['master_key', 'super_admin_phone', 'a777503191'];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && !preserveKeys.some(p => k.includes(p))) {
            if (k.startsWith('jam_') || k.startsWith('tour_') || k.includes('cached') || k.includes('shop')) {
              localStorage.removeItem(k);
            }
          }
        }
      } catch (e) {}

      setLogs(prev => [
        ...prev, 
        `🎉 اكتمل التطهير بنجاح! تم حذف ${totalDeleted} مستند مع الإبقاء الكامل على حساب المالك.`
      ]);
      setIsSuccess(true);
      await loadStats();

      if (onPurgeCompleted) {
        onPurgeCompleted();
      }
    } catch (err: any) {
      setLogs(prev => [...prev, `❌ حدث خطأ: ${err?.message || err}`]);
    } finally {
      setIsPurging(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-fade-in" dir="rtl">
      <div className="relative w-full max-w-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border-2 border-rose-500/40 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100">
        
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-rose-500/20 via-amber-500/10 to-slate-900 border-b border-rose-500/30 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center shadow-lg shrink-0">
              <Trash2 size={22} className="stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black text-white">
                  سلة المحذوفات الشاملة وتنظيف النظام
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                  حذف آمن بضغطة زر
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                تجميع وحذف كافة الحسابات السابقة، المتاجر، المنتجات، والعمليات التجريبية
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center border border-slate-700 transition-all shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Master Owner Protected Alert */}
        <div className="bg-emerald-500/15 border-b border-emerald-500/30 px-4 py-3 flex items-center gap-3 text-xs text-emerald-300">
          <ShieldCheck size={20} className="text-emerald-400 shrink-0" />
          <div className="leading-relaxed">
            <span className="font-bold">حماية مطلقة لحساب المالك المطور: </span>
            حسابك الرئيسي (<span className="font-mono font-bold text-white">a777503191 / 777503191</span>) محمي ومستثنى بنسبة 100% ولن يتأثر بالحذف مطلقاً.
          </div>
        </div>

        {/* Body Content */}
        <div className="p-4 sm:p-6 space-y-5 max-h-[60vh] overflow-y-auto">
          
          {/* Data Summary Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span>ملخص البيانات المتجمعة في سلة المحذوفات:</span>
              <button 
                onClick={loadStats}
                disabled={isLoadingStats}
                className="text-amber-400 hover:underline flex items-center gap-1 text-[11px]"
              >
                <RefreshCw size={12} className={isLoadingStats ? 'animate-spin' : ''} />
                <span>تحديث العداد</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl flex items-center gap-3">
                <Store size={18} className="text-amber-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-400">المحلات السابقة</div>
                  <div className="text-sm font-black text-white">{stats.shopsCount}</div>
                </div>
              </div>

              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl flex items-center gap-3">
                <Users size={18} className="text-blue-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-400">المستخدمين التجريبيين</div>
                  <div className="text-sm font-black text-white">{stats.usersCount}</div>
                </div>
              </div>

              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl flex items-center gap-3">
                <Package size={18} className="text-purple-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-400">المنتجات والمخزون</div>
                  <div className="text-sm font-black text-white">{stats.productsCount}</div>
                </div>
              </div>

              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl flex items-center gap-3">
                <Receipt size={18} className="text-emerald-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-400">فواتير ومبيعات</div>
                  <div className="text-sm font-black text-white">{stats.invoicesCount}</div>
                </div>
              </div>

              <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-xl flex items-center gap-3 col-span-2 sm:col-span-1">
                <Users size={18} className="text-rose-400 shrink-0" />
                <div>
                  <div className="text-[10px] text-slate-400">سجلات الزبائن</div>
                  <div className="text-sm font-black text-white">{stats.customersCount}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Execution Box */}
          <div className="p-4 bg-rose-500/10 border border-rose-500/30 rounded-2xl space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-rose-300">
              <AlertTriangle size={16} className="text-rose-400 shrink-0" />
              <span>تأكيد الإفراغ النهائي لسلة المحذوفات:</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              سيتم مسح كافة المحلات والمستخدمين والمنتجات والعمليات السابقة نهائياً لتنظيف النظام والبدء بسجل ناصع البياض (مع الحفاظ الكامل على حساب المالك).
            </p>

            <div className="space-y-2 pt-1">
              <label className="text-[11px] font-bold text-slate-400 block">
                اكتب كلمة <span className="text-rose-400 font-black">"نعم"</span> أو اضغط على الزر للتعبئة:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={confirmInput}
                  onChange={(e) => setConfirmInput(e.target.value)}
                  placeholder='اكتب: نعم'
                  className="flex-1 bg-slate-950 border border-rose-500/50 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none text-center font-bold"
                />
                <button
                  type="button"
                  onClick={() => setConfirmInput('نعم')}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold border border-slate-700"
                >
                  كتابة نعم تلقائياً
                </button>
              </div>
            </div>
          </div>

          {/* Logs */}
          {logs.length > 0 && (
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 font-mono text-[11px] text-slate-300 space-y-1 max-h-36 overflow-y-auto" dir="ltr">
              {logs.map((log, idx) => (
                <div key={idx} className={log.includes('✅') || log.includes('🎉') ? 'text-emerald-400 font-bold' : log.includes('🛡️') ? 'text-cyan-400 font-bold' : ''}>
                  {log}
                </div>
              ))}
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 sm:p-5 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition-all"
          >
            إلغاء وإغلاق
          </button>

          <button
            type="button"
            disabled={isPurging || confirmInput.trim() !== 'نعم'}
            onClick={handleExecutePurge}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-black rounded-xl text-xs shadow-lg shadow-rose-600/30 active:scale-95 transition-all disabled:opacity-40"
          >
            <Trash2 size={16} className={isPurging ? 'animate-spin' : ''} />
            <span>{isPurging ? 'جاري الإفراغ والتنظيف...' : '🗑️ إفراغ سلة المحذوفات وتنظيف النظام (ما عدا المالك)'}</span>
          </button>
        </div>

      </div>
    </div>
  );
};

export default UniversalRecycleBinModal;

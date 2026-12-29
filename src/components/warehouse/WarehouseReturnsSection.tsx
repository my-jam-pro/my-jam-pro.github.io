import React, { useState, useEffect } from 'react';
import { 
  RotateCcw, 
  Search, 
  CheckCircle2, 
  AlertTriangle, 
  Wrench, 
  Cpu, 
  Truck, 
  Package, 
  Layers, 
  Check, 
  X,
  User,
  Phone,
  Calendar,
  Box,
  ShieldCheck,
  RefreshCw
} from 'lucide-react';
import { UserProfile, InventoryItem } from '../../types';
import { db } from '../../firebase';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  doc, 
  updateDoc, 
  addDoc, 
  serverTimestamp, 
  writeBatch,
  increment 
} from 'firebase/firestore';
import { logActivityDetailed } from '../../services/activityLogService';
import RecursiveB2BReturnModal from '../returns/RecursiveB2BReturnModal';

interface WarehouseReturnsSectionProps {
  profile: UserProfile | null;
}

export const WarehouseReturnsSection: React.FC<WarehouseReturnsSectionProps> = ({ profile }) => {
  const [returnsList, setReturnsList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<'pending' | 'triaged' | 'all'>('pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedReturn, setSelectedReturn] = useState<any | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isRecursiveModalOpen, setIsRecursiveModalOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Subscribe to returns and RMA records for this shop
  useEffect(() => {
    if (!profile?.ownerId) return;
    setLoading(true);

    const q = query(
      collection(db, 'rmaRequests'),
      where('ownerId', '==', profile.ownerId)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      let items = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      if (profile.role !== 'owner' && profile.role !== 'superadmin' && profile.shopId) {
        items = items.filter((i: any) => i.shopId === profile.shopId || i.storeId === profile.shopId);
      }
      items.sort((a: any, b: any) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return timeB - timeA;
      });
      setReturnsList(items);
      setLoading(false);
    }, (err) => {
      console.warn('RMA requests fetch notice:', err);
      setLoading(false);
    });

    return unsub;
  }, [profile]);

  // Execute Triage Action for returned item
  const handleTriageAction = async (
    returnItem: any, 
    action: 'restock' | 'maintenance' | 'scrap' | 'supplier'
  ) => {
    if (!profile?.ownerId) return;
    setIsProcessing(true);
    setStatusMessage(null);

    const effectiveShopId = profile.shopId || profile.ownerId;
    const actionNames = {
      restock: 'إعادة التسكين بالمخزن كصنف سليم',
      maintenance: 'تحويل لورشة الصيانة الداخلية للإصلاح',
      scrap: 'تحويل لمخزن التشليح وقطع الغيار التالفة',
      supplier: 'إرجاع واستبدال من المورد'
    };

    if (!confirm(`هل أنت متأكد من تنفيذ: [${actionNames[action]}] للصنف (${returnItem.itemName || returnItem.productName})؟`)) {
      setIsProcessing(false);
      return;
    }

    try {
      const batch = writeBatch(db);
      const rmaRef = doc(db, 'rmaRequests', returnItem.id);

      // 1. Update RMA record status
      batch.update(rmaRef, {
        status: action === 'restock' ? 'approved_restocked' : action === 'maintenance' ? 'sent_to_maintenance' : action === 'scrap' ? 'scrapped' : 'returned_to_supplier',
        triageAction: action,
        triagedBy: profile.name || 'عامل المستودع',
        triagedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      // 2. Action Specific logic:
      if (action === 'restock' && returnItem.productId) {
        // Increase stock of the product in inventory
        const invRef = doc(db, 'inventory', returnItem.productId);
        batch.update(invRef, {
          stock: increment(Number(returnItem.quantity) || 1),
          updatedAt: serverTimestamp()
        });
      } else if (action === 'maintenance') {
        // Open internal maintenance order for store repair
        const maintOrderRef = doc(collection(db, 'maintenanceOrders'));
        batch.set(maintOrderRef, {
          id: maintOrderRef.id,
          ownerId: profile.ownerId,
          shopId: effectiveShopId,
          scope: 'internal_repair', // Distinct internal repair scope!
          clientType: 'individual',
          customerName: `منتج مرتجع من المستودع (${returnItem.customerName || 'المخزن'})`,
          customerPhone: returnItem.customerPhone || '',
          deviceBrand: returnItem.brand || 'عام',
          deviceModel: returnItem.itemName || returnItem.productName || 'جهاز مرتجع',
          orderType: 'hardware',
          issue: returnItem.reason || returnItem.issueDescription || 'فحص عطل المرتجع وإصلاحه',
          status: 'waiting',
          cost: 0,
          advancePayment: 0,
          sparePartsUsed: [],
          engineerId: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } else if (action === 'scrap') {
        // Create a scrap purchase record for parts extraction
        const scrapRef = doc(collection(db, 'scrapDevicePurchases'));
        batch.set(scrapRef, {
          id: scrapRef.id,
          ownerId: profile.ownerId,
          shopId: effectiveShopId,
          deviceBrand: returnItem.brand || 'عام',
          deviceModel: returnItem.itemName || returnItem.productName || 'جهاز تالف',
          sourceType: 'trade_in',
          sellerName: `مرتجع مستودع - ${returnItem.customerName || 'المتجر'}`,
          sellerPhone: returnItem.customerPhone || '',
          conditionCheck: {
            motherboard: 'untested',
            screen: 'cracked_touch_ok',
            battery: 'good',
            cameras: 'both_working',
            housingAndButtons: 'good',
            salvagedParts: ['قطع صالحة مستخلصة']
          },
          agreedPrice: 0,
          paymentMethod: 'free',
          paymentStatus: 'paid',
          notes: `محول من قسم المرتجعات: ${returnItem.reason || 'تالف غير صالح للبيع'}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }

      await batch.commit();

      await logActivityDetailed(
        profile,
        'فرز وتوجيه صنف مرتجع بالمستودع',
        `تم فرز المرتجع: ${returnItem.itemName || returnItem.productName} -> ${actionNames[action]}`,
        'inventory'
      );

      setStatusMessage({
        type: 'success',
        text: `✅ تم بنجاح: [${actionNames[action]}] وتوثيق السجلات!`
      });
      setSelectedReturn(null);
    } catch (err: any) {
      console.error('Triage action error:', err);
      setStatusMessage({ type: 'error', text: 'خطأ: ' + err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  const filteredReturns = returnsList.filter(item => {
    const isPending = !item.triageAction || item.status === 'pending';
    const matchesFilter = filterType === 'all' ? true : filterType === 'pending' ? isPending : !isPending;
    const q = searchTerm.toLowerCase();
    const matchesSearch = (
      (item.itemName || item.productName || '').toLowerCase().includes(q) ||
      (item.customerName || '').toLowerCase().includes(q) ||
      (item.customerPhone || '').includes(q)
    );
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="p-5 bg-navy-950/70 border border-white/10 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-rose-500/20 border border-rose-500/40 text-rose-400 flex items-center justify-center shadow-md">
            <RotateCcw size={22} />
          </div>
          <div>
            <h3 className="text-base font-black text-white">قسم المرتجعات وفحص الضمان (RMA)</h3>
            <p className="text-xs text-slate-400">استلام وفحص وفرز المرتجعات الواردة والصادرة والتوجيه للمسار المناسب</p>
          </div>
        </div>

        {/* Tab Filters & B2B Engine Trigger */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-900 p-1 rounded-xl border border-white/5">
            <button
              type="button"
              onClick={() => setFilterType('pending')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filterType === 'pending'
                  ? 'bg-rose-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              بانتظار الفرز ({returnsList.filter(r => !r.triageAction || r.status === 'pending').length})
            </button>
            <button
              type="button"
              onClick={() => setFilterType('triaged')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filterType === 'triaged'
                  ? 'bg-emerald-600 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              تم فرزها
            </button>
            <button
              type="button"
              onClick={() => setFilterType('all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                filterType === 'all'
                  ? 'bg-slate-800 text-white shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              الكل ({returnsList.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsRecursiveModalOpen(true)}
            className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 text-navy-950 font-black rounded-xl text-xs flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
          >
            <RotateCcw size={14} />
            مسار المرتجع B2B (تفكيك للموردين) 🚀
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className={`p-3.5 rounded-2xl flex items-center gap-2 text-xs font-bold border ${
          statusMessage.type === 'success'
            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
            : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
        }`}>
          {statusMessage.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Search Input */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute right-3.5 top-3 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="بحث في المرتجعات بالاسم أو العميل أو الهاتف..."
            className="w-full bg-slate-900 border border-slate-700 rounded-xl pr-10 pl-4 py-2 text-xs text-white outline-none"
          />
        </div>
        <div className="text-xs text-slate-400 font-bold">
          المرتجعات المعروضة: <span className="text-rose-400 font-mono font-black">{filteredReturns.length}</span>
        </div>
      </div>

      {/* Returns List */}
      {loading ? (
        <div className="py-16 text-center text-slate-400 text-xs">جاري تحميل سجل المرتجعات...</div>
      ) : filteredReturns.length === 0 ? (
        <div className="py-16 text-center bg-slate-900/50 border border-white/5 rounded-3xl text-slate-400 text-xs">
          لا توجد مرتجعات تطابق هذا الفلتر حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredReturns.map((item) => {
            const isPending = !item.triageAction || item.status === 'pending';

            return (
              <div 
                key={item.id} 
                className="p-4 bg-slate-900/80 border border-white/10 rounded-2xl space-y-3 shadow-lg flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-black text-white flex items-center gap-2">
                        <span>{item.itemName || item.productName || 'صنف مرتجع'}</span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
                          عدد: {item.quantity || 1}
                        </span>
                      </h4>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        العميل: <strong className="text-slate-200">{item.customerName || 'غير مسجل'}</strong> ({item.customerPhone || 'بدون هاتف'})
                      </p>
                    </div>

                    <div>
                      {isPending ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-black animate-pulse">
                          بانتظار الفرز ⏳
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold">
                          تم الفرز ✅
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Return Reason Box */}
                  <div className="p-2.5 bg-slate-950/60 rounded-xl border border-white/5 text-xs text-slate-300 mt-2.5">
                    <span className="text-slate-400 font-bold ml-1">سبب الإرجاع:</span>
                    <span>{item.reason || item.issueDescription || 'فحص جودة ومطابقة'}</span>
                  </div>
                </div>

                {/* 4 Triage Actions for Warehouse Worker */}
                <div className="pt-2 border-t border-white/5 space-y-2">
                  <div className="text-[10px] font-black text-slate-400 flex items-center gap-1">
                    <Layers size={12} className="text-amber-400" />
                    <span>تحديد مسار وقرار المرتجع:</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => handleTriageAction(item, 'restock')}
                      className="p-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 rounded-xl text-[10px] font-bold transition-all flex flex-col items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                      title="الصنف سليم وجديد -> إعادة تسكينه في المخزن فوراً"
                    >
                      <Box size={14} className="text-emerald-400" />
                      <span>تسكين بالمخزن</span>
                    </button>

                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => handleTriageAction(item, 'maintenance')}
                      className="p-2 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-300 border border-cyan-500/40 rounded-xl text-[10px] font-bold transition-all flex flex-col items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                      title="الصنف يحتاج فحص وإصلاح -> تحويله لورشة الصيانة الداخلية"
                    >
                      <Wrench size={14} className="text-cyan-400" />
                      <span>تحويل للورشة</span>
                    </button>

                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => handleTriageAction(item, 'scrap')}
                      className="p-2 bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/40 rounded-xl text-[10px] font-bold transition-all flex flex-col items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                      title="الصنف تالف تماماً ولا يصلح -> تحويله لقسم تشليح قطع الغيار"
                    >
                      <Cpu size={14} className="text-amber-400" />
                      <span>تحويل لتشليح</span>
                    </button>

                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => handleTriageAction(item, 'supplier')}
                      className="p-2 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/40 rounded-xl text-[10px] font-bold transition-all flex flex-col items-center justify-center gap-1 cursor-pointer disabled:opacity-40"
                      title="عيب مصنعي أو كفالة مورد -> إرجاع للمورد الأصلي"
                    >
                      <Truck size={14} className="text-indigo-400" />
                      <span>إرجاع للمورد</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <RecursiveB2BReturnModal
        isOpen={isRecursiveModalOpen}
        onClose={() => setIsRecursiveModalOpen(false)}
        profile={profile}
      />
    </div>
  );
};

export default WarehouseReturnsSection;

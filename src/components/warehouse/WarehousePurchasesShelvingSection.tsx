import React, { useState, useEffect } from 'react';
import { 
  Boxes, 
  Search, 
  CheckCircle2, 
  AlertTriangle, 
  Truck, 
  Layers, 
  Check, 
  Calendar, 
  User, 
  DollarSign, 
  Package, 
  RefreshCw,
  Clock,
  ArrowRight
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
  serverTimestamp, 
  writeBatch,
  increment 
} from 'firebase/firestore';
import { logActivityDetailed } from '../../services/activityLogService';

interface WarehousePurchasesShelvingSectionProps {
  profile: UserProfile | null;
}

export const WarehousePurchasesShelvingSection: React.FC<WarehousePurchasesShelvingSectionProps> = ({ profile }) => {
  const [purchasesList, setPurchasesList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<'pending_shelving' | 'shelved' | 'all'>('pending_shelving');
  const [searchTerm, setSearchTerm] = useState('');
  
  // Shelving modal / drawer
  const [selectedPurchase, setSelectedPurchase] = useState<any | null>(null);
  const [shelfLocations, setShelfLocations] = useState<{ [itemId: string]: string }>({});
  const [isSubmittingShelving, setIsSubmittingShelving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Subscribe to purchases for this shop
  useEffect(() => {
    if (!profile?.ownerId) return;
    setLoading(true);

    const q = query(
      collection(db, 'purchases'),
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
      setPurchasesList(items);
      setLoading(false);
    }, (err) => {
      console.warn('Purchases fetch warning in warehouse:', err);
      setLoading(false);
    });

    return unsub;
  }, [profile]);

  // Open Shelving Execution Dialog
  const handleOpenShelving = (purchase: any) => {
    setSelectedPurchase(purchase);
    const initialShelves: { [itemId: string]: string } = {};
    (purchase.items || []).forEach((item: any) => {
      initialShelves[item.id || item.productId] = item.shelfLocation || 'الرف الرئيسي A1';
    });
    setShelfLocations(initialShelves);
  };

  // Confirm Shelving and stock intake
  const handleConfirmShelving = async () => {
    if (!selectedPurchase || !profile?.ownerId) return;
    setIsSubmittingShelving(true);
    setStatusMessage(null);

    try {
      const batch = writeBatch(db);
      const purchaseRef = doc(db, 'purchases', selectedPurchase.id);

      // 1. Update purchase status
      batch.update(purchaseRef, {
        shelvingStatus: 'shelved',
        shelvedBy: profile.name || 'عامل المستودع والتسكين',
        shelvedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      // 2. Update physical locations and confirm stock for each item
      for (const item of (selectedPurchase.items || [])) {
        const itemId = item.id || item.productId;
        const location = shelfLocations[itemId] || 'الرف A1';

        if (itemId) {
          const invRef = doc(db, 'inventory', itemId);
          batch.update(invRef, {
            shelfLocation: location,
            lastShelvedAt: serverTimestamp(),
            lastShelvedBy: profile.name || 'المستودع'
          });
        }
      }

      await batch.commit();

      await logActivityDetailed(
        profile,
        'تسكين بضاعة مشتريات بالمستودع',
        `تم تسكين فاتورة المشتريات #${selectedPurchase.invoiceNumber || selectedPurchase.id.slice(0, 8)} للمورد ${selectedPurchase.supplierName || 'عام'} وتحديد أرفف الأصناف بنجاح.`,
        'inventory'
      );

      setStatusMessage({
        type: 'success',
        text: `✅ تم تسكين كافة أصناف فاتورة المشتريات على الأرفف وتحديث بيانات المخزن بنجاح!`
      });
      setSelectedPurchase(null);
    } catch (err: any) {
      console.error('Error confirming shelving:', err);
      setStatusMessage({ type: 'error', text: 'خطأ أثناء التسكين: ' + err.message });
    } finally {
      setIsSubmittingShelving(false);
    }
  };

  const filteredPurchases = purchasesList.filter(p => {
    const isPending = !p.shelvingStatus || p.shelvingStatus === 'pending_shelving';
    const matchesFilter = filterStatus === 'all' ? true : filterStatus === 'pending_shelving' ? isPending : !isPending;
    const q = searchTerm.toLowerCase();
    const matchesSearch = (
      (p.invoiceNumber || '').toLowerCase().includes(q) ||
      (p.supplierName || '').toLowerCase().includes(q)
    );
    return matchesFilter && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="p-5 bg-navy-950/70 border border-white/10 rounded-3xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-500/40 text-indigo-400 flex items-center justify-center shadow-md">
            <Boxes size={22} />
          </div>
          <div>
            <h3 className="text-base font-black text-white">قسم مشتريات المحل والتسكين المخزني</h3>
            <p className="text-xs text-slate-400">استلام وتجهيز فواتير المشتريات المعتمدة وتسكينها على الأرفف والأجنحة</p>
          </div>
        </div>

        {/* Tab Filter */}
        <div className="flex bg-slate-900 p-1 rounded-xl border border-white/5">
          <button
            type="button"
            onClick={() => setFilterStatus('pending_shelving')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              filterStatus === 'pending_shelving'
                ? 'bg-indigo-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            بانتظار التسكين على الأرفف ({purchasesList.filter(p => !p.shelvingStatus || p.shelvingStatus === 'pending_shelving').length})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('shelved')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              filterStatus === 'shelved'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            تم تسكينها
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              filterStatus === 'all'
                ? 'bg-slate-800 text-white shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            الكل ({purchasesList.length})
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

      {/* Search Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute right-3.5 top-3 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="بحث برقم الفاتورة أو اسم المورد..."
            className="w-full bg-slate-900 border border-slate-700 rounded-xl pr-10 pl-4 py-2 text-xs text-white outline-none"
          />
        </div>
        <div className="text-xs text-slate-400 font-bold">
          فواتير المشتريات المعروضة: <span className="text-indigo-400 font-mono font-black">{filteredPurchases.length}</span>
        </div>
      </div>

      {/* Purchases Inflow Cards */}
      {loading ? (
        <div className="py-16 text-center text-slate-400 text-xs">جاري تحميل شحنات المشتريات...</div>
      ) : filteredPurchases.length === 0 ? (
        <div className="py-16 text-center bg-slate-900/50 border border-white/5 rounded-3xl text-slate-400 text-xs">
          لا توجد فواتير مشتريات تطابق هذا الفلتر حالياً.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPurchases.map((purchase) => {
            const isPending = !purchase.shelvingStatus || purchase.shelvingStatus === 'pending_shelving';
            const itemsCount = (purchase.items || []).length;
            const totalQty = (purchase.items || []).reduce((sum: number, it: any) => sum + (Number(it.quantity) || 1), 0);

            return (
              <div 
                key={purchase.id}
                className="p-5 bg-slate-900/80 border border-white/10 rounded-2xl space-y-4 shadow-lg flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="text-sm font-black text-white flex items-center gap-2">
                        <span>فاتورة مشتريات #{purchase.invoiceNumber || purchase.id.slice(0, 8)}</span>
                        {isPending ? (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold animate-pulse">
                            جاهزة للتسكين 📦
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                            مسكنة بالرف ✅
                          </span>
                        )}
                      </h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        المورد: <strong className="text-slate-200">{purchase.supplierName || 'مورد عام'}</strong>
                      </p>
                    </div>

                    <div className="text-left font-mono">
                      <div className="text-xs font-black text-white">{(Number(purchase.total) || 0).toLocaleString()} ر.ي</div>
                      <div className="text-[10px] text-slate-400">{itemsCount} صنف ({totalQty} قطعة)</div>
                    </div>
                  </div>

                  {/* Items Preview */}
                  <div className="p-3 bg-slate-950/60 rounded-xl border border-white/5 space-y-1.5 text-xs">
                    {(purchase.items || []).slice(0, 3).map((it: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between text-slate-300">
                        <span className="truncate max-w-[200px]">• {it.name || it.productName}</span>
                        <span className="font-mono text-indigo-400 font-bold">×{it.quantity}</span>
                      </div>
                    ))}
                    {itemsCount > 3 && (
                      <div className="text-[10px] text-slate-500 text-center font-bold">
                        + {itemsCount - 3} أصناف إضافية في الفاتورة...
                      </div>
                    )}
                  </div>
                </div>

                {/* Shelving Action Button */}
                <div className="pt-2 border-t border-white/5 flex items-center justify-between">
                  <span className="text-[11px] text-slate-400 font-mono">
                    {purchase.createdAt?.toDate ? purchase.createdAt.toDate().toLocaleDateString('ar-EG') : 'الآن'}
                  </span>

                  {isPending ? (
                    <button
                      type="button"
                      onClick={() => handleOpenShelving(purchase)}
                      className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 text-white font-black rounded-xl text-xs flex items-center gap-1.5 shadow-md transition-all active:scale-95 cursor-pointer"
                    >
                      <Boxes size={14} />
                      <span>بدء التسكين وتحديد الأرفف</span>
                    </button>
                  ) : (
                    <div className="text-xs text-emerald-400 font-bold flex items-center gap-1">
                      <CheckCircle2 size={14} />
                      <span>تم التسكين بواسطة: {purchase.shelvedBy || 'المستودع'}</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Shelving Allocation Modal */}
      {selectedPurchase && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 rtl">
          <div className="w-full max-w-2xl bg-gradient-to-b from-slate-900 via-navy-950 to-slate-950 border border-indigo-500/40 rounded-3xl p-6 shadow-2xl text-white space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <Boxes size={22} className="text-indigo-400" />
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    تسكين أصناف فاتورة المشتريات #{selectedPurchase.invoiceNumber || selectedPurchase.id.slice(0, 8)}
                  </h3>
                  <p className="text-xs text-slate-400">حدد رف أو جناح التسكين لكل صنف بالمستودع</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPurchase(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-white/10"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 max-h-[50vh] overflow-y-auto custom-scrollbar p-1">
              {(selectedPurchase.items || []).map((it: any, index: number) => {
                const itemId = it.id || it.productId;
                return (
                  <div key={index} className="p-3 bg-slate-800/60 border border-slate-700 rounded-xl flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-bold text-white">{it.name || it.productName}</div>
                      <div className="text-[10px] text-slate-400">الكمية الواردة: <strong className="text-indigo-400">{it.quantity} قطعة</strong></div>
                    </div>

                    <div className="w-48">
                      <label className="text-[10px] text-slate-400 block mb-1">الرف / الموقع التخزيني:</label>
                      <input
                        type="text"
                        value={shelfLocations[itemId] || ''}
                        onChange={(e) => setShelfLocations(prev => ({ ...prev, [itemId]: e.target.value }))}
                        placeholder="مثال: الرف A-3 جناح 2"
                        className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-white font-bold outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => setSelectedPurchase(null)}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isSubmittingShelving}
                onClick={handleConfirmShelving}
                className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs sm:text-sm rounded-xl shadow-md cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
              >
                <Check size={16} />
                <span>تأكيد التسكين واستلام البضاعة بالرف</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WarehousePurchasesShelvingSection;

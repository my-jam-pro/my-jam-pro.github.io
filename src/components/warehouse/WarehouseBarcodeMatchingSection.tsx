import React, { useState, useEffect } from 'react';
import { 
  Scan, 
  Search, 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  Package, 
  ArrowRightLeft, 
  Layers, 
  Check, 
  X,
  Plus,
  Minus,
  Sparkles,
  Camera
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
  serverTimestamp 
} from 'firebase/firestore';
import { logActivityDetailed } from '../../services/activityLogService';

interface WarehouseBarcodeMatchingSectionProps {
  profile: UserProfile | null;
}

export const WarehouseBarcodeMatchingSection: React.FC<WarehouseBarcodeMatchingSectionProps> = ({ profile }) => {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [scannedBarcode, setScannedBarcode] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [matchedItem, setMatchedItem] = useState<InventoryItem | null>(null);
  
  // Physical counted quantities vs system software stock
  const [physicalCounts, setPhysicalCounts] = useState<{ [itemId: string]: number }>({});
  const [discrepancyNotes, setDiscrepancyNotes] = useState<{ [itemId: string]: string }>({});
  const [isSaving, setIsSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Subscribe to inventory items for this shop
  useEffect(() => {
    if (!profile?.ownerId) return;
    setLoading(true);

    const q = query(
      collection(db, 'inventory'),
      where('ownerId', '==', profile.ownerId)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      let items = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as InventoryItem));
      if (profile.role !== 'owner' && profile.role !== 'superadmin' && profile.shopId) {
        items = items.filter(i => (i as any).shopId === profile.shopId || (i as any).storeId === profile.shopId);
      }
      setInventory(items);
      setLoading(false);
    }, (err) => {
      console.error('Error fetching inventory for matching:', err);
      setLoading(false);
    });

    return unsub;
  }, [profile]);

  // Handle Barcode Scan / Enter
  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scannedBarcode.trim()) return;

    const code = scannedBarcode.trim().toLowerCase();
    const found = inventory.find(i => 
      (i.barcode && i.barcode.toLowerCase() === code) ||
      (i.model && i.model.toLowerCase() === code) ||
      (i.id && i.id.toLowerCase() === code)
    );

    if (found) {
      setMatchedItem(found);
      // Increment physical count by 1 for this scanned item
      setPhysicalCounts(prev => ({
        ...prev,
        [found.id]: (prev[found.id] || 0) + 1
      }));
      setStatusMessage({
        type: 'success',
        text: `✅ تم مطابقة الباركود: ${found.name} (الكمية المفحوصة الحالية: ${(physicalCounts[found.id] || 0) + 1})`
      });
      setScannedBarcode('');
    } else {
      setStatusMessage({
        type: 'error',
        text: `⚠️ لم يتم العثور على صنف بالباركود: ${scannedBarcode}`
      });
    }
  };

  // Adjust count manually
  const adjustCount = (itemId: string, delta: number) => {
    setPhysicalCounts(prev => {
      const current = prev[itemId] || 0;
      const next = Math.max(0, current + delta);
      return { ...prev, [itemId]: next };
    });
  };

  // Commit and approve matching session
  const handleCommitMatching = async (itemId: string) => {
    const item = inventory.find(i => i.id === itemId);
    if (!item || !profile?.ownerId) return;

    const physical = physicalCounts[itemId];
    if (physical === undefined) {
      alert('يرجى تحديد الكمية الفعلية المفحوصة أولاً.');
      return;
    }

    const difference = physical - item.stock;
    const notes = discrepancyNotes[itemId] || '';

    if (!confirm(`هل أنت متأكد من اعتماد مطابقة الصنف (${item.name})؟\nالرصيد في النظام: ${item.stock}\nالرصيد الفعلي المفحوص: ${physical}\nالفارق: ${difference >= 0 ? `+${difference} (فائض)` : `${difference} (عجز)`}`)) {
      return;
    }

    setIsSaving(true);
    try {
      const effectiveShopId = profile.shopId || profile.ownerId;

      // 1. Record inventory match audit log
      await addDoc(collection(db, 'inventoryMatches'), {
        ownerId: profile.ownerId,
        shopId: effectiveShopId,
        itemId: item.id,
        itemName: item.name,
        softwareStock: item.stock,
        physicalStock: physical,
        difference,
        inspectorName: profile.name || 'عامل الفحص والمستودع',
        inspectorId: profile.uid,
        notes,
        status: 'verified',
        createdAt: serverTimestamp()
      });

      // 2. Adjust physical inventory stock
      await updateDoc(doc(db, 'inventory', item.id), {
        stock: physical,
        lastVerifiedAt: serverTimestamp(),
        lastVerifiedBy: profile.name || 'عامل الفحص'
      });

      // 3. If negative difference (deficit), record in damaged/losses collection
      if (difference < 0) {
        await addDoc(collection(db, 'damagedItems'), {
          ownerId: profile.ownerId,
          shopId: effectiveShopId,
          itemId: item.id,
          itemName: item.name,
          quantity: Math.abs(difference),
          cost: item.cost || item.price || 0,
          totalLoss: Math.abs(difference) * (item.cost || item.price || 0),
          reason: `عجز مثبت أثناء فحص ومطابقة المستودع: ${notes || 'مطابقة باركود'}`,
          reportedBy: profile.name || 'عامل المستودع',
          createdAt: serverTimestamp()
        });
      }

      await logActivityDetailed(
        profile,
        'مطابقة بضائع ومخزون بالباركود',
        `تم اعتماد مطابقة الصنف: ${item.name}. الفعلي: ${physical}، السابق: ${item.stock}، الفارق: ${difference}`,
        'inventory'
      );

      setStatusMessage({
        type: 'success',
        text: `✅ تم اعتماد مطابقة الصنف (${item.name}) وتحديث الرصيد الفعلي إلى ${physical} بنجاح!`
      });

      // Clean up item from active counting
      setPhysicalCounts(prev => {
        const copy = { ...prev };
        delete copy[itemId];
        return copy;
      });
    } catch (err: any) {
      console.error('Error committing inventory match:', err);
      alert('خطأ أثناء اعتماد المطابقة: ' + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  const filteredItems = inventory.filter(i => {
    const q = searchTerm.toLowerCase();
    return (i.name?.toLowerCase().includes(q) ||
            i.barcode?.toLowerCase().includes(q) ||
            i.model?.toLowerCase().includes(q) ||
            i.category?.toLowerCase().includes(q));
  });

  return (
    <div className="space-y-6">
      {/* Top Bar with Live Barcode Scanning */}
      <div className="p-5 bg-navy-950/70 border border-white/10 rounded-3xl space-y-4 shadow-xl backdrop-blur-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 text-cyan-400 flex items-center justify-center shadow-md">
              <Scan size={22} />
            </div>
            <div>
              <h3 className="text-base font-black text-white">قسم المطابقة والفحص بالباركود للواردات</h3>
              <p className="text-xs text-slate-400">مسح سريع للباركود، كشف العجز والزيادة في الشحنات وتأكيد الاستلام</p>
            </div>
          </div>

          <div className="text-xs font-bold text-slate-400">
            أصناف المخزن المتاحة: <span className="text-cyan-400 font-mono font-black">{inventory.length}</span> صنف
          </div>
        </div>

        {/* Scan Barcode Form */}
        <form onSubmit={handleBarcodeSubmit} className="flex gap-2">
          <div className="relative flex-1">
            <Scan size={18} className="absolute right-3.5 top-3.5 text-cyan-400 animate-pulse" />
            <input
              type="text"
              value={scannedBarcode}
              onChange={(e) => setScannedBarcode(e.target.value)}
              placeholder="امسح باركود الصنف أو الصندوق هنا، أو اضغط Enter..."
              className="w-full bg-slate-900 border-2 border-cyan-500/40 focus:border-cyan-400 rounded-2xl pr-11 pl-4 py-3 text-sm text-white font-mono outline-none shadow-inner"
              autoFocus
            />
          </div>
          <button
            type="submit"
            className="px-6 py-3 bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-500 hover:to-teal-500 text-white font-black text-xs sm:text-sm rounded-2xl shadow-lg shadow-cyan-500/20 cursor-pointer flex items-center gap-2 shrink-0 transition-all active:scale-95"
          >
            <Check size={16} />
            <span>مطابقة فورية</span>
          </button>
        </form>

        {statusMessage && (
          <div className={`p-3 rounded-2xl flex items-center gap-2 text-xs font-bold border ${
            statusMessage.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
          }`}>
            {statusMessage.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            <span>{statusMessage.text}</span>
          </div>
        )}
      </div>

      {/* Search and Table of items being audited */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search size={16} className="absolute right-3.5 top-3 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="بحث بالاسم أو الباركود أو الموديل..."
              className="w-full bg-slate-900 border border-slate-700 rounded-xl pr-10 pl-4 py-2 text-xs text-white outline-none"
            />
          </div>

          <div className="text-xs text-slate-400 font-bold">
            الأصناف الجاري فحصها ومطابقتها الآن: <span className="text-amber-400 font-mono font-black">{Object.keys(physicalCounts).length}</span>
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-400 text-xs">جاري تحميل بيانات المخزون...</div>
        ) : filteredItems.length === 0 ? (
          <div className="py-16 text-center bg-slate-900/50 border border-white/5 rounded-3xl text-slate-400 text-xs">
            لا توجد أصناف تطابق البحث.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-3xl border border-white/10 bg-slate-900/60 shadow-xl">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-950/80 border-b border-white/10 text-slate-400 font-bold">
                <tr>
                  <th className="p-3.5">الصنف والمواصفات</th>
                  <th className="p-3.5">الباركود</th>
                  <th className="p-3.5">الرصيد بالنظام</th>
                  <th className="p-3.5">الكمية المفحوصة فعلياً</th>
                  <th className="p-3.5">الفارق (عجز / فائض)</th>
                  <th className="p-3.5">ملاحظات الفاحص</th>
                  <th className="p-3.5 text-center">إجراء الاعتماد</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-medium text-slate-200">
                {filteredItems.slice(0, 50).map((item) => {
                  const hasAudit = physicalCounts[item.id] !== undefined;
                  const physical = hasAudit ? physicalCounts[item.id] : item.stock;
                  const diff = physical - item.stock;

                  return (
                    <tr 
                      key={item.id} 
                      className={`hover:bg-white/[0.02] transition-colors ${
                        hasAudit ? 'bg-cyan-500/[0.04]' : ''
                      }`}
                    >
                      <td className="p-3.5 font-bold text-white">
                        <div>{item.name}</div>
                        <div className="text-[10px] text-slate-400">{item.category} {item.model ? `| ${item.model}` : ''}</div>
                      </td>
                      <td className="p-3.5 text-slate-300 font-mono text-[11px]">
                        {item.barcode || 'بدون باركود'}
                      </td>
                      <td className="p-3.5 font-mono font-bold text-slate-300">
                        {item.stock}
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => adjustCount(item.id, -1)}
                            className="w-7 h-7 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg flex items-center justify-center font-black cursor-pointer"
                          >
                            <Minus size={12} />
                          </button>
                          <input
                            type="number"
                            min={0}
                            value={physicalCounts[item.id] !== undefined ? physicalCounts[item.id] : ''}
                            onChange={(e) => {
                              const val = e.target.value === '' ? 0 : Number(e.target.value);
                              setPhysicalCounts(prev => ({ ...prev, [item.id]: val }));
                            }}
                            placeholder={String(item.stock)}
                            className="w-16 bg-slate-950 border border-slate-700 rounded-lg py-1 px-2 text-center font-mono font-black text-white text-xs outline-none focus:border-cyan-400"
                          />
                          <button
                            type="button"
                            onClick={() => adjustCount(item.id, 1)}
                            className="w-7 h-7 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg flex items-center justify-center font-black cursor-pointer"
                          >
                            <Plus size={12} />
                          </button>
                        </div>
                      </td>
                      <td className="p-3.5 font-mono font-black">
                        {hasAudit ? (
                          diff === 0 ? (
                            <span className="text-emerald-400 font-bold">مطابق (0) ✅</span>
                          ) : diff > 0 ? (
                            <span className="text-cyan-400 font-bold">+{diff} (فائض)</span>
                          ) : (
                            <span className="text-rose-400 font-bold">{diff} (عجز ⚠️)</span>
                          )
                        ) : (
                          <span className="text-slate-500 font-normal">لم يُفحص</span>
                        )}
                      </td>
                      <td className="p-3.5">
                        <input
                          type="text"
                          value={discrepancyNotes[item.id] || ''}
                          onChange={(e) => setDiscrepancyNotes(prev => ({ ...prev, [item.id]: e.target.value }))}
                          placeholder="ملاحظة..."
                          className="w-28 bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-[11px] text-slate-300 outline-none"
                        />
                      </td>
                      <td className="p-3.5 text-center">
                        <button
                          type="button"
                          disabled={!hasAudit || isSaving}
                          onClick={() => handleCommitMatching(item.id)}
                          className="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold rounded-xl text-[11px] shadow-sm disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition-all"
                        >
                          اعتماد المطابقة
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default WarehouseBarcodeMatchingSection;

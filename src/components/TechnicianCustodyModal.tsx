import React, { useState, useEffect } from 'react';
import { 
  Wrench, 
  User, 
  Package, 
  ArrowRightLeft, 
  Plus, 
  CheckCircle2, 
  X, 
  DollarSign, 
  TrendingUp, 
  ShieldCheck, 
  Percent, 
  RotateCcw,
  Sparkles,
  Calculator
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile, InventoryItem, TechnicianCustodyItem } from '../types';
import { 
  calculateCommissionOnLabor, 
  issuePartCustody, 
  returnPartToInventory, 
  getTechnicianActiveCustody 
} from '../services/hybridInvoiceService';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';

interface TechnicianCustodyModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownerId: string;
  shopId?: string;
  engineers?: UserProfile[];
  inventory?: InventoryItem[];
}

export default function TechnicianCustodyModal({
  isOpen,
  onClose,
  ownerId = 'master',
  shopId = '',
  engineers = [],
  inventory = []
}: TechnicianCustodyModalProps) {
  const [internalEngineers, setInternalEngineers] = useState<UserProfile[]>(() => 
    Array.isArray(engineers) ? engineers : []
  );
  const [internalInventory, setInternalInventory] = useState<InventoryItem[]>(() => 
    Array.isArray(inventory) ? inventory : []
  );
  const [selectedTech, setSelectedTech] = useState<UserProfile | null>(() => {
    if (Array.isArray(engineers) && engineers.length > 0 && engineers[0]) {
      return engineers[0];
    }
    return null;
  });
  const [custodyItems, setCustodyItems] = useState<TechnicianCustodyItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);

  // Issue Part Form
  const [selectedPartId, setSelectedPartId] = useState('');
  const [issueQty, setIssueQty] = useState(1);
  const [issueNotes, setIssueNotes] = useState('');

  // Interactive Live Commission Calculator for "فصل تكلفة القطعة عن صافي أجر اليد"
  const [simPartCost, setSimPartCost] = useState<number>(30);
  const [simRetailPrice, setSimRetailPrice] = useState<number>(35);
  const [simLaborFee, setSimLaborFee] = useState<number>(20);
  const [simTechPercent, setSimTechPercent] = useState<number>(40);

  // Sync or fetch engineers list
  useEffect(() => {
    if (Array.isArray(engineers) && engineers.length > 0) {
      setInternalEngineers(engineers);
      if (!selectedTech && engineers[0]) {
        setSelectedTech(engineers[0]);
      }
      return;
    }

    if (!isOpen || !ownerId) return;

    const qUsers = query(collection(db, 'users'), where('ownerId', '==', ownerId));
    const unsub = onSnapshot(qUsers, (snap) => {
      const uList = snap.docs.map(d => ({ uid: d.id, id: d.id, ...d.data() } as UserProfile));
      const filtered = uList.filter(u => 
        ['technician', 'engineer', 'maintenance', 'employee', 'cashier'].includes((u.role || '').toLowerCase()) ||
        !u.role || u.role === 'user'
      );
      const finalTechs = filtered.length > 0 ? filtered : uList;
      setInternalEngineers(finalTechs);
      if (finalTechs.length > 0 && !selectedTech && finalTechs[0]) {
        setSelectedTech(finalTechs[0]);
      }
    }, (err) => console.warn('Technician fallback listener notice:', err));

    return () => unsub();
  }, [isOpen, ownerId, engineers]);

  // Sync or fetch inventory list
  useEffect(() => {
    if (Array.isArray(inventory) && inventory.length > 0) {
      setInternalInventory(inventory);
      return;
    }

    if (!isOpen || !ownerId) return;

    const qInv = query(collection(db, 'inventory'), where('ownerId', '==', ownerId));
    const unsub = onSnapshot(qInv, (snap) => {
      const invList = snap.docs.map(d => ({ id: d.id, ...d.data() } as InventoryItem));
      setInternalInventory(invList);
    }, (err) => console.warn('Inventory fallback listener notice:', err));

    return () => unsub();
  }, [isOpen, ownerId, inventory]);

  // Real-time listener for technician custody items
  useEffect(() => {
    if (!isOpen || !ownerId) return;

    const effectiveTechId = selectedTech?.uid || (selectedTech as any)?.id;

    let q = query(
      collection(db, 'technician_custody'),
      where('ownerId', '==', ownerId),
      where('status', '==', 'in_custody')
    );

    if (effectiveTechId) {
      q = query(q, where('technicianId', '==', effectiveTechId));
    }

    const unsub = onSnapshot(q, (snapshot) => {
      const items = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as TechnicianCustodyItem));
      setCustodyItems(items);
    }, (err) => {
      console.warn('Custody snapshot notice:', err);
    });

    return () => unsub();
  }, [isOpen, ownerId, selectedTech]);

  if (!isOpen) return null;

  const simResult = calculateCommissionOnLabor({
    partCost: simPartCost,
    partRetailPrice: simRetailPrice,
    laborFee: simLaborFee,
    commissionPercent: simTechPercent
  });

  const sparePartsList = (internalInventory || []).filter(i => {
    const cat = String(i.category || '').toLowerCase();
    const name = String(i.name || '').toLowerCase();
    return cat.includes('قطع') || cat.includes('غيار') || cat.includes('spare') || 
           name.includes('شاشة') || name.includes('بطارية') || name.includes('كاميرا') || name.includes('فلاتة');
  });

  const handleIssuePart = async () => {
    if (!selectedTech) {
      alert('⚠️ يرجى اختيار الفني أولاً');
      return;
    }
    const part = (internalInventory || []).find(i => i.id === selectedPartId);
    if (!part) {
      alert('⚠️ يرجى اختيار قطعة الغيار المراد صرفها');
      return;
    }

    try {
      setLoading(true);
      await issuePartCustody({
        ownerId,
        shopId,
        technicianId: selectedTech.uid || (selectedTech as any)?.id || '',
        technicianName: selectedTech.fullName || selectedTech.username || 'فني صيانة',
        partId: part.id,
        partName: part.name,
        partCost: part.cost || 0,
        partRetailPrice: part.price || 0,
        quantity: issueQty,
        notes: issueNotes
      });

      alert(`✅ تم صرف ${issueQty} قطعة (${part.name}) في عهدة الفني بنجاح!`);
      setIsIssueModalOpen(false);
      setSelectedPartId('');
      setIssueQty(1);
      setIssueNotes('');
    } catch (err: any) {
      alert('❌ فشل صرف العهدة: ' + (err.message || 'خطأ'));
    } finally {
      setLoading(false);
    }
  };

  const handleReturnCustody = async (item: TechnicianCustodyItem) => {
    if (!window.confirm(`هل أنت متأكد من استرجاع قطعة (${item.partName}) من عهدة الفني إلى المستودع؟`)) {
      return;
    }
    try {
      await returnPartToInventory({
        custodyId: item.id,
        ownerId,
        partId: item.partId,
        quantity: item.quantity
      });
      alert('✅ تم إرجاع القطعة من العهدة إلى المستودع العام بنجاح');
    } catch (err: any) {
      alert('❌ فشل إرجاع العهدة: ' + (err.message || 'خطأ'));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-5xl bg-white dark:bg-navy-900 border border-gold-500/30 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col"
        dir="rtl"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-navy-950 via-navy-900 to-navy-950 text-white border-b border-gold-500/30 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-gold-500/20 text-gold-400 border border-gold-500/40 shadow-inner">
              <Wrench className="w-6 h-6 text-gold-400" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-tight text-white flex items-center gap-2">
                نظام عهد الفنيين وفصل تكلفة القطعة عن صافي أجر اليد
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono border border-emerald-500/30">
                  Labor Net Commission Guard
                </span>
              </h3>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                تتبع قطع الغيار المسحوبة للورشة واحتساب عمولات الفنيين على شغل اليد فقط دون تكلفة القطعة
              </p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Top Technician Selector Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-navy-800/60 border border-slate-200 dark:border-navy-700">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-gold-500" />
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">اختر الفني / المهندس:</span>
              <div className="flex gap-1.5 overflow-x-auto">
                {(internalEngineers || []).map((tech) => {
                  const techKey = tech.uid || (tech as any).id || String(tech.username || Math.random());
                  const isCurrent = (selectedTech?.uid && selectedTech.uid === tech.uid) || 
                                    ((selectedTech as any)?.id && (selectedTech as any).id === (tech as any).id);
                  return (
                    <button
                      key={techKey}
                      type="button"
                      onClick={() => setSelectedTech(tech)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${isCurrent ? 'bg-gold-500 text-navy-950 shadow-sm' : 'bg-white dark:bg-navy-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-navy-700'}`}
                    >
                      {tech.fullName || tech.username || 'فني'}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsIssueModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gold-500 hover:bg-gold-600 text-navy-950 font-black text-xs transition-all shadow-md shadow-gold-500/20"
            >
              <Plus size={16} />
              <span>صرف قطعة جديدة لعهدة الفني</span>
            </button>
          </div>

          {/* Golden Rule Showcase & Interactive Live Simulator */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-navy-950 via-navy-900 to-navy-950 border border-gold-500/30 text-white space-y-4">
            <div className="flex items-center justify-between border-b border-gold-500/20 pb-3">
              <div className="flex items-center gap-2 text-gold-400">
                <Calculator className="w-5 h-5 text-gold-400" />
                <span className="text-sm font-black">
                  معادلة المحور الصارمة: فصل تكلفة القطعة عن صافي أجر اليد
                </span>
              </div>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-gold-500/20 text-gold-300 font-bold border border-gold-500/30">
                حماية رأس المال 100%
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed font-medium">
              العمولة المئوية للفني تُحسب <strong>حصراً على أجر اليد الصافي (تركيب / صيانة)</strong>. أما تكلفة القطعة فتُعزل بالكامل لتعود إلى رأس مال المستودع، ولا تدخل نهائياً في وعاء نسبة الموظف لضمان عدم استنزاف أرباح المتجر.
            </p>

            {/* Live Interactive Simulator Fields */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <label className="block text-[10px] font-bold text-slate-400 mb-1">
                  1. تكلفة القطعة من المورد (رأس المال)
                </label>
                <input 
                  type="number" 
                  value={simPartCost}
                  onChange={(e) => setSimPartCost(Number(e.target.value))}
                  className="w-full bg-transparent text-sm font-black text-gold-400 outline-none font-mono"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <label className="block text-[10px] font-bold text-slate-400 mb-1">
                  2. سعر القطعة للزبون
                </label>
                <input 
                  type="number" 
                  value={simRetailPrice}
                  onChange={(e) => setSimRetailPrice(Number(e.target.value))}
                  className="w-full bg-transparent text-sm font-black text-white outline-none font-mono"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <label className="block text-[10px] font-bold text-slate-400 mb-1">
                  3. صافي أجر اليد (شغل الفني)
                </label>
                <input 
                  type="number" 
                  value={simLaborFee}
                  onChange={(e) => setSimLaborFee(Number(e.target.value))}
                  className="w-full bg-transparent text-sm font-black text-emerald-400 outline-none font-mono"
                />
              </div>

              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <label className="block text-[10px] font-bold text-slate-400 mb-1">
                  4. نسبة عمولة الفني (%)
                </label>
                <input 
                  type="number" 
                  value={simTechPercent}
                  onChange={(e) => setSimTechPercent(Number(e.target.value))}
                  className="w-full bg-transparent text-sm font-black text-purple-400 outline-none font-mono"
                />
              </div>
            </div>

            {/* Calculations Breakdown Result */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl bg-black/40 border border-gold-500/20 text-center">
              <div>
                <span className="block text-[10px] text-slate-400 font-bold">إجمالي فاتورة الزبون</span>
                <span className="text-base font-black text-white font-mono">
                  {simResult.totalCustomerCharged.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-purple-300 font-bold">
                  عمولة الفني (على أجر اليد فقط)
                </span>
                <span className="text-base font-black text-purple-400 font-mono">
                  +{simResult.technicianCommission.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-emerald-300 font-bold">صافي أرباح المحل</span>
                <span className="text-base font-black text-emerald-400 font-mono">
                  +{simResult.totalShopRevenue.toLocaleString()}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-gold-300 font-bold">رأس مال المخزن المسترد</span>
                <span className="text-base font-black text-gold-400 font-mono">
                  {simResult.partCost.toLocaleString()}
                </span>
              </div>
            </div>
          </div>

          {/* Section 2: Active Custody Items for Selected Tech */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-navy-900 dark:text-white flex items-center gap-2">
                <Package className="w-4 h-4 text-gold-500" />
                القطع المتواجدة حالياً في عهدة ({selectedTech?.fullName || selectedTech?.username || 'الفني'}): ({custodyItems.length})
              </span>
              <span className="text-[11px] font-bold text-slate-500">
                إجمالي تكلفة العهدة: {custodyItems.reduce((sum, it) => sum + ((Number(it?.partCost) || 0) * (Number(it?.quantity) || 0)), 0).toLocaleString()}
              </span>
            </div>

            {custodyItems.length === 0 ? (
              <div className="text-center py-10 bg-slate-50 dark:bg-navy-800/40 rounded-2xl border border-dashed border-slate-200 dark:border-navy-700">
                <Package className="w-10 h-10 text-slate-400 mx-auto mb-2 opacity-50" />
                <p className="text-xs font-bold text-slate-500">لا توجد قطع غيار مسجلة في عهدة هذا الفني حالياً.</p>
                <p className="text-[11px] text-slate-400 mt-1">يمكنك صرف قطع من المستودع لتظهر هنا وتُخصم تلقائياً عند تركيبها للزبون.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {custodyItems.map((item) => (
                  <div 
                    key={item.id} 
                    className="p-3.5 rounded-2xl bg-white dark:bg-navy-800 border border-slate-200 dark:border-navy-750 shadow-sm space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <h4 className="text-xs font-black text-slate-900 dark:text-white truncate">
                          {item.partName}
                        </h4>
                        <span className="text-[10px] text-slate-400 font-mono">
                          الكمية بالعهدة: <strong className="text-gold-500">{item.quantity}</strong>
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleReturnCustody(item)}
                        className="p-1.5 text-slate-400 hover:text-amber-500 hover:bg-amber-500/10 rounded-lg transition-colors cursor-pointer"
                        title="إرجاع القطعة للمستودع"
                      >
                        <RotateCcw size={16} />
                      </button>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-navy-700 text-[11px] font-bold">
                      <span className="text-slate-500">التكلفة المحجوزة:</span>
                      <span className="text-gold-500 font-mono font-black">
                        {(item.partCost * item.quantity).toLocaleString()}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-medium">
                      <span>تاريخ الصرف:</span>
                      <span>
                        {item.issuedAt?.seconds ? new Date(item.issuedAt.seconds * 1000).toLocaleDateString('ar-YE') : 'اليوم'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 bg-slate-50 dark:bg-navy-950 border-t border-slate-200 dark:border-navy-800 flex items-center justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-navy-800 hover:bg-navy-700 text-white font-bold text-xs transition-colors"
          >
            إغلاق
          </button>
        </div>
      </motion.div>

      {/* Sub-modal: Issue Part to Custody */}
      {isIssueModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
          <div className="w-full max-w-md bg-white dark:bg-navy-900 border border-gold-500/30 rounded-2xl p-5 shadow-2xl space-y-4" dir="rtl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-navy-800 pb-2">
              <h4 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Plus size={16} className="text-gold-500" />
                صرف قطعة غيار لعهدة الفني
              </h4>
              <button 
                type="button" 
                onClick={() => setIsIssueModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  اختر قطعة الغيار من المستودع *
                </label>
                <select
                  value={selectedPartId}
                  onChange={(e) => setSelectedPartId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-700 rounded-xl outline-none focus:border-gold-500 text-slate-900 dark:text-white"
                >
                  <option value="">-- اختر الصنف --</option>
                  {(sparePartsList.length > 0 ? sparePartsList : (internalInventory || [])).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} (المتوفر: {p.stock}) - تكلفة: {p.cost}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  الكمية المراد صرفها
                </label>
                <input
                  type="number"
                  min="1"
                  value={issueQty}
                  onChange={(e) => setIssueQty(Math.max(1, Number(e.target.value)))}
                  className="w-full px-3 py-2 text-xs font-bold bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-700 rounded-xl outline-none focus:border-gold-500 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">
                  ملاحظات الصرف (اختياري)
                </label>
                <input
                  type="text"
                  value={issueNotes}
                  onChange={(e) => setIssueNotes(e.target.value)}
                  placeholder="مثال: لعمل صيانة شاشات ايفون"
                  className="w-full px-3 py-2 text-xs font-bold bg-slate-50 dark:bg-navy-800 border border-slate-200 dark:border-navy-700 rounded-xl outline-none focus:border-gold-500 text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-navy-800">
              <button
                type="button"
                onClick={() => setIsIssueModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-navy-800"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleIssuePart}
                disabled={loading}
                className="px-5 py-2 rounded-xl bg-gold-500 hover:bg-gold-600 text-navy-950 font-black text-xs shadow-md shadow-gold-500/20 disabled:opacity-50"
              >
                {loading ? 'جاري الصرف...' : 'تأكيد الصرف'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

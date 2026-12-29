import React, { useState, useEffect } from 'react';
import { 
  X, 
  RotateCcw, 
  Layers, 
  Truck, 
  CheckCircle2, 
  AlertTriangle, 
  Search, 
  Plus, 
  Trash2, 
  DollarSign, 
  Wrench, 
  Share2, 
  FileText, 
  Barcode, 
  Building2, 
  User, 
  ShieldAlert, 
  Calendar, 
  ArrowRight, 
  Check, 
  Clock, 
  ExternalLink,
  ChevronDown,
  Sparkles
} from 'lucide-react';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  orderBy,
  doc,
  updateDoc,
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../../firebase';
import { UserProfile, InventoryItem } from '../../types';
import { 
  B2BReturnInvoice, 
  b2bRecursiveReturnEngine, 
  LossBurdenParty, 
  ReturnPipelineStage 
} from '../../services/b2bRecursiveReturnEngine';
import { motion, AnimatePresence } from 'motion/react';

interface RecursiveB2BReturnModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  initialItems?: any[];
}

export default function RecursiveB2BReturnModal({
  isOpen,
  onClose,
  profile,
  initialItems = []
}: RecursiveB2BReturnModalProps) {
  // Navigation inside the B2B Return Engine Modal
  const [activeTab, setActiveTab] = useState<'decompose_create' | 'pipeline_invoices' | 'inspection_station' | 'manager_decision'>('decompose_create');

  // Damaged & Scrap items list loaded from DB
  const [damagedInventory, setDamagedInventory] = useState<any[]>([]);
  const [suppliersList, setSuppliersList] = useState<any[]>([]);
  const [deliveryDrivers, setDeliveryDrivers] = useState<UserProfile[]>([]);
  const [b2bInvoices, setB2bInvoices] = useState<B2BReturnInvoice[]>([]);

  // Selection for decomposition
  const [selectedItemsMap, setSelectedItemsMap] = useState<Record<string, {
    item: any;
    quantity: number;
    defectReason: string;
    supplierId: string;
    supplierName: string;
  }>>({});

  const [searchTerm, setSearchTerm] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Active item for inspection or decision
  const [targetInvoice, setTargetInvoice] = useState<B2BReturnInvoice | null>(null);

  // Inspection form state
  const [inspectionData, setInspectionData] = useState({
    technicianName: profile?.name || 'فني مستودع المورد',
    generalStatus: 'all_matched' as 'all_matched' | 'partial_defect' | 'rejected_mismatch',
    notes: 'تمت مطابقة الباركود والسيريال مع فاتورة الشراء الأصلية ووجد عيب مصنعي في اللوحة الإلكترونية'
  });

  // Manager Decision Form State (5 options)
  const [decisionData, setDecisionData] = useState({
    decisionType: 'accept_credit' as 'accept_credit' | 'instant_replace' | 'routed_to_repair' | 'reject_return' | 'suspend_escalate',
    notes: '',
    creditedAmount: 0,
    repairCost: 0,
    repairPartsCost: 0,
    repairChargedTo: 'supplier' as 'customer' | 'store' | 'supplier',
    escalationBurden: 'intermediary_merchant' as LossBurdenParty,
    firstSupplierId: '',
    firstSupplierName: 'المستورد العام / الوكيل الحصري'
  });

  // Temporary Loan Attachment Form
  const [showLoanModal, setShowLoanModal] = useState(false);
  const [loanFormData, setLoanFormData] = useState({
    replacementProductId: '',
    replacementProductName: '',
    loanQuantity: 1,
    loanValue: 0,
    assignedCustomerName: '',
    assignedCustomerPhone: '',
    notes: ''
  });

  // Load damaged items and suppliers
  useEffect(() => {
    if (!profile?.ownerId || !isOpen) return;

    // 1. Fetch damaged records
    const qDamaged = query(
      collection(db, 'damaged_items'),
      where('ownerId', '==', profile.ownerId)
    );
    const unsubDamaged = onSnapshot(qDamaged, (snap) => {
      const records = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setDamagedInventory(records);
    });

    // 2. Fetch suppliers
    const qSuppliers = query(
      collection(db, 'suppliers'),
      where('ownerId', '==', profile.ownerId)
    );
    const unsubSup = onSnapshot(qSuppliers, (snap) => {
      setSuppliersList(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    });

    // 3. Fetch drivers/delivery agents
    const qDrivers = query(
      collection(db, 'users'),
      where('ownerId', '==', profile.ownerId)
    );
    const unsubDrivers = onSnapshot(qDrivers, (snap) => {
      const users = snap.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile));
      const drivers = users.filter(u => u.role === 'driver' || (u as any).jobTitle?.includes('توصيل') || (u as any).jobTitle?.includes('سائق'));
      setDeliveryDrivers(drivers.length > 0 ? drivers : users);
    });

    // 4. Fetch B2B return invoices
    const qInvoices = query(
      collection(db, 'b2b_return_invoices'),
      orderBy('createdAt', 'desc')
    );
    const unsubInvoices = onSnapshot(qInvoices, (snap) => {
      const allInvs = snap.docs.map(d => ({ id: d.id, ...d.data() } as B2BReturnInvoice));
      // Filter for this store either as sender or target supplier
      const filtered = allInvs.filter(inv => 
        inv.senderStoreId === profile.ownerId || 
        inv.targetSupplierId === profile.ownerId ||
        profile.role === 'superadmin'
      );
      setB2bInvoices(filtered);
    });

    return () => {
      unsubDamaged();
      unsubSup();
      unsubDrivers();
      unsubInvoices();
    };
  }, [profile, isOpen]);

  // Handle toggling items from damaged inventory
  const handleToggleItem = (item: any) => {
    setSelectedItemsMap(prev => {
      const next = { ...prev };
      if (next[item.id]) {
        delete next[item.id];
      } else {
        // Try finding supplier name
        const matchedSup = suppliersList.find(s => s.id === item.supplierId || s.name === item.supplierName);
        next[item.id] = {
          item,
          quantity: Math.min(item.quantity || 1, 1),
          defectReason: item.reason || 'عيب مصنعي / تلف غير مستعمل',
          supplierId: item.supplierId || matchedSup?.id || 'sup_general',
          supplierName: item.supplierName || matchedSup?.name || 'مورد غير محدد'
        };
      }
      return next;
    });
  };

  // Live decomposition breakdown preview
  const decompositionBreakdown = Object.values(selectedItemsMap).reduce((acc, curr) => {
    const key = curr.supplierId || 'unknown';
    if (!acc[key]) {
      acc[key] = {
        supplierId: curr.supplierId,
        supplierName: curr.supplierName,
        itemsCount: 0,
        totalQuantity: 0,
        estimatedTotal: 0,
        items: []
      };
    }
    const cost = Number(curr.item.costPrice || curr.item.unitPrice || 0);
    acc[key].itemsCount += 1;
    acc[key].totalQuantity += curr.quantity;
    acc[key].estimatedTotal += curr.quantity * cost;
    acc[key].items.push(curr);
    return acc;
  }, {} as Record<string, any>);

  // Execute decomposition & generation of independent supplier return invoices
  const handleExecuteDecomposition = async () => {
    if (!profile) return;
    const selectedList = Object.values(selectedItemsMap);
    if (selectedList.length === 0) {
      setStatusMessage({ type: 'error', text: 'يرجى اختيار صنف واحد على الأقل من مخزن التوالف للتفكيك' });
      return;
    }

    try {
      setIsProcessing(true);
      setStatusMessage(null);

      const itemsForEngine = selectedList.map(entry => ({
        productId: entry.item.productId || entry.item.id,
        productName: entry.item.productName || entry.item.name,
        barcode: entry.item.barcode || '',
        quantity: entry.quantity,
        unitCost: Number(entry.item.costPrice || entry.item.unitPrice || 0),
        supplierId: entry.supplierId,
        supplierName: entry.supplierName,
        defectReason: entry.defectReason,
        sourceWarehouse: 'damaged' as const
      }));

      const res = await b2bRecursiveReturnEngine.decomposeAndCreateReturnInvoices({
        senderProfile: profile,
        selectedItems: itemsForEngine,
        deliveryFeePerSupplier: 1500,
        deliveryFeePaidBy: 'sender'
      });

      if (res.success) {
        setStatusMessage({
          type: 'success',
          text: `🎉 تم بنجاح تفكيك الأصناف وتوليد ${res.generatedInvoices.length} فاتورة مرتجع مستقلة مع باركود استلام لكل مورد!`
        });
        setSelectedItemsMap({});
        setActiveTab('pipeline_invoices');
      } else {
        setStatusMessage({ type: 'error', text: res.error || 'حدث خطأ أثناء تفكيك المرتجعات' });
      }
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message });
    } finally {
      setIsProcessing(false);
      setTimeout(() => setStatusMessage(null), 5000);
    }
  };

  // Driver Assignment for dispatch
  const handleAssignDriver = async (invoiceId: string, driverUid: string) => {
    const driver = deliveryDrivers.find(d => d.uid === driverUid);
    if (!driver) return;
    await b2bRecursiveReturnEngine.assignDeliveryAgent(invoiceId, {
      uid: driver.uid,
      name: driver.name || 'عامل التوصيل',
      phone: (driver as any).phone || ''
    });
    setStatusMessage({ type: 'success', text: `تم تعيين السائق (${driver.name}) وبدء النقل اللوجستي للمورد.` });
    setTimeout(() => setStatusMessage(null), 3000);
  };

  // Submit Inspection
  const handleSubmitInspection = async () => {
    if (!targetInvoice) return;
    try {
      setIsProcessing(true);
      const res = await b2bRecursiveReturnEngine.submitSupplierInspection(targetInvoice.id, {
        technicianName: inspectionData.technicianName,
        generalStatus: inspectionData.generalStatus,
        notes: inspectionData.notes
      });
      if (res.success) {
        setStatusMessage({ type: 'success', text: 'تم بنجاح تدوين التقرير الفني ونقله لمدير المورد للاختيار المحاسبي.' });
        setActiveTab('manager_decision');
      }
    } finally {
      setIsProcessing(false);
      setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  // Submit Manager Decision
  const handleExecuteManagerDecision = async () => {
    if (!targetInvoice) return;
    try {
      setIsProcessing(true);
      const res = await b2bRecursiveReturnEngine.executeSupplierManagerDecision(targetInvoice, {
        decisionType: decisionData.decisionType,
        decidedByName: profile?.name || 'مدير حسابات المورد',
        notes: decisionData.notes,
        creditedAmount: decisionData.creditedAmount || targetInvoice.totalAmount,
        repairCost: decisionData.repairCost,
        repairPartsCost: decisionData.repairPartsCost,
        repairChargedTo: decisionData.repairChargedTo,
        escalationBurden: decisionData.escalationBurden,
        firstSupplierId: decisionData.firstSupplierId,
        firstSupplierName: decisionData.firstSupplierName
      });

      if (res.success) {
        setStatusMessage({ type: 'success', text: res.message });
        setTargetInvoice(null);
        setActiveTab('pipeline_invoices');
      } else {
        setStatusMessage({ type: 'error', text: res.error || 'فشل في تطبيق القرار' });
      }
    } finally {
      setIsProcessing(false);
      setTimeout(() => setStatusMessage(null), 4000);
    }
  };

  // Attach Temporary Loan
  const handleAttachLoan = async () => {
    if (!targetInvoice) return;
    try {
      setIsProcessing(true);
      const res = await b2bRecursiveReturnEngine.attachTemporaryLoanToReturn(targetInvoice.id, {
        replacementProductId: loanFormData.replacementProductId || 'temp_prod_1',
        replacementProductName: loanFormData.replacementProductName,
        loanQuantity: Number(loanFormData.loanQuantity) || 1,
        loanValue: Number(loanFormData.loanValue) || 0,
        assignedCustomerName: loanFormData.assignedCustomerName,
        assignedCustomerPhone: loanFormData.assignedCustomerPhone,
        notes: loanFormData.notes
      });
      if (res.success) {
        setStatusMessage({ type: 'success', text: 'تم ربط البضاعة البديلة المؤقتة بسند الأمانة بنجاح.' });
        setShowLoanModal(false);
      }
    } finally {
      setIsProcessing(false);
      setTimeout(() => setStatusMessage(null), 3000);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/80 backdrop-blur-md overflow-y-auto">
      <div 
        className="w-full max-w-6xl bg-navy-900 border border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh] text-right" 
        dir="rtl"
      >
        {/* Modal Top Header */}
        <div className="p-6 bg-gradient-to-r from-navy-950 via-slate-900 to-navy-950 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-amber-500/20 text-amber-400 rounded-2xl border border-amber-500/30">
              <RotateCcw size={28} className="animate-spin-slow" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 rounded-full">
                  PHASE 2 - RECURSIVE ENGINE
                </span>
                <h3 className="text-xl font-black text-white">منظومة المرتجعات الهرمية B2B واللوجستيات العكسية</h3>
              </div>
              <p className="text-xs text-gray-400 font-bold mt-1">
                تفكيك التوالف آلياً حسب المورد الأصلي | تتبع النقل اللوجستي | الفحص الفني | القرارات المحاسبية الخمسة | معالجة البديل المؤقت
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2.5 text-gray-400 hover:text-white hover:bg-white/5 rounded-2xl transition-all"
          >
            <X size={20} />
          </button>
        </div>

        {/* Global Navigation Tabs */}
        <div className="px-6 pt-3 bg-navy-950/60 border-b border-white/5 flex gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveTab('decompose_create')}
            className={`px-4 py-2.5 rounded-t-xl font-black text-xs transition-all flex items-center gap-2 ${
              activeTab === 'decompose_create' 
                ? 'bg-amber-500 text-navy-950 shadow-lg' 
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Layers size={14} />
            1. تفكيك التوالف وتوليد فواتير الموردين ({Object.keys(selectedItemsMap).length})
          </button>

          <button
            onClick={() => setActiveTab('pipeline_invoices')}
            className={`px-4 py-2.5 rounded-t-xl font-black text-xs transition-all flex items-center gap-2 ${
              activeTab === 'pipeline_invoices' 
                ? 'bg-amber-500 text-navy-950 shadow-lg' 
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Truck size={14} />
            2. مسار فواتير المرتجعات والتوصيل ({b2bInvoices.length})
          </button>

          <button
            onClick={() => setActiveTab('inspection_station')}
            className={`px-4 py-2.5 rounded-t-xl font-black text-xs transition-all flex items-center gap-2 ${
              activeTab === 'inspection_station' 
                ? 'bg-amber-500 text-navy-950 shadow-lg' 
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Wrench size={14} />
            3. محطة فحص ومطابقة مستودع المورد
          </button>

          <button
            onClick={() => setActiveTab('manager_decision')}
            className={`px-4 py-2.5 rounded-t-xl font-black text-xs transition-all flex items-center gap-2 ${
              activeTab === 'manager_decision' 
                ? 'bg-amber-500 text-navy-950 shadow-lg' 
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <DollarSign size={14} />
            4. قرارات مدير المورد المحاسبية الـ 5
          </button>
        </div>

        {/* Status Toast */}
        {statusMessage && (
          <div className={`mx-6 mt-4 p-3 rounded-2xl text-xs font-bold text-center flex items-center justify-center gap-2 ${
            statusMessage.type === 'success' 
              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
              : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
          }`}>
            {statusMessage.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
            {statusMessage.text}
          </div>
        )}

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">

          {/* ========================================================================= */}
          {/* TAB 1: DECOMPOSE & CREATE B2B RETURN INVOICES */}
          {/* ========================================================================= */}
          {activeTab === 'decompose_create' && (
            <div className="space-y-6">
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-black text-amber-400 flex items-center gap-2">
                    <Sparkles size={16} />
                    محرك التفكيك الذكي وتوزيع المرتجعات حسب مصادر الشراء
                  </h4>
                  <p className="text-[11px] text-gray-300 font-medium mt-1">
                    حدد المنتجات المعيبة من مخزن التوالف/المرتجعات. وسيقوم النظام تلقائياً بفرز كل صنف وإصدار فاتورة مرتجع B2B مستقلة ومخصصة لمورده الأصلي!
                  </p>
                </div>
                <div className="text-left font-mono">
                  <span className="text-xs text-gray-400">الأصناف المحددة</span>
                  <p className="text-xl font-black text-white">{Object.keys(selectedItemsMap).length} أصناف</p>
                </div>
              </div>

              {/* Damaged Warehouse Inventory Table */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Left: Damaged items picker (2 Cols) */}
                <div className="lg:col-span-2 space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="relative flex-1">
                      <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                      <input 
                        type="text" 
                        placeholder="ابحث باسم الصنف التالف أو الباركود..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pr-10 pl-3 py-2.5 bg-navy-950 border border-white/10 rounded-xl text-xs text-white outline-none focus:border-amber-500"
                      />
                    </div>
                    <span className="text-xs text-gray-400 font-bold">
                      المتوفر بتوالف المخزن: {damagedInventory.length} صنف
                    </span>
                  </div>

                  <div className="max-h-[380px] overflow-y-auto space-y-2.5 border border-white/5 rounded-2xl p-2 bg-navy-950/40">
                    {damagedInventory.length === 0 ? (
                      <div className="p-8 text-center text-gray-500 text-xs">
                        لا توجد أصناف في مخزن التوالف حالياً. يمكنك إضافة أصناف جديدة عبر قسم التوالف.
                      </div>
                    ) : (
                      damagedInventory
                        .filter(item => 
                          (item.productName || item.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (item.barcode || '').includes(searchTerm)
                        )
                        .map(item => {
                          const isSelected = !!selectedItemsMap[item.id];
                          const supName = item.supplierName || 'مورد عام';
                          return (
                            <div 
                              key={item.id}
                              onClick={() => handleToggleItem(item)}
                              className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                                isSelected 
                                  ? 'bg-amber-500/10 border-amber-500/40 text-white' 
                                  : 'bg-navy-950/70 border-white/5 hover:border-white/20 text-gray-300'
                              }`}
                            >
                              <div className="flex items-center gap-3">
                                <div className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                                  isSelected ? 'bg-amber-500 border-amber-500 text-navy-950' : 'border-gray-600'
                                }`}>
                                  {isSelected && <Check size={14} />}
                                </div>
                                <div>
                                  <h5 className="text-xs font-black text-white">{item.productName || item.name}</h5>
                                  <div className="flex items-center gap-3 mt-1 text-[10px] text-gray-400">
                                    <span className="font-mono">الباركود: {item.barcode || 'N/A'}</span>
                                    <span>•</span>
                                    <span className="text-amber-400 font-bold">المورد: {supName}</span>
                                    <span>•</span>
                                    <span>الكمية التالفة: {item.quantity || 1}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="text-left font-mono">
                                <span className="text-[10px] text-gray-500">التكلفة للقطعة</span>
                                <p className="text-xs font-bold text-white">{(item.costPrice || item.unitPrice || 0).toLocaleString()} ر.ي</p>
                              </div>
                            </div>
                          );
                        })
                    )}
                  </div>
                </div>

                {/* Right: Live Decomposition Breakdown Box (1 Col) */}
                <div className="bg-navy-950/80 border border-white/10 rounded-2xl p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-3">
                    <h5 className="text-xs font-black text-white border-b border-white/10 pb-2.5 flex items-center justify-between">
                      <span>تفكيك الفواتير التلقائي:</span>
                      <span className="text-[10px] text-amber-400 font-mono">
                        {Object.keys(decompositionBreakdown).length} موردين
                      </span>
                    </h5>

                    {Object.keys(decompositionBreakdown).length === 0 ? (
                      <p className="text-[11px] text-gray-500 text-center py-8">
                        اختر أصنافاً من القائمة على اليمين لرؤية تفكيك الفواتير لكل مورد.
                      </p>
                    ) : (
                      <div className="space-y-3 max-h-[300px] overflow-y-auto">
                        {Object.values(decompositionBreakdown).map((group: any, idx) => (
                          <div key={idx} className="p-3 bg-white/5 border border-white/5 rounded-xl space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                                <Building2 size={13} />
                                {group.supplierName}
                              </span>
                              <span className="text-[9px] bg-amber-500/20 text-amber-300 font-bold px-2 py-0.5 rounded">
                                فاتورة مستقلة
                              </span>
                            </div>

                            <div className="flex items-center justify-between text-[11px] text-gray-300 font-mono">
                              <span>القطع: {group.totalQuantity}</span>
                              <span className="text-emerald-400 font-bold">
                                الإجمالي: {group.estimatedTotal.toLocaleString()} ر.ي
                              </span>
                            </div>

                            <div className="text-[10px] text-gray-400 space-y-1 pt-1 border-t border-white/5">
                              {group.items.map((it: any, i: number) => (
                                <div key={i} className="flex justify-between items-center">
                                  <span className="truncate max-w-[120px]">- {it.item.productName || it.item.name}</span>
                                  <span className="font-mono">x{it.quantity}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    onClick={handleExecuteDecomposition}
                    disabled={isProcessing || Object.keys(selectedItemsMap).length === 0}
                    className="w-full py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-navy-950 font-black rounded-xl text-xs transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-500/20"
                  >
                    {isProcessing ? 'جاري التفكيك والتوليد...' : (
                      <>
                        <Sparkles size={16} />
                        توليد وتفكيك فواتير المرتجع المستقلة 🚀
                      </>
                    )}
                  </button>
                </div>

              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: PIPELINE INVOICES & DRIVER DISPATCH */}
          {/* ========================================================================= */}
          {activeTab === 'pipeline_invoices' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <Truck size={16} className="text-amber-500" />
                  قائمة فواتير المرتجعات B2B ومحطة النقل اللوجستي
                </h4>
                <span className="text-xs text-gray-400 font-bold">
                  إجمالي الفواتير: {b2bInvoices.length}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {b2bInvoices.length === 0 ? (
                  <div className="col-span-2 p-12 text-center text-gray-500 text-xs bg-navy-950/40 rounded-2xl border border-white/5">
                    لا توجد فواتير مرتجعات B2B منشأة حتى الآن.
                  </div>
                ) : (
                  b2bInvoices.map(invoice => {
                    const statusLabels: Record<ReturnPipelineStage, { text: string; color: string }> = {
                      draft_requested: { text: '1. بانتظار استلام السائق', color: 'bg-amber-500/20 text-amber-300' },
                      driver_assigned: { text: '2. تم تعيين السائق وبدء النقل', color: 'bg-blue-500/20 text-blue-300' },
                      in_transit_to_supplier: { text: '3. في الطريق لمستودع المورد', color: 'bg-indigo-500/20 text-indigo-300' },
                      delivered_to_supplier: { text: '4. تم التسليم لمستودع المورد', color: 'bg-teal-500/20 text-teal-300' },
                      inspected_at_supplier: { text: '5. تم الفحص الفني', color: 'bg-purple-500/20 text-purple-300' },
                      manager_decision_pending: { text: '6. بانتظار قرار مدير المورد', color: 'bg-orange-500/20 text-orange-300' },
                      resolved_accepted_credit: { text: 'معتمد: قبول وخصم مالي', color: 'bg-emerald-500/20 text-emerald-300' },
                      resolved_instant_replace: { text: 'معتمد: استبدال فوري بالتجهيز', color: 'bg-cyan-500/20 text-cyan-300' },
                      resolved_routed_to_repair: { text: 'معتمد: محول للصيانة', color: 'bg-yellow-500/20 text-yellow-300' },
                      resolved_rejected_to_buyer: { text: 'مرفوض ومردود للمشتري', color: 'bg-rose-500/20 text-rose-300' },
                      suspended_escalated_chain: { text: 'معلق: مصعد للمستورد الأول', color: 'bg-fuchsia-500/20 text-fuchsia-300' }
                    };

                    const badge = statusLabels[invoice.status] || { text: invoice.status, color: 'bg-gray-500/20 text-gray-300' };

                    return (
                      <div 
                        key={invoice.id}
                        className="bg-navy-950 border border-white/10 rounded-2xl p-5 flex flex-col justify-between space-y-4"
                      >
                        {/* Header */}
                        <div className="flex items-start justify-between border-b border-white/5 pb-3">
                          <div>
                            <span className="text-[10px] font-mono text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded font-bold">
                              #{invoice.returnInvoiceNumber}
                            </span>
                            <h5 className="text-sm font-black text-white mt-1">
                              المورد المستهدف: {invoice.targetSupplierName}
                            </h5>
                            <p className="text-[10px] text-gray-400 font-mono mt-0.5">
                              رمز الطرد الموحد: {invoice.parcelBarcode}
                            </p>
                          </div>
                          <div className="text-left font-mono">
                            <span className={`text-[10px] px-2.5 py-1 rounded-full font-bold ${badge.color}`}>
                              {badge.text}
                            </span>
                            <p className="text-sm font-black text-emerald-400 mt-2">
                              {invoice.totalAmount.toLocaleString()} ر.ي
                            </p>
                          </div>
                        </div>

                        {/* Items Preview */}
                        <div className="space-y-1.5 text-xs text-gray-300 bg-white/5 p-3 rounded-xl max-h-24 overflow-y-auto">
                          {invoice.items.map((it, idx) => (
                            <div key={idx} className="flex justify-between items-center text-[11px]">
                              <span>• {it.productName}</span>
                              <span className="font-mono text-gray-400">x{it.quantity} ({it.unitCost.toLocaleString()} ر.ي)</span>
                            </div>
                          ))}
                        </div>

                        {/* Temporary Loan Notice if exists */}
                        {invoice.temporaryLoan?.hasTemporaryLoan && (
                          <div className="p-2.5 bg-cyan-500/10 border border-cyan-500/20 rounded-xl text-[11px] text-cyan-300 flex items-center justify-between">
                            <span>📦 سند بديل مؤقت: {invoice.temporaryLoan.replacementProductName}</span>
                            <span className="font-mono font-bold">
                              {invoice.temporaryLoan.settlementStatus === 'converted_to_official_debt' 
                                ? '⚠️ تم قيده ديناً' 
                                : invoice.temporaryLoan.settlementStatus === 'loan_cleared_by_approval' 
                                ? '✓ تمت التسوية' 
                                : 'معلق بأمانة'}
                            </span>
                          </div>
                        )}

                        {/* Actions according to stage */}
                        <div className="pt-2 border-t border-white/5 flex flex-wrap gap-2">
                          {invoice.status === 'draft_requested' && (
                            <div className="flex items-center gap-2 w-full">
                              <select 
                                onChange={(e) => handleAssignDriver(invoice.id, e.target.value)}
                                className="flex-1 bg-navy-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-amber-500"
                                defaultValue=""
                              >
                                <option value="" disabled>اختر عامل التوصيل للشحن...</option>
                                {deliveryDrivers.map(d => (
                                  <option key={d.uid} value={d.uid}>{d.name} ({d.role || 'سائق'})</option>
                                ))}
                              </select>
                            </div>
                          )}

                          {(invoice.status === 'driver_assigned' || invoice.status === 'in_transit_to_supplier') && (
                            <button
                              onClick={async () => {
                                await b2bRecursiveReturnEngine.confirmDeliveryToSupplier(invoice.id, {
                                  name: profile?.name || 'مستودع المورد'
                                });
                                setStatusMessage({ type: 'success', text: 'تم تأكيد وصول الشحنة لمستودع المورد بنجاح.' });
                              }}
                              className="w-full py-2 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                            >
                              <CheckCircle2 size={14} />
                              تأكيد استلام وتسليم الطرد لمستودع المورد
                            </button>
                          )}

                          {(invoice.status === 'delivered_to_supplier' || invoice.status === 'inspected_at_supplier') && (
                            <button
                              onClick={() => {
                                setTargetInvoice(invoice);
                                setActiveTab('inspection_station');
                              }}
                              className="flex-1 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
                            >
                              <Wrench size={14} />
                              فحص ومطابقة المرتجع وتدوين التقرير
                            </button>
                          )}

                          {invoice.status === 'manager_decision_pending' && (
                            <button
                              onClick={() => {
                                setTargetInvoice(invoice);
                                setDecisionData(prev => ({
                                  ...prev,
                                  creditedAmount: invoice.totalAmount
                                }));
                                setActiveTab('manager_decision');
                              }}
                              className="flex-1 py-2 bg-amber-500 hover:bg-amber-600 text-navy-950 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-1.5"
                            >
                              <DollarSign size={14} />
                              اتخاذ القرار المحاسبي للمدير (الخيارات الخمسة)
                            </button>
                          )}

                          {/* Button to attach temporary substitute loan */}
                          {!invoice.temporaryLoan?.hasTemporaryLoan && (
                            <button
                              onClick={() => {
                                setTargetInvoice(invoice);
                                setLoanFormData({
                                  replacementProductId: invoice.items[0]?.productId || '',
                                  replacementProductName: invoice.items[0]?.productName || '',
                                  loanQuantity: 1,
                                  loanValue: invoice.totalAmount,
                                  assignedCustomerName: invoice.senderStoreName,
                                  assignedCustomerPhone: invoice.senderPhone || '',
                                  notes: ''
                                });
                                setShowLoanModal(true);
                              }}
                              className="px-3 py-2 bg-white/5 hover:bg-white/10 text-cyan-300 rounded-xl text-xs font-bold transition-all"
                            >
                              + ربط بضاعة بديلة مؤقتة
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: INSPECTION STATION IN SUPPLIER WAREHOUSE */}
          {/* ========================================================================= */}
          {activeTab === 'inspection_station' && (
            <div className="space-y-6">
              <div className="bg-purple-500/10 border border-purple-500/20 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-black text-purple-400 flex items-center gap-2">
                    <Wrench size={16} />
                    محطة فحص ومطابقة المرتجع في مستودع المورد وتدوين التقرير الفني
                  </h4>
                  <p className="text-[11px] text-gray-300 font-medium mt-1">
                    فحص العيب المصنعي، مطابقة السيريال والباركود، والتأكد من شروط الضمان قبل إحالة الفاتورة للإدارة المالية.
                  </p>
                </div>
                {targetInvoice && (
                  <span className="text-xs font-mono font-bold text-white bg-purple-500/20 px-3 py-1 rounded-xl">
                    فاتورة: #{targetInvoice.returnInvoiceNumber}
                  </span>
                )}
              </div>

              {!targetInvoice ? (
                <div className="p-12 text-center text-gray-400 text-xs bg-navy-950/40 rounded-2xl border border-white/5 space-y-3">
                  <p>يرجى اختيار فاتورة مرتجع من التبويب السابق لإجراء الفحص الفني عليها.</p>
                  <button
                    onClick={() => setActiveTab('pipeline_invoices')}
                    className="px-4 py-2 bg-amber-500 text-navy-950 rounded-xl text-xs font-bold"
                  >
                    الانتقال لقائمة الفواتير
                  </button>
                </div>
              ) : (
                <div className="bg-navy-950 border border-white/10 rounded-2xl p-6 space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs text-gray-400 font-bold block mb-1.5">اسم الفني المسؤول</label>
                      <input 
                        type="text" 
                        value={inspectionData.technicianName}
                        onChange={(e) => setInspectionData(prev => ({ ...prev, technicianName: e.target.value }))}
                        className="w-full bg-navy-900 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-purple-500"
                      />
                    </div>

                    <div>
                      <label className="text-xs text-gray-400 font-bold block mb-1.5">التقييم الفني العام للمطابقة</label>
                      <select
                        value={inspectionData.generalStatus}
                        onChange={(e) => setInspectionData(prev => ({ ...prev, generalStatus: e.target.value as any }))}
                        className="w-full bg-navy-900 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none focus:border-purple-500"
                      >
                        <option value="all_matched">✓ الأصناف مطابقة تماماً والعيب مصنعي مشمول بالضمان</option>
                        <option value="partial_defect">⚠️ مطابقة جزئية مع وجود سوء استخدام لبعض القطع</option>
                        <option value="rejected_mismatch">✕ غير مطابقة / السيريال غير تابع للشحنات المباعة</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-gray-400 font-bold block mb-1.5">تقرير الفحص الفني التفصيلي وتشخيص الأعطال</label>
                    <textarea
                      rows={3}
                      value={inspectionData.notes}
                      onChange={(e) => setInspectionData(prev => ({ ...prev, notes: e.target.value }))}
                      className="w-full bg-navy-900 border border-white/10 rounded-xl p-3 text-xs text-white outline-none focus:border-purple-500 resize-none font-medium"
                      placeholder="دوّن نتائج الاختبار والمطابقة..."
                    />
                  </div>

                  {/* Items in invoice */}
                  <div className="border border-white/5 rounded-xl p-4 bg-white/5 space-y-2">
                    <h6 className="text-xs font-black text-gray-300">أصناف الفاتورة الجاري فحصها:</h6>
                    {targetInvoice.items.map((it, idx) => (
                      <div key={idx} className="flex justify-between items-center text-xs p-2 bg-navy-950/70 rounded-lg">
                        <div>
                          <span className="font-bold text-white">{it.productName}</span>
                          <span className="text-[10px] text-gray-400 mr-2 font-mono">باركود: {it.barcode}</span>
                        </div>
                        <span className="font-mono text-purple-300">الكمية: {it.quantity}</span>
                      </div>
                    ))}
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={handleSubmitInspection}
                      disabled={isProcessing}
                      className="flex-1 py-3 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isProcessing ? 'جاري الاعتماد...' : (
                        <>
                          <CheckCircle2 size={16} />
                          اعتماد التقرير الفني ونقله لمدير المورد للاختيار المحاسبي
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => setTargetInvoice(null)}
                      className="px-6 py-3 bg-white/5 hover:bg-white/10 text-gray-300 rounded-xl text-xs font-bold"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 4: SUPPLIER MANAGER ACCOUNTING DECISIONS (5 OPTIONS) */}
          {/* ========================================================================= */}
          {activeTab === 'manager_decision' && (
            <div className="space-y-6">
              <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-black text-amber-400 flex items-center gap-2">
                    <DollarSign size={16} />
                    خيارات مدير المورد المحاسبية الصارمة (الخيارات الخمسة: أ، ب، ج، د، هـ)
                  </h4>
                  <p className="text-[11px] text-gray-300 font-medium mt-1">
                    اختر المعالجة المالية المعتمدة، مع المعالجة التلقائية للبضاعة البديلة المؤقتة وتقييد الديون وتمرير السلسلة الهرمية.
                  </p>
                </div>
                {targetInvoice && (
                  <span className="text-xs font-mono font-bold text-white bg-amber-500/20 px-3 py-1 rounded-xl">
                    الفاتورة: #{targetInvoice.returnInvoiceNumber}
                  </span>
                )}
              </div>

              {!targetInvoice ? (
                <div className="p-12 text-center text-gray-400 text-xs bg-navy-950/40 rounded-2xl border border-white/5 space-y-3">
                  <p>يرجى اختيار فاتورة تم فحصها من قائمة الفواتير لاتخاذ القرار المحاسبي.</p>
                  <button
                    onClick={() => setActiveTab('pipeline_invoices')}
                    className="px-4 py-2 bg-amber-500 text-navy-950 rounded-xl text-xs font-bold"
                  >
                    الانتقال لقائمة الفواتير
                  </button>
                </div>
              ) : (
                <div className="bg-navy-950 border border-white/10 rounded-2xl p-6 space-y-5">
                  {/* The 5 Options Selector */}
                  <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
                    
                    {/* Option A */}
                    <div 
                      onClick={() => setDecisionData(p => ({ ...p, decisionType: 'accept_credit' }))}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                        decisionData.decisionType === 'accept_credit'
                          ? 'bg-emerald-500/20 border-emerald-500 text-white shadow-lg'
                          : 'bg-white/5 border-white/5 text-gray-400 hover:text-white'
                      }`}
                    >
                      <span className="text-[10px] font-mono text-emerald-400 font-bold block">خيار (أ)</span>
                      <h6 className="text-xs font-black mt-1">قبول المرتجع والخصم المباشر</h6>
                      <p className="text-[10px] text-gray-400 mt-1">خصم فوري من حساب العميل/المشتري</p>
                    </div>

                    {/* Option B */}
                    <div 
                      onClick={() => setDecisionData(p => ({ ...p, decisionType: 'instant_replace' }))}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                        decisionData.decisionType === 'instant_replace'
                          ? 'bg-cyan-500/20 border-cyan-500 text-white shadow-lg'
                          : 'bg-white/5 border-white/5 text-gray-400 hover:text-white'
                      }`}
                    >
                      <span className="text-[10px] font-mono text-cyan-400 font-bold block">خيار (ب)</span>
                      <h6 className="text-xs font-black mt-1">استبدال فوري بنفس المنتج</h6>
                      <p className="text-[10px] text-gray-400 mt-1">توليد فاتورة تذهب لعامل التجهيز</p>
                    </div>

                    {/* Option C */}
                    <div 
                      onClick={() => setDecisionData(p => ({ ...p, decisionType: 'routed_to_repair' }))}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                        decisionData.decisionType === 'routed_to_repair'
                          ? 'bg-yellow-500/20 border-yellow-500 text-white shadow-lg'
                          : 'bg-white/5 border-white/5 text-gray-400 hover:text-white'
                      }`}
                    >
                      <span className="text-[10px] font-mono text-yellow-400 font-bold block">خيار (ج)</span>
                      <h6 className="text-xs font-black mt-1">تحويل الصنف لقسم الإصلاح</h6>
                      <p className="text-[10px] text-gray-400 mt-1">تحديد تكلفة الإصلاح والقطع</p>
                    </div>

                    {/* Option D */}
                    <div 
                      onClick={() => setDecisionData(p => ({ ...p, decisionType: 'reject_return' }))}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                        decisionData.decisionType === 'reject_return'
                          ? 'bg-rose-500/20 border-rose-500 text-white shadow-lg'
                          : 'bg-white/5 border-white/5 text-gray-400 hover:text-white'
                      }`}
                    >
                      <span className="text-[10px] font-mono text-rose-400 font-bold block">خيار (د)</span>
                      <h6 className="text-xs font-black mt-1">رفض المرتجع كلياً</h6>
                      <p className="text-[10px] text-gray-400 mt-1">إعادته وقيد دين البضاعة البديلة</p>
                    </div>

                    {/* Option E */}
                    <div 
                      onClick={() => setDecisionData(p => ({ ...p, decisionType: 'suspend_escalate' }))}
                      className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                        decisionData.decisionType === 'suspend_escalate'
                          ? 'bg-fuchsia-500/20 border-fuchsia-500 text-white shadow-lg'
                          : 'bg-white/5 border-white/5 text-gray-400 hover:text-white'
                      }`}
                    >
                      <span className="text-[10px] font-mono text-fuchsia-400 font-bold block">خيار (هـ)</span>
                      <h6 className="text-xs font-black mt-1">"تعليق المرتجع" والتمرير</h6>
                      <p className="text-[10px] text-gray-400 mt-1">تمرير هرمي للمستورد الأول مع قرار التحمل</p>
                    </div>
                  </div>

                  {/* Contextual form fields for selected decision */}
                  <div className="bg-navy-900/60 border border-white/10 rounded-2xl p-5 space-y-4">
                    {/* OPTION A FIELDS */}
                    {decisionData.decisionType === 'accept_credit' && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-emerald-400 text-xs font-black">
                          <CheckCircle2 size={16} />
                          <span>تفاصيل الخصم المالي المباشر:</span>
                        </div>
                        <div>
                          <label className="text-xs text-gray-400 font-bold block mb-1">المبلغ المخصوم (ر.ي)</label>
                          <input 
                            type="number"
                            value={decisionData.creditedAmount || targetInvoice.totalAmount}
                            onChange={(e) => setDecisionData(p => ({ ...p, creditedAmount: Number(e.target.value) }))}
                            className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono"
                          />
                        </div>
                        <p className="text-[11px] text-gray-400">
                          سيتم إدراج سند قيد إشعار دائن وتسوية رصيد المورد للمشتري فوراً.
                        </p>
                      </div>
                    )}

                    {/* OPTION B FIELDS */}
                    {decisionData.decisionType === 'instant_replace' && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-cyan-400 text-xs font-black">
                          <CheckCircle2 size={16} />
                          <span>توليد أمر استبدال فوري بمستودع التجهيز:</span>
                        </div>
                        <p className="text-[11px] text-gray-300">
                          سيتم إنشاء أمر تجهيز رسمي بحالة "عاجل" وإرساله مباشرة إلى شاشة عامل التجهيز بالمستودع لصرف منتجات بديلة سليمة مطابقة.
                        </p>
                      </div>
                    )}

                    {/* OPTION C FIELDS */}
                    {decisionData.decisionType === 'routed_to_repair' && (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div>
                          <label className="text-xs text-gray-400 font-bold block mb-1">أجرة الإصلاح (ر.ي)</label>
                          <input 
                            type="number"
                            value={decisionData.repairCost}
                            onChange={(e) => setDecisionData(p => ({ ...p, repairCost: Number(e.target.value) }))}
                            className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono"
                            placeholder="0"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-gray-400 font-bold block mb-1">تكلفة قطع الغيار (ر.ي)</label>
                          <input 
                            type="number"
                            value={decisionData.repairPartsCost}
                            onChange={(e) => setDecisionData(p => ({ ...p, repairPartsCost: Number(e.target.value) }))}
                            className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono"
                            placeholder="0"
                          />
                        </div>
                        <div>
                          <label className="text-xs text-gray-400 font-bold block mb-1">على من تُحسب التكلفة؟</label>
                          <select
                            value={decisionData.repairChargedTo}
                            onChange={(e) => setDecisionData(p => ({ ...p, repairChargedTo: e.target.value as any }))}
                            className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white"
                          >
                            <option value="supplier">المورد الأصلي (ضمان مصنعي)</option>
                            <option value="store">المتجر الوسيط (تحمل داخلي)</option>
                            <option value="customer">العميل النهائي (سوء استخدام)</option>
                          </select>
                        </div>
                      </div>
                    )}

                    {/* OPTION D FIELDS */}
                    {decisionData.decisionType === 'reject_return' && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-rose-400 text-xs font-black">
                          <AlertTriangle size={16} />
                          <span>رفض المرتجع كلياً والمعالجة المحاسبية للبضاعة البديلة:</span>
                        </div>
                        <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-300">
                          {targetInvoice.temporaryLoan?.hasTemporaryLoan ? (
                            <p>
                              ⚠️ تنبيه مالي: العميل استلم بضاعة بديلة مؤقتة بقيمة ({targetInvoice.temporaryLoan.loanValue.toLocaleString()} ر.ي). 
                              نظراً لرفض المرتجع، سيقوم النظام تلقائياً بتقييد هذا المبلغ ديناً رسمياً على حسابه الحالي، أو فتح حساب آلي له فوراً إن لم يكن مسجلاً!
                            </p>
                          ) : (
                            <p>
                              سيتم إدراج الشحنة في قائمة الإعادة العكسية للعميل مع تدوين أسباب الرفض الفني.
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* OPTION E FIELDS */}
                    {decisionData.decisionType === 'suspend_escalate' && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-fuchsia-400 text-xs font-black">
                          <Share2 size={16} />
                          <span>تعليق المرتجع وتمريره للمستورد الأول في السلسلة (Recursive Chain Escalation):</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs text-gray-400 font-bold block mb-1">اسم المستورد الأول / المصدر الأصلي</label>
                            <input 
                              type="text"
                              value={decisionData.firstSupplierName}
                              onChange={(e) => setDecisionData(p => ({ ...p, firstSupplierName: e.target.value }))}
                              className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white"
                            />
                          </div>

                          <div>
                            <label className="text-xs text-gray-400 font-bold block mb-1">تحديد قرار التحمل المالي:</label>
                            <select
                              value={decisionData.escalationBurden}
                              onChange={(e) => setDecisionData(p => ({ ...p, escalationBurden: e.target.value as LossBurdenParty }))}
                              className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white"
                            >
                              <option value="first_supplier">المورد الأول / المستورد (الوكيل الرئيسي)</option>
                              <option value="intermediary_merchant">التاجر الوسيط</option>
                              <option value="last_buyer">المشتري الأخير</option>
                              <option value="split_50_50">مناصفة (50% على الوسيط و 50% على المشتري/المورد)</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="text-xs text-gray-400 font-bold block mb-1">ملاحظات القرار الإداري</label>
                      <input 
                        type="text"
                        value={decisionData.notes}
                        onChange={(e) => setDecisionData(p => ({ ...p, notes: e.target.value }))}
                        className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white"
                        placeholder="أي تفاصيل أو اشتراطات إضافية..."
                      />
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <button
                      onClick={handleExecuteManagerDecision}
                      disabled={isProcessing}
                      className="flex-1 py-3 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 text-navy-950 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                    >
                      {isProcessing ? 'جاري تنفيذ القيد والقرار...' : (
                        <>
                          <CheckCircle2 size={16} />
                          اعتماد وتنفيذ القرار المحاسبي فوراً ⚡
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => setTargetInvoice(null)}
                      className="px-6 py-3 bg-white/5 hover:bg-white/10 text-gray-300 rounded-xl text-xs font-bold"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

        </div>

        {/* Temporary Loan Modal */}
        {showLoanModal && targetInvoice && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <div className="bg-navy-900 border border-white/10 rounded-3xl p-6 max-w-lg w-full space-y-4 text-right" dir="rtl">
              <div className="flex justify-between items-center border-b border-white/10 pb-3">
                <h5 className="text-sm font-black text-white flex items-center gap-2">
                  <ShieldAlert size={16} className="text-cyan-400" />
                  ربط بضاعة بديلة مؤقتة بسند أمانة/دين مع المرتجع
                </h5>
                <button onClick={() => setShowLoanModal(false)} className="text-gray-400 hover:text-white">
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-xs text-gray-400 font-bold block mb-1">اسم الصنف البديل المؤقت</label>
                  <input 
                    type="text" 
                    value={loanFormData.replacementProductName}
                    onChange={(e) => setLoanFormData(p => ({ ...p, replacementProductName: e.target.value }))}
                    className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-gray-400 font-bold block mb-1">الكمية المسلمة</label>
                    <input 
                      type="number" 
                      value={loanFormData.loanQuantity}
                      onChange={(e) => setLoanFormData(p => ({ ...p, loanQuantity: Number(e.target.value) }))}
                      className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-400 font-bold block mb-1">قيمة الأمانة المالية (ر.ي)</label>
                    <input 
                      type="number" 
                      value={loanFormData.loanValue}
                      onChange={(e) => setLoanFormData(p => ({ ...p, loanValue: Number(e.target.value) }))}
                      className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-gray-400 font-bold block mb-1">اسم العميل المستلم</label>
                    <input 
                      type="text" 
                      value={loanFormData.assignedCustomerName}
                      onChange={(e) => setLoanFormData(p => ({ ...p, assignedCustomerName: e.target.value }))}
                      className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-gray-400 font-bold block mb-1">هاتف العميل</label>
                    <input 
                      type="text" 
                      value={loanFormData.assignedCustomerPhone}
                      onChange={(e) => setLoanFormData(p => ({ ...p, assignedCustomerPhone: e.target.value }))}
                      className="w-full bg-navy-950 border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="flex gap-2 pt-2 border-t border-white/10">
                <button
                  onClick={handleAttachLoan}
                  disabled={isProcessing}
                  className="flex-1 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-black transition-all cursor-pointer"
                >
                  حفظ وربط سند البديل المؤقت
                </button>
                <button
                  onClick={() => setShowLoanModal(false)}
                  className="px-4 py-2.5 bg-white/5 text-gray-300 rounded-xl text-xs font-bold"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

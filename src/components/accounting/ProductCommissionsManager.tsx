/**
 * 👑 ProductCommissionsManager.tsx
 * ----------------------------------------------------
 * قسم إدارة عمولات المنتجات وشروط التسليم والصرف (Product Commissions & Payout Hub)
 * 
 * الميزات:
 * 1. ضبط عمولة لأي منتج (مبلغ ثابت أو نسبة).
 * 2. تحديد توقيت التسليم (فوري، بعد الدفعة الأولى، عند الدفعة الثانية، أو عند تمام السداد).
 * 3. تحديد طريقة التسليم (نقد، حوالة، بونص منتج مجاني، خصم من الدين).
 * 4. تحديد المؤهلين للعمولة (الكل، تجار الجملة فقط واستثناء التجزئة، أو عملاء محددين).
 * 5. شرط البيع كـ دين/آجل للصنف ذي العمولة بالسلة.
 * 6. زر تسليم وصرف العمولات مع التوثيق المالي وطباعة السند.
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Crown, 
  Plus, 
  Save, 
  Trash2, 
  CheckCircle2, 
  AlertCircle, 
  DollarSign, 
  Users, 
  Package, 
  Clock, 
  Send, 
  Share2, 
  Printer, 
  CreditCard, 
  Gift, 
  Layers, 
  X, 
  Search,
  RefreshCw,
  Sliders,
  Check,
  Lock,
  ArrowRight
} from 'lucide-react';
import { 
  productCommissionService, 
  ProductCommissionRule, 
  CommissionAccrualRecord,
  CommissionReleaseTiming,
  CommissionPayoutMethod,
  EligibleCustomerTarget
} from '../../services/ProductCommissionService';
import { UserProfile, InventoryItem } from '../../types';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../firebase';

interface ProductCommissionsManagerProps {
  profile: UserProfile | null;
  onClose?: () => void;
}

export const ProductCommissionsManager: React.FC<ProductCommissionsManagerProps> = ({
  profile,
  onClose
}) => {
  const storeId = profile?.ownerId || profile?.storeId || profile?.uid || 'main_store';

  const [activeTab, setActiveTab] = useState<'rules' | 'payouts'>('rules');
  const [rules, setRules] = useState<ProductCommissionRule[]>([]);
  const [accruals, setAccruals] = useState<CommissionAccrualRecord[]>([]);
  const [products, setProducts] = useState<InventoryItem[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Modal / Form state for new rule
  const [isRuleModalOpen, setIsRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<Partial<ProductCommissionRule>>({
    storeId,
    commissionType: 'fixed_amount',
    commissionValue: 1000,
    currency: 'YER',
    releaseTiming: 'immediate',
    payoutMethod: 'cash',
    eligibleTarget: 'wholesale_only',
    mandatoryCreditSale: true,
    minimumQuantityRequired: 1,
    isActive: true
  });

  // Payout Execution Modal State
  const [selectedAccrualForPayout, setSelectedAccrualForPayout] = useState<CommissionAccrualRecord | null>(null);
  const [payoutForm, setPayoutForm] = useState({
    payoutMethod: 'cash' as CommissionPayoutMethod,
    transferRefNumber: '',
    notes: '',
    boxId: 'CASH_BOX'
  });
  const [isProcessingPayout, setIsProcessingPayout] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    loadData();
  }, [storeId]);

  const loadData = async () => {
    setLoading(true);
    try {
      // 1. Load rules & accruals
      const fetchedRules = await productCommissionService.getRules(storeId);
      setRules(fetchedRules);
      const fetchedAccruals = await productCommissionService.getAccruals(storeId);
      setAccruals(fetchedAccruals);

      // 2. Load inventory items for dropdown
      const prodQuery = query(collection(db, 'inventory'), where('ownerId', '==', storeId));
      const prodSnap = await getDocs(prodQuery);
      const prodList: InventoryItem[] = [];
      prodSnap.forEach(d => prodList.push({ id: d.id, ...d.data() } as InventoryItem));
      setProducts(prodList);

      // 3. Load customers
      const custQuery = query(collection(db, 'customers'), where('ownerId', '==', storeId));
      const custSnap = await getDocs(custQuery);
      const custList: any[] = [];
      custSnap.forEach(d => custList.push({ id: d.id, ...d.data() }));
      setCustomers(custList);
    } catch (e) {
      console.warn('Error loading commissions data:', e);
    } finally {
      setLoading(false);
    }
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRule.productId) {
      alert('يرجى اختيار الصنف / المنتج لضبط العمولة عليه.');
      return;
    }

    try {
      const selectedProd = products.find(p => p.id === editingRule.productId);
      const fullRule: ProductCommissionRule = {
        storeId,
        productId: editingRule.productId,
        productName: selectedProd?.name || editingRule.productName || 'صنف',
        productBarcode: selectedProd?.barcode,
        commissionType: editingRule.commissionType || 'fixed_amount',
        commissionValue: Number(editingRule.commissionValue) || 0,
        currency: editingRule.currency || 'YER',
        releaseTiming: editingRule.releaseTiming || 'immediate',
        payoutMethod: editingRule.payoutMethod || 'cash',
        bonusProductId: editingRule.bonusProductId,
        bonusProductName: products.find(p => p.id === editingRule.bonusProductId)?.name,
        bonusQuantity: Number(editingRule.bonusQuantity) || 1,
        eligibleTarget: editingRule.eligibleTarget || 'wholesale_only',
        specificCustomerIds: editingRule.specificCustomerIds || [],
        mandatoryCreditSale: editingRule.mandatoryCreditSale ?? true,
        minimumQuantityRequired: Number(editingRule.minimumQuantityRequired) || 1,
        notes: editingRule.notes || '',
        isActive: editingRule.isActive ?? true,
        id: editingRule.id
      };

      const result = await productCommissionService.saveRule(fullRule);
      if (result.success) {
        setToast({ type: 'success', message: '✅ تم حفظ وضبط عمولة المنتج وشروط بيعه بنجاح!' });
        setIsRuleModalOpen(false);
        setEditingRule({
          storeId,
          commissionType: 'fixed_amount',
          commissionValue: 1000,
          currency: 'YER',
          releaseTiming: 'immediate',
          payoutMethod: 'cash',
          eligibleTarget: 'wholesale_only',
          mandatoryCreditSale: true,
          minimumQuantityRequired: 1,
          isActive: true
        });
        loadData();
      } else {
        setToast({ type: 'error', message: result.error || 'فشل حفظ العمولة' });
      }
    } catch (err: any) {
      setToast({ type: 'error', message: err.message || 'حدث خطأ' });
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (!window.confirm('هل تريد حذف قاعدة العمولة هذه عن المنتج؟')) return;
    await productCommissionService.deleteRule(ruleId);
    setRules(prev => prev.filter(r => r.id !== ruleId));
    setToast({ type: 'success', message: 'تم حذف قاعدة العمولة.' });
  };

  const handleExecutePayoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccrualForPayout) return;

    setIsProcessingPayout(true);
    try {
      const res = await productCommissionService.executePayout(selectedAccrualForPayout.id!, {
        payoutMethod: payoutForm.payoutMethod,
        paidBy: profile?.name || 'المحاسب',
        notes: payoutForm.notes,
        transferRefNumber: payoutForm.transferRefNumber,
        boxId: payoutForm.boxId,
        storeId,
        customerId: selectedAccrualForPayout.customerId,
        amount: selectedAccrualForPayout.calculatedCommissionAmount
      });

      if (res.success) {
        setToast({ type: 'success', message: res.message });
        setSelectedAccrualForPayout(null);
        loadData();
      } else {
        setToast({ type: 'error', message: res.message });
      }
    } catch (err: any) {
      setToast({ type: 'error', message: err.message });
    } finally {
      setIsProcessingPayout(false);
    }
  };

  const handleShareWhatsAppVoucher = (acc: CommissionAccrualRecord) => {
    const text = `👑 *سند تسليم وصرف عمولة مبيعات*\n` +
      `🏢 المتجر: ${profile?.shopName || 'المنظومة'}\n` +
      `👤 المستفيد / العميل: ${acc.customerName}\n` +
      `📦 الصنف: ${acc.productName} (الكمية: ${acc.quantitySold})\n` +
      `💰 مبلغ العمولة: ${acc.calculatedCommissionAmount.toLocaleString()} ${acc.currency}\n` +
      `💳 طريقة التسليم: ${acc.payoutMethod === 'cash' ? 'نقداً من الصندوق' : acc.payoutMethod === 'debt_discount' ? 'خصم مباشر من رصيد الدين' : acc.payoutMethod === 'transfer' ? `حوالة صرافة (${acc.transferRefNumber || 'معتمدة'})` : 'بونص منتج مجاني'}\n` +
      `📄 رقم الفاتورة المرجعية: ${acc.invoiceNumber || acc.invoiceId}\n` +
      `✅ الحالة: تم الصرف والتسليم بنجاح.`;

    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  return (
    <div className="space-y-5" dir="rtl">
      {/* Top Banner & Action */}
      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-transparent border border-amber-500/30 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-600 text-slate-950 flex items-center justify-center font-black shadow-lg shadow-amber-500/20">
            <Crown size={24} className="stroke-[2.5]" />
          </div>
          <div>
            <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <span>منظومة عمولات المنتجات والمبيعات والتسليم</span>
              <span className="text-[10px] bg-amber-500 text-slate-950 font-bold px-2 py-0.5 rounded-full">
                إصدار متقدم
              </span>
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              تحديد عمولة لأي منتج، وتوقيت استحقاقها وطريقة تسليمها (نقد، حوالة، بونص، خصم من الدين)، مع شرط البيع الآجل للصنف في السلة.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingRule({
                storeId,
                commissionType: 'fixed_amount',
                commissionValue: 1000,
                currency: 'YER',
                releaseTiming: 'immediate',
                payoutMethod: 'cash',
                eligibleTarget: 'wholesale_only',
                mandatoryCreditSale: true,
                minimumQuantityRequired: 1,
                isActive: true
              });
              setIsRuleModalOpen(true);
            }}
            className="px-5 py-2.5 bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 text-slate-950 rounded-xl font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-amber-500/20 hover:scale-105 active:scale-95 transition cursor-pointer"
          >
            <Plus size={16} className="stroke-[3]" />
            <span>ضبط عمولة على منتج جديد</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className={`p-3.5 rounded-2xl text-xs sm:text-sm font-bold flex items-center gap-2.5 ${
          toast.type === 'success' 
            ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300' 
            : 'bg-red-500/15 border border-red-500/30 text-red-300'
        }`}>
          {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Navigation Subtabs */}
      <div className="p-1.5 bg-slate-950/70 rounded-2xl border border-white/5 flex gap-2 max-w-lg">
        <button
          type="button"
          onClick={() => setActiveTab('rules')}
          className={`flex-1 py-2.5 px-4 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
            activeTab === 'rules'
              ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-md font-black'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Sliders size={16} />
          <span>قواعد عمولات المنتجات ({rules.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('payouts')}
          className={`flex-1 py-2.5 px-4 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
            activeTab === 'payouts'
              ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-md font-black'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <DollarSign size={16} />
          <span>سجل وصرف العمولات ({accruals.length})</span>
        </button>
      </div>

      {/* Tab 1: Rules List */}
      {activeTab === 'rules' && (
        <div className="space-y-3">
          {rules.length === 0 ? (
            <div className="p-8 text-center text-slate-400 rounded-2xl bg-slate-950/40 border border-white/5 space-y-2">
              <Package size={32} className="mx-auto text-slate-600" />
              <p className="text-sm font-bold">لا توجد قواعد عمولات مفعلة حالياً.</p>
              <p className="text-xs text-slate-500">اضغط "ضبط عمولة على منتج جديد" لبدء منح عمولات للمسوقين أو التجار على أصناف معينة.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {rules.map((rule) => (
                <div 
                  key={rule.id}
                  className="p-4 rounded-2xl bg-slate-950/70 border border-amber-500/20 hover:border-amber-500/40 transition space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-white text-base">{rule.productName}</span>
                        {rule.mandatoryCreditSale && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/30">
                            دين إلزامي بالسلة
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-amber-400 font-bold font-mono">
                        {rule.commissionType === 'fixed_amount' 
                          ? `قيمة العمولة: ${rule.commissionValue.toLocaleString()} ${rule.currency} لكل قطعة`
                          : `نسبة العمولة: ${rule.commissionValue}% من سعر القطعة`}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteRule(rule.id!)}
                      className="p-2 text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl transition cursor-pointer"
                      title="حذف قاعدة العمولة"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300 border-t border-white/5 pt-2">
                    <div>
                      <span className="text-slate-400 block">موعد الاستحقاق والتسليم:</span>
                      <strong className="text-amber-300">
                        {rule.releaseTiming === 'immediate' ? 'فوري عند البيع' :
                         rule.releaseTiming === 'after_first_payment' ? 'بعد سداد الدفعة الأولى' :
                         rule.releaseTiming === 'on_second_payment' ? 'عند سداد الدفعة الثانية ومحاسبة السابقة' :
                         'بعد سداد كامل قيمة الفاتورة'}
                      </strong>
                    </div>

                    <div>
                      <span className="text-slate-400 block">طريقة التسليم:</span>
                      <strong className="text-emerald-300">
                        {rule.payoutMethod === 'cash' ? 'نقداً من الصندوق' :
                         rule.payoutMethod === 'transfer' ? 'حوالة بنكية / صرافة' :
                         rule.payoutMethod === 'debt_discount' ? 'خصم مباشر من الدين' :
                         `منتج مجاني: ${rule.bonusProductName || 'صنف'} (${rule.bonusQuantity || 1} قطعة)`}
                      </strong>
                    </div>

                    <div>
                      <span className="text-slate-400 block">الفئة المستهدفة:</span>
                      <strong className="text-sky-300">
                        {rule.eligibleTarget === 'all' ? 'كافة العملاء' :
                         rule.eligibleTarget === 'wholesale_only' ? 'تجار الجملة وجملة الجملة فقط' :
                         `عملاء محددين بالاسم (${rule.specificCustomerIds?.length || 0})`}
                      </strong>
                    </div>

                    <div>
                      <span className="text-slate-400 block">أدنى كمية للعمولة:</span>
                      <strong className="text-white font-mono">{rule.minimumQuantityRequired || 1} قطعة</strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Payouts & Accruals List */}
      {activeTab === 'payouts' && (
        <div className="space-y-3">
          {accruals.length === 0 ? (
            <div className="p-8 text-center text-slate-400 rounded-2xl bg-slate-950/40 border border-white/5 space-y-2">
              <DollarSign size={32} className="mx-auto text-slate-600" />
              <p className="text-sm font-bold">لا توجد حركات عمولات مستحقة مسجلة بعد.</p>
              <p className="text-xs text-slate-500">عند بيع أي منتج مشمول بالعمولة لعميل تنطبق عليه الشروط ستظهر هنا تلقائياً لتسليمها وصرفها.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {accruals.map((acc) => (
                <div 
                  key={acc.id}
                  className="p-4 rounded-2xl bg-slate-950/70 border border-white/5 hover:border-amber-500/30 transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-white text-sm">{acc.customerName}</span>
                      <span className="text-amber-400 font-bold font-mono">
                        (+{acc.calculatedCommissionAmount.toLocaleString()} {acc.currency})
                      </span>
                      <span className={`px-2 py-0.5 rounded-full font-black text-[10px] ${
                        acc.status === 'paid'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                      }`}>
                        {acc.status === 'paid' ? 'تم التسليم والصرف ✅' : 'مستحقة بانتظار التسليم ⏳'}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-400 flex items-center gap-3 flex-wrap">
                      <span>📦 المنتج: {acc.productName} ({acc.quantitySold} قطعة)</span>
                      <span>🧾 الفاتورة: {acc.invoiceNumber || acc.invoiceId}</span>
                      <span>💳 طريقة الصرف: {acc.payoutMethod === 'cash' ? 'نقداً' : acc.payoutMethod === 'debt_discount' ? 'خصم من الدين' : acc.payoutMethod === 'transfer' ? 'حوالة' : 'بونص منتج'}</span>
                    </div>

                    {acc.payoutNotes && (
                      <p className="text-[11px] text-slate-300">ملاحظات: {acc.payoutNotes}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    {acc.status !== 'paid' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAccrualForPayout(acc);
                          setPayoutForm({
                            payoutMethod: acc.payoutMethod,
                            transferRefNumber: '',
                            notes: '',
                            boxId: 'CASH_BOX'
                          });
                        }}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md hover:scale-105 active:scale-95 transition cursor-pointer"
                      >
                        <DollarSign size={14} />
                        <span>تسليم وصرف العمولة</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleShareWhatsAppVoucher(acc)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-bold flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Share2 size={13} />
                        <span>سند واتساب</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Modal 1: Add/Edit Product Commission Rule */}
      <AnimatePresence>
        {isRuleModalOpen && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="relative w-full max-w-2xl bg-slate-900 border border-amber-500/30 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col"
            >
              <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-transparent border-b border-amber-500/20 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                    <Crown size={20} />
                  </div>
                  <h3 className="text-base font-black text-white">ضبط عمولة وشروط البيع لمنتج</h3>
                </div>
                <button 
                  onClick={() => setIsRuleModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveRule} className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
                {/* 1. اختيار المنتج */}
                <div className="space-y-1">
                  <label className="text-xs font-black text-amber-300 block">اختر الصنف / المنتج المراد ضبط العمولة عليه *</label>
                  <select 
                    required
                    value={editingRule.productId || ''}
                    onChange={(e) => setEditingRule({ ...editingRule, productId: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-amber-500/40 rounded-xl text-xs font-bold text-white outline-none focus:ring-2 focus:ring-amber-400"
                  >
                    <option value="">-- اضغط للاختيار من منتجات المخزن --</option>
                    {products.map(p => (
                      <option key={p.id} value={p.id}>{p.name} (المتوفر: {p.quantity || 0})</option>
                    ))}
                  </select>
                </div>

                {/* 2. نوع وقيمة العمولة */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-300 block">نوع العمولة</label>
                    <select
                      value={editingRule.commissionType}
                      onChange={(e) => setEditingRule({ ...editingRule, commissionType: e.target.value as any })}
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-bold text-white outline-none"
                    >
                      <option value="fixed_amount">💵 مبلغ نقدي ثابت لكل قطعة</option>
                      <option value="percentage">📊 نسبة مئوية من سعر البيع</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-300 block">
                      {editingRule.commissionType === 'fixed_amount' ? 'قيمة العمولة (بالريال)' : 'نسبة العمولة (%)'} *
                    </label>
                    <input 
                      type="number"
                      step="any"
                      required
                      value={editingRule.commissionValue || ''}
                      onChange={(e) => setEditingRule({ ...editingRule, commissionValue: parseFloat(e.target.value) })}
                      placeholder="مثال: 1500"
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono font-bold text-amber-300 outline-none"
                      dir="ltr"
                    />
                  </div>
                </div>

                {/* 3. توقيت وطريقة التسليم */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-300 block">متى استحقاق وتسليم العمولة؟</label>
                    <select
                      value={editingRule.releaseTiming}
                      onChange={(e) => setEditingRule({ ...editingRule, releaseTiming: e.target.value as any })}
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-bold text-white outline-none"
                    >
                      <option value="immediate">⚡ فوري عند إنشاء الفاتورة</option>
                      <option value="after_first_payment">📅 بعد سداد الدفعة الأولى</option>
                      <option value="on_second_payment">🔄 عند سداد الدفعة الثانية ومحاسبة السابقة</option>
                      <option value="on_full_payment">🔒 عند سداد كامل قيمة الفاتورة 100%</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-300 block">طريقة تسليم العمولة</label>
                    <select
                      value={editingRule.payoutMethod}
                      onChange={(e) => setEditingRule({ ...editingRule, payoutMethod: e.target.value as any })}
                      className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-bold text-white outline-none"
                    >
                      <option value="cash">💵 نقداً من الصندوق</option>
                      <option value="transfer">🏦 حوالة بنكية / صرافة</option>
                      <option value="debt_discount">📉 خصم مباشر من دين/حساب العميل</option>
                      <option value="free_product">🎁 منتج عيني مجاني (بونص)</option>
                    </select>
                  </div>
                </div>

                {/* في حال كان التسليم منتج مجاني */}
                {editingRule.payoutMethod === 'free_product' && (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-xs font-bold text-amber-300 block">الصنف المجاني الممنوح</label>
                      <select
                        value={editingRule.bonusProductId || ''}
                        onChange={(e) => setEditingRule({ ...editingRule, bonusProductId: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                      >
                        <option value="">-- اختر الصنف البونص --</option>
                        {products.map(p => (
                          <option key={p.id} value={p.id}>{p.name}</option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-bold text-amber-300 block">الكمية الممنوحة مجاناً</label>
                      <input 
                        type="number"
                        value={editingRule.bonusQuantity || 1}
                        onChange={(e) => setEditingRule({ ...editingRule, bonusQuantity: parseInt(e.target.value) || 1 })}
                        className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white font-mono"
                        dir="ltr"
                      />
                    </div>
                  </div>
                )}

                {/* 4. الفئات المؤهلة */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300 block">من هم العملاء المؤهلون لاحتساب العمولة؟</label>
                  <select
                    value={editingRule.eligibleTarget}
                    onChange={(e) => setEditingRule({ ...editingRule, eligibleTarget: e.target.value as any })}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-bold text-white outline-none"
                  >
                    <option value="wholesale_only">🏢 تجار الجملة وجملة الجملة فقط (استثناء التجزئة)</option>
                    <option value="all">🌐 كافة العملاء (جملة وتجزئة)</option>
                    <option value="specific_customers">👥 عملاء محددين بالاسم فقط</option>
                  </select>
                </div>

                {/* 5. شرط البيع بالدين للصنف ذي العمولة بالسلة */}
                <div className="p-3.5 rounded-xl bg-slate-950 border border-white/10 space-y-2">
                  <label className="flex items-center gap-2.5 text-xs font-black text-amber-300 cursor-pointer">
                    <input 
                      type="checkbox"
                      checked={editingRule.mandatoryCreditSale}
                      onChange={(e) => setEditingRule({ ...editingRule, mandatoryCreditSale: e.target.checked })}
                      className="rounded text-amber-500 focus:ring-0 w-4 h-4"
                    />
                    <span>إلزام بيع هذا الصنف كـ (دين / آجل) في سلة الفاتورة لاحتساب العمولة</span>
                  </label>
                  <p className="text-[11px] text-slate-400 pr-6">
                    عند تفعيل هذا الخيار، إذا احتوت الفاتورة على هذا الصنف لعميل مؤهل للعمولة، يُقيد هذا الصنف ديناً إجبارياً بينما تسير باقي أصناف الفاتورة كـ نقد أو كما يحدد الكاشير.
                  </p>
                </div>

                {/* أدنى كمية */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-300 block">أدنى كمية بيع لتفعيل العمولة</label>
                    <input 
                      type="number"
                      value={editingRule.minimumQuantityRequired || 1}
                      onChange={(e) => setEditingRule({ ...editingRule, minimumQuantityRequired: parseInt(e.target.value) || 1 })}
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs font-mono text-white"
                      dir="ltr"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-300 block">ملاحظات إضافية</label>
                    <input 
                      type="text"
                      value={editingRule.notes || ''}
                      onChange={(e) => setEditingRule({ ...editingRule, notes: e.target.value })}
                      placeholder="أي شروط تعاقدية..."
                      className="w-full px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setIsRuleModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-300 text-xs font-bold transition cursor-pointer"
                  >
                    إلغاء
                  </button>

                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 text-slate-950 text-xs sm:text-sm font-black shadow-lg shadow-amber-500/20 hover:scale-105 active:scale-95 transition cursor-pointer"
                  >
                    حفظ وتفعيل العمولة
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal 2: Payout Execution Modal */}
      <AnimatePresence>
        {selectedAccrualForPayout && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="relative w-full max-w-md bg-slate-900 border border-emerald-500/30 rounded-3xl shadow-2xl overflow-hidden my-auto flex flex-col"
            >
              <div className="p-4 bg-gradient-to-r from-emerald-500/20 to-transparent border-b border-emerald-500/20 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <DollarSign size={20} className="text-emerald-400" />
                  <h3 className="text-base font-black text-white">تسليم وصرف عمولة مبيعات</h3>
                </div>
                <button onClick={() => setSelectedAccrualForPayout(null)} className="p-1.5 text-slate-400 hover:text-white">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleExecutePayoutSubmit} className="p-5 space-y-4">
                <div className="p-3 rounded-xl bg-slate-950 border border-white/10 space-y-1">
                  <div className="text-xs text-slate-400">المستفيد: <strong className="text-white">{selectedAccrualForPayout.customerName}</strong></div>
                  <div className="text-xs text-slate-400">الصنف: <strong className="text-white">{selectedAccrualForPayout.productName}</strong></div>
                  <div className="text-base font-black text-emerald-400 font-mono">
                    المبلغ المستحق: {selectedAccrualForPayout.calculatedCommissionAmount.toLocaleString()} {selectedAccrualForPayout.currency}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300 block">طريقة التسليم الفعلية</label>
                  <select
                    value={payoutForm.payoutMethod}
                    onChange={(e) => setPayoutForm({ ...payoutForm, payoutMethod: e.target.value as any })}
                    className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-xs font-bold text-white outline-none"
                  >
                    <option value="cash">💵 نقداً من الصندوق (تسجيل مصروف عمولة)</option>
                    <option value="debt_discount">📉 خصم مباشر من رصيد دين العميل</option>
                    <option value="transfer">🏦 حوالة بنكية / صرافة</option>
                    <option value="free_product">🎁 منتج مجاني عيني</option>
                  </select>
                </div>

                {payoutForm.payoutMethod === 'transfer' && (
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-300 block">رقم وتفاصيل الحوالة</label>
                    <input 
                      type="text"
                      required
                      value={payoutForm.transferRefNumber}
                      onChange={(e) => setPayoutForm({ ...payoutForm, transferRefNumber: e.target.value })}
                      placeholder="رقم الحوالة واسم شبكة التحويل..."
                      className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-300 block">ملاحظات الصرف والاعتماد</label>
                  <input 
                    type="text"
                    value={payoutForm.notes}
                    onChange={(e) => setPayoutForm({ ...payoutForm, notes: e.target.value })}
                    placeholder="تم التسليم يداً بيد..."
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-xs text-white"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setSelectedAccrualForPayout(null)}
                    className="px-4 py-2 rounded-xl bg-white/10 text-slate-300 text-xs font-bold"
                  >
                    إلغاء
                  </button>

                  <button
                    type="submit"
                    disabled={isProcessingPayout}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/20 flex items-center gap-1.5"
                  >
                    {isProcessingPayout ? 'جاري الصرف...' : 'تأكيد التسليم والصرف ✅'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

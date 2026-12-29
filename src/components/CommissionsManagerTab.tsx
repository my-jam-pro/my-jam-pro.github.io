/**
 * 🎁 CommissionsManagerTab.tsx
 * ----------------------------------------------------
 * قسم ومنظومة العمولات المتكاملة:
 * 1. فصل أزرار الإعداد والتسليم
 * 2. البحث بالاسم/الباركود ومسح الباركود لإظهار تفاصيل المنتج
 * 3. احتساب العمولة حسب كمية الفاتورة والكمية الشهرية والشرائح
 * 4. نافذة تسليم وصرف العمولة للعملاء والمحلات (خصم دين، بونص، سعر مخفض، كاش، حوالة)
 * 5. التوجيه المحاسبي لتكلفة العمولة (خصم من ربح الصنف، أرباح المحل، أو تحميل على المورد)
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Award, 
  Plus, 
  Search, 
  Filter, 
  CheckCircle2, 
  Clock, 
  Coins, 
  Gift, 
  Send, 
  DollarSign, 
  Percent, 
  Users, 
  ShoppingBag, 
  Store, 
  Tag, 
  ArrowRight, 
  FileText, 
  Check, 
  X, 
  RefreshCw,
  Sparkles,
  Layers,
  ShieldCheck,
  AlertCircle,
  QrCode,
  Camera,
  Sliders,
  TrendingUp,
  Package,
  Building,
  HandCoins,
  CheckSquare,
  HelpCircle,
  Printer
} from 'lucide-react';
import { printVoucherReceipt } from '../utils/voucherPrintShare';
import { UserProfile, InventoryItem, Customer, Supplier } from '../types';
import { 
  CommissionRule, 
  CommissionPayoutRecord, 
  saveCommissionRule, 
  deleteCommissionRule, 
  subscribeToCommissionRules,
  subscribeToCommissionPayouts,
  deliverCommissionPayout,
  createAndDeliverDirectCommission,
  CommissionType,
  BeneficiaryType,
  PayoutTiming,
  PayoutMethod,
  RequiredSaleType,
  CostChargingSource
} from '../services/commissionsAndDrawerService';
import BarcodeScanner from './BarcodeScanner';

interface CommissionsManagerTabProps {
  profile: UserProfile | null;
  inventoryItems?: InventoryItem[];
  customers?: Customer[];
  suppliers?: Supplier[];
}

export const CommissionsManagerTab: React.FC<CommissionsManagerTabProps> = ({
  profile,
  inventoryItems = [],
  customers = [],
  suppliers = []
}) => {
  const storeCode = profile?.storeCode || (profile as any)?.shopId || 'default_store';
  const currentUserName = profile?.name || profile?.username || 'المسؤول';

  const [activeSubTab, setActiveSubTab] = useState<'rules' | 'payouts'>('rules');
  const [rules, setRules] = useState<CommissionRule[]>([]);
  const [payouts, setPayouts] = useState<CommissionPayoutRecord[]>([]);
  
  // فلاتر وبحث القائمة
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ready_for_payout' | 'pending' | 'paid'>('all');

  // النوافذ المنبثقة المنفصلة
  const [showNewRuleModal, setShowNewRuleModal] = useState(false);
  const [showDirectDeliveryModal, setShowDirectDeliveryModal] = useState(false);
  const [selectedPayoutForDelivery, setSelectedPayoutForDelivery] = useState<CommissionPayoutRecord | null>(null);

  // حالة قارئ الباركود
  const [isScanningForNewRule, setIsScanningForNewRule] = useState(false);
  const [barcodeSearchFeedback, setBarcodeSearchFeedback] = useState<string | null>(null);

  // ==========================================
  // حالات فورم إعداد وضبط عمولة منتج (Rule Form)
  // ==========================================
  const [ruleName, setRuleName] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [productSearchInput, setProductSearchInput] = useState('');
  const [commissionType, setCommissionType] = useState<CommissionType>('fixed');
  const [commissionValue, setCommissionValue] = useState<number>(1000);
  const [currency, setCurrency] = useState<'YER' | 'SAR' | 'USD'>('YER');
  
  // شروط الكمية والهدف الشهري
  const [quantityConditionType, setQuantityConditionType] = useState<'per_item' | 'min_invoice_qty' | 'monthly_target' | 'tiered'>('per_item');
  const [minQuantityPerInvoice, setMinQuantityPerInvoice] = useState<number>(5);
  const [monthlyTargetQuantity, setMonthlyTargetQuantity] = useState<number>(50);
  const [quantityTiers, setQuantityTiers] = useState<Array<{ fromQty: number; toQty?: number; commissionValue: number; commissionType: CommissionType }>>([
    { fromQty: 1, toQty: 4, commissionValue: 500, commissionType: 'fixed' },
    { fromQty: 5, toQty: 9, commissionValue: 1000, commissionType: 'fixed' },
    { fromQty: 10, commissionValue: 2000, commissionType: 'fixed' }
  ]);

  // شريحة المستفيدين
  const [beneficiaryType, setBeneficiaryType] = useState<BeneficiaryType>('wholesale_only');
  const [allowedCustomerIds, setAllowedCustomerIds] = useState<string[]>([]);
  
  // شروط الصرف وطريقة البيع
  const [payoutTiming, setPayoutTiming] = useState<PayoutTiming>('immediate');
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>('cash');
  const [requiredSaleType, setRequiredSaleType] = useState<RequiredSaleType>('debt_only');
  const [autoSetCartItemToDebt, setAutoSetCartItemToDebt] = useState<boolean>(true);
  
  // تفاصيل الهدية / البونص عند الاختيار
  const [bonusProductId, setBonusProductId] = useState('');
  const [bonusProductQty, setBonusProductQty] = useState<number>(1);

  // مصدر تحمل التكلفة المحاسبية للعمولة
  const [ruleCostSource, setRuleCostSource] = useState<CostChargingSource>('net_profit_per_item');
  const [ruleSupplierId, setRuleSupplierId] = useState('');
  const [ruleNotes, setRuleNotes] = useState('');
  const [isSavingRule, setIsSavingRule] = useState(false);

  // ==========================================
  // حالات فورم تسليم وصرف العمولة (Delivery Form)
  // ==========================================
  const [deliveryCustomerId, setDeliveryCustomerId] = useState('');
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [deliveryMethodUsed, setDeliveryMethodUsed] = useState<PayoutMethod>('cash');
  const [deliveryAmount, setDeliveryAmount] = useState<number>(5000);
  const [deliveryCurrency, setDeliveryCurrency] = useState<'YER' | 'SAR' | 'USD'>('YER');
  const [transferRef, setTransferRef] = useState('');
  const [payoutNotes, setPayoutNotes] = useState('');

  // تسليم كمية مجانية (بونص) أو بسعر أقل
  const [deliveryBonusProductId, setDeliveryBonusProductId] = useState('');
  const [deliveryBonusQty, setDeliveryBonusQty] = useState<number>(1);
  const [deliveryDiscountedPrice, setDeliveryDiscountedPrice] = useState<number>(0);
  const [deliverBonusAsSaleNow, setDeliverBonusAsSaleNow] = useState<boolean>(true);

  // التحميل المحاسبي لتكلفة العمولة
  const [deliveryCostSource, setDeliveryCostSource] = useState<CostChargingSource>('net_profit_per_item');
  const [deliverySupplierId, setDeliverySupplierId] = useState('');
  const [isDelivering, setIsDelivering] = useState(false);

  // اشتراكات البيانات الحية
  useEffect(() => {
    const unsubRules = subscribeToCommissionRules(storeCode, (data) => {
      setRules(data);
    });
    const unsubPayouts = subscribeToCommissionPayouts(storeCode, (data) => {
      setPayouts(data);
    });

    return () => {
      unsubRules();
      unsubPayouts();
    };
  }, [storeCode]);

  // إحصائيات سريعة
  const totalEarnedCommissions = payouts
    .filter(p => p.status !== 'cancelled')
    .reduce((sum, p) => sum + (p.calculatedCommission || 0), 0);

  const readyForPayoutTotal = payouts
    .filter(p => p.status === 'ready_for_payout')
    .reduce((sum, p) => sum + (p.calculatedCommission || 0), 0);

  const pendingPayoutTotal = payouts
    .filter(p => p.status === 'pending')
    .reduce((sum, p) => sum + (p.calculatedCommission || 0), 0);

  const paidOutTotal = payouts
    .filter(p => p.status === 'paid')
    .reduce((sum, p) => sum + (p.calculatedCommission || 0), 0);

  // ==========================================
  // فلترة المنتجات في مودال الإعداد
  // ==========================================
  const filteredInventoryForSelection = useMemo(() => {
    if (!productSearchInput.trim()) return inventoryItems;
    const q = productSearchInput.toLowerCase().trim();
    return inventoryItems.filter(item => 
      item.name?.toLowerCase().includes(q) ||
      item.barcode?.toLowerCase().includes(q) ||
      (item as any).category?.toLowerCase().includes(q)
    );
  }, [inventoryItems, productSearchInput]);

  // المنتجات المختارة حالياً
  const selectedProductsObjects = useMemo(() => {
    return inventoryItems.filter(it => selectedProductIds.includes(it.id));
  }, [inventoryItems, selectedProductIds]);

  // معالجة قراءة الباركود للبحث عن المنتج
  const handleBarcodeScanned = (barcode: string) => {
    setIsScanningForNewRule(false);
    const trimmed = barcode.trim();
    setProductSearchInput(trimmed);
    const matched = inventoryItems.find(it => it.barcode?.trim() === trimmed);
    if (matched) {
      if (!selectedProductIds.includes(matched.id)) {
        setSelectedProductIds(prev => [...prev, matched.id]);
      }
      setBarcodeSearchFeedback(`تم العثور على الصنف: ${matched.name} (السعر: ${matched.price} | المخزون: ${matched.quantity})`);
    } else {
      setBarcodeSearchFeedback(`لم يتم العثور على صنف بالباركود: ${trimmed}`);
    }
    setTimeout(() => setBarcodeSearchFeedback(null), 5000);
  };

  // العميل المختار في التسليم
  const selectedCustomerObj = useMemo(() => {
    return customers.find(c => c.id === deliveryCustomerId) || null;
  }, [customers, deliveryCustomerId]);

  // فلترة قائمة العملاء مع إظهار اسم المحل
  const filteredCustomers = useMemo(() => {
    if (!customerSearchQuery.trim()) return customers;
    const q = customerSearchQuery.toLowerCase().trim();
    return customers.filter(c => 
      c.name?.toLowerCase().includes(q) ||
      c.shopName?.toLowerCase().includes(q) ||
      c.phone?.includes(q)
    );
  }, [customers, customerSearchQuery]);

  // العمولات المستحقة المعلقة للعميل المختار حالياً
  const customerPendingPayouts = useMemo(() => {
    if (!deliveryCustomerId) return [];
    return payouts.filter(p => p.customerId === deliveryCustomerId && p.status !== 'paid' && p.status !== 'cancelled');
  }, [payouts, deliveryCustomerId]);

  // إضافة شريحة كمية جديدة
  const handleAddTier = () => {
    const lastTier = quantityTiers[quantityTiers.length - 1];
    const newFrom = lastTier ? (lastTier.toQty ? lastTier.toQty + 1 : lastTier.fromQty + 5) : 1;
    setQuantityTiers([
      ...quantityTiers,
      { fromQty: newFrom, toQty: newFrom + 4, commissionValue: 1500, commissionType: 'fixed' }
    ]);
  };

  const handleRemoveTier = (index: number) => {
    setQuantityTiers(quantityTiers.filter((_, i) => i !== index));
  };

  // ==========================================
  // حفظ قاعدة العمولة الجديدة
  // ==========================================
  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedProductIds.length === 0) {
      alert('يرجى اختيار منتج واحد على الأقل من المخزن لضبط العمولة عليه');
      return;
    }

    setIsSavingRule(true);
    try {
      const selectedNames = inventoryItems
        .filter(it => selectedProductIds.includes(it.id))
        .map(it => it.name);

      const bonusItem = inventoryItems.find(it => it.id === bonusProductId);
      const supplierItem = suppliers.find(s => s.id === ruleSupplierId);

      const result = await saveCommissionRule({
        storeCode,
        name: ruleName.trim() || `عمولة ${selectedNames.slice(0, 2).join(' و ')}`,
        productIds: selectedProductIds,
        productNames: selectedNames,
        commissionType,
        commissionValue,
        currency,
        beneficiaryType,
        allowedCustomerIds: beneficiaryType === 'selected_customers' ? allowedCustomerIds : [],
        allowedCustomerNames: beneficiaryType === 'selected_customers' 
          ? customers.filter(c => allowedCustomerIds.includes(c.id)).map(c => c.name) 
          : [],
        allowedTiers: beneficiaryType === 'wholesale_only' ? ['wholesale', 'mega_wholesale', 'جملة'] : [],
        payoutTiming,
        payoutMethod,
        bonusProductDetails: payoutMethod === 'bonus_product' && bonusItem ? {
          productId: bonusItem.id,
          productName: bonusItem.name,
          quantity: bonusProductQty,
          estimatedCost: bonusItem.costPrice || bonusItem.cost || 0
        } : undefined,
        requiredSaleType,
        autoSetCartItemToDebt,
        minQuantityPerInvoice: quantityConditionType === 'min_invoice_qty' ? minQuantityPerInvoice : undefined,
        monthlyTargetQuantity: quantityConditionType === 'monthly_target' ? monthlyTargetQuantity : undefined,
        quantityTiers: quantityConditionType === 'tiered' ? quantityTiers : undefined,
        costChargingSource: ruleCostSource,
        supplierId: ruleCostSource === 'charge_to_supplier' ? ruleSupplierId : undefined,
        supplierName: ruleCostSource === 'charge_to_supplier' ? supplierItem?.name : undefined,
        notes: ruleNotes
      });

      if (result.success) {
        setShowNewRuleModal(false);
        // إعادة تهيئة النموذج
        setRuleName('');
        setSelectedProductIds([]);
        setRuleNotes('');
      } else {
        alert(result.error || 'حدث خطأ أثناء حفظ قاعدة العمولة');
      }
    } catch (err: any) {
      alert(err.message || 'حدث خطأ غير متوقع');
    } finally {
      setIsSavingRule(false);
    }
  };

  // ==========================================
  // تنفيذ تسليم وصرف العمولة
  // ==========================================
  const handleDeliverDirectPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryCustomerId) {
      alert('يرجى اختيار العميل / المحل المستفيد من العمولة');
      return;
    }

    setIsDelivering(true);
    try {
      const customer = customers.find(c => c.id === deliveryCustomerId);
      const supplier = suppliers.find(s => s.id === deliverySupplierId);
      const bonusItem = inventoryItems.find(it => it.id === deliveryBonusProductId);

      // إذا اختار تسليم عمولة سابقة معلقة
      if (selectedPayoutForDelivery) {
        await deliverCommissionPayout(storeCode, selectedPayoutForDelivery.id, {
          paidBy: currentUserName,
          deliveryMethod: deliveryMethodUsed,
          transferReference: transferRef,
          payoutNotes,
          costChargingSource: deliveryCostSource,
          supplierId: deliverySupplierId,
          supplierName: supplier?.name,
          bonusDeliveredAsSale: deliverBonusAsSaleNow,
          discountedItemPrice: deliveryDiscountedPrice,
          amount: selectedPayoutForDelivery.calculatedCommission,
          customerId: deliveryCustomerId,
          bonusProductId: deliveryBonusProductId,
          bonusQuantity: deliveryBonusQty
        });
      } else {
        // إنشاء تسليم عمولة مباشر
        await createAndDeliverDirectCommission({
          storeCode,
          customerId: deliveryCustomerId,
          customerName: customer?.name || 'عميل تجاري',
          customerPhone: customer?.phone || '',
          customerShopName: customer?.shopName || '',
          amount: deliveryAmount,
          currency: deliveryCurrency,
          deliveryMethod: deliveryMethodUsed,
          transferReference: transferRef,
          payoutNotes,
          paidBy: currentUserName,
          bonusProductId: deliveryBonusProductId,
          bonusProductName: bonusItem?.name || '',
          bonusQuantity: deliveryBonusQty,
          bonusDeliveredAsSale: deliverBonusAsSaleNow,
          discountedItemPrice: deliveryDiscountedPrice,
          costChargingSource: deliveryCostSource,
          supplierId: deliverySupplierId,
          supplierName: supplier?.name || '',
          ruleName: `صرف عمولة مباشرة للمحل (${customer?.shopName || customer?.name})`
        });
      }

      setShowDirectDeliveryModal(false);
      setSelectedPayoutForDelivery(null);
      setTransferRef('');
      setPayoutNotes('');
      alert('✅ تم تسليم وصرف العمولة وتوثيق القيود المحاسبية بنجاح!');
    } catch (err: any) {
      alert('حدث خطأ أثناء تسليم العمولة: ' + (err.message || ''));
    } finally {
      setIsDelivering(false);
    }
  };

  // فلترة سجل العمولات
  const filteredPayouts = payouts.filter((p) => {
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      return (
        p.customerName?.toLowerCase().includes(term) ||
        p.customerShopName?.toLowerCase().includes(term) ||
        p.productName?.toLowerCase().includes(term) ||
        p.invoiceNumber?.toLowerCase().includes(term) ||
        p.ruleName?.toLowerCase().includes(term)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6" dir="rtl">
      {/* ========================================================= */}
      {/* الرأس والبانر الرئيسي: فصل واضح لأزرار الإعداد والتسليم */}
      {/* ========================================================= */}
      <div className="bg-gradient-to-r from-slate-900 via-purple-950 to-slate-900 p-6 rounded-3xl border border-purple-500/20 text-white shadow-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-amber-600 text-slate-950 flex items-center justify-center font-black shadow-lg shadow-amber-500/20">
            <Award size={32} className="stroke-[2.2]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-white">
                منظومة العمولات وإدارة مستحقات التجار والعملاء
              </h2>
              <span className="text-[10px] bg-amber-500/20 border border-amber-500/40 text-amber-300 font-bold px-2.5 py-0.5 rounded-full">
                إصدار محاسبي متطور
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl leading-relaxed">
              تحكم كامل في ضبط عمولات المنتجات، والبحث بالباركود، والشروط حسب الكمية والتارجت الشهري، مع نافذة مستقلة لتسليم وصرف العمولات للمحلات والمستحقين وتوجيه التكلفة محاسبياً.
            </p>
          </div>
        </div>

        {/* أزرار العمليات الرئيسية المنفصلة */}
        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          {/* الزر 1: إعداد وضبط عمولة منتج جديدة */}
          <button
            type="button"
            onClick={() => {
              setSelectedProductIds([]);
              setShowNewRuleModal(true);
            }}
            className="flex-1 sm:flex-none px-5 py-3 rounded-2xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs sm:text-sm shadow-lg shadow-purple-600/30 flex items-center justify-center gap-2 transition cursor-pointer hover:scale-[1.02] border border-purple-400/30"
          >
            <Sliders size={18} className="text-purple-200" />
            <span>إعداد وضبط عمولة منتج</span>
          </button>

          {/* الزر 2: تسليم وصرف العمولة للمحل/العميل */}
          <button
            type="button"
            onClick={() => {
              setSelectedPayoutForDelivery(null);
              setShowDirectDeliveryModal(true);
            }}
            className="flex-1 sm:flex-none px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 hover:from-amber-300 hover:to-orange-300 text-slate-950 font-black text-xs sm:text-sm shadow-lg shadow-amber-500/25 flex items-center justify-center gap-2 transition cursor-pointer hover:scale-[1.02]"
          >
            <HandCoins size={19} className="stroke-[2.4]" />
            <span>تسليم وصرف العمولة للمحل</span>
          </button>
        </div>
      </div>

      {/* بطاقات المؤشرات المالية والإحصائيات */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-navy-800 p-5 rounded-2xl border border-gray-100 dark:border-navy-700 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-gray-500 dark:text-gray-400 block">
              القواعد النشطة لعمولات الأصناف
            </span>
            <span className="text-xl font-black text-navy-900 dark:text-white mt-1 block">
              {rules.length} قاعدة منتجات
            </span>
            <span className="text-[10px] text-purple-500 font-bold block mt-0.5">مربوطة بالسلة والكميات</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center">
            <Tag size={24} />
          </div>
        </div>

        <div className="bg-white dark:bg-navy-800 p-5 rounded-2xl border border-emerald-500/20 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 block">
              عمولات جاهزة للتسليم والصرف
            </span>
            <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-1 block">
              {readyForPayoutTotal.toLocaleString()} YER
            </span>
            <span className="text-[10px] text-gray-400 block mt-0.5">مستحقة لتجار الجملة والعملاء</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
            <CheckCircle2 size={24} />
          </div>
        </div>

        <div className="bg-white dark:bg-navy-800 p-5 rounded-2xl border border-amber-500/20 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-amber-600 dark:text-amber-400 block">
              عمولات مؤجلة (بانتظار سداد الفاتورة)
            </span>
            <span className="text-xl font-black text-amber-600 dark:text-amber-400 mt-1 block">
              {pendingPayoutTotal.toLocaleString()} YER
            </span>
            <span className="text-[10px] text-gray-400 block mt-0.5">تُصرف بعد سداد الدفعة الثانية للآجل</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
            <Clock size={24} />
          </div>
        </div>

        <div className="bg-white dark:bg-navy-800 p-5 rounded-2xl border border-blue-500/20 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400 block">
              إجمالي العمولات المسلمة
            </span>
            <span className="text-xl font-black text-blue-600 dark:text-blue-400 mt-1 block">
              {paidOutTotal.toLocaleString()} YER
            </span>
            <span className="text-[10px] text-gray-400 block mt-0.5">تم تسليمها نقداً أو خصم دين أو بونص</span>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center">
            <Coins size={24} />
          </div>
        </div>
      </div>

      {/* التبديل بين التبويبات الداخلية */}
      <div className="flex items-center gap-2 border-b border-gray-200 dark:border-navy-700 pb-2">
        <button
          onClick={() => setActiveSubTab('rules')}
          className={`px-5 py-2.5 rounded-xl font-black text-xs transition flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'rules'
              ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
              : 'bg-white dark:bg-navy-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50'
          }`}
        >
          <Layers size={16} />
          <span>إعدادات وضبط عمولات الأصناف ({rules.length})</span>
        </button>

        <button
          onClick={() => setActiveSubTab('payouts')}
          className={`px-5 py-2.5 rounded-xl font-black text-xs transition flex items-center gap-2 cursor-pointer ${
            activeSubTab === 'payouts'
              ? 'bg-purple-600 text-white shadow-md shadow-purple-600/20'
              : 'bg-white dark:bg-navy-800 text-gray-600 dark:text-gray-300 hover:bg-gray-50'
          }`}
        >
          <Award size={16} />
          <span>سجل استحقاق وتسليم العمولات ({payouts.length})</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* التبويب 1: بطاقات قواعد العمولات النشطة */}
      {/* ========================================================= */}
      {activeSubTab === 'rules' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {rules.length === 0 ? (
            <div className="col-span-full p-12 text-center bg-white dark:bg-navy-800 rounded-3xl border border-gray-100 dark:border-navy-700 space-y-3">
              <Sparkles size={40} className="mx-auto text-amber-500 opacity-60" />
              <h3 className="text-base font-black text-navy-900 dark:text-white">
                لا توجد قواعد عمولات مخصصة حالياً
              </h3>
              <p className="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">
                يمكنك الآن تخصيص عمولات لأي منتج بالبحث عنه بالاسم أو مسح الباركود، وتحديد شروط الكمية وسحب التارجت الشهري، وتحديد ما إذا كانت التكلفة تخصم من أرباح الصنف أو تُحمّل على المورد.
              </p>
              <button
                type="button"
                onClick={() => setShowNewRuleModal(true)}
                className="px-6 py-2.5 rounded-xl bg-purple-600 text-white font-bold text-xs hover:bg-purple-700 transition cursor-pointer"
              >
                إضافة أول قاعدة عمولة
              </button>
            </div>
          ) : (
            rules.map((rule) => (
              <div
                key={rule.id}
                className="bg-white dark:bg-navy-800 rounded-2xl border border-gray-100 dark:border-navy-700 p-5 shadow-sm space-y-4 relative overflow-hidden"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-black text-sm text-navy-900 dark:text-white flex items-center gap-1.5">
                      <span>{rule.name}</span>
                    </h4>
                    <span className="text-[10px] text-gray-400 block mt-0.5">
                      {rule.productNames.length} صنف مشمول في القاعدة
                    </span>
                  </div>

                  <div className="text-left">
                    <span className="px-2.5 py-1 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 font-black text-xs">
                      {rule.commissionType === 'fixed'
                        ? `${rule.commissionValue.toLocaleString()} ${rule.currency}`
                        : `${rule.commissionValue}%`}
                    </span>
                  </div>
                </div>

                {/* قائمة الأصناف المشمولة */}
                <div className="space-y-1.5 bg-gray-50 dark:bg-navy-900/60 p-3 rounded-xl text-xs">
                  <span className="text-[10px] font-bold text-gray-400 block">الأصناف المشمولة:</span>
                  <div className="flex flex-wrap gap-1">
                    {rule.productNames.map((name, i) => (
                      <span key={i} className="text-[10px] bg-white dark:bg-navy-800 text-gray-700 dark:text-gray-200 px-2 py-0.5 rounded-md border border-gray-200 dark:border-navy-700 font-medium">
                        {name}
                      </span>
                    ))}
                  </div>
                </div>

                {/* شروط الكمية والهدف */}
                {(rule.minQuantityPerInvoice || rule.monthlyTargetQuantity || (rule.quantityTiers && rule.quantityTiers.length > 0)) && (
                  <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-500/20 text-[11px] space-y-1">
                    <span className="text-[10px] font-bold text-amber-700 dark:text-amber-400 block flex items-center gap-1">
                      <TrendingUp size={12} />
                      <span>شروط الكمية المعتمدة:</span>
                    </span>
                    {rule.minQuantityPerInvoice && (
                      <div className="text-gray-600 dark:text-gray-300">
                        • حد أدنى للفاتورة: <strong className="text-amber-600">{rule.minQuantityPerInvoice} قطع فأكثر</strong>
                      </div>
                    )}
                    {rule.monthlyTargetQuantity && (
                      <div className="text-gray-600 dark:text-gray-300">
                        • تارجت سحب شهري: <strong className="text-amber-600">{rule.monthlyTargetQuantity} قطعة خلال الشهر</strong>
                      </div>
                    )}
                    {rule.quantityTiers && rule.quantityTiers.length > 0 && (
                      <div className="text-gray-600 dark:text-gray-300">
                        • شرائح كميات متدرجة: <strong className="text-amber-600">{rule.quantityTiers.length} شرائح</strong>
                      </div>
                    )}
                  </div>
                )}

                {/* تفاصيل المستفيدين والتحميل المحاسبي */}
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="p-2 rounded-xl bg-gray-50 dark:bg-navy-900/40">
                    <span className="text-gray-400 block text-[9px]">المستحقون:</span>
                    <span className="font-bold text-navy-900 dark:text-white">
                      {rule.beneficiaryType === 'all_customers' && 'كافة العملاء'}
                      {rule.beneficiaryType === 'wholesale_only' && 'تجار الجملة فقط'}
                      {rule.beneficiaryType === 'retail_excluded' && 'استثناء التجزئة'}
                      {rule.beneficiaryType === 'selected_customers' && 'عملاء محددين'}
                    </span>
                  </div>

                  <div className="p-2 rounded-xl bg-gray-50 dark:bg-navy-900/40">
                    <span className="text-gray-400 block text-[9px]">التحميل المحاسبي:</span>
                    <span className="font-bold text-purple-600 dark:text-purple-400 truncate block">
                      {rule.costChargingSource === 'charge_to_supplier' ? `المورد: ${rule.supplierName || 'المورد'}` :
                       rule.costChargingSource === 'total_store_profit' ? 'مصروف أرباح المحل' :
                       rule.costChargingSource === 'marketing_expense' ? 'مصروفات ترويج' : 'أرباح الصنف'}
                    </span>
                  </div>
                </div>

                {/* زر الحذف */}
                <div className="pt-2 border-t border-gray-100 dark:border-navy-700 flex justify-end">
                  <button
                    type="button"
                    onClick={async () => {
                      if (confirm(`هل أنت متأكد من حذف قاعدة العمولة "${rule.name}"؟`)) {
                        await deleteCommissionRule(storeCode, rule.id);
                      }
                    }}
                    className="text-xs text-red-500 hover:text-red-700 font-bold px-2 py-1 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 transition cursor-pointer"
                  >
                    حذف القاعدة
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ========================================================= */}
      {/* التبويب 2: سجل استحقاق وتسليم العمولات */}
      {/* ========================================================= */}
      {activeSubTab === 'payouts' && (
        <div className="bg-white dark:bg-navy-800 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-sm overflow-hidden space-y-4 p-5">
          {/* فلترة وبحث السجل */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="absolute right-3 top-2.5 text-gray-400" size={16} />
              <input
                type="text"
                placeholder="بحث باسم العميل أو المحل أو الصنف..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pr-9 pl-4 py-2 rounded-xl bg-gray-50 dark:bg-navy-900 border border-gray-200 dark:border-navy-700 text-xs text-navy-900 dark:text-white focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={() => setStatusFilter('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  statusFilter === 'all'
                    ? 'bg-purple-600 text-white'
                    : 'bg-gray-100 dark:bg-navy-700 text-gray-600 dark:text-gray-300'
                }`}
              >
                الكل ({payouts.length})
              </button>
              <button
                onClick={() => setStatusFilter('ready_for_payout')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  statusFilter === 'ready_for_payout'
                    ? 'bg-emerald-600 text-white'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40'
                }`}
              >
                جاهزة للصرف
              </button>
              <button
                onClick={() => setStatusFilter('pending')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  statusFilter === 'pending'
                    ? 'bg-amber-600 text-white'
                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40'
                }`}
              >
                بانتظار السداد
              </button>
              <button
                onClick={() => setStatusFilter('paid')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  statusFilter === 'paid'
                    ? 'bg-blue-600 text-white'
                    : 'bg-blue-50 text-blue-700 dark:bg-blue-950/40'
                }`}
              >
                تم التسليم
              </button>
            </div>
          </div>

          {/* جدول العمولات */}
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-gray-50 dark:bg-navy-900/60 text-gray-500 dark:text-gray-400 font-bold border-b border-gray-100 dark:border-navy-700">
                <tr>
                  <th className="p-3.5">العميل والمحل التجاري</th>
                  <th className="p-3.5">الصنف المشمول</th>
                  <th className="p-3.5">قيمة العمولة</th>
                  <th className="p-3.5">طريقة الصرف والتحميل</th>
                  <th className="p-3.5">الحالة</th>
                  <th className="p-3.5 text-center">إجراء التسليم</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-navy-700">
                {filteredPayouts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-gray-400 text-xs">
                      لا توجد سجلات عمولات مطابقة للفلاتر
                    </td>
                  </tr>
                ) : (
                  filteredPayouts.map((p) => {
                    const isReady = p.status === 'ready_for_payout';
                    const isPending = p.status === 'pending';
                    const isPaid = p.status === 'paid';

                    return (
                      <tr key={p.id} className="hover:bg-gray-50/60 dark:hover:bg-navy-900/40 transition">
                        <td className="p-3.5">
                          <div className="font-bold text-navy-900 dark:text-white flex items-center gap-1.5">
                            <span>{p.customerName}</span>
                            {p.customerShopName && (
                              <span className="text-[10px] font-semibold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/40 px-2 py-0.5 rounded-full border border-purple-200 dark:border-purple-800">
                                {p.customerShopName}
                              </span>
                            )}
                          </div>
                          {p.customerPhone && (
                            <span className="text-[10px] text-gray-400 block">{p.customerPhone}</span>
                          )}
                        </td>

                        <td className="p-3.5">
                          <span className="font-semibold text-gray-700 dark:text-gray-200 block">
                            {p.productName}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            الكمية المباعة: {p.quantitySold || 1}
                          </span>
                        </td>

                        <td className="p-3.5">
                          <span className="font-black text-purple-600 dark:text-purple-400 text-sm block">
                            {p.calculatedCommission.toLocaleString()} {p.currency}
                          </span>
                        </td>

                        <td className="p-3.5">
                          <span className="text-[10px] text-gray-600 dark:text-gray-300 font-medium block">
                            {p.payoutMethod === 'cash' ? '💵 نقداً كاش' :
                             p.payoutMethod === 'transfer' ? '🏦 حوالة بنكية' :
                             p.payoutMethod === 'bonus_product' ? '🎁 منتج بونص' : '📝 خصم من الدين'}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            التحميل: {p.costChargingSource === 'charge_to_supplier' ? `مورد: ${p.supplierName || 'المورد'}` : 'أرباح المحل'}
                          </span>
                        </td>

                        <td className="p-3.5">
                          {isReady && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-[10px] border border-emerald-500/20">
                              <CheckCircle2 size={12} />
                              <span>جاهزة للتسليم</span>
                            </span>
                          )}
                          {isPending && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 font-bold text-[10px] border border-amber-500/20">
                              <Clock size={12} />
                              <span>مؤجل (بانتظار السداد)</span>
                            </span>
                          )}
                          {isPaid && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold text-[10px] border border-blue-500/20">
                              <Check size={12} />
                              <span>تم التسليم</span>
                            </span>
                          )}
                        </td>

                        <td className="p-3.5 text-center">
                          <div className="flex items-center justify-center gap-1.5 flex-wrap">
                            {isPaid ? (
                              <span className="text-[10px] text-gray-400 font-mono">
                                سند: {p.payoutReceiptNo || 'مكتمل'}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedPayoutForDelivery(p);
                                  setDeliveryCustomerId(p.customerId);
                                  setDeliveryAmount(p.calculatedCommission);
                                  setDeliveryCurrency(p.currency);
                                  setDeliveryMethodUsed(p.payoutMethod || 'cash');
                                  setShowDirectDeliveryModal(true);
                                }}
                                className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-xs hover:scale-105 active:scale-95 transition shadow-sm cursor-pointer"
                              >
                                تسليم وصرف الآن
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                printVoucherReceipt({
                                  voucherNo: p.payoutReceiptNo || `COM-${String(p.id || '').slice(-6)}`,
                                  voucherType: 'commission_voucher',
                                  title: 'سند صرف نسبة وعمولة',
                                  partyLabel: 'المستفيد',
                                  partyName: p.customerName,
                                  partyPhone: p.customerPhone,
                                  statusBadge: isPaid ? 'تم التسليم' : isReady ? 'جاهزة للصرف' : 'مؤجل',
                                  fields: [
                                    { label: 'الصنف / الخدمة', value: p.productName || 'عمولة مبيعات' },
                                    { label: 'الكمية المباعة', value: String(p.quantitySold || 1) },
                                    {
                                      label: 'طريقة التسليم',
                                      value:
                                        p.payoutMethod === 'cash'
                                          ? 'نقداً كاش'
                                          : p.payoutMethod === 'transfer'
                                            ? 'حوالة بنكية'
                                            : p.payoutMethod === 'bonus_product'
                                              ? 'منتج بونص'
                                              : 'خصم من الدين'
                                    }
                                  ],
                                  totalAmount: Number(p.calculatedCommission || 0),
                                  paidAmount: isPaid ? Number(p.calculatedCommission || 0) : 0,
                                  remainingAmount: isPaid ? 0 : Number(p.calculatedCommission || 0),
                                  currency: p.currency || 'ر.ي',
                                  notes: p.notes || `عمولة مستحقة عن ${p.productName || 'المبيعات'}`
                                })
                              }
                              title="طباعة سند عمولة ثنائي اللغة"
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-navy-800 dark:hover:bg-navy-700 text-slate-700 dark:text-slate-200 font-black text-[11px] flex items-center gap-1 cursor-pointer"
                            >
                              <Printer size={13} />
                              <span>سند عمولة</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* النافذة 1: إعداد وضبط عمولة منتج جديدة (New Rule Modal) */}
      {/* ========================================================= */}
      {showNewRuleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
          <div className="relative w-full max-w-3xl bg-white dark:bg-navy-900 border border-purple-500/30 rounded-3xl shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            {/* رأس النافذة */}
            <div className="p-5 bg-gradient-to-r from-purple-500/15 via-amber-500/10 to-transparent border-b border-purple-500/20 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-purple-600 text-white flex items-center justify-center font-black shadow-md">
                  <Sliders size={22} />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-navy-900 dark:text-white">
                    إعداد وضبط عمولة منتج جديد
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    البحث من المخزن، مسح الباركود، الشروط حسب الكمية والتارجت، والتحميل المحاسبي
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowNewRuleModal(false)}
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-white rounded-xl transition cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {/* محتوى الفورم */}
            <form onSubmit={handleSaveRule} className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
              {/* اسم القاعدة */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                  اسم أو عنوان قاعدة العمولة
                </label>
                <input
                  type="text"
                  placeholder="مثال: عمولة راوترات ومودمات الجملة 2026..."
                  value={ruleName}
                  onChange={(e) => setRuleName(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs text-navy-900 dark:text-white focus:outline-none"
                />
              </div>

              {/* 🔍 البحث واختيار المنتجات بالاسم أو الباركود */}
              <div className="space-y-2 p-4 rounded-2xl bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800/40">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-purple-900 dark:text-purple-200 flex items-center gap-2">
                    <Package size={16} className="text-purple-600" />
                    <span>البحث عن المنتجات من المخزن (بالاسم أو الباركود)</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => setIsScanningForNewRule(!isScanningForNewRule)}
                    className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                  >
                    <Camera size={14} />
                    <span>{isScanningForNewRule ? 'إغلاق الكاميرا' : 'مسح الباركود بالجوال'}</span>
                  </button>
                </div>

                {/* كاميرا مسح الباركود إذا كانت مفعلة */}
                {isScanningForNewRule && (
                  <div className="p-3 bg-slate-900 rounded-2xl border border-purple-500/40 text-center">
                    <span className="text-xs font-bold text-purple-300 block mb-2">
                      وجه كاميرا الجوال نحو باركود المنتج لإضافته وعرض تفاصيله
                    </span>
                    <BarcodeScanner
                      onScan={handleBarcodeScanned}
                      onClose={() => setIsScanningForNewRule(false)}
                    />
                  </div>
                )}

                {barcodeSearchFeedback && (
                  <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                    <CheckCircle2 size={16} />
                    <span>{barcodeSearchFeedback}</span>
                  </div>
                )}

                {/* حقل البحث الكتابي عن المنتج */}
                <div className="relative">
                  <Search className="absolute right-3 top-2.5 text-gray-400" size={16} />
                  <input
                    type="text"
                    placeholder="ابحث باسم المنتج، كود الصنف، أو الباركود (أو امسح بالقارئ السلكي)..."
                    value={productSearchInput}
                    onChange={(e) => setProductSearchInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const found = inventoryItems.find(it => it.barcode === productSearchInput.trim());
                        if (found && !selectedProductIds.includes(found.id)) {
                          setSelectedProductIds(prev => [...prev, found.id]);
                          setBarcodeSearchFeedback(`تمت إضافة: ${found.name}`);
                          setProductSearchInput('');
                        }
                      }
                    }}
                    className="w-full pr-9 pl-4 py-2.5 rounded-xl bg-white dark:bg-navy-900 border border-purple-300 dark:border-purple-700/60 text-xs text-navy-900 dark:text-white focus:outline-none"
                  />
                </div>

                {/* قائمة الأصناف المطابقة للبحث */}
                <div className="max-h-44 overflow-y-auto border border-gray-200 dark:border-navy-700 rounded-xl p-2 bg-white dark:bg-navy-900 space-y-1">
                  {filteredInventoryForSelection.length === 0 ? (
                    <div className="text-xs text-gray-400 p-3 text-center">لا توجد أصناف مطابقة للبحث في المخزن</div>
                  ) : (
                    filteredInventoryForSelection.slice(0, 30).map((item) => {
                      const isSelected = selectedProductIds.includes(item.id);
                      return (
                        <label
                          key={item.id}
                          className={`flex items-center justify-between p-2 rounded-xl text-xs cursor-pointer transition ${
                            isSelected 
                              ? 'bg-purple-500/15 text-purple-800 dark:text-purple-200 font-bold border border-purple-500/30' 
                              : 'hover:bg-gray-50 dark:hover:bg-navy-800 text-gray-700 dark:text-gray-300'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedProductIds([...selectedProductIds, item.id]);
                                } else {
                                  setSelectedProductIds(selectedProductIds.filter(id => id !== item.id));
                                }
                              }}
                              className="rounded text-purple-600 focus:ring-0"
                            />
                            <div>
                              <span>{item.name}</span>
                              {item.barcode && (
                                <span className="text-[10px] text-gray-400 block font-mono">
                                  باركود: {item.barcode}
                                </span>
                              )}
                            </div>
                          </div>
                          
                          <div className="text-left text-[11px]">
                            <span className="font-bold text-purple-600 dark:text-purple-400 block font-mono">
                              {item.price} YER
                            </span>
                            <span className="text-[10px] text-gray-400 block font-mono">
                              المخزون: {item.quantity || 0}
                            </span>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>

                {/* الأصناف المختارة وبطاقات تفاصيلها */}
                {selectedProductsObjects.length > 0 && (
                  <div className="mt-2 space-y-1.5 pt-2 border-t border-purple-200 dark:border-purple-800/40">
                    <span className="text-[11px] font-bold text-purple-800 dark:text-purple-300 block">
                      تفاصيل الأصناف المشمولة المحددة ({selectedProductsObjects.length}):
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedProductsObjects.map((p) => {
                        const cost = p.costPrice || p.cost || 0;
                        const profitMargin = p.price - cost;
                        return (
                          <div key={p.id} className="p-2.5 rounded-xl bg-white dark:bg-navy-900 border border-purple-300 dark:border-purple-700 text-xs flex justify-between items-center shadow-xs">
                            <div>
                              <div className="font-black text-navy-900 dark:text-white">{p.name}</div>
                              <div className="text-[10px] text-gray-400">
                                تكلفة: {cost.toLocaleString()} | سعر البيع: {p.price.toLocaleString()}
                              </div>
                              <div className="text-[10px] text-emerald-600 font-bold">
                                هامش الربح التقريبي: {profitMargin.toLocaleString()} YER
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectedProductIds(selectedProductIds.filter(id => id !== p.id))}
                              className="text-red-500 hover:text-red-700 text-xs font-bold p-1"
                            >
                              إلغاء
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* 💰 قيمة العمولة ونوعها */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    نوع احتساب العمولة
                  </label>
                  <select
                    value={commissionType}
                    onChange={(e) => setCommissionType(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                  >
                    <option value="fixed">مبلغ ثابت لكل قطعة</option>
                    <option value="percentage">نسبة مئوية (%) من السعر</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    قيمة العمولة
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={commissionValue}
                    onChange={(e) => setCommissionValue(parseFloat(e.target.value) || 0)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs font-black text-purple-600 dark:text-purple-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    العملة
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                  >
                    <option value="YER">ريال يمني (YER)</option>
                    <option value="SAR">ريال سعودي (SAR)</option>
                    <option value="USD">دولار أمريكي (USD)</option>
                  </select>
                </div>
              </div>

              {/* 📦 شروط الكمية والهدف الشهري والتارجت */}
              <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800/40 space-y-3">
                <div className="flex items-center gap-2">
                  <TrendingUp size={16} className="text-amber-600" />
                  <span className="text-xs font-black text-amber-900 dark:text-amber-200">
                    شروط احتساب العمولة حسب الكمية والتارجت الشهري
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => setQuantityConditionType('per_item')}
                    className={`p-2 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                      quantityConditionType === 'per_item'
                        ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm'
                        : 'bg-white dark:bg-navy-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-navy-700'
                    }`}
                  >
                    لكل حبة دون حد أدنى
                  </button>

                  <button
                    type="button"
                    onClick={() => setQuantityConditionType('min_invoice_qty')}
                    className={`p-2 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                      quantityConditionType === 'min_invoice_qty'
                        ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm'
                        : 'bg-white dark:bg-navy-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-navy-700'
                    }`}
                  >
                    إن أخذ كمية محددة وأكثر (بالفاتورة)
                  </button>

                  <button
                    type="button"
                    onClick={() => setQuantityConditionType('monthly_target')}
                    className={`p-2 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                      quantityConditionType === 'monthly_target'
                        ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm'
                        : 'bg-white dark:bg-navy-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-navy-700'
                    }`}
                  >
                    تارجت شهري (سحب كمية خلال الشهر)
                  </button>

                  <button
                    type="button"
                    onClick={() => setQuantityConditionType('tiered')}
                    className={`p-2 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                      quantityConditionType === 'tiered'
                        ? 'bg-amber-500 text-slate-950 border-amber-600 shadow-sm'
                        : 'bg-white dark:bg-navy-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-navy-700'
                    }`}
                  >
                    شرائح كميات متدرجة (Tiers)
                  </button>
                </div>

                {/* 1. حد أدنى بالفاتورة */}
                {quantityConditionType === 'min_invoice_qty' && (
                  <div className="p-3 bg-white dark:bg-navy-900 rounded-xl border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-4">
                    <span className="text-xs text-gray-700 dark:text-gray-300 font-bold">
                      الحد الأدنى للكمية في الفاتورة الواحدة لاحتساب العمولة:
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        value={minQuantityPerInvoice}
                        onChange={(e) => setMinQuantityPerInvoice(parseInt(e.target.value) || 1)}
                        className="w-20 p-2 text-center font-black rounded-lg border bg-gray-50 dark:bg-navy-800 text-xs"
                      />
                      <span className="text-xs text-gray-500">قطعة فأكثر</span>
                    </div>
                  </div>
                )}

                {/* 2. تارجت شهري */}
                {quantityConditionType === 'monthly_target' && (
                  <div className="p-3 bg-white dark:bg-navy-900 rounded-xl border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-4">
                    <div>
                      <span className="text-xs text-gray-700 dark:text-gray-300 font-bold block">
                        الكمية التراكمية المستهدفة خلال الشهر الواحد:
                      </span>
                      <span className="text-[10px] text-gray-400">
                        إذا وصل إجمالي سحب العميل شهرياً لهذا الرقم، تُصرف له العمولة كاملة.
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min="1"
                        value={monthlyTargetQuantity}
                        onChange={(e) => setMonthlyTargetQuantity(parseInt(e.target.value) || 1)}
                        className="w-24 p-2 text-center font-black rounded-lg border bg-gray-50 dark:bg-navy-800 text-xs"
                      />
                      <span className="text-xs text-gray-500">قطعة شهرياً</span>
                    </div>
                  </div>
                )}

                {/* 3. شرائح كميات متدرجة */}
                {quantityConditionType === 'tiered' && (
                  <div className="space-y-2 p-3 bg-white dark:bg-navy-900 rounded-xl border border-amber-200 dark:border-amber-800">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                        سلم وشرائح الكميات وقيمة العمولة لكل شريحة:
                      </span>
                      <button
                        type="button"
                        onClick={handleAddTier}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-black text-xs cursor-pointer"
                      >
                        + إضافة شريحة
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {quantityTiers.map((tier, idx) => (
                        <div key={idx} className="flex items-center gap-2 text-xs">
                          <span className="text-gray-400 w-16">من قطعة:</span>
                          <input
                            type="number"
                            value={tier.fromQty}
                            onChange={(e) => {
                              const updated = [...quantityTiers];
                              updated[idx].fromQty = parseInt(e.target.value) || 0;
                              setQuantityTiers(updated);
                            }}
                            className="w-16 p-1.5 text-center font-bold border rounded-lg bg-gray-50 dark:bg-navy-800"
                          />
                          <span className="text-gray-400">إلى:</span>
                          <input
                            type="number"
                            placeholder="فأكثر"
                            value={tier.toQty || ''}
                            onChange={(e) => {
                              const updated = [...quantityTiers];
                              updated[idx].toQty = e.target.value ? parseInt(e.target.value) : undefined;
                              setQuantityTiers(updated);
                            }}
                            className="w-16 p-1.5 text-center font-bold border rounded-lg bg-gray-50 dark:bg-navy-800"
                          />
                          <span className="text-gray-400">قيمة العمولة:</span>
                          <input
                            type="number"
                            value={tier.commissionValue}
                            onChange={(e) => {
                              const updated = [...quantityTiers];
                              updated[idx].commissionValue = parseFloat(e.target.value) || 0;
                              setQuantityTiers(updated);
                            }}
                            className="w-24 p-1.5 text-center font-black text-purple-600 border rounded-lg bg-gray-50 dark:bg-navy-800"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveTier(idx)}
                            className="text-red-500 hover:text-red-700 font-bold px-1"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 👥 شريحة المستفيدين المؤهلين للعمولة */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    من هم المستحقون للعمولة؟
                  </label>
                  <select
                    value={beneficiaryType}
                    onChange={(e) => setBeneficiaryType(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                  >
                    <option value="wholesale_only">تجار الجملة فقط (استثناء التجزئة)</option>
                    <option value="all_customers">كافة العملاء دون استثناء</option>
                    <option value="retail_excluded">عملاء الجملة والموزعين (بدون التجزئة)</option>
                    <option value="selected_customers">عملاء محددين بالاسم فقط</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    شرط طريقة البيع لاحتساب العمولة
                  </label>
                  <select
                    value={requiredSaleType}
                    onChange={(e) => setRequiredSaleType(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                  >
                    <option value="debt_only">
                      ⚠️ دين فقط (مثل المودم المحدد بيعه دين فقط لاحتساب العمولة)
                    </option>
                    <option value="any">أي طريقة بيع (نقد أو دين)</option>
                  </select>
                </div>
              </div>

              {/* 🏢 التحميل المحاسبي لتكلفة العمولة (من أين تخصم في النظام المحاسبي؟) */}
              <div className="p-4 rounded-2xl bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800/40 space-y-3">
                <div className="flex items-center gap-2">
                  <Building size={16} className="text-blue-600" />
                  <span className="text-xs font-black text-blue-900 dark:text-blue-200">
                    التوجيه المحاسبي لتكلفة العمولة (من أين يتم تغطية قيمتها؟)
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                      حساب التكلفة المحاسبية
                    </label>
                    <select
                      value={ruleCostSource}
                      onChange={(e) => setRuleCostSource(e.target.value as any)}
                      className="w-full p-2.5 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                    >
                      <option value="net_profit_per_item">
                        خصم من أرباح هذا الصنف المباع (هامش ربح الصنف)
                      </option>
                      <option value="total_store_profit">
                        خصم من إجمالي أرباح المحل (مصروف عمولات ومبيعات تسويقية)
                      </option>
                      <option value="charge_to_supplier">
                        تحميل التكلفة على المورد (خصم من رصيد توريد المورد)
                      </option>
                      <option value="marketing_expense">
                        قيدها كمصروفات ترويج ودعاية
                      </option>
                    </select>
                  </div>

                  {ruleCostSource === 'charge_to_supplier' && (
                    <div>
                      <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                        اختر المورد المراد تحميل العمولة عليه
                      </label>
                      <select
                        value={ruleSupplierId}
                        onChange={(e) => setRuleSupplierId(e.target.value)}
                        required={ruleCostSource === 'charge_to_supplier'}
                        className="w-full p-2.5 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                      >
                        <option value="">-- اختر المورد من القائمة --</option>
                        {suppliers.map(s => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.phone || 'بدون هاتف'})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* أزرار الإجراءات */}
              <div className="pt-3 border-t border-gray-100 dark:border-navy-700 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowNewRuleModal(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-navy-800 text-gray-500 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>

                <button
                  type="submit"
                  disabled={isSavingRule}
                  className="px-6 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-black text-xs shadow-md transition disabled:opacity-50 cursor-pointer"
                >
                  {isSavingRule ? 'جاري الحفظ...' : 'حفظ وتفعيل قاعدة العمولة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* النافذة 2: تسليم وصرف العمولة للمحل/العميل (Direct Delivery Modal) */}
      {/* ========================================================= */}
      {showDirectDeliveryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
          <div className="relative w-full max-w-2xl bg-white dark:bg-navy-900 border border-amber-500/40 rounded-3xl shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
            {/* رأس النافذة */}
            <div className="p-5 bg-gradient-to-r from-amber-500/20 via-orange-500/10 to-transparent border-b border-amber-500/30 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center font-black shadow-md">
                  <HandCoins size={22} />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-navy-900 dark:text-white">
                    تسليم وصرف عمولة للعميل / المحل
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    اختيار المحل، خصم من الدين، تسليم بونص مجاني أو بسعر مخفض، وتحميل التكلفة محاسبياً
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowDirectDeliveryModal(false);
                  setSelectedPayoutForDelivery(null);
                }}
                className="p-2 text-gray-400 hover:text-gray-600 dark:hover:text-white rounded-xl transition cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleDeliverDirectPayout} className="p-5 sm:p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              {/* 🏪 1. اختيار اسم العميل والمحل */}
              <div className="space-y-1.5 p-4 rounded-2xl bg-gray-50 dark:bg-navy-800 border border-gray-200 dark:border-navy-700">
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                  اختر اسم العميل أو المحل التجاري المستحق للعمولة:
                </label>

                {/* حقل البحث السريع عن المحل والعميل */}
                <div className="relative mb-2">
                  <Search className="absolute right-3 top-2.5 text-gray-400" size={15} />
                  <input
                    type="text"
                    placeholder="ابحث باسم العميل أو اسم المحل (محل كذا) أو رقم الهاتف..."
                    value={customerSearchQuery}
                    onChange={(e) => setCustomerSearchQuery(e.target.value)}
                    className="w-full pr-9 pl-3 py-2 rounded-xl bg-white dark:bg-navy-900 border text-xs text-navy-900 dark:text-white focus:outline-none"
                  />
                </div>

                <select
                  required
                  value={deliveryCustomerId}
                  onChange={(e) => setDeliveryCustomerId(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-white dark:bg-navy-900 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                >
                  <option value="">-- اضغط لاختيار المحل أو العميل --</option>
                  {filteredCustomers.map((cust) => (
                    <option key={cust.id} value={cust.id}>
                      {cust.name} {cust.shopName ? `| [محل: ${cust.shopName}]` : ''} {cust.phone ? `(${cust.phone})` : ''} - (المديونية: {cust.debt || 0} YER)
                    </option>
                  ))}
                </select>

                {/* بطاقة تفاصيل المحل المختار */}
                {selectedCustomerObj && (
                  <div className="mt-2 p-3 bg-white dark:bg-navy-900 rounded-xl border border-amber-300 dark:border-amber-700 text-xs space-y-1">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-navy-900 dark:text-white text-sm">
                        {selectedCustomerObj.name}
                      </span>
                      {selectedCustomerObj.shopName && (
                        <span className="bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold px-2 py-0.5 rounded-md text-[11px]">
                          🏪 {selectedCustomerObj.shopName}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-gray-500 dark:text-gray-400 flex justify-between">
                      <span>الهاتف: {selectedCustomerObj.phone || 'غير مسجل'}</span>
                      <span className="font-bold text-red-500 font-mono">
                        رصيد الدين الحالي: {(selectedCustomerObj.debt || 0).toLocaleString()} YER
                      </span>
                    </div>

                    {/* هل للعميل عمولات سابقة معلقة؟ */}
                    {customerPendingPayouts.length > 0 && (
                      <div className="mt-2 p-2 bg-emerald-50 dark:bg-emerald-950/30 rounded-lg border border-emerald-500/30 text-[11px]">
                        <span className="font-bold text-emerald-700 dark:text-emerald-300 block">
                          ⭐ يوجد للعميل {customerPendingPayouts.length} عمولة سابقة مسجلة بإجمالي: {customerPendingPayouts.reduce((s, p) => s + p.calculatedCommission, 0).toLocaleString()} YER
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 💵 2. تحديد مبلغ العمولة والعملة */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    قيمة العمولة المراد تسليمها
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={deliveryAmount}
                    onChange={(e) => setDeliveryAmount(parseFloat(e.target.value) || 0)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-sm font-black text-amber-600 dark:text-amber-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    العملة
                  </label>
                  <select
                    value={deliveryCurrency}
                    onChange={(e) => setDeliveryCurrency(e.target.value as any)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                  >
                    <option value="YER">ريال يمني (YER)</option>
                    <option value="SAR">ريال سعودي (SAR)</option>
                    <option value="USD">دولار أمريكي (USD)</option>
                  </select>
                </div>
              </div>

              {/* 🎁 3. طريقة التسليم (خصم دين، بونص مجاناً، سعر أقل، تحويل، نقد) */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                  طريقة تسليم وصرف العمولة المعتمدة
                </label>
                <select
                  value={deliveryMethodUsed}
                  onChange={(e) => setDeliveryMethodUsed(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                >
                  <option value="debt_discount">📝 خصم مباشر من رصيد دين العميل (تسوية مديونية)</option>
                  <option value="bonus_product">🎁 إضافة كمية تحسب له مجاناً (بونص)</option>
                  <option value="discounted_price">🏷️ احتساب كمية بسعر أقل / مخفض (سعر تفضيلي)</option>
                  <option value="cash">💵 نقد كاش من الصندوق</option>
                  <option value="transfer">🏦 تحويل بنكي / صرافة</option>
                </select>
              </div>

              {/* تفاصيل إذا كانت حوالة صرافة */}
              {deliveryMethodUsed === 'transfer' && (
                <div>
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                    رقم الحوالة أو اسم الصراف / البنك
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="رقم السند أو الإشعار..."
                    value={transferRef}
                    onChange={(e) => setTransferRef(e.target.value)}
                    className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs text-navy-900 dark:text-white"
                  />
                </div>
              )}

              {/* 📦 تفاصيل إذا اختار كمية بونص مجانية أو سعر مخفض */}
              {(deliveryMethodUsed === 'bonus_product' || deliveryMethodUsed === 'discounted_price') && (
                <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl space-y-3">
                  <span className="text-xs font-black text-amber-700 dark:text-amber-300 block">
                    تفاصيل الصنف الهدية / البونص وتأثير المخزون:
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] font-bold text-gray-600 dark:text-gray-400 block mb-1">
                        اختر الصنف من المخزن
                      </label>
                      <select
                        value={deliveryBonusProductId}
                        onChange={(e) => setDeliveryBonusProductId(e.target.value)}
                        className="w-full p-2 rounded-xl bg-white dark:bg-navy-900 border text-xs"
                      >
                        <option value="">-- اختر الصنف --</option>
                        {inventoryItems.map(it => (
                          <option key={it.id} value={it.id}>
                            {it.name} (المتوفر: {it.quantity || 0})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-gray-600 dark:text-gray-400 block mb-1">
                        الكمية الممنوحة كعمولة
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={deliveryBonusQty}
                        onChange={(e) => setDeliveryBonusQty(parseInt(e.target.value) || 1)}
                        className="w-full p-2 rounded-xl bg-white dark:bg-navy-900 border text-xs font-bold"
                      />
                    </div>
                  </div>

                  {deliveryMethodUsed === 'discounted_price' && (
                    <div>
                      <label className="text-[11px] font-bold text-gray-600 dark:text-gray-400 block mb-1">
                        السعر المخفض المحسوب للقطعة الواحدة
                      </label>
                      <input
                        type="number"
                        placeholder="أدخل السعر المخفض..."
                        value={deliveryDiscountedPrice}
                        onChange={(e) => setDeliveryDiscountedPrice(parseFloat(e.target.value) || 0)}
                        className="w-full p-2 rounded-xl bg-white dark:bg-navy-900 border text-xs font-black text-purple-600"
                      />
                    </div>
                  )}

                  {/* ⚖️ تخيير التاجر: هل تتم عملية البيع والخصم من المخزن الآن؟ */}
                  <div className="p-3 bg-white dark:bg-navy-900 rounded-xl border border-amber-300 dark:border-amber-700/60 flex items-start gap-2">
                    <input
                      type="checkbox"
                      id="deliverBonusAsSaleNow"
                      checked={deliverBonusAsSaleNow}
                      onChange={(e) => setDeliverBonusAsSaleNow(e.target.checked)}
                      className="mt-0.5 rounded text-amber-500 focus:ring-0"
                    />
                    <label htmlFor="deliverBonusAsSaleNow" className="text-xs text-navy-900 dark:text-white cursor-pointer">
                      <strong>هل تتم عملية البيع وإخراج البونص من المخزن الآن؟</strong>
                      <span className="block text-[10px] text-gray-400 mt-0.5">
                        عند التفعيل، سيقوم النظام تلقائياً بخصم ({deliveryBonusQty}) قطعة من مخزون هذا الصنف كعمولة ممنوحة للمحل.
                      </span>
                    </label>
                  </div>
                </div>
              )}

              {/* 🏢 4. تحديد مصدر التكلفة في النظام المحاسبي */}
              <div className="p-4 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/40 space-y-3">
                <span className="text-xs font-black text-blue-900 dark:text-blue-200 block">
                  من أين يتم حساب تكلفة العمولة في النظام المحاسبي؟
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <select
                      value={deliveryCostSource}
                      onChange={(e) => setDeliveryCostSource(e.target.value as any)}
                      className="w-full p-2.5 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-navy-900 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                    >
                      <option value="net_profit_per_item">
                        خصم من أرباح هذا الصنف المحدد (هامش الربح)
                      </option>
                      <option value="total_store_profit">
                        خصم من إجمالي أرباح المحل (مصروف عمولات ومبيعات تسويقية)
                      </option>
                      <option value="charge_to_supplier">
                        تحميل التكلفة على المورد (خصم من رصيد المورد المستحق)
                      </option>
                    </select>
                  </div>

                  {deliveryCostSource === 'charge_to_supplier' && (
                    <div>
                      <select
                        value={deliverySupplierId}
                        onChange={(e) => setDeliverySupplierId(e.target.value)}
                        required={deliveryCostSource === 'charge_to_supplier'}
                        className="w-full p-2.5 rounded-xl border border-blue-300 dark:border-blue-700 bg-white dark:bg-navy-900 text-xs font-bold text-navy-900 dark:text-white focus:outline-none"
                      >
                        <option value="">-- حدد المورد لتحميل العمولة عليه --</option>
                        {suppliers.map(s => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.phone || 'مورد'})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* ملاحظات الصرف */}
              <div>
                <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
                  ملاحظات أو توضيحات التسليم
                </label>
                <textarea
                  rows={2}
                  placeholder="أي ملاحظات أو رقم سند التسليم الموقع..."
                  value={payoutNotes}
                  onChange={(e) => setPayoutNotes(e.target.value)}
                  className="w-full p-2.5 rounded-xl border border-gray-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-800 text-xs text-navy-900 dark:text-white"
                />
              </div>

              {/* أزرار التأكيد */}
              <div className="pt-3 border-t border-gray-100 dark:border-navy-700 flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setShowDirectDeliveryModal(false);
                    setSelectedPayoutForDelivery(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-navy-800 text-xs font-bold text-gray-500 cursor-pointer"
                >
                  إلغاء
                </button>

                <button
                  type="submit"
                  disabled={isDelivering}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black text-xs shadow-md transition disabled:opacity-50 cursor-pointer hover:scale-[1.02]"
                >
                  {isDelivering ? 'جاري التسليم والتوثيق...' : 'تأكيد وصرف العمولة وتوثيق القيد المحاسبي'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

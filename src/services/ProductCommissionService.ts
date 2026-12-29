/**
 * 👑 ProductCommissionService.ts
 * ----------------------------------------------------
 * محرك عمولات المنتجات والمبيعات والتسليم (Product Commission & Payout Engine)
 * 
 * الميزات:
 * 1. ضبط عمولة مخصصة لكل صنف/منتج (مبلغ ثابت أو نسبة).
 * 2. تحديد توقيت استحقاق وتسليم العمولة:
 *    - فوري عند البيع
 *    - بعد سداد الدفعة الأولى
 *    - عند سداد الدفعة الثانية ومحاسبة السابقة
 *    - عند سداد كامل قيمة الفاتورة
 * 3. طرق تسليم وصرف العمولة:
 *    - نقد (صرف من الصندوق)
 *    - حوالة بنكية / صرافة
 *    - منتج عيني مجاني بكمية محددة (بونص)
 *    - خصم مباشر من حساب الدين
 * 4. تحديد الفئات المؤهلة:
 *    - كافة العملاء
 *    - طبقة تجارية محددة (تجار الجملة فقط، جملة الجملة، واستثناء التجزئة)
 *    - عملاء محددين بالاسم
 * 5. شرط البيع بالدين للصنف ذي العمولة (Mandatory Credit Sale for Commission Item).
 * 6. تتبع وصرف العمولات وإصدار سندات التصفية.
 */

import { 
  collection, 
  doc, 
  addDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  serverTimestamp, 
  updateDoc, 
  deleteDoc,
  Timestamp 
} from 'firebase/firestore';
import { db } from '../firebase';

export type CommissionReleaseTiming = 
  | 'immediate'             // فوري عند البيع
  | 'after_first_payment'   // بعد سداد الدفعة الأولى
  | 'on_second_payment'     // عند سداد الدفعة الثانية ومحاسبة السابقة
  | 'on_full_payment';      // بعد سداد كامل قيمة الفاتورة

export type CommissionPayoutMethod = 
  | 'cash'                  // نقد من الصندوق
  | 'transfer'              // حوالة بنكية / صرافة
  | 'free_product'          // منتج مجاني بكمية محددة
  | 'debt_discount';        // خصم مباشر من الدين

export type EligibleCustomerTarget = 
  | 'all'                   // كافة العملاء
  | 'wholesale_only'        // تجار الجملة وجملة الجملة فقط (استثناء التجزئة)
  | 'specific_customers';   // عملاء محددين بالاسم

export interface ProductCommissionRule {
  id?: string;
  storeId: string;
  productId: string;
  productName: string;
  productBarcode?: string;
  commissionType: 'fixed_amount' | 'percentage';
  commissionValue: number; // المبلغ أو النسبة
  currency: string;
  releaseTiming: CommissionReleaseTiming;
  payoutMethod: CommissionPayoutMethod;
  bonusProductId?: string;     // الصنف المجاني في حال كان التسليم منتج
  bonusProductName?: string;
  bonusQuantity?: number;      // كمية المنتج المجاني
  eligibleTarget: EligibleCustomerTarget;
  specificCustomerIds?: string[]; // معرفات العملاء المحددين
  specificCustomerNames?: string[];
  mandatoryCreditSale: boolean; // هل بيع هذا المنتج حصراً كـ دين/آجل لاحتساب العمولة
  minimumQuantityRequired: number; // أدنى كمية لاحتساب العمولة (افتراضي 1)
  monthlyTargetQuantity?: number; // أو تحقيق كمية شهرية مسحوبة
  costChargingSource?: 'net_profit_per_item' | 'total_store_profit' | 'charge_to_supplier' | 'marketing_expense';
  supplierId?: string;
  supplierName?: string;
  notes?: string;
  isActive: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export interface CommissionAccrualRecord {
  id?: string;
  storeId: string;
  ruleId: string;
  productId: string;
  productName: string;
  invoiceId: string;
  invoiceNumber?: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  customerShopName?: string;
  quantitySold: number;
  calculatedCommissionAmount: number;
  currency: string;
  releaseTiming: CommissionReleaseTiming;
  payoutMethod: CommissionPayoutMethod;
  bonusProductName?: string;
  bonusQuantity?: number;
  mandatoryCreditApplied: boolean;
  status: 'pending' | 'ready_for_payout' | 'paid' | 'cancelled';
  paidAt?: any;
  paidBy?: string;
  payoutNotes?: string;
  transferRefNumber?: string;
  costChargingSource?: string;
  supplierId?: string;
  supplierName?: string;
  bonusDeliveredAsSale?: boolean;
  discountedItemPrice?: number;
  createdAt: any;
}

class ProductCommissionService {
  private RULES_CACHE_KEY = 'jam_product_commission_rules';
  private ACCRUALS_CACHE_KEY = 'jam_commission_accruals';

  // 1. جلب قواعد العمولات لمتجر معين
  public async getRules(storeId: string): Promise<ProductCommissionRule[]> {
    try {
      const q = query(
        collection(db, 'product_commission_rules'),
        where('storeId', '==', storeId)
      );
      const snap = await getDocs(q);
      const list: ProductCommissionRule[] = [];
      snap.forEach(d => {
        list.push({ id: d.id, ...d.data() } as ProductCommissionRule);
      });

      if (list.length > 0) {
        localStorage.setItem(`${this.RULES_CACHE_KEY}_${storeId}`, JSON.stringify(list));
        return list;
      }
    } catch (e) {
      console.warn('Notice fetching commission rules from Firestore:', e);
    }

    try {
      const cached = localStorage.getItem(`${this.RULES_CACHE_KEY}_${storeId}`);
      if (cached) return JSON.parse(cached);
    } catch (e) {}

    return [];
  }

  // 2. حفظ أو تحديث قاعدة عمولة على منتج
  public async saveRule(rule: ProductCommissionRule): Promise<{ success: boolean; ruleId?: string; error?: string }> {
    try {
      if (rule.id) {
        const docRef = doc(db, 'product_commission_rules', rule.id);
        await updateDoc(docRef, {
          ...rule,
          updatedAt: serverTimestamp()
        });
        return { success: true, ruleId: rule.id };
      } else {
        const docRef = await addDoc(collection(db, 'product_commission_rules'), {
          ...rule,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        return { success: true, ruleId: docRef.id };
      }
    } catch (err: any) {
      console.error('Error saving commission rule:', err);
      return { success: false, error: err.message || 'فشل حفظ قاعدة العمولة' };
    }
  }

  // 3. حذف قاعدة عمولة
  public async deleteRule(ruleId: string): Promise<boolean> {
    try {
      await deleteDoc(doc(db, 'product_commission_rules', ruleId));
      return true;
    } catch (e) {
      console.error('Error deleting commission rule:', e);
      return false;
    }
  }

  // 4. تقييم هل الصنف في السلة مؤهل للعمولة وما هي الشروط
  public evaluateProductCommission(
    productId: string,
    customer: { id?: string; name?: string; tier?: string; customerType?: string } | null,
    quantity: number,
    itemPrice: number,
    rules: ProductCommissionRule[]
  ): {
    hasCommission: boolean;
    rule: ProductCommissionRule | null;
    estimatedCommission: number;
    mandatoryCredit: boolean;
    reason?: string;
  } {
    const activeRule = rules.find(r => r.productId === productId && r.isActive);
    if (!activeRule) {
      return { hasCommission: false, rule: null, estimatedCommission: 0, mandatoryCredit: false };
    }

    // تحقق من أدنى كمية
    if (quantity < (activeRule.minimumQuantityRequired || 1)) {
      return {
        hasCommission: false,
        rule: activeRule,
        estimatedCommission: 0,
        mandatoryCredit: false,
        reason: `الكمية أقل من الحد الأدنى للعمولة (${activeRule.minimumQuantityRequired})`
      };
    }

    // تحقق من الفئة المستهدفة
    if (activeRule.eligibleTarget === 'wholesale_only') {
      const cType = (customer?.tier || customer?.customerType || '').toLowerCase();
      const isRetail = cType.includes('retail') || cType.includes('تجزئة');
      if (isRetail) {
        return {
          hasCommission: false,
          rule: activeRule,
          estimatedCommission: 0,
          mandatoryCredit: false,
          reason: 'العمولة خاصة بتجار الجملة ومستثنى منها عملاء التجزئة'
        };
      }
    } else if (activeRule.eligibleTarget === 'specific_customers') {
      const isMatched = activeRule.specificCustomerIds?.includes(customer?.id || '');
      if (!isMatched) {
        return {
          hasCommission: false,
          rule: activeRule,
          estimatedCommission: 0,
          mandatoryCredit: false,
          reason: 'هذا العميل غير مشمول في قائمة عملاء العمولة المحددين'
        };
      }
    }

    // احتساب قيمة العمولة
    let calc = 0;
    if (activeRule.commissionType === 'fixed_amount') {
      calc = activeRule.commissionValue * quantity;
    } else {
      calc = (itemPrice * quantity * activeRule.commissionValue) / 100;
    }

    return {
      hasCommission: true,
      rule: activeRule,
      estimatedCommission: parseFloat(calc.toFixed(2)),
      mandatoryCredit: activeRule.mandatoryCreditSale
    };
  }

  // 5. تسجيل استحقاق عمولة عند إصدار فاتورة بيع
  public async recordAccrual(accrual: Omit<CommissionAccrualRecord, 'id' | 'createdAt'>): Promise<{ success: boolean; id?: string }> {
    try {
      const docRef = await addDoc(collection(db, 'commission_records'), {
        ...accrual,
        createdAt: serverTimestamp()
      });
      return { success: true, id: docRef.id };
    } catch (err: any) {
      console.error('Error recording commission accrual:', err);
      return { success: false };
    }
  }

  // 6. جلب سجلات العمولات لمتجر
  public async getAccruals(storeId: string): Promise<CommissionAccrualRecord[]> {
    try {
      const q = query(
        collection(db, 'commission_records'),
        where('storeId', '==', storeId),
        orderBy('createdAt', 'desc')
      );
      const snap = await getDocs(q);
      const list: CommissionAccrualRecord[] = [];
      snap.forEach(d => {
        list.push({ id: d.id, ...d.data() } as CommissionAccrualRecord);
      });
      return list;
    } catch (e) {
      console.warn('Notice fetching commission accruals:', e);
      return [];
    }
  }

  // 7. تسليم وتصفية العمولة للمستفيد
  public async executePayout(
    recordId: string, 
    payoutDetails: {
      payoutMethod: CommissionPayoutMethod;
      paidBy: string;
      notes?: string;
      transferRefNumber?: string;
      boxId?: string;
      storeId: string;
      customerId?: string;
      amount: number;
    }
  ): Promise<{ success: boolean; message: string }> {
    try {
      const recRef = doc(db, 'commission_records', recordId);
      await updateDoc(recRef, {
        status: 'paid',
        paidAt: serverTimestamp(),
        paidBy: payoutDetails.paidBy,
        payoutMethod: payoutDetails.payoutMethod,
        payoutNotes: payoutDetails.notes || '',
        transferRefNumber: payoutDetails.transferRefNumber || ''
      });

      // توثيق في الحركات المالية إذا كانت نقدية أو خصم دين
      try {
        if (payoutDetails.payoutMethod === 'cash') {
          await addDoc(collection(db, 'transactions'), {
            ownerId: payoutDetails.storeId,
            type: 'expense',
            amount: payoutDetails.amount,
            category: 'عمولات مبيعات منصرفة',
            description: `صرف عمولة مبيعات نقداً للمستفيد - إشراف: ${payoutDetails.paidBy}`,
            boxId: payoutDetails.boxId || 'CASH_BOX',
            createdAt: serverTimestamp()
          });
        } else if (payoutDetails.payoutMethod === 'debt_discount' && payoutDetails.customerId) {
          // تسجيل سند خصم من الدين
          await addDoc(collection(db, 'transactions'), {
            ownerId: payoutDetails.storeId,
            type: 'receipt',
            amount: payoutDetails.amount,
            category: 'خصم عمولة من دين العميل',
            description: `تسوية مديونية العميل بخصم عمولة مبيعات مستحقة`,
            customerId: payoutDetails.customerId,
            createdAt: serverTimestamp()
          });
        }
      } catch (transE) {
        console.warn('Notice adding transaction for commission payout:', transE);
      }

      return { success: true, message: 'تم تسليم وتصفية العمولة بنجاح وتوثيق أثرها المالي!' };
    } catch (err: any) {
      console.error('Error executing payout:', err);
      return { success: false, message: err.message || 'فشل تسليم العمولة' };
    }
  }
}

export const productCommissionService = new ProductCommissionService();

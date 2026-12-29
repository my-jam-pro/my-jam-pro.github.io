/**
 * 💼 commissionsAndDrawerService.ts
 * ----------------------------------------------------
 * خدمة إدارة الفائض والعجز (الدرج) ومنظومة العمولات المتقدمة
 * متوافقة مع العزل التام بين المحلات (storeCode / shopId)
 */

import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  onSnapshot, 
  serverTimestamp, 
  updateDoc,
  addDoc,
  increment,
  runTransaction
} from 'firebase/firestore';
import { db } from '../firebase';
import { accountingService } from './accountingService';
import Big from 'big.js';

// ----------------------------------------------------------------------
// 1. واجهات الفائض والعجز للدرج اليومي (Cash Drawer Surplus & Deficit)
// ----------------------------------------------------------------------

export type DrawerStatus = 'surplus' | 'deficit' | 'balanced';
export type ShiftType = 'morning' | 'evening' | 'night' | 'full_day';
export type SettlementAction = 
  | 'transfer_to_surplus_fund' // ترحيل لحساب وسيط فائض الصندوق / الأمانات
  | 'hold_on_cashier'          // قيد العجز على ذمة الموظف / الكاشير
  | 'operational_adjustment'   // تسوية أرباح / خسائر تشغيلية
  | 'pending_investigation';   // معلق قيد المراجعة وتدقيق الكاميرات

export interface DrawerAdjustmentHistoryEntry {
  editedAt: string;
  editedByUid: string;
  editedByName: string;
  previousBookBalance: number;
  newBookBalance: number;
  previousActual: number;
  newActual: number;
  previousSurplus: number;
  newSurplus: number;
  previousDeficit: number;
  newDeficit: number;
  reason: string;
}

export interface CashDrawerReconciliation {
  id: string;
  storeCode: string;
  date: string; // YYYY-MM-DD
  timestamp: any;
  cashierId: string;
  cashierName: string;
  currency: 'YER' | 'SAR' | 'USD';
  systemBookBalance: number;    // الرصيد الدفتري المسجل في النظام
  actualCountedBalance: number; // المبلغ الفعلي في الدرج (المعدود باليد)
  difference: number;           // الفارق = الفعلي - الدفتري
  status: DrawerStatus;         // فائض (زلط فايز) / عجز / مطابق
  surplusAmount: number;        // الزيادة إن وجدت
  deficitAmount: number;        // النقص إن وجد
  shiftType: ShiftType;
  cameraNotes: string;          // توثيق الكاميرات والملاحظات الرقابية
  settlementAction: SettlementAction;
  settled: boolean;
  notes?: string;
  receiptNumber: string;
  surplusWithdrawn?: boolean;
  withdrawnAmount?: number;
  withdrawnAt?: string;
  withdrawnByUid?: string;
  withdrawnByName?: string;
  withdrawnNote?: string;
  adjustmentHistory?: DrawerAdjustmentHistoryEntry[];
  createdAt: any;
  updatedAt?: any;
}

// ----------------------------------------------------------------------
// 2. واجهات ضبط عمولات المنتجات (Product Commission Rules)
// ----------------------------------------------------------------------

export type CommissionType = 'fixed' | 'percentage';
export type BeneficiaryType = 'all_customers' | 'selected_customers' | 'wholesale_only' | 'retail_excluded';
export type PayoutTiming = 'immediate' | 'deferred_until_next_batch'; // فوري أو مؤجل حتى يوفي الدفعة الثانية ويحاسب السابقة
export type PayoutMethod = 'cash' | 'transfer' | 'bonus_product' | 'debt_discount'; // نقد، حوالة، منتج، خصم من الدين
export type RequiredSaleType = 'any' | 'debt_only' | 'cash_only';

export type CostChargingSource = 
  | 'net_profit_per_item'      // خصم من أرباح هذا الصنف المباع
  | 'total_store_profit'       // خصم من إجمالي أرباح المحل (مصروف تسويق وعمولات)
  | 'charge_to_supplier'       // تحميلها على حساب المورد كـ دعم بونص/خصم توريد
  | 'marketing_expense';       // تسجيلها كمصروفات دعاية وترويج

export interface CommissionRule {
  id: string;
  storeCode: string;
  name: string; // اسم قاعدة العمولة
  productIds: string[]; // معرفات المنتجات المشمولة
  productNames: string[]; // أسماء المنتجات
  commissionType: CommissionType;
  commissionValue: number; // القيمة (مبلغ ثابت أو نسبة مئوية)
  currency: 'YER' | 'SAR' | 'USD';
  
  // شريحة المستفيدين
  beneficiaryType: BeneficiaryType;
  allowedCustomerIds?: string[];
  allowedCustomerNames?: string[];
  allowedTiers?: string[]; // مثل 'wholesale', 'mega_wholesale'
  
  // شروط الاستحقاق وموعد التسليم
  payoutTiming: PayoutTiming;
  payoutMethod: PayoutMethod;
  bonusProductDetails?: {
    productId: string;
    productName: string;
    quantity: number; // مثلاً قطعة واحدة هدية
    estimatedCost?: number; // تكلفة القطعة المحاسبية
  };
  
  // شرط البيع بالدين للصنف (مثل مودم محدد بيعه دين فقط لاحتساب العمولة)
  requiredSaleType: RequiredSaleType;
  autoSetCartItemToDebt: boolean; // جعل الصنف دين فقط في السلة

  // 🌟 ميزات محاسبية وتجارية متقدمة (حسب طلب التاجر)
  // 1. العمولة حسب الكمية (شرط حد أدنى للفاتورة، أو سلم كميات متدرج)
  minQuantityPerInvoice?: number; // إذا أخذ كمية محددة وأكثر في الفاتورة الواحدة
  monthlyTargetQuantity?: number; // أو حقق كمية شهرية مسحوبة محددة
  quantityTiers?: {
    fromQty: number;
    toQty?: number;
    commissionValue: number;
    commissionType: CommissionType;
  }[];

  // 2. المحاسبة وتكلفة العمولة (من أين تخصم؟)
  costChargingSource?: CostChargingSource;
  supplierId?: string; // في حال تحميلها على المورد
  supplierName?: string;
  
  isActive: boolean;
  createdAt: any;
  updatedAt?: any;
  createdBy?: string;
  notes?: string;
}

// ----------------------------------------------------------------------
// 3. واجهات سجل استحقاق وتسليم العمولات (Commission Payouts & Records)
// ----------------------------------------------------------------------

export type PayoutStatus = 'pending' | 'ready_for_payout' | 'paid' | 'cancelled';

export interface CommissionPayoutRecord {
  id: string;
  storeCode: string;
  ruleId: string;
  ruleName: string;
  invoiceId?: string;
  invoiceNumber?: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  customerShopName?: string; // اسم المحل التجاري للعميل
  productId: string;
  productName: string;
  quantitySold: number;
  unitPrice: number;
  saleTotal: number;
  calculatedCommission: number;
  currency: 'YER' | 'SAR' | 'USD';
  
  // شروط الصرف
  payoutTiming: PayoutTiming;
  payoutMethod: PayoutMethod;
  bonusProductDetails?: {
    productId: string;
    productName: string;
    quantity: number;
    estimatedCost?: number;
  };
  requiredSaleType: RequiredSaleType;
  
  status: PayoutStatus;
  isSaleDebtPaid?: boolean; // هل تم سداد الفاتورة السابقة
  
  // بيانات التسليم عند الصرف
  paidAt?: any;
  paidBy?: string;
  payoutReceiptNo?: string;
  deliveryMethodUsed?: PayoutMethod;
  transferReference?: string;
  payoutNotes?: string;

  // خيارات التسليم المالي المحاسبي
  costChargingSource?: CostChargingSource;
  supplierId?: string;
  supplierName?: string;
  bonusDeliveredAsSale?: boolean; // هل تم إنشاء عملية بيع للصنف الهدية بخصم 100% لإخراجه من المخزن
  discountedItemPrice?: number;   // سعر خاص مخفض بدلاً من الكاش
  
  createdAt: any;
}

// ----------------------------------------------------------------------
// دوال الفائض والعجز (Drawer Reconciliation)
// ----------------------------------------------------------------------

const LOCAL_STORAGE_DRAWER_PREFIX = 'jam_drawer_records_';
const LOCAL_STORAGE_RULES_PREFIX = 'jam_commission_rules_';
const LOCAL_STORAGE_PAYOUTS_PREFIX = 'jam_commission_payouts_';

export const saveDrawerReconciliation = async (
  record: Omit<CashDrawerReconciliation, 'id' | 'createdAt' | 'receiptNumber'>
): Promise<{ success: boolean; id: string; error?: string }> => {
  try {
    const storeCode = record.storeCode || 'default_store';
    const id = `DRW_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const receiptNumber = `CLS-${Date.now().toString().slice(-6)}`;
    
    const docData: CashDrawerReconciliation = {
      ...record,
      id,
      receiptNumber,
      createdAt: serverTimestamp()
    };

    // حفظ في Firestore + الترحيل المحاسبي الآلي للفائض والعجز (GL & Vault v1)
    try {
      await setDoc(doc(db, 'stores', storeCode, 'cash_drawer_reconciliations', id), docData);

      const diff = Number(record.difference || 0);
      if (Math.abs(diff) > 0.001) {
        // 1. تعديل رصيد الصندوق النقدي الرئيسي والخزنة v1 ليطابق المبلغ الفعلي المعدود في الدرج
        try {
          await setDoc(doc(db, 'stores', storeCode, 'customBoxes', 'CASH_BOX'), {
            id: 'CASH_BOX',
            balance: increment(diff),
            ownerId: storeCode,
            updatedAt: serverTimestamp()
          }, { merge: true });
          await setDoc(doc(db, 'vaults', `${storeCode}-v1`), {
            id: 'v1',
            name: 'صندوق النقد الرئيسي (الكاش)',
            type: 'cash',
            balance: increment(diff),
            ownerId: storeCode,
            storeId: storeCode,
            updatedAt: serverTimestamp()
          }, { merge: true });
          await setDoc(doc(db, 'stores', storeCode, 'vaults', 'v1'), {
            id: 'v1',
            name: 'صندوق النقد الرئيسي (الكاش)',
            type: 'cash',
            balance: increment(diff),
            ownerId: storeCode,
            storeId: storeCode,
            updatedAt: serverTimestamp()
          }, { merge: true });
        } catch (boxErr) {
          console.warn('Drawer box/vault sync notice:', boxErr);
        }

        // 2. قيد محاسبي آلي في دفتر اليومية وشجرة الحسابات (GL)
        try {
          const isSurplus = record.status === 'surplus' && record.surplusAmount > 0;
          const amountAbs = isSurplus ? record.surplusAmount : record.deficitAmount;
          if (amountAbs > 0) {
            await accountingService.recordJournalEntry({
              date: record.date || new Date().toISOString().split('T')[0],
              description: isSurplus
                ? `تسوية فائض الصندوق اليومي (زلط فايز) #${receiptNumber} - الكاشير: ${record.cashierName}`
                : `تسوية عجز الصندوق اليومي #${receiptNumber} - الكاشير: ${record.cashierName}`,
              referenceType: 'adjustment',
              referenceId: id,
              ownerId: storeCode,
              createdBy: record.cashierId,
              skipVaultSync: true,
              entries: isSurplus
                ? [
                    {
                      accountId: '1101',
                      accountName: 'الصندوق الرئيسي (الكاش)',
                      debit: amountAbs,
                      credit: 0
                    },
                    {
                      accountId: record.settlementAction === 'operational_adjustment' ? '4200' : '2105',
                      accountName: record.settlementAction === 'operational_adjustment' ? 'إيرادات تسويات وفائض الصندوق' : 'أمانات فائض الصندوق (زلط فايز)',
                      debit: 0,
                      credit: amountAbs
                    }
                  ]
                : [
                    {
                      accountId: record.settlementAction === 'hold_on_cashier' ? '1103' : '5205',
                      accountName: record.settlementAction === 'hold_on_cashier'
                        ? `عهدة وذمم الموظفين (عجز الصندوق - ${record.cashierName})`
                        : 'مصاريف وخسائر عجز الصندوق',
                      debit: amountAbs,
                      credit: 0
                    },
                    {
                      accountId: '1101',
                      accountName: 'الصندوق الرئيسي (الكاش)',
                      debit: 0,
                      credit: amountAbs
                    }
                  ]
            });
          }
        } catch (glErr) {
          console.warn('Drawer GL entry notice:', glErr);
        }
      }
    } catch (fsErr) {
      console.warn('⚠️ تعذر الحفظ في Firestore مباشرة، سيتم الحفظ محلياً:', fsErr);
    }

    // حفظ محلي لضمان العمل أوفلاين
    try {
      const key = `${LOCAL_STORAGE_DRAWER_PREFIX}${storeCode}`;
      const existing = JSON.parse(localStorage.getItem(key) || '[]');
      existing.unshift({ ...docData, createdAt: new Date().toISOString() });
      localStorage.setItem(key, JSON.stringify(existing.slice(0, 500)));
    } catch (e) {
      console.warn('LocalStorage error:', e);
    }

    return { success: true, id };
  } catch (error: any) {
    console.error('Error saving drawer reconciliation:', error);
    return { success: false, id: '', error: error.message };
  }
};

export const subscribeToDrawerReconciliations = (
  storeCode: string,
  callback: (records: CashDrawerReconciliation[]) => void
) => {
  if (!storeCode) return () => {};

  const colRef = collection(db, 'stores', storeCode, 'cash_drawer_reconciliations');
  const q = query(colRef, orderBy('createdAt', 'desc'));

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      const records = snapshot.docs.map(doc => doc.data() as CashDrawerReconciliation);
      if (records.length > 0) {
        callback(records);
        try {
          localStorage.setItem(`${LOCAL_STORAGE_DRAWER_PREFIX}${storeCode}`, JSON.stringify(records.slice(0, 500)));
        } catch (_) {}
      } else {
        // Fallback local
        const local = JSON.parse(localStorage.getItem(`${LOCAL_STORAGE_DRAWER_PREFIX}${storeCode}`) || '[]');
        callback(local);
      }
    },
    (error) => {
      console.warn('Fallback to local drawer records on error:', error);
      const local = JSON.parse(localStorage.getItem(`${LOCAL_STORAGE_DRAWER_PREFIX}${storeCode}`) || '[]');
      callback(local);
    }
  );

  return unsubscribe;
};

/**
 * 👑 سحب أو استلام الفائض (الزلط الفايز) من قبل مالك المحل مع قيد مالي آلي وتوثيق رقابي
 */
export const withdrawSurplusByOwner = async (params: {
  storeCode: string;
  record: CashDrawerReconciliation;
  amount: number;
  ownerUid: string;
  ownerName: string;
  note?: string;
}): Promise<{ success: boolean; error?: string }> => {
  try {
    const { storeCode, record, amount, ownerUid, ownerName, note } = params;
    const prevWithdrawn = Number(record.withdrawnAmount || 0);
    const remaining = Math.max(0, Number(record.surplusAmount || 0) - prevWithdrawn);
    const withdrawVal = Number(amount);

    if (!Number.isFinite(withdrawVal) || withdrawVal <= 0 || withdrawVal > remaining + 0.001) {
      return { success: false, error: 'المبلغ المدخل غير صالح أو يتجاوز الفائض المتاح للسحب' };
    }

    let totalWithdrawn = Number((prevWithdrawn + withdrawVal).toFixed(2));
    let fullyWithdrawn = totalWithdrawn >= Number(record.surplusAmount || 0) - 0.001;
    const nowIso = new Date().toISOString();
    const resolvedNote = (note || '').trim() || 'تم سحب واستلام الفائض بواسطة مالك المحل';

    try {
      const recRef = doc(db, 'stores', storeCode, 'cash_drawer_reconciliations', record.id);
      if (typeof navigator === 'undefined' || navigator.onLine) {
        // Atomic server-authoritative check to prevent concurrent double-withdrawal across tabs/clicks
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(recRef);
          if (!snap.exists()) {
            throw new Error('SURPLUS_RECORD_NOT_FOUND');
          }
          const live = snap.data() as any;
          const liveSurplus = Number(live.surplusAmount || 0);
          const liveWithdrawn = Number(live.withdrawnAmount || 0);
          const liveRemaining = Math.max(0, liveSurplus - liveWithdrawn);
          if (withdrawVal > liveRemaining + 0.001) {
            throw new Error('SURPLUS_EXCEEDED');
          }
          totalWithdrawn = Number((liveWithdrawn + withdrawVal).toFixed(2));
          fullyWithdrawn = totalWithdrawn >= liveSurplus - 0.001;
          tx.update(recRef, {
            surplusWithdrawn: fullyWithdrawn,
            withdrawnAmount: totalWithdrawn,
            withdrawnAt: nowIso,
            withdrawnByUid: ownerUid,
            withdrawnByName: ownerName,
            withdrawnNote: resolvedNote,
            updatedAt: serverTimestamp()
          });
        });
      } else {
        await updateDoc(recRef, {
          surplusWithdrawn: fullyWithdrawn,
          withdrawnAmount: totalWithdrawn,
          withdrawnAt: nowIso,
          withdrawnByUid: ownerUid,
          withdrawnByName: ownerName,
          withdrawnNote: resolvedNote,
          updatedAt: serverTimestamp()
        });
      }

      // خصم المبلغ المسحوب من الصندوق النقدي والخزنة الرئيسية v1
      try {
        await setDoc(doc(db, 'stores', storeCode, 'customBoxes', 'CASH_BOX'), {
          id: 'CASH_BOX',
          balance: increment(-withdrawVal),
          ownerId: storeCode,
          updatedAt: serverTimestamp()
        }, { merge: true });
        await setDoc(doc(db, 'vaults', `${storeCode}-v1`), {
          id: 'v1',
          name: 'صندوق النقد الرئيسي (الكاش)',
          type: 'cash',
          balance: increment(-withdrawVal),
          ownerId: storeCode,
          storeId: storeCode,
          updatedAt: serverTimestamp()
        }, { merge: true });
        await setDoc(doc(db, 'stores', storeCode, 'vaults', 'v1'), {
          id: 'v1',
          name: 'صندوق النقد الرئيسي (الكاش)',
          type: 'cash',
          balance: increment(-withdrawVal),
          ownerId: storeCode,
          storeId: storeCode,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } catch (boxErr) {
        console.warn('Surplus withdrawal vault sync notice:', boxErr);
      }

      // توثيق السند في حركة الصندوق (transactions) ودفتر اليومية (GL)
      try {
        await addDoc(collection(db, 'transactions'), {
          ownerId: storeCode,
          type: 'expense',
          amount: withdrawVal,
          currency: record.currency || 'YER',
          category: 'سحب فائض الصندوق (زلط فايز)',
          description: `سحب فائض الدرج لسند #${record.receiptNumber} (${record.cashierName}) بواسطة المالك: ${ownerName}${note ? ` - ${note}` : ''}`,
          referenceId: record.id,
          createdBy: ownerUid,
          createdAt: serverTimestamp()
        });
      } catch (txErr) {
        console.warn('Surplus withdrawal transaction notice:', txErr);
      }

      try {
        await accountingService.recordJournalEntry({
          date: nowIso.split('T')[0],
          description: `سحب فائض الدرج (زلط فايز) لسند #${record.receiptNumber} بواسطة المالك ${ownerName}`,
          referenceType: 'adjustment',
          referenceId: record.id,
          ownerId: storeCode,
          createdBy: ownerUid,
          skipVaultSync: true,
          entries: [
            {
              accountId: '2105',
              accountName: 'أمانات فائض الصندوق (زلط فايز)',
              debit: withdrawVal,
              credit: 0
            },
            {
              accountId: '1101',
              accountName: 'الصندوق الرئيسي (الكاش)',
              debit: 0,
              credit: withdrawVal
            }
          ]
        });
      } catch (glErr) {
        console.warn('Surplus withdrawal GL notice:', glErr);
      }
    } catch (fsErr: any) {
      if (fsErr?.message === 'SURPLUS_EXCEEDED') {
        return { success: false, error: 'تم سحب الفائض مسبقاً أو أن المبلغ يتجاوز الرصيد المتاح حالياً' };
      }
      if (fsErr?.message === 'SURPLUS_RECORD_NOT_FOUND') {
        return { success: false, error: 'لم يتم العثور على سجل الفائض في الخادم' };
      }
      console.warn('Firestore surplus withdrawal fallback:', fsErr);
    }

    // تحديث التخزين المحلي
    try {
      const key = `${LOCAL_STORAGE_DRAWER_PREFIX}${storeCode}`;
      const existing: CashDrawerReconciliation[] = JSON.parse(localStorage.getItem(key) || '[]');
      const updated = existing.map((item) =>
        item.id === record.id
          ? {
              ...item,
              surplusWithdrawn: fullyWithdrawn,
              withdrawnAmount: totalWithdrawn,
              withdrawnAt: nowIso,
              withdrawnByUid: ownerUid,
              withdrawnByName: ownerName,
              withdrawnNote: resolvedNote
            }
          : item
      );
      localStorage.setItem(key, JSON.stringify(updated));
    } catch (_) {}

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'فشل تنفيذ سحب الفائض' };
  }
};

/**
 * ✏️ تعديل سجل الفائض/العجز من قبل مالك المحل مع سجل تدقيق غير قابل للتلاعب ومزامنة الصندوق
 */
export const adjustDrawerReconciliationByOwner = async (params: {
  storeCode: string;
  record: CashDrawerReconciliation;
  newSystemBookBalance: number;
  newActualCountedBalance: number;
  cameraNotes?: string;
  notes?: string;
  reason: string;
  ownerUid: string;
  ownerName: string;
}): Promise<{ success: boolean; error?: string }> => {
  try {
    const {
      storeCode,
      record,
      newSystemBookBalance,
      newActualCountedBalance,
      cameraNotes,
      notes,
      reason,
      ownerUid,
      ownerName
    } = params;

    if (!reason || !reason.trim()) {
      return { success: false, error: 'يرجى كتابة سبب التعديل للتوثيق الرقابي' };
    }

    const oldDiff = Number(record.difference || 0);
    const newDiff = Number((newActualCountedBalance - newSystemBookBalance).toFixed(2));
    const diffDelta = Number((newDiff - oldDiff).toFixed(2));

    const newStatus: DrawerStatus =
      newDiff > 0.001 ? 'surplus' : newDiff < -0.001 ? 'deficit' : 'balanced';
    const newSurplus = newStatus === 'surplus' ? Math.abs(newDiff) : 0;
    const newDeficit = newStatus === 'deficit' ? Math.abs(newDiff) : 0;

    const auditEntry: DrawerAdjustmentHistoryEntry = {
      editedAt: new Date().toISOString(),
      editedByUid: ownerUid,
      editedByName: ownerName,
      previousBookBalance: Number(record.systemBookBalance || 0),
      newBookBalance: newSystemBookBalance,
      previousActual: Number(record.actualCountedBalance || 0),
      newActual: newActualCountedBalance,
      previousSurplus: Number(record.surplusAmount || 0),
      newSurplus,
      previousDeficit: Number(record.deficitAmount || 0),
      newDeficit,
      reason: reason.trim()
    };

    const nextHistory = [...(record.adjustmentHistory || []), auditEntry];
    const currentWithdrawn = Math.min(Number(record.withdrawnAmount || 0), newSurplus);
    const surplusWithdrawn = newSurplus > 0 && currentWithdrawn >= newSurplus - 0.001;

    const updatePayload: any = {
      systemBookBalance: newSystemBookBalance,
      actualCountedBalance: newActualCountedBalance,
      difference: newDiff,
      status: newStatus,
      surplusAmount: newSurplus,
      deficitAmount: newDeficit,
      withdrawnAmount: currentWithdrawn,
      surplusWithdrawn,
      cameraNotes: cameraNotes !== undefined ? cameraNotes.trim() : record.cameraNotes,
      notes: notes !== undefined ? notes.trim() : record.notes || '',
      adjustmentHistory: nextHistory,
      updatedAt: serverTimestamp()
    };

    try {
      await updateDoc(
        doc(db, 'stores', storeCode, 'cash_drawer_reconciliations', record.id),
        updatePayload
      );

      // مزامنة الفارق الجديد مع الصندوق النقدي والخزنة الرئيسية v1
      if (Math.abs(diffDelta) > 0.001) {
        try {
          await setDoc(doc(db, 'stores', storeCode, 'customBoxes', 'CASH_BOX'), {
            id: 'CASH_BOX',
            balance: increment(diffDelta),
            ownerId: storeCode,
            updatedAt: serverTimestamp()
          }, { merge: true });
          await setDoc(doc(db, 'vaults', `${storeCode}-v1`), {
            id: 'v1',
            name: 'صندوق النقد الرئيسي (الكاش)',
            type: 'cash',
            balance: increment(diffDelta),
            ownerId: storeCode,
            storeId: storeCode,
            updatedAt: serverTimestamp()
          }, { merge: true });
          await setDoc(doc(db, 'stores', storeCode, 'vaults', 'v1'), {
            id: 'v1',
            name: 'صندوق النقد الرئيسي (الكاش)',
            type: 'cash',
            balance: increment(diffDelta),
            ownerId: storeCode,
            storeId: storeCode,
            updatedAt: serverTimestamp()
          }, { merge: true });
        } catch (boxErr) {
          console.warn('Adjustment vault sync notice:', boxErr);
        }

        try {
          await addDoc(collection(db, 'transactions'), {
            ownerId: storeCode,
            type: diffDelta > 0 ? 'receipt' : 'expense',
            amount: Math.abs(diffDelta),
            currency: record.currency || 'YER',
            category: 'تعديل تسوية فائض/عجز الدرج',
            description: `تعديل إغلاق #${record.receiptNumber} بواسطة المالك ${ownerName} — السبب: ${reason.trim()}`,
            referenceId: record.id,
            createdBy: ownerUid,
            createdAt: serverTimestamp()
          });
        } catch (txErr) {
          console.warn('Adjustment tx notice:', txErr);
        }
      }
    } catch (fsErr) {
      console.warn('Firestore adjustment update fallback:', fsErr);
    }

    // تحديث التخزين المحلي
    try {
      const key = `${LOCAL_STORAGE_DRAWER_PREFIX}${storeCode}`;
      const existing: CashDrawerReconciliation[] = JSON.parse(localStorage.getItem(key) || '[]');
      const updated = existing.map((item) =>
        item.id === record.id
          ? {
              ...item,
              ...updatePayload,
              updatedAt: new Date().toISOString()
            }
          : item
      );
      localStorage.setItem(key, JSON.stringify(updated));
    } catch (_) {}

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'فشل تعديل سجل الإغلاق' };
  }
};

// ----------------------------------------------------------------------
// دوال إدارة قواعد العمولات (Commission Rules)
// ----------------------------------------------------------------------

export const saveCommissionRule = async (
  rule: Omit<CommissionRule, 'id' | 'createdAt' | 'updatedAt'>,
  existingId?: string
): Promise<{ success: boolean; id: string; error?: string }> => {
  try {
    const storeCode = rule.storeCode || 'default_store';
    const id = existingId || `CRULE_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    
    const docData: CommissionRule = {
      ...rule,
      id,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    try {
      await setDoc(doc(db, 'stores', storeCode, 'commission_rules', id), docData, { merge: true });
    } catch (fsErr) {
      console.warn('⚠️ Firestore error for commission rule, saving local:', fsErr);
    }

    // Local storage
    try {
      const key = `${LOCAL_STORAGE_RULES_PREFIX}${storeCode}`;
      const existing: CommissionRule[] = JSON.parse(localStorage.getItem(key) || '[]');
      const filtered = existing.filter(r => r.id !== id);
      filtered.unshift({ ...docData, createdAt: new Date().toISOString() });
      localStorage.setItem(key, JSON.stringify(filtered));
    } catch (e) {
      console.warn(e);
    }

    return { success: true, id };
  } catch (error: any) {
    return { success: false, id: '', error: error.message };
  }
};

export const deleteCommissionRule = async (storeCode: string, ruleId: string): Promise<boolean> => {
  try {
    await updateDoc(doc(db, 'stores', storeCode, 'commission_rules', ruleId), {
      isActive: false,
      deletedAt: serverTimestamp()
    });
  } catch (_) {}

  try {
    const key = `${LOCAL_STORAGE_RULES_PREFIX}${storeCode}`;
    const existing: CommissionRule[] = JSON.parse(localStorage.getItem(key) || '[]');
    const updated = existing.filter(r => r.id !== ruleId);
    localStorage.setItem(key, JSON.stringify(updated));
  } catch (_) {}

  return true;
};

export const subscribeToCommissionRules = (
  storeCode: string,
  callback: (rules: CommissionRule[]) => void
) => {
  if (!storeCode) return () => {};

  const colRef = collection(db, 'stores', storeCode, 'commission_rules');
  const q = query(colRef, where('isActive', '==', true));

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      const rules = snapshot.docs.map(doc => doc.data() as CommissionRule);
      if (rules.length > 0) {
        callback(rules);
        try {
          localStorage.setItem(`${LOCAL_STORAGE_RULES_PREFIX}${storeCode}`, JSON.stringify(rules));
        } catch (_) {}
      } else {
        const local = JSON.parse(localStorage.getItem(`${LOCAL_STORAGE_RULES_PREFIX}${storeCode}`) || '[]');
        callback(local);
      }
    },
    (err) => {
      console.warn('Commission rules snapshot error, using local:', err);
      const local = JSON.parse(localStorage.getItem(`${LOCAL_STORAGE_RULES_PREFIX}${storeCode}`) || '[]');
      callback(local);
    }
  );

  return unsubscribe;
};

// ----------------------------------------------------------------------
// فحص مطابقة العمولة للمنتج والعميل في السلة (POS / Cart Matcher)
// ----------------------------------------------------------------------

export interface ItemCommissionCheckResult {
  hasCommission: boolean;
  rule?: CommissionRule;
  commissionAmount: number;
  isDebtRequired: boolean; // هل يلزم بيعه دين فقط لاحتساب العمولة
  payoutTiming: PayoutTiming;
  payoutMethod: PayoutMethod;
}

export const checkItemCommissionEligibility = (
  productId: string,
  customer: { id?: string; name?: string; role?: string; tier?: string } | null,
  rules: CommissionRule[],
  quantity: number = 1,
  unitPrice: number = 0
): ItemCommissionCheckResult => {
  const defaultRes: ItemCommissionCheckResult = {
    hasCommission: false,
    commissionAmount: 0,
    isDebtRequired: false,
    payoutTiming: 'immediate',
    payoutMethod: 'cash'
  };

  if (!productId || !rules || rules.length === 0) return defaultRes;

  // البحث عن قاعدة تطابق المنتج
  const matchedRule = rules.find(r => r.isActive && r.productIds.includes(productId));
  if (!matchedRule) return defaultRes;

  // فحص شريحة المستفيدين
  let isCustomerEligible = false;

  if (matchedRule.beneficiaryType === 'all_customers') {
    isCustomerEligible = true;
  } else if (matchedRule.beneficiaryType === 'selected_customers') {
    if (customer && customer.id && matchedRule.allowedCustomerIds?.includes(customer.id)) {
      isCustomerEligible = true;
    }
  } else if (matchedRule.beneficiaryType === 'wholesale_only') {
    // فقط تجار الجملة أو كبار الجملة
    const roleOrTier = (customer?.role || customer?.tier || '').toLowerCase();
    if (
      roleOrTier.includes('wholesale') || 
      roleOrTier.includes('جملة') || 
      matchedRule.allowedTiers?.includes(roleOrTier)
    ) {
      isCustomerEligible = true;
    }
  } else if (matchedRule.beneficiaryType === 'retail_excluded') {
    // يستثنى التجزئة
    const roleOrTier = (customer?.role || customer?.tier || '').toLowerCase();
    if (!roleOrTier.includes('retail') && !roleOrTier.includes('تجزئة')) {
      isCustomerEligible = true;
    }
  }

  if (!isCustomerEligible) {
    return defaultRes;
  }

  // 1. فحص شرط الحد الأدنى للكمية بالفاتورة (إن وجد)
  if (matchedRule.minQuantityPerInvoice && matchedRule.minQuantityPerInvoice > 0) {
    if (quantity < matchedRule.minQuantityPerInvoice) {
      return defaultRes; // لم يصل للكمية المشروطة
    }
  }

  // 2. حساب قيمة العمولة (مع مراعاة سلم الكميات Quantity Tiers إن كان مفعلاً)
  let effectiveCommissionType = matchedRule.commissionType;
  let effectiveCommissionValue = matchedRule.commissionValue || 0;

  if (matchedRule.quantityTiers && matchedRule.quantityTiers.length > 0) {
    // البحث عن الشريحة المناسبة للكمية الحالية
    const matchedTier = matchedRule.quantityTiers.find(tier => {
      if (tier.toQty) {
        return quantity >= tier.fromQty && quantity <= tier.toQty;
      }
      return quantity >= tier.fromQty;
    });

    if (matchedTier) {
      effectiveCommissionType = matchedTier.commissionType;
      effectiveCommissionValue = matchedTier.commissionValue;
    }
  }

  let calculatedAmount = 0;
  if (effectiveCommissionType === 'fixed') {
    calculatedAmount = parseFloat(new Big(effectiveCommissionValue || 0).times(quantity || 0).round(2).toString());
  } else {
    calculatedAmount = parseFloat(
      new Big(effectiveCommissionValue || 0)
        .div(100)
        .times(new Big(unitPrice || 0).times(quantity || 0))
        .round(2)
        .toString()
    );
  }

  return {
    hasCommission: true,
    rule: matchedRule,
    commissionAmount: calculatedAmount,
    isDebtRequired: matchedRule.requiredSaleType === 'debt_only' || matchedRule.autoSetCartItemToDebt,
    payoutTiming: matchedRule.payoutTiming,
    payoutMethod: matchedRule.payoutMethod
  };
};

// ----------------------------------------------------------------------
// دوال سجل وتسليم وصرف العمولات (Commission Payouts Execution)
// ----------------------------------------------------------------------

export const recordCommissionEarned = async (
  payout: Omit<CommissionPayoutRecord, 'id' | 'createdAt' | 'status'>
): Promise<{ success: boolean; id: string }> => {
  try {
    const storeCode = payout.storeCode || 'default_store';
    const id = `CPAY_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    
    // الحالة المبدئية: إذا كانت مؤجلة حتى سداد الدفعة التالية تكون pending، وإذا فورية جاهزة ready_for_payout
    const initialStatus: PayoutStatus = 
      payout.payoutTiming === 'deferred_until_next_batch' 
        ? 'pending' 
        : 'ready_for_payout';

    const docData: CommissionPayoutRecord = {
      ...payout,
      id,
      status: initialStatus,
      createdAt: serverTimestamp()
    };

    try {
      await setDoc(doc(db, 'stores', storeCode, 'commission_payouts', id), docData);
    } catch (e) {
      console.warn('Firestore payout save fallback:', e);
    }

    try {
      const key = `${LOCAL_STORAGE_PAYOUTS_PREFIX}${storeCode}`;
      const existing: CommissionPayoutRecord[] = JSON.parse(localStorage.getItem(key) || '[]');
      existing.unshift({ ...docData, createdAt: new Date().toISOString() });
      localStorage.setItem(key, JSON.stringify(existing.slice(0, 500)));
    } catch (_) {}

    return { success: true, id };
  } catch (err: any) {
    console.error('Error recording commission earned:', err);
    return { success: false, id: '' };
  }
};

export const deliverCommissionPayout = async (
  storeCode: string,
  payoutId: string,
  deliveryDetails: {
    paidBy: string;
    deliveryMethod: PayoutMethod;
    transferReference?: string;
    payoutNotes?: string;
    costChargingSource?: CostChargingSource;
    supplierId?: string;
    supplierName?: string;
    bonusDeliveredAsSale?: boolean;
    discountedItemPrice?: number;
    amount?: number;
    customerId?: string;
    bonusProductId?: string;
    bonusQuantity?: number;
  }
): Promise<{ success: boolean; error?: string }> => {
  try {
    const receiptNo = `PAY-${Date.now().toString().slice(-6)}`;
    const updateData: any = {
      status: 'paid' as PayoutStatus,
      paidAt: serverTimestamp(),
      paidBy: deliveryDetails.paidBy,
      deliveryMethodUsed: deliveryDetails.deliveryMethod,
      transferReference: deliveryDetails.transferReference || '',
      payoutReceiptNo: receiptNo,
      payoutNotes: deliveryDetails.payoutNotes || '',
      costChargingSource: deliveryDetails.costChargingSource || 'net_profit_per_item',
      supplierId: deliveryDetails.supplierId || '',
      supplierName: deliveryDetails.supplierName || '',
      bonusDeliveredAsSale: !!deliveryDetails.bonusDeliveredAsSale,
      discountedItemPrice: deliveryDetails.discountedItemPrice || 0
    };

    try {
      await updateDoc(doc(db, 'stores', storeCode, 'commission_payouts', payoutId), updateData);
    } catch (e) {
      console.warn('Firestore payout update fallback:', e);
    }

    // 🌟 التوثيق المحاسبي والمالي الآلي (Auto Accounting Ledger & Journal Entry)
    try {
      const payoutAmount = deliveryDetails.amount || 0;
      
      // 1. إذا كانت طريقة التسليم خصم من دين العميل
      if (deliveryDetails.deliveryMethod === 'debt_discount' && deliveryDetails.customerId) {
        await addDoc(collection(db, 'transactions'), {
          ownerId: storeCode,
          type: 'receipt',
          amount: payoutAmount,
          category: 'خصم عمولة من دين العميل',
          description: `سند تسوية دين مقابل عمولة مستحقة #${receiptNo} - إشراف: ${deliveryDetails.paidBy}`,
          customerId: deliveryDetails.customerId,
          createdAt: serverTimestamp()
        });
      }

      // 2. إذا كانت نقداً من الصندوق
      if (deliveryDetails.deliveryMethod === 'cash') {
        await addDoc(collection(db, 'transactions'), {
          ownerId: storeCode,
          type: 'expense',
          amount: payoutAmount,
          category: 'عمولات مبيعات منصرفة (نقداً)',
          description: `صرف عمولة مبيعات نقداً #${receiptNo} - المستفيد: ${deliveryDetails.customerId || 'عميل'}`,
          createdAt: serverTimestamp()
        });
      }

      // 3. إذا تم تحميل العمولة على المورد
      if (deliveryDetails.costChargingSource === 'charge_to_supplier' && deliveryDetails.supplierId) {
        await addDoc(collection(db, 'supplier_credits'), {
          storeCode,
          supplierId: deliveryDetails.supplierId,
          supplierName: deliveryDetails.supplierName || 'المورد',
          amount: payoutAmount,
          reason: `خصم دعم بونص وعمولة مبيعات للصنف #${receiptNo}`,
          createdAt: serverTimestamp()
        });
      }
    } catch (acctErr) {
      console.warn('Accounting entry notice on payout delivery:', acctErr);
    }

    // تحديث محلي
    try {
      const key = `${LOCAL_STORAGE_PAYOUTS_PREFIX}${storeCode}`;
      const existing: CommissionPayoutRecord[] = JSON.parse(localStorage.getItem(key) || '[]');
      const updated = existing.map(item => {
        if (item.id === payoutId) {
          return {
            ...item,
            ...updateData,
            paidAt: new Date().toISOString()
          };
        }
        return item;
      });
      localStorage.setItem(key, JSON.stringify(updated));
    } catch (_) {}

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
};

export const subscribeToCommissionPayouts = (
  storeCode: string,
  callback: (payouts: CommissionPayoutRecord[]) => void
) => {
  if (!storeCode) return () => {};

  const colRef = collection(db, 'stores', storeCode, 'commission_payouts');
  const q = query(colRef, orderBy('createdAt', 'desc'));

  const unsubscribe = onSnapshot(
    q,
    (snapshot) => {
      const payouts = snapshot.docs.map(doc => doc.data() as CommissionPayoutRecord);
      if (payouts.length > 0) {
        callback(payouts);
        try {
          localStorage.setItem(`${LOCAL_STORAGE_PAYOUTS_PREFIX}${storeCode}`, JSON.stringify(payouts.slice(0, 500)));
        } catch (_) {}
      } else {
        const local = JSON.parse(localStorage.getItem(`${LOCAL_STORAGE_PAYOUTS_PREFIX}${storeCode}`) || '[]');
        callback(local);
      }
    },
    (err) => {
      console.warn('Payouts snapshot fallback to local:', err);
      const local = JSON.parse(localStorage.getItem(`${LOCAL_STORAGE_PAYOUTS_PREFIX}${storeCode}`) || '[]');
      callback(local);
    }
  );

  return unsubscribe;
};

export interface DirectCommissionPayoutParams {
  storeCode: string;
  customerId: string;
  customerName: string;
  customerPhone?: string;
  customerShopName?: string;
  amount: number;
  currency: 'YER' | 'SAR' | 'USD';
  deliveryMethod: PayoutMethod;
  transferReference?: string;
  payoutNotes?: string;
  paidBy: string;
  // تفاصيل المنتج الهدية أو البونص
  bonusProductId?: string;
  bonusProductName?: string;
  bonusQuantity?: number;
  bonusDeliveredAsSale?: boolean;
  discountedItemPrice?: number;
  // التحميل المحاسبي لتكلفة العمولة
  costChargingSource?: CostChargingSource;
  supplierId?: string;
  supplierName?: string;
  ruleName?: string;
}

export const createAndDeliverDirectCommission = async (
  params: DirectCommissionPayoutParams
): Promise<{ success: boolean; id?: string; receiptNo?: string; error?: string }> => {
  try {
    const storeCode = params.storeCode || 'default_store';
    const id = `DIR_PAY_${Date.now()}_${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    const receiptNo = `PAY-${Date.now().toString().slice(-6)}`;

    const newRecord: CommissionPayoutRecord = {
      id,
      storeCode,
      ruleId: 'direct_payout',
      ruleName: params.ruleName || 'صرف عمولة مباشرة للمحل/العميل',
      customerId: params.customerId,
      customerName: params.customerName,
      customerPhone: params.customerPhone || '',
      customerShopName: params.customerShopName || '',
      productId: params.bonusProductId || '',
      productName: params.bonusProductName || (params.deliveryMethod === 'bonus_product' ? 'بونص كمية مجانية' : 'عمولة مستحقة مباشرة'),
      quantitySold: 1,
      unitPrice: params.amount,
      saleTotal: params.amount,
      calculatedCommission: params.amount,
      currency: params.currency,
      payoutTiming: 'immediate',
      payoutMethod: params.deliveryMethod,
      requiredSaleType: 'any',
      status: 'paid',
      paidAt: serverTimestamp(),
      paidBy: params.paidBy,
      payoutReceiptNo: receiptNo,
      deliveryMethodUsed: params.deliveryMethod,
      transferReference: params.transferReference || '',
      payoutNotes: params.payoutNotes || '',
      costChargingSource: params.costChargingSource || 'total_store_profit',
      supplierId: params.supplierId || '',
      supplierName: params.supplierName || '',
      bonusDeliveredAsSale: !!params.bonusDeliveredAsSale,
      discountedItemPrice: params.discountedItemPrice || 0,
      bonusProductDetails: params.bonusProductId ? {
        productId: params.bonusProductId,
        productName: params.bonusProductName || '',
        quantity: params.bonusQuantity || 1
      } : undefined,
      createdAt: serverTimestamp()
    };

    // 1. الحفظ في Firestore
    try {
      await setDoc(doc(db, 'stores', storeCode, 'commission_payouts', id), newRecord);
    } catch (e) {
      console.warn('Firestore direct payout fallback:', e);
    }

    // 2. القيود المحاسبية التلقائية
    try {
      // أ) خصم من دين العميل
      if (params.deliveryMethod === 'debt_discount' && params.customerId) {
        await addDoc(collection(db, 'transactions'), {
          ownerId: storeCode,
          type: 'receipt',
          amount: params.amount,
          category: 'خصم عمولة من دين العميل',
          description: `تسوية وتخفيض مديونية العميل (${params.customerName} - ${params.customerShopName || ''}) مقابل عمولة #${receiptNo}`,
          customerId: params.customerId,
          createdAt: serverTimestamp()
        });
      }

      // ب) صرف نقدي من الصندوق
      if (params.deliveryMethod === 'cash') {
        await addDoc(collection(db, 'transactions'), {
          ownerId: storeCode,
          type: 'expense',
          amount: params.amount,
          category: 'عمولات مبيعات منصرفة (نقداً)',
          description: `صرف عمولة مبيعات نقداً #${receiptNo} - المستفيد: ${params.customerName} (${params.customerShopName || ''})`,
          createdAt: serverTimestamp()
        });
      }

      // ج) تحميل العمولة على المورد
      if (params.costChargingSource === 'charge_to_supplier' && params.supplierId) {
        await addDoc(collection(db, 'supplier_credits'), {
          storeCode,
          supplierId: params.supplierId,
          supplierName: params.supplierName || 'المورد',
          amount: params.amount,
          reason: `تحميل بونص وعمولة مبيعات للعميل ${params.customerName} على حساب المورد #${receiptNo}`,
          createdAt: serverTimestamp()
        });
      }

      // د) إذا تم اعتماد تسليم الكمية كعملية بيع وإخراجها من المخزن
      if (params.bonusDeliveredAsSale && params.bonusProductId) {
        const bonusQty = params.bonusQuantity || 1;
        try {
          const invRef = doc(db, 'inventory', params.bonusProductId);
          await updateDoc(invRef, {
            stock: increment(-bonusQty),
            quantity: increment(-bonusQty),
            updatedAt: serverTimestamp()
          });
        } catch (invErr) {
          console.warn('Could not decrement inventory quantity for bonus product:', invErr);
        }
      }
    } catch (acctErr) {
      console.warn('Accounting entry error in direct commission payout:', acctErr);
    }

    // 3. التخزين المحلي
    try {
      const key = `${LOCAL_STORAGE_PAYOUTS_PREFIX}${storeCode}`;
      const existing: CommissionPayoutRecord[] = JSON.parse(localStorage.getItem(key) || '[]');
      existing.unshift({
        ...newRecord,
        createdAt: new Date().toISOString(),
        paidAt: new Date().toISOString()
      });
      localStorage.setItem(key, JSON.stringify(existing.slice(0, 500)));
    } catch (_) {}

    return { success: true, id, receiptNo };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
};


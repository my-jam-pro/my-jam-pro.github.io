/**
 * 📦 b2bRecursiveReturnEngine.ts
 * ============================================================================
 * محرك مسار المرتجع الهرمي المتسلسل (Recursive B2B Return Engine)
 * واللوجستيات العكسية ومكاتب الأمانات والعزل المحاسبي الصارم.
 * ============================================================================
 */

import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  serverTimestamp, 
  increment, 
  writeBatch 
} from 'firebase/firestore';
import Big from 'big.js';
import { db } from '../firebase';
import { UserProfile, InventoryItem } from '../types';

// ==========================================
// 1. DATA TYPES & ENUMS
// ==========================================

export type ReturnPipelineStage = 
  | 'draft_requested'             // 1. إرسال طلب المرتجع
  | 'driver_assigned'            // 2. استلام عامل التوصيل للشحنة
  | 'in_transit_to_supplier'      // 3. قيد النقل والتوصيل لمستودع المورد
  | 'delivered_to_supplier'       // 4. تسليمها لمستودع المورد
  | 'inspected_at_supplier'       // 5. فحص ومطابقة المرتجع في مستودع المورد وتدوين التقرير الفني
  | 'manager_decision_pending'    // 6. عودة الفاتورة لمدير المورد للاختيار المحاسبي
  | 'resolved_accepted_credit'    // خيار أ: قبول المرتجع والخصم المباشر
  | 'resolved_instant_replace'    // خيار ب: استبدال فوري بنفس المنتج أو ببديل (إرسال للتجهيز)
  | 'resolved_routed_to_repair'   // خيار ج: تحويل الصنف لقسم الإصلاح
  | 'resolved_rejected_to_buyer'  // خيار د: رفض المرتجع كلياً وإعادته للمشتري
  | 'suspended_escalated_chain';  // خيار هـ: "تعليق المرتجع" والتمرير للمستورد الأول

export type LossBurdenParty = 
  | 'last_buyer'                  // الخسارة على المشتري الأخير
  | 'intermediary_merchant'       // الخسارة على التاجر الوسيط
  | 'first_supplier'              // الخسارة على المستورد/المورد الأول في السلسلة
  | 'split_50_50';                // مناصفة (الوسيط والمشتري أو المورد)

export interface ReturnItemDetail {
  id?: string;
  productId: string;
  productName: string;
  barcode: string;
  serialNumber?: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
  originalPurchaseDate?: string;
  originalInvoiceNumber?: string;
  supplierId: string;
  supplierName: string;
  defectReason: string;
  sourceWarehouse?: 'scrap' | 'damaged' | 'quarantine' | 'general';
  
  // نتيجة الفحص الفني
  technicalInspection?: {
    isMatched: boolean;
    condition: 'intact_functional' | 'factory_defect' | 'misuse_damaged' | 'unrepairable';
    technicalNotes: string;
    inspectedBy: string;
    inspectedAt: any;
  };
}

export interface B2BReturnInvoice {
  id: string;
  returnInvoiceNumber: string;    // e.g. B2B-RET-827391
  parcelBarcode: string;          // e.g. RET-PKG-827391
  senderStoreId: string;
  senderStoreName: string;
  senderPhone?: string;
  senderRegion?: string;

  targetSupplierId: string;
  targetSupplierName: string;
  targetSupplierPhone?: string;
  targetSupplierAddress?: string;

  // سلسله التوريد الهرمية (Chain Hierarchy)
  isIntermediarySupplier?: boolean;
  tierLevel?: number;             // 1 = مورد وسيط، 2 = موزع إقليمي، 3 = مستورد رئيسي
  parentReturnInvoiceId?: string; // في حال تعليق المرتجع وتمريره للمورد الأعلى
  originalRootSupplierId?: string;
  originalRootSupplierName?: string;

  items: ReturnItemDetail[];
  totalQuantity: number;
  totalAmount: number;
  
  status: ReturnPipelineStage;
  
  // اللوجستيات وبيانات التوصيل
  deliveryAgentId?: string;
  deliveryAgentName?: string;
  deliveryAgentPhone?: string;
  deliveryFee: number;
  deliveryFeePaidBy: 'sender' | 'receiver';
  deliveryFeePaymentMethod?: 'cash' | 'on_account';
  deliveryFeePaid: boolean;
  dispatchedAt?: any;
  deliveredToSupplierAt?: any;

  // تقرير الفحص الفني بمستودع المورد
  technicalReport?: {
    inspectedBy: string;
    inspectionDate: any;
    generalStatus: 'all_matched' | 'partial_defect' | 'rejected_mismatch';
    notes: string;
    photos?: string[];
  };

  // القرار المحاسبي لمدير المورد
  managerDecision?: {
    decisionType: 'accept_credit' | 'instant_replace' | 'routed_to_repair' | 'reject_return' | 'suspend_escalate';
    decidedBy: string;
    decidedAt: any;
    notes?: string;

    // تفاصيل الخصم المالي
    creditedAmount?: number;

    // تفاصيل الاستبدال الفوري
    replacementOrderId?: string;
    replacementItems?: { productId: string; productName: string; quantity: number }[];

    // تفاصيل تحويل الصنف للإصلاح
    repairCost?: number;
    repairPartsCost?: number;
    repairChargedTo?: 'customer' | 'store' | 'supplier';

    // تفاصيل تعليق المرتجع وتمريره للمستورد الأول
    escalationBurden?: LossBurdenParty;
    escalatedToSupplierId?: string;
    escalatedToSupplierName?: string;
    childEscalatedInvoiceId?: string;
  };

  // المعالجة المالية للبضاعة البديلة المؤقتة (Temporary Loan Goods)
  temporaryLoan?: {
    hasTemporaryLoan: boolean;
    temporaryLoanId?: string;
    replacementProductName?: string;
    replacementProductId?: string;
    loanQuantity: number;
    loanValue: number;
    assignedCustomerPhone?: string;
    assignedCustomerName?: string;
    settlementStatus: 'pending' | 'loan_cleared_by_approval' | 'converted_to_official_debt';
    settledAt?: any;
    settlementNotes?: string;
  };

  notes?: string;
  createdAt: any;
  updatedAt: any;
  createdById?: string;
  createdByName?: string;
}

// ==========================================
// 2. HELPER FUNCTIONS
// ==========================================

export function generateParcelBarcode(prefix: string = 'RET-PKG'): string {
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${rand}`;
}

export function generateReturnInvoiceNumber(): string {
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `B2B-RET-${rand}`;
}

// ==========================================
// 3. RECURSIVE B2B RETURN ENGINE CORE
// ==========================================

export const b2bRecursiveReturnEngine = {

  /**
   * الخطوة 1: تفكيك الأصناف المختارة من مخزن التوالف/المرتجع
   * وتوليد فواتير مرتجع مستقلة لكل مورد أصلي حسب مصدر الشراء
   */
  async decomposeAndCreateReturnInvoices(params: {
    senderProfile: UserProfile;
    selectedItems: {
      productId: string;
      productName: string;
      barcode?: string;
      serialNumber?: string;
      quantity: number;
      unitCost: number;
      supplierId: string;
      supplierName: string;
      defectReason: string;
      sourceWarehouse?: 'scrap' | 'damaged' | 'quarantine' | 'general';
    }[];
    deliveryFeePerSupplier?: number;
    deliveryFeePaidBy?: 'sender' | 'receiver';
    notes?: string;
  }): Promise<{ success: boolean; generatedInvoices: B2BReturnInvoice[]; error?: string }> {
    try {
      if (!params.senderProfile?.ownerId) {
        throw new Error("معرف المتجر المرسل مفقود");
      }
      if (!params.selectedItems || params.selectedItems.length === 0) {
        throw new Error("يجب اختيار صنف واحد على الأقل للإرجاع والتفكيك");
      }

      // Group items by supplierId
      const groupedBySupplier: Record<string, {
        supplierId: string;
        supplierName: string;
        items: ReturnItemDetail[];
      }> = {};

      params.selectedItems.forEach((item) => {
        const supId = item.supplierId || 'unknown_supplier';
        const supName = item.supplierName || 'مورد غير محدد / محلي';

        if (!groupedBySupplier[supId]) {
          groupedBySupplier[supId] = {
            supplierId: supId,
            supplierName: supName,
            items: []
          };
        }

        const qty = Math.max(1, Number(item.quantity) || 1);
        const cost = Number(item.unitCost) || 0;

        groupedBySupplier[supId].items.push({
          productId: item.productId,
          productName: item.productName,
          barcode: item.barcode || '',
          serialNumber: item.serialNumber || '',
          quantity: qty,
          unitCost: cost,
          totalCost: qty * cost,
          supplierId: supId,
          supplierName: supName,
          defectReason: item.defectReason || 'تالف / عيب مصنعي',
          sourceWarehouse: item.sourceWarehouse || 'damaged'
        });
      });

      const generatedInvoices: B2BReturnInvoice[] = [];
      const batch = writeBatch(db);

      for (const supId of Object.keys(groupedBySupplier)) {
        const group = groupedBySupplier[supId];
        const invoiceNum = generateReturnInvoiceNumber();
        const parcelCode = generateParcelBarcode('RET-PKG');
        const totalQty = group.items.reduce((sum, it) => sum + it.quantity, 0);
        const totalAmount = group.items.reduce((sum, it) => sum + it.totalCost, 0);

        const newDocRef = doc(collection(db, 'b2b_return_invoices'));

        const newInvoice: B2BReturnInvoice = {
          id: newDocRef.id,
          returnInvoiceNumber: invoiceNum,
          parcelBarcode: parcelCode,
          senderStoreId: params.senderProfile.ownerId,
          senderStoreName: params.senderProfile.name || params.senderProfile.email || 'متجر المشتري',
          senderPhone: (params.senderProfile as any).phone || '',
          senderRegion: (params.senderProfile as any).region || 'صنعاء',

          targetSupplierId: group.supplierId,
          targetSupplierName: group.supplierName,
          targetSupplierPhone: '',
          targetSupplierAddress: '',

          isIntermediarySupplier: false, // Default: direct supplier unless flagged
          tierLevel: 1,

          items: group.items,
          totalQuantity: totalQty,
          totalAmount: totalAmount,

          status: 'draft_requested',

          deliveryFee: params.deliveryFeePerSupplier || 0,
          deliveryFeePaidBy: params.deliveryFeePaidBy || 'sender',
          deliveryFeePaid: false,

          notes: params.notes || `طلب مرتجع مفكك تلقائياً من مخزن التوالف للمورد: ${group.supplierName}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdById: params.senderProfile.uid,
          createdByName: params.senderProfile.name || 'مدير المستودع'
        };

        batch.set(newDocRef, newInvoice);
        generatedInvoices.push({ ...newInvoice, id: newDocRef.id });

        // تسجيل قيد نشاط بالمخزن
        const logRef = doc(collection(db, 'activity_logs'));
        batch.set(logRef, {
          ownerId: params.senderProfile.ownerId,
          action: 'create_b2b_return_invoice',
          title: `توليد فاتورة مرتجع مستقلة #${invoiceNum}`,
          details: `تم تفكيك ${totalQty} قطعة بقيمة ${totalAmount} ر.ي وتوجيهها للمورد: ${group.supplierName}`,
          createdAt: serverTimestamp()
        });
      }

      await batch.commit();

      return {
        success: true,
        generatedInvoices
      };
    } catch (error: any) {
      console.error("Error decomposing return items:", error);
      return { success: false, generatedInvoices: [], error: error.message };
    }
  },

  /**
   * الخطوة 2: استلام عامل التوصيل للشحنة
   */
  async assignDeliveryAgent(
    invoiceId: string, 
    driver: { uid: string; name: string; phone?: string }
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const docRef = doc(db, 'b2b_return_invoices', invoiceId);
      await updateDoc(docRef, {
        status: 'driver_assigned',
        deliveryAgentId: driver.uid,
        deliveryAgentName: driver.name,
        deliveryAgentPhone: driver.phone || '',
        dispatchedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  },

  /**
   * الخطوة 3: تسليمها لمستودع المورد (تأكيد وصول المرتجع)
   */
  async confirmDeliveryToSupplier(
    invoiceId: string, 
    confirmedBy: { name: string; notes?: string }
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const docRef = doc(db, 'b2b_return_invoices', invoiceId);
      await updateDoc(docRef, {
        status: 'delivered_to_supplier',
        deliveredToSupplierAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        notes: confirmedBy.notes ? `${confirmedBy.notes}` : 'تم استلام الشحنة وتفريغها بمستودع المورد'
      });
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  },

  /**
   * الخطوة 4: فحص ومطابقة المرتجع في مستودع المورد وتدوين التقرير الفني
   */
  async submitSupplierInspection(
    invoiceId: string,
    params: {
      technicianName: string;
      generalStatus: 'all_matched' | 'partial_defect' | 'rejected_mismatch';
      notes: string;
      itemInspections?: {
        productId: string;
        isMatched: boolean;
        condition: 'intact_functional' | 'factory_defect' | 'misuse_damaged' | 'unrepairable';
        technicalNotes: string;
      }[];
    }
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const docRef = doc(db, 'b2b_return_invoices', invoiceId);
      const invoiceSnap = await getDoc(docRef);
      if (!invoiceSnap.exists()) throw new Error("فاتورة المرتجع غير موجودة");

      const invData = invoiceSnap.data() as B2BReturnInvoice;
      const updatedItems = invData.items.map(item => {
        const found = params.itemInspections?.find(i => i.productId === item.productId);
        if (found) {
          return {
            ...item,
            technicalInspection: {
              isMatched: found.isMatched,
              condition: found.condition,
              technicalNotes: found.technicalNotes,
              inspectedBy: params.technicianName,
              inspectedAt: new Date().toISOString()
            }
          };
        }
        return item;
      });

      await updateDoc(docRef, {
        status: 'manager_decision_pending',
        items: updatedItems,
        technicalReport: {
          inspectedBy: params.technicianName,
          inspectionDate: serverTimestamp(),
          generalStatus: params.generalStatus,
          notes: params.notes
        },
        updatedAt: serverTimestamp()
      });

      return { success: true };
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  },

  /**
   * الخطوة 5: قرارات مدير المورد المحاسبية الصارمة (الخيارات الخمسة أ، ب، ج، د، هـ)
   * مع المعالجة المالية للبضاعة البديلة المؤقتة
   */
  async executeSupplierManagerDecision(
    invoice: B2BReturnInvoice,
    decision: {
      decisionType: 'accept_credit' | 'instant_replace' | 'routed_to_repair' | 'reject_return' | 'suspend_escalate';
      decidedByName: string;
      notes?: string;

      // أ) قبول المرتجع والخصم المباشر
      creditedAmount?: number;

      // ب) استبدال فوري بنفس المنتج أو بديل
      replacementItems?: { productId: string; productName: string; quantity: number }[];

      // ج) تحويل الصنف لقسم الإصلاح
      repairCost?: number;
      repairPartsCost?: number;
      repairChargedTo?: 'customer' | 'store' | 'supplier';

      // هـ) تعليق المرتجع وتمريره للمستورد الأول
      escalationBurden?: LossBurdenParty;
      firstSupplierId?: string;
      firstSupplierName?: string;
    }
  ): Promise<{ success: boolean; message: string; childInvoiceId?: string; error?: string }> {
    try {
      const batch = writeBatch(db);
      const invoiceRef = doc(db, 'b2b_return_invoices', invoice.id);

      let targetStatus: ReturnPipelineStage = 'resolved_accepted_credit';
      let resultMessage = '';
      let childInvoiceId: string | undefined = undefined;

      // ========================================================
      // خيار أ: قبول المرتجع والخصم المباشر من حساب العميل/المشتري
      // ========================================================
      if (decision.decisionType === 'accept_credit') {
        targetStatus = 'resolved_accepted_credit';
        const creditAmt = decision.creditedAmount ?? invoice.totalAmount;

        // 1. تسوية في جدول الحركات المالية/الدفتر
        const transRef = doc(collection(db, 'transactions'));
        batch.set(transRef, {
          ownerId: invoice.senderStoreId,
          type: 'credit_adjustment',
          category: 'تسوية مرتجع مورد معتمد',
          amount: creditAmt,
          description: `خصم مباشر وتسوية مرتجع B2B #${invoice.returnInvoiceNumber} من المورد ${invoice.targetSupplierName}`,
          referenceId: invoice.returnInvoiceNumber,
          createdAt: serverTimestamp()
        });

        // 2. تحديث رصيد المورد للمشتري (خصم من الدين المستحق للمورد أو إضافة رصيد)
        if (invoice.targetSupplierId) {
          const supRef = doc(db, 'suppliers', invoice.targetSupplierId);
          batch.set(supRef, {
            debt: increment(-creditAmt),
            balance: increment(-creditAmt),
            updatedAt: serverTimestamp()
          }, { merge: true });
        }

        // 3. تسوية البضاعة البديلة المؤقتة (إذا وُجدت) -> تصبح مسواة ومعتمدة
        if (invoice.temporaryLoan?.hasTemporaryLoan) {
          invoice.temporaryLoan.settlementStatus = 'loan_cleared_by_approval';
          invoice.temporaryLoan.settledAt = new Date().toISOString();
          invoice.temporaryLoan.settlementNotes = 'تمت تسوية البضاعة البديلة المؤقتة تلقائياً لاعتماد قبول المرتجع الأصلي';
        }

        resultMessage = `تم قبول المرتجع بنجاح وقيد خصم مباشر بقيمة ${creditAmt.toLocaleString()} ر.ي على الحساب.`;
      }

      // ========================================================
      // خيار ب: استبدال فوري بنفس المنتج أو بمنتج بديل
      // ========================================================
      else if (decision.decisionType === 'instant_replace') {
        targetStatus = 'resolved_instant_replace';

        const repItems = decision.replacementItems && decision.replacementItems.length > 0
          ? decision.replacementItems
          : invoice.items.map(it => ({
              productId: it.productId,
              productName: it.productName,
              quantity: it.quantity
            }));

        // توليد أمر تجهيز فوري يذهب لقسم تجهيز البضائع بالمستودع
        const prepOrderRef = doc(collection(db, 'warehouse_prep_orders'));
        const prepPayload = {
          originReturnInvoiceId: invoice.id,
          returnInvoiceNumber: invoice.returnInvoiceNumber,
          senderStoreId: invoice.senderStoreId,
          senderStoreName: invoice.senderStoreName,
          supplierId: invoice.targetSupplierId,
          supplierName: invoice.targetSupplierName,
          orderType: 'b2b_replacement',
          items: repItems,
          status: 'pending_prep', // ينتقل لعامل التجهيز فوراً
          priority: 'urgent_replacement',
          prepAssignedTo: null,
          notes: `فاتورة استبدال فورية ناتجة عن موافقة مرتجع #${invoice.returnInvoiceNumber}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };
        batch.set(prepOrderRef, prepPayload);

        // إنشاء سجل طلب رسمي للتتبع اللوجستي
        const ordRef = doc(collection(db, 'orders'));
        batch.set(ordRef, {
          orderId: `REP-${Date.now().toString().slice(-6)}`,
          wholesalerId: invoice.targetSupplierId,
          wholesalerName: invoice.targetSupplierName,
          retailerId: invoice.senderStoreId,
          retailerName: invoice.senderStoreName,
          items: repItems,
          total: 0, // Zero total since it's an even warranty replacement
          status: 'pending_prep',
          shippingMode: 'express_on_demand',
          notes: `بضائع استبدال فوري معتمدة للمرتجع #${invoice.returnInvoiceNumber}`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });

        // تسوية البضاعة البديلة المؤقتة (إذا وُجدت)
        if (invoice.temporaryLoan?.hasTemporaryLoan) {
          invoice.temporaryLoan.settlementStatus = 'loan_cleared_by_approval';
          invoice.temporaryLoan.settledAt = new Date().toISOString();
          invoice.temporaryLoan.settlementNotes = 'تمت تسوية البضاعة البديلة واعتماد الاستبدال الرسمي عبر قسم التجهيز';
        }

        resultMessage = `تم توليد فاتورة استبدال آلية وإرسالها فوراً لعامل التجهيز بالمستودع.`;
      }

      // ========================================================
      // خيار ج: تحويل الصنف لقسم الإصلاح
      // ========================================================
      else if (decision.decisionType === 'routed_to_repair') {
        targetStatus = 'resolved_routed_to_repair';
        const repCost = Number(decision.repairCost) || 0;
        const partsCost = Number(decision.repairPartsCost) || 0;
        const totalRepairCost = parseFloat(new Big(repCost).plus(partsCost).round(2, Big.roundHalfUp).toString());
        const chargedTo = decision.repairChargedTo || 'store';

        // إنشاء بطاقة صيانة بورشة الإصلاح
        const maintRef = doc(collection(db, 'maintenance_orders'));
        batch.set(maintRef, {
          originReturnInvoiceId: invoice.id,
          returnInvoiceNumber: invoice.returnInvoiceNumber,
          customerName: invoice.senderStoreName,
          customerPhone: invoice.senderPhone || '',
          scope: 'store_product_repair',
          items: invoice.items.map(it => ({
            name: it.productName,
            barcode: it.barcode,
            serial: it.serialNumber,
            quantity: it.quantity,
            defect: it.defectReason
          })),
          repairCost: repCost,
          partsCost: partsCost,
          totalRepairCost: totalRepairCost,
          chargedTo: chargedTo,
          status: 'received',
          notes: `محول من فحص مرتجع B2B #${invoice.returnInvoiceNumber} - التكلفة محسوبة على: ${
            chargedTo === 'customer' ? 'العميل النهائي' :
            chargedTo === 'supplier' ? 'المورد الأصلي' : 'المتجر الوسيط'
          }`,
          createdAt: serverTimestamp()
        });

        resultMessage = `تم تحويل الصنف لقسم الإصلاح بنجاح برسم تكلفة إجمالية ${totalRepairCost.toLocaleString()} ر.ي على (${
          chargedTo === 'customer' ? 'العميل' : chargedTo === 'supplier' ? 'المورد' : 'المتجر'
        }).`;
      }

      // ========================================================
      // خيار د: رفض المرتجع كلياً وإعادته للمشتري
      // ========================================================
      else if (decision.decisionType === 'reject_return') {
        targetStatus = 'resolved_rejected_to_buyer';

        // المعالجة المالية الحاسمة للبضاعة البديلة المؤقتة عند الرفض:
        // في حال أخذ بضاعة بديلة بالدين لحين البت؛ تُقيد قيمة البضاعة ديناً رسمياً على حسابه الحالي أو يُفتح حساب آلي له!
        if (invoice.temporaryLoan?.hasTemporaryLoan) {
          const loanVal = parseFloat(new Big(Number(invoice.temporaryLoan.loanValue) || 0).round(2, Big.roundHalfUp).toString());
          const custPhone = invoice.temporaryLoan.assignedCustomerPhone || invoice.senderPhone || '';
          const custName = invoice.temporaryLoan.assignedCustomerName || invoice.senderStoreName;

          // البحث عن حساب العميل أو فتحه تلقائياً
          let targetCustomerId: string | null = null;
          if (custPhone) {
            const qCust = query(
              collection(db, 'customers'), 
              where('ownerId', '==', invoice.senderStoreId),
              where('phone', '==', custPhone)
            );
            const snapCust = await getDocs(qCust);
            if (!snapCust.empty) {
              targetCustomerId = snapCust.docs[0].id;
              // تقييد الدين على حسابه الحالي
              batch.update(snapCust.docs[0].ref, {
                debt: increment(loanVal),
                balance: increment(loanVal),
                totalDebt: increment(loanVal),
                updatedAt: serverTimestamp()
              });
            }
          }

          // إذا لم يكن مسجلاً، فتح حساب آلي له فوراً
          if (!targetCustomerId) {
            const newCustRef = doc(collection(db, 'customers'));
            targetCustomerId = newCustRef.id;
            batch.set(newCustRef, {
              ownerId: invoice.senderStoreId,
              name: custName,
              phone: custPhone || 'غير محدد',
              debt: loanVal,
              balance: loanVal,
              totalDebt: loanVal,
              customerType: 'wholesale_shop',
              notes: `حساب مفتوح آلياً لتقييد دين بضاعة بديلة مؤقتة بعد رفض المرتجع #${invoice.returnInvoiceNumber}`,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            });
          }

          // تسجيل قيد مالي صريح بالدفتر
          const transRef = doc(collection(db, 'transactions'));
          batch.set(transRef, {
            ownerId: invoice.senderStoreId,
            customerId: targetCustomerId,
            customerName: custName,
            type: 'debt_incurred',
            category: 'تقييد دين بضاعة بديلة مرفوضة',
            amount: loanVal,
            description: `قيد دين رسمي بقيمة البضاعة البديلة المؤقتة لرفض مرتجع B2B #${invoice.returnInvoiceNumber}`,
            referenceId: invoice.returnInvoiceNumber,
            createdAt: serverTimestamp()
          });

          invoice.temporaryLoan.settlementStatus = 'converted_to_official_debt';
          invoice.temporaryLoan.settledAt = new Date().toISOString();
          invoice.temporaryLoan.settlementNotes = `تم قيد قيمة البديل (${loanVal.toLocaleString()} ر.ي) ديناً رسمياً على حساب العميل #${custName}`;
        }

        resultMessage = `تم رفض المرتجع كلياً وإدراجه في قائمة الإعادة للمشتري مع معالجة الديون البديلة.`;
      }

      // ========================================================
      // خيار هـ: "تعليق المرتجع" والتمرير التلقائي للمستورد الأول
      // ========================================================
      else if (decision.decisionType === 'suspend_escalate') {
        targetStatus = 'suspended_escalated_chain';
        const burden = decision.escalationBurden || 'intermediary_merchant';
        const nextSupplierId = decision.firstSupplierId || 'root_importer_tier1';
        const nextSupplierName = decision.firstSupplierName || 'المستورد الأول في السلسلة التوريدية (الوكيل الرئيسي)';

        // 1. توليد فاتورة مرتجع فرعية مصعدة هرمياً للمورد الأعلى
        const childRef = doc(collection(db, 'b2b_return_invoices'));
        childInvoiceId = childRef.id;
        const childInvoiceNumber = `${invoice.returnInvoiceNumber}-TIER${(invoice.tierLevel || 1) + 1}`;
        const childBarcode = generateParcelBarcode('ESC-PKG');

        const childInvoice: B2BReturnInvoice = {
          id: childInvoiceId,
          returnInvoiceNumber: childInvoiceNumber,
          parcelBarcode: childBarcode,
          senderStoreId: invoice.targetSupplierId, // المورد الوسيط هو المرسل للمستورد
          senderStoreName: invoice.targetSupplierName,
          senderPhone: invoice.targetSupplierPhone || '',
          senderRegion: invoice.targetSupplierAddress || 'صنعاء',

          targetSupplierId: nextSupplierId,
          targetSupplierName: nextSupplierName,
          targetSupplierPhone: '',
          targetSupplierAddress: '',

          isIntermediarySupplier: true,
          tierLevel: (invoice.tierLevel || 1) + 1,
          parentReturnInvoiceId: invoice.id,
          originalRootSupplierId: nextSupplierId,
          originalRootSupplierName: nextSupplierName,

          items: invoice.items,
          totalQuantity: invoice.totalQuantity,
          totalAmount: invoice.totalAmount,

          status: 'draft_requested', // تبدأ دورة فحص لدى المستورد الأول
          deliveryFee: invoice.deliveryFee || 0,
          deliveryFeePaidBy: 'sender',
          deliveryFeePaid: false,

          managerDecision: {
            decisionType: 'suspend_escalate',
            decidedBy: decision.decidedByName,
            decidedAt: serverTimestamp(),
            notes: `مرتجع معلق محاسبياً ومصعد من الفاتورة الأصلية #${invoice.returnInvoiceNumber}`,
            escalationBurden: burden
          },

          temporaryLoan: invoice.temporaryLoan,
          notes: `مرتجع معلق محاسبياً في انتظار فحص وقرار المستورد الأول (${nextSupplierName}). قرار التحمل المعتمد: ${
            burden === 'last_buyer' ? 'المشتري الأخير' :
            burden === 'intermediary_merchant' ? 'التاجر الوسيط' :
            burden === 'first_supplier' ? 'المورد الأول' : 'مناصفة 50-50'
          }`,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdById: invoice.createdById,
          createdByName: decision.decidedByName
        };

        batch.set(childRef, childInvoice);

        resultMessage = `تم تعليق المرتجع محاسبياً وتمريره بنجاح للمستورد الأول (${nextSupplierName}) مع اعتماد شرط التحمل: (${
          burden === 'last_buyer' ? 'المشتري الأخير' :
          burden === 'intermediary_merchant' ? 'التاجر الوسيط' :
          burden === 'first_supplier' ? 'المورد الأول' : 'مناصفة 50/50'
        }).`;
      }

      // حفظ القرار في الفاتورة الحالية
      batch.update(invoiceRef, {
        status: targetStatus,
        managerDecision: {
          decisionType: decision.decisionType,
          decidedBy: decision.decidedByName,
          decidedAt: serverTimestamp(),
          notes: decision.notes || '',
          creditedAmount: decision.creditedAmount,
          repairCost: decision.repairCost,
          repairPartsCost: decision.repairPartsCost,
          repairChargedTo: decision.repairChargedTo,
          escalationBurden: decision.escalationBurden,
          escalatedToSupplierId: decision.firstSupplierId,
          escalatedToSupplierName: decision.firstSupplierName,
          childEscalatedInvoiceId: childInvoiceId
        },
        temporaryLoan: invoice.temporaryLoan || null,
        updatedAt: serverTimestamp()
      });

      await batch.commit();

      return {
        success: true,
        message: resultMessage,
        childInvoiceId
      };
    } catch (e: any) {
      console.error("Error executing manager decision:", e);
      return { success: false, message: '', error: e.message };
    }
  },

  /**
   * ربط بضاعة بديلة مؤقتة بسند أمانة/دين مع فاتورة المرتجع
   */
  async attachTemporaryLoanToReturn(
    invoiceId: string,
    loanData: {
      replacementProductId: string;
      replacementProductName: string;
      loanQuantity: number;
      loanValue: number;
      assignedCustomerName: string;
      assignedCustomerPhone: string;
      notes?: string;
    }
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const docRef = doc(db, 'b2b_return_invoices', invoiceId);
      await updateDoc(docRef, {
        temporaryLoan: {
          hasTemporaryLoan: true,
          replacementProductId: loanData.replacementProductId,
          replacementProductName: loanData.replacementProductName,
          loanQuantity: loanData.loanQuantity,
          loanValue: loanData.loanValue,
          assignedCustomerName: loanData.assignedCustomerName,
          assignedCustomerPhone: loanData.assignedCustomerPhone,
          settlementStatus: 'pending',
          settlementNotes: loanData.notes || 'بضاعة بديلة مؤقتة بالدين لحين البت النهائي في المرتجع'
        },
        updatedAt: serverTimestamp()
      });
      return { success: true };
    } catch (e: any) {
      return { success: false, error: e.message };
    }
  }
};

/**
 * 🛡️ rmaInspectionService.ts
 * -------------------------------------------------------------------------
 * محرك دورة حياة المرتجعات المعلقة، الضمان (RMA)، وسلسلة الفحص المهني
 * يتوافق مع العزل التام للمحلات (Multi-Tenant Isolation) وسندات الأمانة
 * والمستودعات المعزولة وقرارات الإدارة الخمسة.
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
import { postReturnOrLossToLedger } from './InventoryLossesService';

// ==========================================
// 1. DATA STRUCTURES & SCHEMAS
// ==========================================

export type RMAStatus = 
  | 'pending_inspection'          // معلق للفحص (مخزن تحت المعاينة والفحص)
  | 'under_technician_review'     // قيد الفحص الفني بواسطة عامل المستودع/الفني
  | 'inspection_completed'        // تم الفحص وبانتظار اعتماد المدير
  | 'accepted_returned_to_stock'  // مقبول وسليم -> أعيد للمخزن الأصلي
  | 'defective_temporary_loan'    // معيب ومسلّم بديل مؤقت بسند أمانة
  | 'returned_to_supplier'        // إرجاع للمورد مع إشعار مدين
  | 'routed_to_repair'            // محول لمخزن الإصلاح والتجديد
  | 'scrapped_damaged';           // تالف مرحل لمخزن التوالف

export type WarehouseLocation = 
  | 'inspection_quarantine'       // مخزن تحت المعاينة والفحص
  | 'main_inventory'              // المخزن الأصلي
  | 'repair_refurbish'            // مخزن قطع قيد الإصلاح والتجديد
  | 'supplier_pending'            // أمانات ومرتجعات قيد الانتظار لدى الموردين
  | 'scrap_damaged';              // مخزن التوالف

export type TechnicalFunctionalStatus = 
  | 'functional'                  // سليم تماماً بدون عيوب
  | 'defective_repairable'        // معيب قابل للإصلاح والتجديد
  | 'defective_unrepairable'      // معيب غير قابل للإصلاح (تالف)
  | 'misuse';                     // سوء استخدام / خارج الضمان

export type TechnicianRecommendation = 
  | 'return_to_stock'             // إرجاع للمخزن الأصلي
  | 'temporary_loan'              // تسليم بديل مؤقت بسند أمانة
  | 'return_to_supplier'          // إرجاع للمورد
  | 'repair'                      // تحويل للإصلاح والتجديد
  | 'scrap';                      // ترحيل للتوالف

export interface TechnicianInspectionReport {
  technicianId: string;
  technicianName: string;
  inspectionDate: any;
  diagnosisText: string;          // تقرير الفحص الفني المكتوب
  audioRecordingUrl?: string;     // التسجيل الصوتي للفحص (Data URL)
  audioDurationSeconds?: number;
  defectPhotos?: string[];        // صور العيب واللصقات والضمان
  functionalStatus: TechnicalFunctionalStatus;
  recommendation: TechnicianRecommendation;
  technicianNotes?: string;
}

export interface AdminDecisionData {
  decision: 'accept_to_stock' | 'temp_loan' | 'return_to_supplier' | 'repair' | 'scrap';
  decisionDate: any;
  decisionMakerId: string;
  decisionMakerName: string;
  notes?: string;
  
  // خيارات تحويل الإصلاح
  repairDetails?: {
    action: 'add_to_cost' | 'operational_loss';
    costAmount: number;
    newSellingPrice?: number;
    repairEngineerNotes?: string;
  };

  // تفاصيل التالف والتخريب
  scrapDetails?: {
    chargedTo: 'store' | 'employee' | 'customer';
    responsibleEmployeeId?: string;
    responsibleEmployeeName?: string;
    lossAmount: number;
  };

  // تفاصيل الإرجاع للمورد
  supplierReturnDetails?: {
    supplierId: string;
    supplierName: string;
    debitNoteNumber: string;
    debitAmount: number;
  };
}

export interface TemporaryLoanTrustNote {
  isIssued: boolean;
  trustNoteNumber: string;
  customerName: string;
  customerPhone: string;
  customerNationalId: string;     // رقم الهوية أو الجواز لضمان الحق المالي
  replacementProductId: string;
  replacementProductName: string;
  replacementQuantity: number;
  collateralValue: number;        // قيمة الأمانة المالية للبديل
  issuedAt: any;
  status: 'active' | 'recovered' | 'converted_to_sale';
  notes?: string;
  settledAt?: any;
}

export interface RMARecord {
  id: string;
  rmaNumber: string;
  ownerId: string;
  storeCode?: string;
  
  // بيانات العميل
  customerName: string;
  customerPhone: string;
  customerId?: string;
  customerNationalId?: string;

  // بيانات الصنف
  productId: string;
  productName: string;
  barcode?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  costPrice?: number;
  supplierId?: string;
  supplierName?: string;
  serialNumber?: string;          // IMEI أو السيريال نمبر
  warrantyType: 'none' | 'operational' | 'limited';
  warrantyDurationDays?: number;
  purchaseDate?: string;
  initialReason: string;

  // الحالة والموقع المخزني
  status: RMAStatus;
  warehouseLocation: WarehouseLocation;

  // التقرير الفني
  technicianReport?: TechnicianInspectionReport;

  // القرار الإداري
  adminDecision?: AdminDecisionData;

  // سند الأمانة للبديل المؤقت
  temporaryLoan?: TemporaryLoanTrustNote;

  createdAt: any;
  updatedAt: any;
  createdById?: string;
  createdByName?: string;
}

// ==========================================
// 2. CORE SERVICE METHODS
// ==========================================

export const rmaInspectionService = {
  /**
   * إنشاء وتسجيل طلب مرتجع جديد (معلق للفحص بمخزن المعاينة)
   */
  async createRMARecord(data: {
    ownerId: string;
    customerName: string;
    customerPhone: string;
    customerNationalId?: string;
    customerId?: string;
    productId: string;
    productName: string;
    barcode?: string;
    quantity: number;
    unitPrice: number;
    costPrice?: number;
    supplierId?: string;
    supplierName?: string;
    serialNumber?: string;
    warrantyType: 'none' | 'operational' | 'limited';
    warrantyDurationDays?: number;
    purchaseDate?: string;
    initialReason: string;
    createdById?: string;
    createdByName?: string;
  }): Promise<{ success: boolean; rmaId?: string; rmaNumber?: string; error?: string }> {
    try {
      if (!data.ownerId) throw new Error("معرف المتجر مفقود");
      if (!data.customerName || !data.customerPhone) throw new Error("بيانات العميل (الاسم ورقم الهاتف) إلزامية");
      if (!data.productName || !data.productId) throw new Error("بيانات الصنف إلزامية");

      const rmaNum = `RMA-${Date.now().toString().slice(-6)}`;
      const colRef = collection(db, 'rma_records');
      const safeQty = Math.max(1, Number(data.quantity) || 1);
      const safeUnitPrice = Number(data.unitPrice) || 0;
      const safeTotalPrice = parseFloat(new Big(safeUnitPrice).times(safeQty).round(2, Big.roundHalfUp).toString());
      const safeCostPrice = data.costPrice !== undefined && Number(data.costPrice) > 0
        ? parseFloat(new Big(Number(data.costPrice)).round(2, Big.roundHalfUp).toString())
        : parseFloat(new Big(safeUnitPrice).times(0.8).round(2, Big.roundHalfUp).toString());

      const docPayload: Omit<RMARecord, 'id'> = {
        rmaNumber: rmaNum,
        ownerId: data.ownerId,
        customerName: data.customerName.trim(),
        customerPhone: data.customerPhone.trim(),
        customerNationalId: data.customerNationalId?.trim() || '',
        customerId: data.customerId || '',
        productId: data.productId,
        productName: data.productName.trim(),
        barcode: data.barcode || '',
        quantity: safeQty,
        unitPrice: safeUnitPrice,
        totalPrice: safeTotalPrice,
        costPrice: safeCostPrice,
        supplierId: data.supplierId || '',
        supplierName: data.supplierName || '',
        serialNumber: data.serialNumber || '',
        warrantyType: data.warrantyType,
        warrantyDurationDays: data.warrantyDurationDays || 0,
        purchaseDate: data.purchaseDate || new Date().toISOString().split('T')[0],
        initialReason: data.initialReason || 'مرتجع قيد الفحص والتحقق',
        status: 'pending_inspection',
        warehouseLocation: 'inspection_quarantine',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdById: data.createdById || '',
        createdByName: data.createdByName || ''
      };

      const docRef = await addDoc(colRef, docPayload);

      return {
        success: true,
        rmaId: docRef.id,
        rmaNumber: rmaNum
      };
    } catch (err: any) {
      console.error("Error creating RMA record:", err);
      return { success: false, error: err.message };
    }
  },

  /**
   * استلام الفني أو عامل المستودع للصنف للبدء بالفحص
   */
  async startTechnicianInspection(rmaId: string, technician: { id: string; name: string }): Promise<boolean> {
    try {
      const docRef = doc(db, 'rma_records', rmaId);
      await updateDoc(docRef, {
        status: 'under_technician_review',
        'technicianReport.technicianId': technician.id,
        'technicianReport.technicianName': technician.name,
        updatedAt: serverTimestamp()
      });
      return true;
    } catch (err) {
      console.error("Error starting inspection:", err);
      return false;
    }
  },

  /**
   * تقديم تقرير الفحص الفني المهني (تسجيل صوتي، صور، تقرير نصي، توصية)
   */
  async submitInspectionReport(
    rmaId: string,
    report: {
      technicianId: string;
      technicianName: string;
      diagnosisText: string;
      audioRecordingUrl?: string;
      audioDurationSeconds?: number;
      defectPhotos?: string[];
      functionalStatus: TechnicalFunctionalStatus;
      recommendation: TechnicianRecommendation;
      technicianNotes?: string;
    }
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const docRef = doc(db, 'rma_records', rmaId);
      
      await updateDoc(docRef, {
        status: 'inspection_completed',
        technicianReport: {
          ...report,
          inspectionDate: serverTimestamp()
        },
        updatedAt: serverTimestamp()
      });

      return { success: true };
    } catch (err: any) {
      console.error("Error submitting inspection report:", err);
      return { success: false, error: err.message };
    }
  },

  /**
   * اعتماد القرار الإداري للمدير (أحد المسارات الخمسة)
   */
  async executeAdminDecision(
    rma: RMARecord,
    decisionData: AdminDecisionData
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const docRef = doc(db, 'rma_records', rma.id);

      switch (decisionData.decision) {
        // ==========================================
        // 1. قبول وسليم -> إرجاع للمخزن الأصلي
        // ==========================================
        case 'accept_to_stock': {
          // زيادة المخزون الفعلي في inventory (quantity و stock معاً)
          if (rma.productId) {
            try {
              const invRef = doc(db, 'inventory', rma.productId);
              await updateDoc(invRef, {
                quantity: increment(rma.quantity),
                stock: increment(rma.quantity),
                updatedAt: serverTimestamp()
              });
            } catch (invErr) {
              console.warn("Could not increment inventory directly:", invErr);
            }
          }

          // تسجيل قيد المرتجع المحاسبي
          try {
            await postReturnOrLossToLedger({
              ownerId: rma.ownerId,
              storeId: rma.storeCode || rma.ownerId,
              type: 'return',
              total: rma.totalPrice,
              paymentMethod: 'cash',
              items: [{ productId: rma.productId, quantity: rma.quantity }],
              referenceId: rma.rmaNumber,
              notes: `إرجاع صنف سليم ومطابق للمخزن الأصلي عبر فحص RMA رقم ${rma.rmaNumber}`
            });
          } catch (ledgErr) {
            console.warn("Ledger posting warning:", ledgErr);
          }

          await updateDoc(docRef, {
            status: 'accepted_returned_to_stock',
            warehouseLocation: 'main_inventory',
            adminDecision: {
              ...decisionData,
              decisionDate: serverTimestamp()
            },
            updatedAt: serverTimestamp()
          });

          return { success: true, message: 'تم قبول الصنف وإرجاعه بنجاح للمخزون الأصلي وقيد التسوية المحاسبية.' };
        }

        // ==========================================
        // 2. معيب وله بديل مؤقت -> سند أمانة معلقة
        // ==========================================
        case 'temp_loan': {
          // يتم تحديث سجل الـ RMA وتفعيل سند الأمانة المعلقة
          await updateDoc(docRef, {
            status: 'defective_temporary_loan',
            warehouseLocation: 'inspection_quarantine',
            adminDecision: {
              ...decisionData,
              decisionDate: serverTimestamp()
            },
            updatedAt: serverTimestamp()
          });

          return { success: true, message: 'تم اعتماد مسار البديل المؤقت. يمكنك الآن إصدار وتوثيق سند الأمانة للزبون.' };
        }

        // ==========================================
        // 3. إرجاع للمورد -> توليد إشعار مدين
        // ==========================================
        case 'return_to_supplier': {
          const supDetails = decisionData.supplierReturnDetails;
          const supId = supDetails?.supplierId || rma.supplierId || '';
          const supName = supDetails?.supplierName || rma.supplierName || 'المورد المعتمد';
          const debitAmount = supDetails?.debitAmount !== undefined && Number(supDetails.debitAmount) > 0
            ? parseFloat(new Big(Number(supDetails.debitAmount)).round(2, Big.roundHalfUp).toString())
            : parseFloat(new Big(rma.costPrice || rma.unitPrice || 0).times(rma.quantity || 1).round(2, Big.roundHalfUp).toString());
          const debitNumber = supDetails?.debitNoteNumber || `DN-${Date.now().toString().slice(-6)}`;

          // تسجيل إشعار مدين رسمي للمورد
          await addDoc(collection(db, 'debit_notes'), {
            debitNoteNumber: debitNumber,
            ownerId: rma.ownerId,
            supplierId: supId,
            supplierName: supName,
            rmaId: rma.id,
            rmaNumber: rma.rmaNumber,
            productId: rma.productId,
            productName: rma.productName,
            quantity: rma.quantity,
            amount: debitAmount,
            status: 'pending_supplier_action',
            notes: `إشعار مدين صادر عن مرتجع معيب تم ترحيله لقسم أمانات ومرتجعات الموردين برقم ${rma.rmaNumber}`,
            createdAt: serverTimestamp()
          });

          // تحديث مديونية المورد في جدول الموردين (خصم المبلغ له)
          if (supId) {
            try {
              const supDoc = doc(db, 'suppliers', supId);
              await updateDoc(supDoc, {
                debt: increment(-debitAmount),
                balance: increment(-debitAmount),
                updatedAt: serverTimestamp()
              });
            } catch (supErr) {
              console.warn("Could not update supplier balance directly:", supErr);
            }
          }

          await updateDoc(docRef, {
            status: 'returned_to_supplier',
            warehouseLocation: 'supplier_pending',
            adminDecision: {
              ...decisionData,
              supplierReturnDetails: {
                supplierId: supId,
                supplierName: supName,
                debitNoteNumber: debitNumber,
                debitAmount: debitAmount
              },
              decisionDate: serverTimestamp()
            },
            updatedAt: serverTimestamp()
          });

          return { 
            success: true, 
            message: `تم توليد إشعار مدين رقم #${debitNumber} بقيمة ${debitAmount.toLocaleString()} ر.ي وتوجيه الصنف لقسم أمانات ومرتجعات قيد الانتظار لدى الموردين.` 
          };
        }

        // ==========================================
        // 4. تحويل للإصلاح والتجديد
        // ==========================================
        case 'repair': {
          const repDetails = decisionData.repairDetails;
          const repCost = repDetails?.costAmount || 0;
          const isCap = repDetails?.action === 'add_to_cost';

          // قيد التكلفة محاسبياً إذا كانت خسارة تشغيلية
          if (!isCap && repCost > 0) {
            try {
              await postReturnOrLossToLedger({
                ownerId: rma.ownerId,
                storeId: rma.storeCode || rma.ownerId,
                type: 'loss',
                total: repCost,
                items: [{ productId: rma.productId, quantity: 1 }],
                referenceId: rma.rmaNumber,
                notes: `تكلفة صيانة وتجديد مرتجع كخسارة تشغيلية برقم ${rma.rmaNumber}`
              });
            } catch (err) {
              console.warn("Ledger loss record warning:", err);
            }
          }

          // تسجيل أمر عمل صيانة بجدول مهندسي الصيانة
          await addDoc(collection(db, 'maintenance_orders'), {
            ownerId: rma.ownerId,
            rmaId: rma.id,
            rmaNumber: rma.rmaNumber,
            productName: rma.productName,
            productId: rma.productId,
            costAmount: repCost,
            action: isCap ? 'add_to_cost' : 'operational_loss',
            newSellingPrice: repDetails?.newSellingPrice || rma.unitPrice,
            status: 'in_repair',
            assignedDepartment: 'مخزن قطع قيد الإصلاح والتجديد',
            notes: decisionData.notes || 'تحويل إداري لإعادة التأهيل والتجديد',
            createdAt: serverTimestamp()
          });

          await updateDoc(docRef, {
            status: 'routed_to_repair',
            warehouseLocation: 'repair_refurbish',
            adminDecision: {
              ...decisionData,
              decisionDate: serverTimestamp()
            },
            updatedAt: serverTimestamp()
          });

          return { 
            success: true, 
            message: `تم توجيه الصنف إلى "مخزن قطع قيد الإصلاح والتجديد" وتنبيه مهندس الصيانة وفق المعالجة المالية (${isCap ? 'إضافة للرأسمال' : 'خسارة تشغيلية'}).` 
          };
        }

        // ==========================================
        // 5. تالف -> ترحيل لمخزن التوالف
        // ==========================================
        case 'scrap': {
          const scrapDetails = decisionData.scrapDetails;
          const chargedTo = scrapDetails?.chargedTo || 'store';
          const lossAmt = scrapDetails?.lossAmount !== undefined && Number(scrapDetails.lossAmount) > 0
            ? parseFloat(new Big(Number(scrapDetails.lossAmount)).round(2, Big.roundHalfUp).toString())
            : parseFloat(new Big(rma.costPrice || rma.unitPrice || 0).times(rma.quantity || 1).round(2, Big.roundHalfUp).toString());

          // تسجيل في سجل damaged_items الرسمي
          await addDoc(collection(db, 'damaged_items'), {
            ownerId: rma.ownerId,
            productId: rma.productId,
            name: rma.productName,
            quantity: rma.quantity,
            price: rma.unitPrice,
            cost: rma.costPrice || parseFloat(new Big(rma.unitPrice || 0).times(0.8).round(2, Big.roundHalfUp).toString()),
            reason: 'damaged',
            target: chargedTo === 'employee' ? 'single_employee' : (chargedTo === 'customer' ? 'customer' : 'store'),
            responsibleEmployeeId: scrapDetails?.responsibleEmployeeId || '',
            responsibleEmployeeName: scrapDetails?.responsibleEmployeeName || '',
            rmaNumber: rma.rmaNumber,
            note: decisionData.notes || `تالف مرحل من سلسلة فحص المرتجعات RMA رقم ${rma.rmaNumber}`,
            createdAt: serverTimestamp()
          });

          // ترحيل القيد المحاسبي لخسائر التوالف
          try {
            await postReturnOrLossToLedger({
              ownerId: rma.ownerId,
              storeId: rma.storeCode || rma.ownerId,
              type: 'loss',
              total: lossAmt,
              items: [{ productId: rma.productId, quantity: rma.quantity }],
              referenceId: rma.rmaNumber,
              notes: `ترحيل صنف تالف لمخزن التوالف يتحمله (${chargedTo === 'employee' ? 'الموظف المسؤول' : chargedTo === 'customer' ? 'العميل' : 'المحل'})`
            });
          } catch (err) {
            console.warn("Ledger scrap posting warning:", err);
          }

          await updateDoc(docRef, {
            status: 'scrapped_damaged',
            warehouseLocation: 'scrap_damaged',
            adminDecision: {
              ...decisionData,
              scrapDetails: {
                chargedTo,
                responsibleEmployeeId: scrapDetails?.responsibleEmployeeId || '',
                responsibleEmployeeName: scrapDetails?.responsibleEmployeeName || '',
                lossAmount: lossAmt
              },
              decisionDate: serverTimestamp()
            },
            updatedAt: serverTimestamp()
          });

          return { 
            success: true, 
            message: `تم ترحيل الصنف إلى "مخزن التوالف" وتوثيق الخسارة على (${chargedTo === 'employee' ? 'الموظف' : chargedTo === 'customer' ? 'العميل' : 'المحل'}).` 
          };
        }

        default:
          throw new Error("قرار إداري غير معروف");
      }
    } catch (err: any) {
      console.error("Error executing admin decision:", err);
      return { success: false, error: err.message };
    }
  },

  /**
   * إصدار سند أمانة معلقة لبديل مؤقت
   */
  async issueTemporaryLoanTrustNote(
    rmaId: string,
    loanData: {
      ownerId: string;
      customerName: string;
      customerPhone: string;
      customerNationalId: string;
      replacementProductId: string;
      replacementProductName: string;
      replacementQuantity: number;
      collateralValue: number;
      notes?: string;
    }
  ): Promise<{ success: boolean; trustNoteNumber?: string; error?: string }> {
    try {
      const trustNum = `SEC-${Date.now().toString().slice(-6)}`;
      const docRef = doc(db, 'rma_records', rmaId);

      const trustPayload: TemporaryLoanTrustNote = {
        isIssued: true,
        trustNoteNumber: trustNum,
        customerName: loanData.customerName.trim(),
        customerPhone: loanData.customerPhone.trim(),
        customerNationalId: loanData.customerNationalId.trim(),
        replacementProductId: loanData.replacementProductId,
        replacementProductName: loanData.replacementProductName,
        replacementQuantity: Math.max(1, Number(loanData.replacementQuantity) || 1),
        collateralValue: Number(loanData.collateralValue) || 0,
        issuedAt: serverTimestamp(),
        status: 'active',
        notes: loanData.notes || ''
      };

      // خصم القطعة البديلة المسلمة من المخزن الرئيسي كعهدة أمانة
      if (loanData.replacementProductId) {
        try {
          const invDoc = doc(db, 'inventory', loanData.replacementProductId);
          await updateDoc(invDoc, {
            quantity: increment(-trustPayload.replacementQuantity),
            stock: increment(-trustPayload.replacementQuantity),
            updatedAt: serverTimestamp()
          });
        } catch (e) {
          console.warn("Could not reserve loan replacement stock:", e);
        }
      }

      // إضافة لسجل سندات الأمانة
      await addDoc(collection(db, 'trust_notes'), {
        ...trustPayload,
        rmaId,
        ownerId: loanData.ownerId,
        createdAt: serverTimestamp()
      });

      // تحديث سجل الـ RMA
      await updateDoc(docRef, {
        temporaryLoan: trustPayload,
        status: 'defective_temporary_loan',
        updatedAt: serverTimestamp()
      });

      return { success: true, trustNoteNumber: trustNum };
    } catch (err: any) {
      console.error("Error issuing temporary loan note:", err);
      return { success: false, error: err.message };
    }
  },

  /**
   * استعادة البديل المؤقت وإغلاق سند الأمانة (عند انتهاء الفحص وعودة الصنف أو استبداله)
   */
  async settleTemporaryLoan(
    rmaId: string,
    action: 'recover_stock' | 'convert_to_sale',
    settlementNotes?: string
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const rmaRef = doc(db, 'rma_records', rmaId);
      const rmaSnap = await getDoc(rmaRef);
      if (!rmaSnap.exists()) throw new Error("سجل المرتجع غير موجود");

      const rmaData = rmaSnap.data() as RMARecord;
      const loan = rmaData.temporaryLoan;

      if (!loan) throw new Error("لا يوجد سند أمانة معلق لهذا السجل");

      if (action === 'recover_stock') {
        // إعادة القطعة البديلة للمخزن الأصلي
        if (loan.replacementProductId) {
          try {
            const invRef = doc(db, 'inventory', loan.replacementProductId);
            await updateDoc(invRef, {
              quantity: increment(loan.replacementQuantity),
              stock: increment(loan.replacementQuantity),
              updatedAt: serverTimestamp()
            });
          } catch (e) {
            console.warn("Could not return loan product to inventory:", e);
          }
        }

        await updateDoc(rmaRef, {
          'temporaryLoan.status': 'recovered',
          'temporaryLoan.settledAt': serverTimestamp(),
          'temporaryLoan.notes': `${loan.notes || ''} | تمت استعادة القطعة البديلة وإرجاعها للمخزن: ${settlementNotes || ''}`,
          updatedAt: serverTimestamp()
        });
      } else {
        // تحويل إلى مبيع نهائي للعميل
        await updateDoc(rmaRef, {
          'temporaryLoan.status': 'converted_to_sale',
          'temporaryLoan.settledAt': serverTimestamp(),
          'temporaryLoan.notes': `${loan.notes || ''} | تم اعتماد البديل كمبيع نهائي للعميل: ${settlementNotes || ''}`,
          updatedAt: serverTimestamp()
        });
      }

      return { success: true };
    } catch (err: any) {
      console.error("Error settling temporary loan:", err);
      return { success: false, error: err.message };
    }
  },

  /**
   * إتمام الصيانة والتجديد لقطعة في مخزن الإصلاح وإعادتها للمخزن للبيع بسعر جديد
   */
  async completeRefurbishment(
    rmaId: string,
    completionData: {
      finalCost: number;
      sellingPrice: number;
      technicianNotes?: string;
    }
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const rmaRef = doc(db, 'rma_records', rmaId);
      const rmaSnap = await getDoc(rmaRef);
      if (!rmaSnap.exists()) throw new Error("سجل المرتجع غير موجود");
      const rma = rmaSnap.data() as RMARecord;

      // إضافة الصنف إلى المخزن بسعره الجديد ورأسماله بعد التجديد
      if (rma.productId) {
        try {
          const invRef = doc(db, 'inventory', rma.productId);
          await updateDoc(invRef, {
            quantity: increment(rma.quantity),
            stock: increment(rma.quantity),
            price: completionData.sellingPrice || rma.unitPrice,
            cost: completionData.finalCost || rma.costPrice,
            updatedAt: serverTimestamp()
          });
        } catch (e) {
          console.warn("Failed to update inventory price:", e);
        }
      }

      await updateDoc(rmaRef, {
        status: 'accepted_returned_to_stock',
        warehouseLocation: 'main_inventory',
        'adminDecision.notes': `تم استكمال الصيانة والتجديد بنجاح والتجهيز للبيع بسعر ${completionData.sellingPrice} ر.ي`,
        updatedAt: serverTimestamp()
      });

      return { success: true };
    } catch (err: any) {
      console.error("Error completing refurbishment:", err);
      return { success: false, error: err.message };
    }
  }
};

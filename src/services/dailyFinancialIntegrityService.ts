/**
 * 🛡️ src/services/dailyFinancialIntegrityService.ts
 * ============================================================================
 * محرك التقرير الدوري اليومي لسلامة العمليات المالية ومطابقة الفواتير مع المخزون
 * Daily Financial Integrity & Invoice-Inventory Matching Engine
 * ============================================================================
 * يقوم بـ:
 *  1. مقارنة الفواتير المسجلة في Firestore (sales, returns, purchases) مع سجلات المخزون (inventory).
 *  2. اكتشاف أي نقص أو زيادة في الكميات المخزنية أو المبيعات بالسالب أو الأصناف غير المربوطة.
 *  3. اكتشاف الفروقات المالية الناتجة عن أخطاء تقريب العملات (Rounding Drift) أو أخطاء إدخال البيانات
 *     (مثل البيع بتكلفة صفرية، أو عدم تطابق مجموع البنود مع إجمالي الفاتورة، أو خطأ حساب الربح).
 *  4. مطابقة الفواتير مع قيود دفتر الأستاذ العام (journalEntries) لاكتشاف الفواتير غير المرحّلة أو غير المتوازنة.
 *  5. توفير معالجة آلية ذرية (Auto-Repair Batch) لتصحيح أخطاء التقريب والأرباح والترحيل المحاسبي.
 */

import {
  collection,
  doc,
  getDocs,
  query,
  where,
  setDoc,
  writeBatch,
  serverTimestamp
} from 'firebase/firestore';
import Big from 'big.js';
import { db } from '../firebase';
import { financialAuditService } from './financialAuditService';
import { postSaleToGL } from './accountingService';

export type DiscrepancyCategory =
  | 'ROUNDING_ERROR'           // فرق ناتج عن تقريب العملات أو الكسور العشرية
  | 'INVOICE_TOTAL_MISMATCH'   // عدم تطابق مجموع الأصناف مع إجمالي الفاتورة المسجل
  | 'PROFIT_CALC_MISMATCH'     // خطأ في احتساب صافي الربح مقارنة بتكلفة المخزون
  | 'DATA_ENTRY_ANOMALY'       // خطأ إدخال بيانات (تكلفة صفرية، سعر بيع أقل من التكلفة، كمية سالبة/صفرية)
  | 'INVENTORY_QTY_SHORTAGE'   // نقص مخزني أو رصيد مخزون سالب ناتج عن بيع يفوق الرصيد المسجل
  | 'UNLINKED_INVENTORY_ITEM'  // صنف داخل الفاتورة غير موجود في سجلات المخزون
  | 'MISSING_GL_JOURNAL';      // فاتورة غير مرحّلة أو غير متوازنة في دفتر الأستاذ العام

export type DiscrepancySeverity = 'critical' | 'warning' | 'info';

export interface FinancialIntegrityDiscrepancy {
  id: string;
  category: DiscrepancyCategory;
  severity: DiscrepancySeverity;
  entityType: 'sale' | 'return' | 'purchase' | 'inventory' | 'journal';
  entityId: string;
  referenceNumber: string;
  itemName?: string;
  itemId?: string;
  recordedValue: number;
  expectedValue: number;
  varianceAmount: number; // expectedValue - recordedValue (موجب = زيادة، سالب = نقص)
  currency: string;
  description: string;
  suggestedAction: string;
  autoRepairable: boolean;
  repairPayload?: {
    correctedTotal?: number;
    correctedProfit?: number;
    correctedCost?: number;
    correctedStock?: number;
    postMissingGL?: boolean;
  };
  detectedAt: string;
}

export interface InventoryItemMatchSummary {
  itemId: string;
  itemName: string;
  sku: string;
  currentRecordedStock: number;
  soldQtyInPeriod: number;
  returnedQtyInPeriod: number;
  purchasedQtyInPeriod: number;
  netMovementInPeriod: number;
  catalogUnitCost: number;
  catalogUnitPrice: number;
  avgInvoicedUnitCost: number;
  avgInvoicedUnitPrice: number;
  costVarianceTotal: number;
  status: 'matched' | 'shortage' | 'surplus' | 'cost_drift';
  notes: string;
}

export interface DailyFinancialIntegrityReport {
  id: string;
  ownerId: string;
  reportDate: string; // YYYY-MM-DD
  periodMode: 'today' | 'last_7_days' | 'last_30_days' | 'all_time';
  generatedAt: string;
  healthScore: number; // 0 to 100
  status: 'healthy' | 'attention_needed' | 'critical_discrepancies';
  summary: {
    totalInvoicesAudited: number;
    totalInventoryItemsAudited: number;
    totalJournalEntriesAudited: number;
    recordedGrossSales: number;
    recalculatedExactSales: number;
    netSalesVariance: number;
    recordedTotalProfit: number;
    recalculatedExactProfit: number;
    netProfitVariance: number;
    totalRoundingDriftAmount: number;
    shortageItemsCount: number;
    dataEntryErrorsCount: number;
    unlinkedItemsCount: number;
    missingJournalEntriesCount: number;
    totalDiscrepanciesCount: number;
    autoRepairableCount: number;
  };
  discrepancies: FinancialIntegrityDiscrepancy[];
  inventoryMatching: InventoryItemMatchSummary[];
}

const DAILY_REPORT_CACHE_PREFIX = 'jam_daily_financial_integrity_v1_';

function parseFirestoreTimestampToMs(raw: any): number {
  if (!raw) return 0;
  if (typeof raw === 'number') return raw;
  if (raw instanceof Date) return raw.getTime();
  if (typeof raw?.toDate === 'function') return raw.toDate().getTime();
  if (typeof raw?.seconds === 'number') return raw.seconds * 1000;
  if (typeof raw === 'string') {
    const parsed = Date.parse(raw);
    return isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

class DailyFinancialIntegrityService {
  private isRunningCheck = false;

  /**
   * 🔍 توليد تقرير الفحص والمطابقة الشامل بين الفواتير والمخزون ودفتر الأستاذ
   */
  public async generateIntegrityReport(
    ownerId: string,
    periodMode: DailyFinancialIntegrityReport['periodMode'] = 'last_30_days',
    persistToCloud = true
  ): Promise<DailyFinancialIntegrityReport> {
    if (!ownerId) {
      throw new Error('معرف المتجر (ownerId) مطلوب لتشغيل فحص سلامة البيانات المالية.');
    }

    const reportDate = getTodayDateString();
    const nowMs = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const cutoffMs =
      periodMode === 'today'
        ? startOfToday.getTime()
        : periodMode === 'last_7_days'
        ? nowMs - 7 * 24 * 60 * 60 * 1000
        : periodMode === 'last_30_days'
        ? nowMs - 30 * 24 * 60 * 60 * 1000
        : 0;

    // 1. جلب بيانات المخزون، المبيعات، المرتجعات، المشتريات، والقيود المحاسبية للمتجر
    const [inventorySnap, salesSnap, returnsSnap, purchasesSnap, journalsSnap] = await Promise.all([
      getDocs(query(collection(db, 'inventory'), where('ownerId', '==', ownerId))),
      getDocs(query(collection(db, 'sales'), where('ownerId', '==', ownerId))),
      getDocs(query(collection(db, 'returns'), where('ownerId', '==', ownerId))).catch(() => null),
      getDocs(query(collection(db, 'purchases'), where('ownerId', '==', ownerId))).catch(() => null),
      getDocs(query(collection(db, 'journalEntries'), where('ownerId', '==', ownerId))).catch(() => null)
    ]);

    // بناء فهرس المخزون السريع
    const inventoryMap = new Map<string, any>();
    const inventoryByNameMap = new Map<string, any>();
    const movementTracker = new Map<
      string,
      {
        soldQty: Big;
        returnedQty: Big;
        purchasedQty: Big;
        invoicedCostSum: Big;
        invoicedPriceSum: Big;
        invoiceLinesCount: number;
        costVarianceSum: Big;
      }
    >();

    inventorySnap.docs.forEach((d) => {
      const data = { id: d.id, ...d.data() };
      inventoryMap.set(d.id, data);
      if (data.name) {
        inventoryByNameMap.set(String(data.name).trim().toLowerCase(), data);
      }
      movementTracker.set(d.id, {
        soldQty: new Big(0),
        returnedQty: new Big(0),
        purchasedQty: new Big(0),
        invoicedCostSum: new Big(0),
        invoicedPriceSum: new Big(0),
        invoiceLinesCount: 0,
        costVarianceSum: new Big(0)
      });
    });

    // بناء فهرس القيود المحاسبية للتحقق من ترحيل الفواتير وتوازنها
    const journalByReference = new Map<string, any>();
    const discrepancies: FinancialIntegrityDiscrepancy[] = [];

    if (journalsSnap) {
      journalsSnap.docs.forEach((jDoc) => {
        const jData: any = { id: jDoc.id, ...jDoc.data() };
        const createdMs = parseFirestoreTimestampToMs(jData.createdAt || jData.date);
        if (jData.reference) {
          journalByReference.set(String(jData.reference), jData);
        }

        if (cutoffMs === 0 || createdMs >= cutoffMs) {
          let debitSum = new Big(0);
          let creditSum = new Big(0);
          const lines = Array.isArray(jData.items) ? jData.items : [];
          for (const line of lines) {
            debitSum = debitSum.plus(Number(line.debit) || 0);
            creditSum = creditSum.plus(Number(line.credit) || 0);
          }
          const diff = parseFloat(debitSum.minus(creditSum).round(2, Big.roundHalfUp).toString());
          if (Math.abs(diff) > 0.01) {
            discrepancies.push({
              id: `disc_gl_unbalanced_${jDoc.id}`,
              category: 'MISSING_GL_JOURNAL',
              severity: 'critical',
              entityType: 'journal',
              entityId: jDoc.id,
              referenceNumber: String(jData.reference || jDoc.id.slice(-6)),
              recordedValue: parseFloat(debitSum.round(2, Big.roundHalfUp).toString()),
              expectedValue: parseFloat(creditSum.round(2, Big.roundHalfUp).toString()),
              varianceAmount: diff,
              currency: 'YER',
              description: `قيد يومية غير متوازن (#${jDoc.id.slice(-6)}): إجمالي المدين (${debitSum.toFixed(2)}) لا يساوي إجمالي الدائن (${creditSum.toFixed(2)}).`,
              suggestedAction: 'مراجعة أطراف القيد المحاسبي وإضافة بند تسوية فروق التقريب.',
              autoRepairable: false,
              detectedAt: new Date().toISOString()
            });
          }
        }
      });
    }

    // متغيرات التجميع المالي الدقيق باستخدام Big.js
    let recordedGrossSalesBig = new Big(0);
    let recalculatedExactSalesBig = new Big(0);
    let recordedTotalProfitBig = new Big(0);
    let recalculatedExactProfitBig = new Big(0);
    let totalRoundingDriftBig = new Big(0);
    let totalInvoicesAudited = 0;

    // 2. فحص فواتير المبيعات ومطابقتها مع المخزون
    for (const sDoc of salesSnap.docs) {
      const sale: any = { id: sDoc.id, ...sDoc.data() };
      if (sale.status === 'cancelled' || sale.status === 'voided') continue;

      const createdMs = parseFirestoreTimestampToMs(sale.createdAt || sale.clientCreatedAt || sale.timestamp);
      if (cutoffMs > 0 && createdMs > 0 && createdMs < cutoffMs) continue;

      totalInvoicesAudited++;
      const isReturnSale = sale.type === 'return';
      const currency = String(sale.currency || 'YER').toUpperCase();
      const exchangeRate = Number(sale.exchangeRate) > 0 ? Number(sale.exchangeRate) : 1;
      const refNum = String(sale.invoiceNumber || sale.id.slice(-6));
      const recordedTotal = Number(sale.total) || 0;
      const recordedProfit = Number(sale.profit) || 0;
      const globalDiscount = Number(sale.discount) || 0;

      const items: any[] = Array.isArray(sale.items) ? sale.items : [];
      let exactItemsGrossBig = new Big(0);
      let exactItemsCostBig = new Big(0);
      let hasZeroCostCorrected = false;

      for (const item of items) {
        const rawItemId = String(item.id || item.itemId || item.productId || '').trim();
        const itemName = String(item.name || item.itemName || 'صنف غير مسمى').trim();
        const qty = Number(item.quantity ?? item.qty ?? 1);
        const unitPrice = Number(item.price ?? item.unitPrice ?? 0);
        const itemDiscount = Number(item.discount || 0);
        let unitCost = Number(item.cost ?? item.buyPrice ?? 0);

        // مطابقة الصنف مع سجل المخزون
        let catalogItem = rawItemId ? inventoryMap.get(rawItemId) : undefined;
        if (!catalogItem && itemName) {
          catalogItem = inventoryByNameMap.get(itemName.toLowerCase());
        }

        // فحص الكميات الصفرية أو السالبة (خطأ إدخال بيانات)
        if (qty <= 0) {
          discrepancies.push({
            id: `disc_qty_${sale.id}_${rawItemId || itemName}`,
            category: 'DATA_ENTRY_ANOMALY',
            severity: 'warning',
            entityType: 'sale',
            entityId: sale.id,
            referenceNumber: refNum,
            itemName,
            itemId: rawItemId,
            recordedValue: qty,
            expectedValue: 1,
            varianceAmount: 1 - qty,
            currency,
            description: `كمية غير منطقية (${qty}) للصنف "${itemName}" في الفاتورة #${refNum}.`,
            suggestedAction: 'تصحيح الكمية المدخلة في الفاتورة.',
            autoRepairable: false,
            detectedAt: new Date().toISOString()
          });
        }

        const safeQtyBig = new Big(qty > 0 ? qty : 1);
        const unitPriceBig = new Big(unitPrice);
        const itemDiscountBig = new Big(itemDiscount);
        const lineNetBig = unitPriceBig.times(safeQtyBig).minus(itemDiscountBig);
        exactItemsGrossBig = exactItemsGrossBig.plus(lineNetBig);

        if (catalogItem) {
          const tracker = movementTracker.get(catalogItem.id);
          const catalogCost = Number(catalogItem.cost || catalogItem.lastBuyPrice || 0);

          // إذا كانت التكلفة في الفاتورة صفرية بينما لها تكلفة في المخزون -> خطأ إدخال يضخم الربح وهمياً
          if (unitCost <= 0 && catalogCost > 0) {
            discrepancies.push({
              id: `disc_zerocost_${sale.id}_${catalogItem.id}`,
              category: 'DATA_ENTRY_ANOMALY',
              severity: 'warning',
              entityType: 'sale',
              entityId: sale.id,
              referenceNumber: refNum,
              itemName,
              itemId: catalogItem.id,
              recordedValue: 0,
              expectedValue: catalogCost,
              varianceAmount: catalogCost,
              currency,
              description: `الصنف "${itemName}" في الفاتورة #${refNum} مسجل بتكلفة (0) بينما تكلفته في المخزون (${catalogCost} ${currency})، مما يسبب زيادة وهمية في الأرباح.`,
              suggestedAction: `اعتماد تكلفة المخزون (${catalogCost}) وإعادة احتساب ربح الفاتورة.`,
              autoRepairable: true,
              repairPayload: {
                correctedCost: catalogCost
              },
              detectedAt: new Date().toISOString()
            });
            unitCost = catalogCost;
            hasZeroCostCorrected = true;
          }

          // فحص البيع بأقل من التكلفة بدون خصم معلن
          if (unitPrice > 0 && unitCost > 0 && unitPrice < unitCost && itemDiscount === 0) {
            discrepancies.push({
              id: `disc_belowcost_${sale.id}_${catalogItem.id}`,
              category: 'DATA_ENTRY_ANOMALY',
              severity: 'warning',
              entityType: 'sale',
              entityId: sale.id,
              referenceNumber: refNum,
              itemName,
              itemId: catalogItem.id,
              recordedValue: unitPrice,
              expectedValue: unitCost,
              varianceAmount: parseFloat(new Big(unitPrice).minus(unitCost).round(2, Big.roundHalfUp).toString()),
              currency,
              description: `بيع الصنف "${itemName}" في الفاتورة #${refNum} بسعر (${unitPrice}) أقل من تكلفته (${unitCost}).`,
              suggestedAction: 'التحقق من صحة تسعير الصنف أو وجود خصم غير موثق.',
              autoRepairable: false,
              detectedAt: new Date().toISOString()
            });
          }

          if (tracker) {
            if (isReturnSale) {
              tracker.returnedQty = tracker.returnedQty.plus(safeQtyBig);
            } else {
              tracker.soldQty = tracker.soldQty.plus(safeQtyBig);
            }
            tracker.invoicedCostSum = tracker.invoicedCostSum.plus(unitCost);
            tracker.invoicedPriceSum = tracker.invoicedPriceSum.plus(unitPrice);
            tracker.invoiceLinesCount += 1;
            if (catalogCost > 0 && unitCost > 0) {
              tracker.costVarianceSum = tracker.costVarianceSum.plus(
                new Big(unitCost).minus(catalogCost).times(safeQtyBig)
              );
            }
          }
        } else if (rawItemId !== 'manual' && items.length > 0) {
          // صنف غير مربوط بالمخزون
          discrepancies.push({
            id: `disc_unlinked_${sale.id}_${rawItemId || itemName}`,
            category: 'UNLINKED_INVENTORY_ITEM',
            severity: 'info',
            entityType: 'sale',
            entityId: sale.id,
            referenceNumber: refNum,
            itemName,
            itemId: rawItemId || 'unknown',
            recordedValue: qty,
            expectedValue: 0,
            varianceAmount: -qty,
            currency,
            description: `الصنف "${itemName}" في الفاتورة #${refNum} غير مرتبط ببطاقة صنف في المخزون (بيع حر أو صنف محذوف).`,
            suggestedAction: 'ربط الصنف ببطاقة مخزنية لضبط خصم الكميات آلياً.',
            autoRepairable: false,
            detectedAt: new Date().toISOString()
          });
        }

        exactItemsCostBig = exactItemsCostBig.plus(new Big(unitCost > 0 ? unitCost : 0).times(safeQtyBig));
      }

      // احتساب الإجمالي المتوقع والربح المتوقع بدقة Big.js
      const expectedTotalBig = items.length > 0
        ? exactItemsGrossBig.minus(globalDiscount).round(2, Big.roundHalfUp)
        : new Big(recordedTotal).round(2, Big.roundHalfUp);
      const expectedTotal = parseFloat(expectedTotalBig.toString());

      const expectedProfitBig = isReturnSale
        ? exactItemsCostBig.minus(expectedTotalBig).round(2, Big.roundHalfUp)
        : expectedTotalBig.minus(exactItemsCostBig).round(2, Big.roundHalfUp);
      const expectedProfit = parseFloat(expectedProfitBig.toString());

      if (!isReturnSale) {
        recordedGrossSalesBig = recordedGrossSalesBig.plus(recordedTotal);
        recalculatedExactSalesBig = recalculatedExactSalesBig.plus(expectedTotalBig);
        recordedTotalProfitBig = recordedTotalProfitBig.plus(recordedProfit);
        recalculatedExactProfitBig = recalculatedExactProfitBig.plus(expectedProfitBig);
      }

      // 2.أ: فحص فرق إجمالي الفاتورة (أخطاء التقريب أو خطأ جمع البنود)
      if (items.length > 0) {
        const totalDiffBig = expectedTotalBig.minus(recordedTotal).round(2, Big.roundHalfUp);
        const totalDiff = parseFloat(totalDiffBig.toString());
        const absDiff = Math.abs(totalDiff);

        if (absDiff > 0.005 && absDiff <= 5) {
          // خطأ تقريب عشري أو تقريب عملات
          totalRoundingDriftBig = totalRoundingDriftBig.plus(absDiff);
          discrepancies.push({
            id: `disc_rounding_${sale.id}`,
            category: 'ROUNDING_ERROR',
            severity: 'info',
            entityType: 'sale',
            entityId: sale.id,
            referenceNumber: refNum,
            recordedValue: recordedTotal,
            expectedValue: expectedTotal,
            varianceAmount: totalDiff,
            currency,
            description: `فرق تقريب عشري في الفاتورة #${refNum}: المسجل (${recordedTotal}) مقابل المجموع الدقيق للبنود (${expectedTotal}) بفارق (${totalDiff} ${currency}).`,
            suggestedAction: 'تطبيق التصحيح العشري الدقيق (Big.js RoundHalfUp) لمطابقة الفاتورة.',
            autoRepairable: true,
            repairPayload: {
              correctedTotal: expectedTotal,
              correctedProfit: expectedProfit
            },
            detectedAt: new Date().toISOString()
          });
        } else if (absDiff > 5) {
          // عدم تطابق جوهري بين البنود وإجمالي الفاتورة
          discrepancies.push({
            id: `disc_total_mismatch_${sale.id}`,
            category: 'INVOICE_TOTAL_MISMATCH',
            severity: 'critical',
            entityType: 'sale',
            entityId: sale.id,
            referenceNumber: refNum,
            recordedValue: recordedTotal,
            expectedValue: expectedTotal,
            varianceAmount: totalDiff,
            currency,
            description: `تباين مالي في إجمالي الفاتورة #${refNum}: الإجمالي المسجل (${recordedTotal} ${currency}) يختلف عن مجموع الأصناف (${expectedTotal} ${currency}) بمقدار (${totalDiff} ${currency}).`,
            suggestedAction: 'إعادة احتساب إجمالي الفاتورة وصافي الربح وفق بنودها الفعلية.',
            autoRepairable: true,
            repairPayload: {
              correctedTotal: expectedTotal,
              correctedProfit: expectedProfit
            },
            detectedAt: new Date().toISOString()
          });
        }
      }

      // 2.ب: فحص فرق احتساب الربح في الفاتورة
      if (items.length > 0) {
        const profitDiffBig = expectedProfitBig.minus(recordedProfit).round(2, Big.roundHalfUp);
        const profitDiff = parseFloat(profitDiffBig.toString());
        if (Math.abs(profitDiff) > 0.5 || hasZeroCostCorrected) {
          discrepancies.push({
            id: `disc_profit_${sale.id}`,
            category: 'PROFIT_CALC_MISMATCH',
            severity: Math.abs(profitDiff) > 50 ? 'critical' : 'warning',
            entityType: 'sale',
            entityId: sale.id,
            referenceNumber: refNum,
            recordedValue: recordedProfit,
            expectedValue: expectedProfit,
            varianceAmount: profitDiff,
            currency,
            description: `فرق في احتساب ربح الفاتورة #${refNum}: الربح المسجل (${recordedProfit} ${currency}) مقابل الربح الفعلي حسب تكلفة المخزون (${expectedProfit} ${currency}).`,
            suggestedAction: 'تصحيح صافي ربح الفاتورة آلياً ليتطابق مع تكلفة المخزون.',
            autoRepairable: true,
            repairPayload: {
              correctedProfit: expectedProfit
            },
            detectedAt: new Date().toISOString()
          });
        }
      }

      // 2.ج: فحص وجود قيد محاسبي مقابل للفاتورة في دفتر الأستاذ العام
      if (!isReturnSale && journalsSnap && journalsSnap.size > 0 && !journalByReference.has(sale.id)) {
        discrepancies.push({
          id: `disc_missing_gl_${sale.id}`,
          category: 'MISSING_GL_JOURNAL',
          severity: 'warning',
          entityType: 'sale',
          entityId: sale.id,
          referenceNumber: refNum,
          recordedValue: 0,
          expectedValue: parseFloat(new Big(expectedTotal).times(exchangeRate).round(2, Big.roundHalfUp).toString()),
          varianceAmount: parseFloat(new Big(expectedTotal).times(exchangeRate).round(2, Big.roundHalfUp).toString()),
          currency,
          description: `الفاتورة #${refNum} بقيمة (${expectedTotal} ${currency}) غير مرحّلة إلى دفتر الأستاذ العام (journalEntries).`,
          suggestedAction: 'توليد وترحيل القيد المحاسبي المزدوج للفاتورة إلى دفتر الأستاذ.',
          autoRepairable: true,
          repairPayload: {
            postMissingGL: true,
            correctedTotal: expectedTotal,
            correctedCost: parseFloat(exactItemsCostBig.round(2, Big.roundHalfUp).toString())
          },
          detectedAt: new Date().toISOString()
        });
      }
    }

    // 3. فحص سندات المرتجعات المستقلة (returns collection)
    if (returnsSnap) {
      for (const rDoc of returnsSnap.docs) {
        const ret: any = { id: rDoc.id, ...rDoc.data() };
        const createdMs = parseFirestoreTimestampToMs(ret.createdAt);
        if (cutoffMs > 0 && createdMs > 0 && createdMs < cutoffMs) continue;

        const items: any[] = Array.isArray(ret.items) ? ret.items : [];
        for (const item of items) {
          const rawItemId = String(item.id || item.itemId || '').trim();
          const qty = Number(item.quantity ?? item.acceptedQty ?? 1);
          const catalogItem = rawItemId ? inventoryMap.get(rawItemId) : undefined;
          if (catalogItem && qty > 0) {
            const tracker = movementTracker.get(catalogItem.id);
            if (tracker) {
              tracker.returnedQty = tracker.returnedQty.plus(qty);
            }
          }
        }
      }
    }

    // 4. فحص فواتير المشتريات (purchases collection)
    if (purchasesSnap) {
      for (const pDoc of purchasesSnap.docs) {
        const pur: any = { id: pDoc.id, ...pDoc.data() };
        const createdMs = parseFirestoreTimestampToMs(pur.createdAt);
        if (cutoffMs > 0 && createdMs > 0 && createdMs < cutoffMs) continue;

        const items: any[] = Array.isArray(pur.items) ? pur.items : [];
        for (const item of items) {
          const rawItemId = String(item.id || item.itemId || '').trim();
          const qty = Number(item.quantity ?? 1);
          const catalogItem = rawItemId ? inventoryMap.get(rawItemId) : undefined;
          if (catalogItem && qty > 0) {
            const tracker = movementTracker.get(catalogItem.id);
            if (tracker) {
              tracker.purchasedQty = tracker.purchasedQty.plus(qty);
            }
          }
        }
      }
    }

    // 5. بناء مصفوفة مطابقة المخزون (Inventory Matching) واكتشاف العجز/الفائض
    const inventoryMatching: InventoryItemMatchSummary[] = [];
    let shortageItemsCount = 0;

    inventoryMap.forEach((invItem, itemId) => {
      const tracker = movementTracker.get(itemId)!;
      const currentStock = Number(invItem.stock ?? invItem.quantity ?? 0);
      const catalogCost = Number(invItem.cost ?? invItem.lastBuyPrice ?? 0);
      const catalogPrice = Number(invItem.price ?? 0);

      const soldQty = parseFloat(tracker.soldQty.toString());
      const returnedQty = parseFloat(tracker.returnedQty.toString());
      const purchasedQty = parseFloat(tracker.purchasedQty.toString());
      const netMovement = parseFloat(
        tracker.purchasedQty.plus(tracker.returnedQty).minus(tracker.soldQty).toString()
      );

      const avgInvoicedCost =
        tracker.invoiceLinesCount > 0
          ? parseFloat(tracker.invoicedCostSum.div(tracker.invoiceLinesCount).round(2, Big.roundHalfUp).toString())
          : catalogCost;

      const avgInvoicedPrice =
        tracker.invoiceLinesCount > 0
          ? parseFloat(tracker.invoicedPriceSum.div(tracker.invoiceLinesCount).round(2, Big.roundHalfUp).toString())
          : catalogPrice;

      const costVarianceTotal = parseFloat(tracker.costVarianceSum.round(2, Big.roundHalfUp).toString());

      let status: InventoryItemMatchSummary['status'] = 'matched';
      let notes = 'متطابق مع حركة الفواتير';

      if (currentStock < 0) {
        status = 'shortage';
        shortageItemsCount++;
        notes = `عجز مخزني بالسالب (${currentStock} وحدة) ناتج عن بيع كميات تفوق الرصيد الدفتري`;

        discrepancies.push({
          id: `disc_neg_stock_${itemId}`,
          category: 'INVENTORY_QTY_SHORTAGE',
          severity: 'critical',
          entityType: 'inventory',
          entityId: itemId,
          referenceNumber: String(invItem.sku || invItem.barcode || itemId.slice(-6)),
          itemName: invItem.name,
          itemId,
          recordedValue: currentStock,
          expectedValue: 0,
          varianceAmount: -currentStock,
          currency: 'YER',
          description: `الصنف "${invItem.name}" مسجل برصيد مخزني سالب (${currentStock} وحدة). إجمالي المباع في الفترة: (${soldQty} وحدة).`,
          suggestedAction: 'تسوية رصيد المخزون إلى الصفر أو إدخال فاتورة المشتريات غير المسجلة.',
          autoRepairable: true,
          repairPayload: {
            correctedStock: 0
          },
          detectedAt: new Date().toISOString()
        });
      } else if (Math.abs(costVarianceTotal) > 1) {
        status = 'cost_drift';
        notes = `تفاوت في تكلفة الوحدة بين الفواتير وبطاقة الصنف بإجمالي (${costVarianceTotal})`;
      }

      // فحص أخطاء إدخال بيانات بطاقة الصنف نفسها (سعر بيع أقل من التكلفة أو تكلفة صفرية مع سعر بيع)
      if (catalogPrice > 0 && catalogCost <= 0) {
        discrepancies.push({
          id: `disc_inv_zerocost_${itemId}`,
          category: 'DATA_ENTRY_ANOMALY',
          severity: 'warning',
          entityType: 'inventory',
          entityId: itemId,
          referenceNumber: String(invItem.sku || itemId.slice(-6)),
          itemName: invItem.name,
          itemId,
          recordedValue: 0,
          expectedValue: Math.round(catalogPrice * 0.8 * 100) / 100,
          varianceAmount: Math.round(catalogPrice * 0.8 * 100) / 100,
          currency: 'YER',
          description: `بطاقة الصنف "${invItem.name}" في المخزون بسعر بيع (${catalogPrice}) ولكن بدون تكلفة شراء (0)، مما يجعل أرباح الصنف غير دقيقة.`,
          suggestedAction: 'تحديث تكلفة الشراء في بطاقة الصنف.',
          autoRepairable: false,
          detectedAt: new Date().toISOString()
        });
      }

      if (soldQty > 0 || returnedQty > 0 || purchasedQty > 0 || currentStock < 0) {
        inventoryMatching.push({
          itemId,
          itemName: String(invItem.name || 'صنف غير مسمى'),
          sku: String(invItem.sku || invItem.barcode || itemId.slice(-6)),
          currentRecordedStock: currentStock,
          soldQtyInPeriod: soldQty,
          returnedQtyInPeriod: returnedQty,
          purchasedQtyInPeriod: purchasedQty,
          netMovementInPeriod: netMovement,
          catalogUnitCost: catalogCost,
          catalogUnitPrice: catalogPrice,
          avgInvoicedUnitCost: avgInvoicedCost,
          avgInvoicedUnitPrice: avgInvoicedPrice,
          costVarianceTotal,
          status,
          notes
        });
      }
    });

    // حساب المؤشرات النهائية للتقرير
    const recordedGrossSales = parseFloat(recordedGrossSalesBig.round(2, Big.roundHalfUp).toString());
    const recalculatedExactSales = parseFloat(recalculatedExactSalesBig.round(2, Big.roundHalfUp).toString());
    const netSalesVariance = parseFloat(
      recalculatedExactSalesBig.minus(recordedGrossSalesBig).round(2, Big.roundHalfUp).toString()
    );

    const recordedTotalProfit = parseFloat(recordedTotalProfitBig.round(2, Big.roundHalfUp).toString());
    const recalculatedExactProfit = parseFloat(recalculatedExactProfitBig.round(2, Big.roundHalfUp).toString());
    const netProfitVariance = parseFloat(
      recalculatedExactProfitBig.minus(recordedTotalProfitBig).round(2, Big.roundHalfUp).toString()
    );

    const totalRoundingDriftAmount = parseFloat(totalRoundingDriftBig.round(2, Big.roundHalfUp).toString());

    const dataEntryErrorsCount = discrepancies.filter(
      (d) =>
        d.category === 'DATA_ENTRY_ANOMALY' ||
        d.category === 'INVOICE_TOTAL_MISMATCH' ||
        d.category === 'PROFIT_CALC_MISMATCH'
    ).length;
    const unlinkedItemsCount = discrepancies.filter((d) => d.category === 'UNLINKED_INVENTORY_ITEM').length;
    const missingJournalEntriesCount = discrepancies.filter((d) => d.category === 'MISSING_GL_JOURNAL').length;
    const autoRepairableCount = discrepancies.filter((d) => d.autoRepairable).length;

    const criticalCount = discrepancies.filter((d) => d.severity === 'critical').length;
    const warningCount = discrepancies.filter((d) => d.severity === 'warning').length;
    const rawPenalty = criticalCount * 12 + warningCount * 4 + (discrepancies.length - criticalCount - warningCount) * 1;
    const healthScore = Math.max(0, Math.min(100, 100 - rawPenalty));

    const status: DailyFinancialIntegrityReport['status'] =
      criticalCount > 0 ? 'critical_discrepancies' : discrepancies.length > 0 ? 'attention_needed' : 'healthy';

    const reportId = `${ownerId}_${reportDate}`;
    const report: DailyFinancialIntegrityReport = {
      id: reportId,
      ownerId,
      reportDate,
      periodMode,
      generatedAt: new Date().toISOString(),
      healthScore,
      status,
      summary: {
        totalInvoicesAudited,
        totalInventoryItemsAudited: inventoryMap.size,
        totalJournalEntriesAudited: journalsSnap ? journalsSnap.size : 0,
        recordedGrossSales,
        recalculatedExactSales,
        netSalesVariance,
        recordedTotalProfit,
        recalculatedExactProfit,
        netProfitVariance,
        totalRoundingDriftAmount,
        shortageItemsCount,
        dataEntryErrorsCount,
        unlinkedItemsCount,
        missingJournalEntriesCount,
        totalDiscrepanciesCount: discrepancies.length,
        autoRepairableCount
      },
      discrepancies: discrepancies.slice(0, 200),
      inventoryMatching: inventoryMatching.sort((a, b) => {
        if (a.status === 'shortage' && b.status !== 'shortage') return -1;
        if (b.status === 'shortage' && a.status !== 'shortage') return 1;
        return b.soldQtyInPeriod - a.soldQtyInPeriod;
      })
    };

    // حفظ نسخة محلية وسحابية للتقرير الدوري
    try {
      localStorage.setItem(`${DAILY_REPORT_CACHE_PREFIX}${ownerId}`, JSON.stringify(report));
      localStorage.setItem(`${DAILY_REPORT_CACHE_PREFIX}last_date_${ownerId}`, reportDate);
    } catch {}

    if (persistToCloud && navigator.onLine) {
      try {
        await setDoc(
          doc(db, 'financialIntegrityReports', reportId),
          {
            ...report,
            updatedAt: serverTimestamp()
          },
          { merge: true }
        );
      } catch (cloudErr) {
        console.warn('ℹ️ [FinancialIntegrity] Cloud report save notice:', cloudErr);
      }
    }

    return report;
  }

  /**
   * 🛠️ المعالجة الذرية التلقائية للفروقات المكتشفة (Auto-Heal Discrepancies)
   * يقوم بتصحيح أخطاء التقريب وإجماليات الفواتير والأرباح، وتسوية المخزون السالب، وترحيل القيود الناقصة
   */
  public async autoRepairDiscrepancies(
    ownerId: string,
    discrepanciesToFix: FinancialIntegrityDiscrepancy[],
    operator: { uid?: string; name?: string; role?: string } = {}
  ): Promise<{ repairedCount: number; glPostedCount: number }> {
    if (!ownerId || discrepanciesToFix.length === 0) {
      return { repairedCount: 0, glPostedCount: 0 };
    }

    const repairable = discrepanciesToFix.filter((d) => d.autoRepairable && d.repairPayload);
    if (repairable.length === 0) {
      return { repairedCount: 0, glPostedCount: 0 };
    }

    let repairedCount = 0;
    let glPostedCount = 0;

    // تجميع التحديثات على مستوى المستند لتجنب تكرار التعديل على نفس الفاتورة في نفس الدفعة
    const saleUpdatesMap = new Map<string, Record<string, any>>();
    const inventoryUpdatesMap = new Map<string, Record<string, any>>();
    const missingGlItems: FinancialIntegrityDiscrepancy[] = [];

    for (const disc of repairable) {
      const payload = disc.repairPayload!;
      if (disc.entityType === 'sale') {
        if (payload.postMissingGL) {
          missingGlItems.push(disc);
        }
        const existing = saleUpdatesMap.get(disc.entityId) || {};
        if (typeof payload.correctedTotal === 'number') {
          existing.total = payload.correctedTotal;
        }
        if (typeof payload.correctedProfit === 'number') {
          existing.profit = payload.correctedProfit;
        }
        if (Object.keys(existing).length > 0) {
          existing.integrityRepairedAt = serverTimestamp();
          existing.integrityRepairNote = 'auto_repaired_by_daily_integrity_engine';
          saleUpdatesMap.set(disc.entityId, existing);
        }
      } else if (disc.entityType === 'inventory' && typeof payload.correctedStock === 'number') {
        inventoryUpdatesMap.set(disc.entityId, {
          stock: payload.correctedStock,
          quantity: payload.correctedStock,
          updatedAt: serverTimestamp()
        });
      }
    }

    // تنفيذ التحديثات في دفعات ذرية آمنة (400 عملية لكل دفعة)
    const allDocMutations: Array<{ ref: any; data: Record<string, any> }> = [];
    saleUpdatesMap.forEach((data, saleId) => {
      allDocMutations.push({ ref: doc(db, 'sales', saleId), data });
    });
    inventoryUpdatesMap.forEach((data, invId) => {
      allDocMutations.push({ ref: doc(db, 'inventory', invId), data });
    });

    const CHUNK_SIZE = 400;
    for (let i = 0; i < allDocMutations.length; i += CHUNK_SIZE) {
      const chunk = allDocMutations.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of chunk) {
        batch.update(item.ref, item.data);
        repairedCount++;
      }
      await batch.commit();
    }

    // ترحيل القيود المحاسبية الناقصة إلى دفتر الأستاذ العام
    for (const glDisc of missingGlItems) {
      try {
        const total = glDisc.repairPayload?.correctedTotal ?? glDisc.expectedValue;
        const cost = glDisc.repairPayload?.correctedCost ?? 0;
        await postSaleToGL(
          ownerId,
          glDisc.entityId,
          total,
          cost,
          total,
          'cash',
          undefined,
          `قيد تسوية آلي لفاتورة مبيعات #${glDisc.referenceNumber} (تقرير السلامة المالية)`
        );
        glPostedCount++;
        repairedCount++;
      } catch (glErr) {
        console.warn('⚠️ [FinancialIntegrity] Auto-post GL notice:', glErr);
      }
    }

    // توثيق عملية الإصلاح في سجل الرقابة المالي
    await financialAuditService.recordAudit({
      ownerId,
      entityType: 'system_closing',
      entityId: `integrity_repair_${Date.now()}`,
      action: 'RECONCILE',
      actionTitle: 'معالجة آلية لفروقات تقرير السلامة المالية ومطابقة المخزون',
      userId: operator.uid || 'system',
      userName: operator.name || 'المحاسب الذكي',
      userRole: operator.role || 'مدير مالي',
      details: `تم إصلاح (${repairedCount}) تباين مالي/مخزني وترحيل (${glPostedCount}) قيد يومية ناقص بناءً على تقرير الفحص الدوري.`
    });

    return { repairedCount, glPostedCount };
  }

  /**
   * ⏰ التشغيل الدوري التلقائي مرة واحدة يومياً عند فتح النظام
   */
  public async runAutomatedDailyCheckIfDue(ownerId: string): Promise<DailyFinancialIntegrityReport | null> {
    if (!ownerId || this.isRunningCheck) return null;

    const today = getTodayDateString();
    const lastRunDate = localStorage.getItem(`${DAILY_REPORT_CACHE_PREFIX}last_date_${ownerId}`);
    if (lastRunDate === today) {
      return this.getCachedReport(ownerId);
    }

    this.isRunningCheck = true;
    try {
      return await this.generateIntegrityReport(ownerId, 'last_30_days', true);
    } catch (e) {
      console.warn('⚠️ [FinancialIntegrity] Automated daily check notice:', e);
      return null;
    } finally {
      this.isRunningCheck = false;
    }
  }

  /**
   * قراءة آخر تقرير محفوظ محلياً للعرض الفوري
   */
  public getCachedReport(ownerId: string): DailyFinancialIntegrityReport | null {
    try {
      const raw = localStorage.getItem(`${DAILY_REPORT_CACHE_PREFIX}${ownerId}`);
      return raw ? (JSON.parse(raw) as DailyFinancialIntegrityReport) : null;
    } catch {
      return null;
    }
  }
}

export const dailyFinancialIntegrityService = new DailyFinancialIntegrityService();

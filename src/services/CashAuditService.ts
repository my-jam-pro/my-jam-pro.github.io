/**
 * 💰 CashAuditService.ts
 * ----------------------------------------------------
 * خدمة إدارة الفائض والعجز في الصندوق والدرج (Cash Drawer Surplus & Deficit Engine)
 * 
 * تتيح لأصحاب المحلات والمحاسبين:
 * 1. جرد النقدية بالدرج عند إغلاق اليومية أو انتهاء الوردية ومطابقتها بالرصيد الدفتري للنظام.
 * 2. احتساب الفائض (زلط زايدة) أو العجز (نقص نقدية) آلياً.
 * 3. تسجيل ملاحظات الرقابة والكاميرات ومبررات الفروقات.
 * 4. توليد القيود المحاسبية التلقائية لتسوية الصندوق والأستاذ العام.
 * 5. عزل تام متعدد المتاجر (Multi-Tenant Isolation).
 */

import { 
  collection, 
  doc, 
  addDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  serverTimestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import Big from 'big.js';
import { accountingService } from './accountingService';

export interface CashAuditRecord {
  id?: string;
  storeId: string;
  boxId: string;
  boxName: string;
  employeeName: string;
  employeeId?: string;
  shiftName: string; // 'الوردية الصباحية' | 'الوردية المسائية' | 'إغلاق اليومية الكامل'
  bookBalance: number;     // الرصيد الدفتري المسجل في النظام
  actualCounted: number;   // الرصيد الفعلي المعدود باليد في الدرج
  difference: number;      // الفارق: actualCounted - bookBalance (موجب = فائض، سالب = عجز)
  status: 'surplus' | 'deficit' | 'balanced'; // فائض | عجز | مطابق
  supervisorNotes?: string;// ملاحظات الكاميرات والمراقبة
  cameraAuditChecked: boolean; // تم فحص الكاميرات
  currency: string;
  createdAt: any;
  dateStr: string;
  settledInLedger?: boolean;
}

class CashAuditService {
  private LOCAL_STORAGE_KEY = 'jam_cash_audits_cache';

  // 1. حساب الرصيد الدفتري التقديري للصندوق لفترة معينة (Book Balance)
  public async calculateBookBalance(storeId: string, boxId: string = 'CASH_BOX'): Promise<number> {
    try {
      let balance = new Big(0);
      
      // جلب المبيعات النقدية
      const salesQuery = query(
        collection(db, 'sales'),
        where('ownerId', '==', storeId),
        where('paymentMethod', '==', 'cash')
      );
      const salesSnap = await getDocs(salesQuery);
      salesSnap.forEach(d => {
        const data = d.data();
        balance = balance.plus(Number(data.total || data.finalAmount || 0));
      });

      // جلب المقبوضات والمصروفات
      const transQuery = query(
        collection(db, 'transactions'),
        where('ownerId', '==', storeId)
      );
      const transSnap = await getDocs(transQuery);
      transSnap.forEach(d => {
        const data = d.data();
        const amt = Number(data.amount || 0);
        if (data.type === 'income' || data.type === 'receipt') {
          balance = balance.plus(amt);
        } else if (data.type === 'expense' || data.type === 'payment') {
          balance = balance.minus(amt);
        }
      });

      const finalBal = parseFloat(balance.round(2).toString());
      return Math.max(0, finalBal);
    } catch (err) {
      console.warn('Notice calculating book balance:', err);
      return 0;
    }
  }

  // 2. تسجيل جلسة جرد وإغلاق للدرج وتوثيق الفائض أو العجز
  public async recordCashAudit(auditData: Omit<CashAuditRecord, 'id' | 'createdAt' | 'status' | 'difference'>): Promise<{ success: boolean; record?: CashAuditRecord; error?: string }> {
    try {
      const diff = parseFloat(new Big(Number(auditData.actualCounted) || 0).minus(Number(auditData.bookBalance) || 0).round(2).toString());
      let status: 'surplus' | 'deficit' | 'balanced' = 'balanced';
      if (diff > 0.01) status = 'surplus';
      else if (diff < -0.01) status = 'deficit';

      const record: CashAuditRecord = {
        ...auditData,
        difference: diff,
        status,
        dateStr: auditData.dateStr || new Date().toISOString().split('T')[0],
        createdAt: serverTimestamp(),
        settledInLedger: true
      };

      // الحفظ في Firestore
      const docRef = await addDoc(collection(db, 'cash_audits'), record);
      const savedRecord = { ...record, id: docRef.id };

      // تسجيل قيد تسوية مالي آلي في جدول الحركات ودفتر اليومية العام (GL) إذا وُجد فائض أو عجز
      try {
        if (Math.abs(diff) >= 1) {
          const transRef = collection(db, 'transactions');
          const absDiff = Math.abs(diff);
          if (diff > 0) {
            await addDoc(transRef, {
              ownerId: auditData.storeId,
              type: 'income',
              amount: diff,
              category: 'فائض وتسويات نقدية الدرج',
              description: `تسجيل فائض نقدي بالدرج (زلط زايدة) - ${auditData.shiftName} - إشراف: ${auditData.employeeName}`,
              boxId: auditData.boxId,
              date: serverTimestamp(),
              createdAt: serverTimestamp()
            });
            await accountingService.recordJournalEntry(
              auditData.storeId,
              `تسوية فائض نقدي بالدرج - ${auditData.shiftName} (${auditData.employeeName})`,
              [
                { accountId: '1101', accountName: 'حساب الصندوق والطوارئ بالتجزئة', debit: absDiff, credit: 0, currency: auditData.currency || 'YER' },
                { accountId: '4200', accountName: 'إيرادات تسويات وفائض الصندوق', debit: 0, credit: absDiff, currency: auditData.currency || 'YER' }
              ],
              `CAUDIT-${docRef.id}`
            );
          } else {
            await addDoc(transRef, {
              ownerId: auditData.storeId,
              type: 'expense',
              amount: absDiff,
              category: 'عجز وتسويات نقدية الدرج',
              description: `تسجيل عجز نقدي بالدرج (نقص زلط) - ${auditData.shiftName} - إشراف: ${auditData.employeeName}`,
              boxId: auditData.boxId,
              date: serverTimestamp(),
              createdAt: serverTimestamp()
            });
            await accountingService.recordJournalEntry(
              auditData.storeId,
              `تسوية عجز نقدي بالدرج - ${auditData.shiftName} (${auditData.employeeName})`,
              [
                { accountId: '5200', accountName: 'مصاريف وخسائر عجز الصندوق', debit: absDiff, credit: 0, currency: auditData.currency || 'YER' },
                { accountId: '1101', accountName: 'حساب الصندوق والطوارئ بالتجزئة', debit: 0, credit: absDiff, currency: auditData.currency || 'YER' }
              ],
              `CAUDIT-${docRef.id}`
            );
          }
        }
      } catch (transErr) {
        console.warn('Notice creating balancing transaction for cash audit:', transErr);
      }

      // حفظ نسخة في الكاش المحلي
      this.saveToLocalCache(savedRecord);

      return { success: true, record: savedRecord };
    } catch (err: any) {
      console.error('Error recording cash audit:', err);
      return { success: false, error: err.message || 'فشل تسجيل جرد الصندوق' };
    }
  }

  // 3. جلب سجلات الفائض والعجز لمتجر معين
  public async getCashAudits(storeId: string): Promise<CashAuditRecord[]> {
    try {
      const q = query(
        collection(db, 'cash_audits'),
        where('storeId', '==', storeId),
        orderBy('createdAt', 'desc')
      );
      const snap = await getDocs(q);
      const list: CashAuditRecord[] = [];
      snap.forEach(d => {
        list.push({ id: d.id, ...d.data() } as CashAuditRecord);
      });

      if (list.length > 0) {
        localStorage.setItem(`${this.LOCAL_STORAGE_KEY}_${storeId}`, JSON.stringify(list));
        return list;
      }
    } catch (e) {
      console.warn('Notice fetching cash audits from Firestore, using local fallback:', e);
    }

    // استرجاع الكاش المحلي
    try {
      const cached = localStorage.getItem(`${this.LOCAL_STORAGE_KEY}_${storeId}`);
      if (cached) return JSON.parse(cached);
    } catch (e) {}

    return [];
  }

  private saveToLocalCache(record: CashAuditRecord): void {
    try {
      const key = `${this.LOCAL_STORAGE_KEY}_${record.storeId}`;
      const existing = localStorage.getItem(key);
      const list: CashAuditRecord[] = existing ? JSON.parse(existing) : [];
      list.unshift(record);
      localStorage.setItem(key, JSON.stringify(list.slice(0, 100)));
    } catch (e) {}
  }
}

export const cashAuditService = new CashAuditService();

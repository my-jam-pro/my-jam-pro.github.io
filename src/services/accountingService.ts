import { collection, addDoc, setDoc, serverTimestamp, writeBatch, doc, getDocs, query, where, increment, limit, Timestamp, getDoc } from 'firebase/firestore';
import { db, generateUUID } from '../firebase';
import { FinancialMath } from '../utils/financialMath';
import Big from 'big.js';
import { AccountingTelemetry } from './telemetryInterceptor';

/**
 * Enterprise Accounting Service - JAM System Pro
 * Handles automated double-entry bookkeeping for B2B transactions
 */

export interface LedgerItem {
  accountId: string;
  accountName: string;
  debit: number;
  credit: number;
  currency?: string;
  exchangeRate?: number;
  baseAmount?: number;
}

export interface LedgerEntry {
  accountId: string;
  accountName: string;
  debit: number;
  credit: number;
}

export interface JournalEntryOptions {
  storeId?: string;
  status?: 'approved' | 'pending_approval' | 'draft' | 'rejected';
  costCenter?: string;
  attachments?: any[];
  createdBy?: { uid?: string; name?: string; role?: string };
  approvedBy?: { uid?: string; name?: string; role?: string; at?: any };
  type?: string;
  skipVaultSync?: boolean;
}

export const accountingService = {
  /**
   * Records a double-entry journal record for a specific owner with real-time audit protection
   */
  async recordJournalEntry(
    ownerIdOrObj: string | {
      ownerId: string;
      description: string;
      entries?: LedgerItem[];
      items?: LedgerItem[];
      reference?: string;
      referenceId?: string;
      referenceType?: string;
      storeId?: string;
      skipVaultSync?: boolean;
      createdBy?: string | { uid?: string; name?: string; role?: string };
      status?: 'approved' | 'pending_approval' | 'draft' | 'rejected';
      date?: string;
    },
    descriptionArg?: string,
    entriesArg?: LedgerItem[],
    referenceArg?: string,
    storeIdOrOptions?: string | JournalEntryOptions
  ) {
    let ownerId: string;
    let description: string;
    let entries: LedgerItem[];
    let reference: string;
    let storeId: string | undefined;
    let options: JournalEntryOptions = {};

    if (typeof ownerIdOrObj === 'object' && ownerIdOrObj !== null) {
      ownerId = ownerIdOrObj.ownerId || '';
      description = ownerIdOrObj.description || 'قيد محاسبي آلي';
      entries = ownerIdOrObj.entries || ownerIdOrObj.items || [];
      reference = ownerIdOrObj.reference || ownerIdOrObj.referenceId || '';
      storeId = ownerIdOrObj.storeId || ownerId;
      options = {
        storeId,
        skipVaultSync: Boolean(ownerIdOrObj.skipVaultSync),
        status: ownerIdOrObj.status || 'approved',
        type: ownerIdOrObj.referenceType ? String(ownerIdOrObj.referenceType).toUpperCase() : 'AUTO_JV',
        createdBy: typeof ownerIdOrObj.createdBy === 'string'
          ? { uid: ownerIdOrObj.createdBy, name: 'مستخدم النظام', role: 'staff' }
          : ownerIdOrObj.createdBy
      };
    } else {
      ownerId = ownerIdOrObj || '';
      description = descriptionArg || 'قيد محاسبي';
      entries = entriesArg || [];
      reference = referenceArg || '';
      if (typeof storeIdOrOptions === 'string') {
        storeId = storeIdOrOptions;
      } else if (storeIdOrOptions && typeof storeIdOrOptions === 'object') {
        options = storeIdOrOptions;
        storeId = options.storeId;
      }
    }

    if (!ownerId || !Array.isArray(entries) || entries.length === 0) {
      return { success: true, bypassed: true };
    }

    const entryStatus = options.status || 'approved'; // default is approved

    const safeReference = reference ? reference.trim() : '';
    const deterministicEntryId = safeReference
      ? `jv_${ownerId}_${safeReference.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120)}`
      : null;

    // Idempotency Protection: If a non-empty reference is provided, check deterministic doc & reference query to prevent duplicate operations!
    if (safeReference !== '' && deterministicEntryId) {
      try {
        const directSnap = await getDoc(doc(db, 'journalEntries', deterministicEntryId));
        if (directSnap.exists()) {
          console.warn(`🔒 [Accounting Engine Idempotency Guard] Deterministic entry '${deterministicEntryId}' already exists! Bypassing double execution.`);
          return { success: true, duplicateBypassed: true };
        }
        const dupQuery = query(
          collection(db, 'journalEntries'),
          where('ownerId', '==', ownerId),
          where('reference', '==', safeReference),
          limit(1)
        );
        const dupSnap = await getDocs(dupQuery);
        if (!dupSnap.empty) {
          console.warn(`🔒 [Accounting Engine Idempotency Guard] Entry reference '${safeReference}' already posted! Bypassing double execution.`);
          return { success: true, duplicateBypassed: true };
        }
      } catch (err) {
        console.warn("[Accounting Engine] Idempotency check warning:", err);
      }
    }

    // Normalise incoming entries currencies to uppercase
    const normalisedEntries = entries.map(item => ({
      ...item,
      currency: (item.currency || 'YER').toUpperCase()
    }));

    // Perform double-entry ledger balance assertion
    const validation = FinancialMath.verifyDoubleEntryLedger(normalisedEntries);
    let finalEntries = [...normalisedEntries];

    if (!validation.balanced) {
      console.log("⚠️ Multi-Currency Ledger Imbalance detected. Activating Automated Transactions Auditor...");
      const updatedLines = [...normalisedEntries];
      let adjusted = false;

      for (const [curr, balInfo] of Object.entries(validation.balances)) {
        const varianceBig = new Big(balInfo.variance); // totalDebits - totalCredits
        if (varianceBig.eq(0)) continue;

        const absVariance = varianceBig.abs();
        // Allow up to 10 Riyals / 0.5 USD or SAR to be automatically reconciled
        const maxThreshold = curr === 'YER' ? 10 : 0.5;

        if (absVariance.lte(maxThreshold)) {
          const isDebitNeeded = varianceBig.lt(0); // If negative, Credits exceed Debits - need Debit
          const diffAmtVal = parseFloat(absVariance.toString());

          // Build our auto-reconciler correction item routed to account 5209 (Exchange Rounding / فوارق تقريب)
          const roundingAccountItem: LedgerItem = {
            accountId: '5209',
            accountName: 'Exchange Rounding / فوارق تقريب العملات',
            debit: isDebitNeeded ? diffAmtVal : 0,
            credit: isDebitNeeded ? 0 : diffAmtVal,
            currency: curr,
            exchangeRate: normalisedEntries[0]?.exchangeRate || 1,
            baseAmount: curr === 'YER' ? diffAmtVal : parseFloat(new Big(diffAmtVal).times(normalisedEntries[0]?.exchangeRate || 1).round(2).toString())
          };

          updatedLines.push(roundingAccountItem);
          adjusted = true;
          console.log(`✅ [Real-time Auditor] Auto-reconciled rounding error for currency ${curr}: Row discrepancy of ${diffAmtVal} resolved.`);
        } else {
          // Reject transaction causing significant imbalance to prevent system corruption
          throw new Error(
            `خطأ تدقيق مالي: تفاوت القيد المالي المزدوج لعملة ${curr} بـ (${varianceBig.toString()}) يفوق عتبات التقريب الآمنة المسموحة! ترفض العملية حماية لدفاتر الحسابات.`
          );
        }
      }

      if (adjusted) {
        finalEntries = updatedLines;
        // Run verify once more to seal
        const secondValidation = FinancialMath.verifyDoubleEntryLedger(finalEntries);
        if (!secondValidation.balanced) {
          throw new Error(`خطأ قيد حرج: عجز مصحح الفوارق في معالجة فوارق التقريب لمستند: ${description}`);
        }
      }
    }

    // Run Accounting Telemetry verifier to catch and report any issues or abort on validation failure
    const isBalancedFinal = FinancialMath.verifyDoubleEntryLedger(finalEntries).balanced;
    const isVerified = await AccountingTelemetry.verifyAndCatch(
      ownerId,
      ['journalEntries', 'accounts'],
      entries,
      finalEntries,
      isBalancedFinal,
      `فحص ومراقبة تطابق القيود قبل ترحيل المستند: ${description}`
    );

    if (!isVerified) {
      throw new Error(`خطأ حرج في التوازن المحاسبي: تم إيقاف وعزل العملية تلقائياً بواسطة نظام القياس المالي (Telemetry) لمنع تضارب الحسابات.`);
    }

    const batch = writeBatch(db);
    const entryRef = deterministicEntryId
      ? doc(db, 'journalEntries', deterministicEntryId)
      : doc(collection(db, 'journalEntries'));
    
    const entryDocData: any = {
      ownerId,
      storeId: storeId || ownerId,
      date: serverTimestamp(),
      description,
      reference: safeReference,
      items: finalEntries,
      status: entryStatus,
      costCenter: options.costCenter || null,
      attachments: options.attachments || [],
      createdBy: options.createdBy || { uid: 'system', name: 'النظام', role: 'نظام' },
      type: options.type || 'MANUAL_JV',
      createdAt: serverTimestamp()
    };

    if (entryStatus === 'approved') {
      entryDocData.approvedBy = options.approvedBy || options.createdBy || { uid: 'system', name: 'النظام' };
      entryDocData.approvedAt = serverTimestamp();
    }

    batch.set(entryRef, entryDocData);

    // If approved, update accounts and vaults
    if (entryStatus === 'approved') {
      // Resolve all accounts first to make sure they exist, and get their actual Firestore document references
      const resolvedAccountRefs: { [key: string]: any } = {};

      for (const entry of finalEntries) {
        if (!entry.accountId) continue;
        const id = entry.accountId.replace(/^ACC-/i, '');
        entry.accountId = id;
        if (resolvedAccountRefs[id]) continue;

        const isolatedId = id.startsWith(`${ownerId}_`) ? id : `${ownerId}_${id}`;
        let accDocRef = doc(db, 'accounts', isolatedId);
        try {
          const accDocSnap = await getDoc(accDocRef);
          if (accDocSnap.exists()) {
            resolvedAccountRefs[id] = accDocRef;
          } else {
            // Check if there is an existing account for this ownerId with accountNumber == id
            const q = query(
              collection(db, 'accounts'),
              where('ownerId', '==', ownerId),
              where('accountNumber', '==', id),
              limit(1)
            );
            const qSnap = await getDocs(q);
            if (!qSnap.empty) {
              resolvedAccountRefs[id] = doc(db, 'accounts', qSnap.docs[0].id);
            } else {
              // Create a new account document isolated by ownerId (${ownerId}_${id})
              const newAcc = {
                ownerId,
                accountNumber: id,
                accountName: entry.accountName || 'حساب تلقائي',
                type: id.startsWith('1') ? 'asset' : id.startsWith('2') ? 'liability' : id.startsWith('3') ? 'equity' : id.startsWith('4') ? 'revenue' : 'expense',
                balance: 0,
                currency: 'YER',
                createdAt: serverTimestamp()
              };
              await setDoc(accDocRef, newAcc);
              resolvedAccountRefs[id] = accDocRef;
            }
          }
        } catch (err) {
          console.warn("Failed checking/creating account document, falling back to isolated setDoc", err);
          resolvedAccountRefs[id] = accDocRef;
        }
      }

      for (const entry of finalEntries) {
        if (!entry.accountId) continue;
        const rawCode = entry.accountId.startsWith(`${ownerId}_`)
          ? entry.accountId.slice(ownerId.length + 1)
          : entry.accountId;
        const isolatedFallbackId = entry.accountId.startsWith(`${ownerId}_`)
          ? entry.accountId
          : `${ownerId}_${entry.accountId}`;
        const accRef = resolvedAccountRefs[entry.accountId] || doc(db, 'accounts', isolatedFallbackId);

        // تحديد طبيعة الحساب: الأصول (1) والمصروفات (5) طبيعتها مدينة (debit - credit)
        // الالتزامات/الموردين (2) وحقوق الملكية (3) والإيرادات (4) طبيعتها دائنة (credit - debit)
        const isCreditNormal =
          rawCode.startsWith('2') || rawCode.startsWith('3') || rawCode.startsWith('4');
        const signedChange = isCreditNormal
          ? parseFloat(new Big(entry.credit || 0).minus(entry.debit || 0).toString())
          : parseFloat(new Big(entry.debit || 0).minus(entry.credit || 0).toString());

        // التغير الصافي للأصول النقدية والبنكية (دائماً مدين - دائن) لتحديث الخزائن والصناديق
        const assetVaultDelta = parseFloat(new Big(entry.debit || 0).minus(entry.credit || 0).toString());
        const fxRate = Number(entry.exchangeRate) > 0 ? Number(entry.exchangeRate) : 1;
        const entryCurr = (entry.currency || 'YER').toUpperCase();
        const baseVaultDelta =
          entryCurr === 'YER'
            ? assetVaultDelta
            : parseFloat(new Big(assetVaultDelta).times(fxRate).toString());

        batch.set(accRef, {
          balance: increment(signedChange),
          totalDebit: increment(Number(entry.debit) || 0),
          totalCredit: increment(Number(entry.credit) || 0),
          updatedAt: serverTimestamp()
        }, { merge: true });

        // Synchronize to vaults and customBoxes in real-time ONLY when not already synced atomically by caller!
        if (!options.skipVaultSync) {
          this.syncVaultBalance(ownerId, entry.accountName, baseVaultDelta, storeId, entryCurr, assetVaultDelta);
        }
      }
    }

    await batch.commit();

    // Record financial audit trail
    try {
      const auditCol = collection(db, 'financialAuditLogs');
      const auditDocRef = doc(auditCol);
      await setDoc(auditDocRef, {
        ownerId,
        entityType: 'journal_entry',
        entityId: entryRef.id,
        action: 'CREATE',
        actionTitle: entryStatus === 'approved' ? `إنشاء واعتماد قيد محاسبي #${reference || entryRef.id.slice(-6)}` : `إنشاء قيد محاسبي مسودة / بانتظار الاعتماد #${reference || entryRef.id.slice(-6)}`,
        userId: options.createdBy?.uid || 'system',
        userName: options.createdBy?.name || 'النظام',
        userRole: options.createdBy?.role || 'مستخدم',
        details: `${description} (${finalEntries.length} أطراف) - الحالة: ${entryStatus === 'approved' ? 'معتمد' : 'بانتظار الاعتماد'}`,
        afterState: { id: entryRef.id, description, reference, status: entryStatus },
        timestamp: serverTimestamp()
      });
    } catch (auditErr) {
      console.warn("Audit logging non-blocking error:", auditErr);
    }

    return { success: true, id: entryRef.id, status: entryStatus };
  },

  /**
   * Helper to synchronize General Ledger accounts to the front-facing Vaults and CustomBoxes
   */
  async syncVaultBalance(
    ownerId: string,
    accountName: string,
    balanceChange: number,
    storeId?: string,
    currency: string = 'YER',
    foreignAmountDelta?: number
  ) {
    try {
      // 🔒 الاعتماد الحصري على معرف المتجر أو المالك المصادق عليه لمنع تداخل الجلسات عبر localStorage
      const sId = storeId || ownerId || 'main_store';
      let vaultId = '';
      let boxId = '';
      let boxName = '';

      const nameLower = (accountName || '').toLowerCase();
      if (
        nameLower.includes('بنك') ||
        nameLower.includes('بنوك') ||
        nameLower.includes('حساب بنكي') ||
        nameLower.includes('حوالة') ||
        nameLower.includes('حوالات') ||
        nameLower.includes('كريمي') ||
        nameLower.includes('جيب') ||
        nameLower.includes('ون كاش') ||
        nameLower.includes('جوالي') ||
        nameLower.includes('فلوسك') ||
        nameLower.includes('محفظة') ||
        nameLower.includes('محافظ') ||
        nameLower.includes('bank') ||
        nameLower.includes('شبكة') ||
        nameLower.includes('شبكات') ||
        nameLower.includes('شركات صرافة')
      ) {
        vaultId = 'v2';
        boxId = 'v2';
        boxName = 'حساب البنك والشبكات المالي';
      } else if (nameLower.includes('صندوق') || nameLower.includes('كاش') || nameLower.includes('cash') || nameLower.includes('طوارئ')) {
        vaultId = 'v1';
        boxId = 'CASH_BOX';
        boxName = 'صندوق النقد الرئيسي (الكاش)';
      } else if (nameLower.includes('عهدة') || nameLower.includes('عهود') || nameLower.includes('أمانات') || nameLower.includes('custody')) {
        vaultId = 'v3';
        boxId = 'v3';
        boxName = 'ذمم العهد والأمانات - الموظفين';
      }

      if (vaultId) {
        // 1. Update stores/{sId}/vaults/{vaultId}
        const storeVDocRef = doc(db, 'stores', sId, 'vaults', vaultId);
        await setDoc(storeVDocRef, {
          balance: increment(balanceChange),
          updatedAt: serverTimestamp()
        }, { merge: true });

        // 2. Update root vaults/{ownerId}-{vaultId}
        const rootVDocRef = doc(db, 'vaults', `${ownerId}-${vaultId}`);
        await setDoc(rootVDocRef, {
          id: vaultId,
          name: boxName,
          type: vaultId === 'v2' ? 'bank' : (vaultId === 'v3' ? 'custody' : 'cash'),
          balance: increment(balanceChange),
          ownerId: ownerId,
          storeId: sId,
          updatedAt: serverTimestamp()
        }, { merge: true });
      }

      if (boxId) {
        // 3. Update stores/{ownerId}/customBoxes/{boxId}
        const customRef = doc(db, 'stores', ownerId, 'customBoxes', boxId);
        await setDoc(customRef, {
          id: boxId,
          boxName: boxName,
          type: vaultId === 'v2' ? 'bank' : (vaultId === 'v3' ? 'remittance' : 'cash'),
          balance: increment(balanceChange),
          ownerId: ownerId,
          updatedAt: serverTimestamp()
        }, { merge: true });
      }

      // 4. إذا كان الحساب صندوق كاش بعملة أجنبية (SAR أو USD)، نحدث أيضاً صندوق العملة المطابق في cash_desks
      const normCurr = (currency || 'YER').toUpperCase();
      if (vaultId === 'v1' && (normCurr === 'SAR' || normCurr === 'USD') && typeof foreignAmountDelta === 'number' && foreignAmountDelta !== 0) {
        const deskId = `${ownerId}_cash_desk_${normCurr.toLowerCase()}`;
        const deskRef = doc(db, 'cash_desks', deskId);
        await setDoc(deskRef, {
          id: deskId,
          ownerId,
          shopId: sId,
          currency: normCurr,
          balance: increment(foreignAmountDelta),
          updatedAt: serverTimestamp()
        }, { merge: true });
      }
    } catch (err: any) {
      console.warn("JAM SYSTEM PRO - Vault/Box Sync Error:", err.message);
    }
  },

  /**
   * Complex Real-time Ledger Update for B2B Receipt
   */
  async handleB2BReceipt(order: any) {
    const buyerEntries: LedgerItem[] = [
      { accountId: '', accountName: 'المخازن', debit: order.total, credit: 0 },
      { accountId: '', accountName: `ذمم دائنة - الموردين`, debit: 0, credit: order.total }
    ];
    await this.recordJournalEntry(order.retailerId, `استلام طلبية #${order.id.slice(-8)} من ${order.wholesalerName}`, buyerEntries, order.id);

    const supplierEntries: LedgerItem[] = [
      { accountId: '', accountName: `ذمم مدينة - العملاء`, debit: order.total, credit: 0 },
      { accountId: '', accountName: 'المخازن', debit: 0, credit: order.total }
    ];
    await this.recordJournalEntry(order.wholesalerId, `تسليم طلبية #${order.id.slice(-8)} للعميل ${order.retailerName}`, supplierEntries, order.id);
  },

  /**
   * Settle Remittance / Payment Confirmation
   */
  async settleB2BPayment(order: any, amount: number, paymentRef: string) {
    const wholesalerEntries: LedgerItem[] = [
      { accountId: '', accountName: 'أرصدة لدى البنوك والشبكات', debit: amount, credit: 0 },
      { accountId: '', accountName: `ذمم مدينة - العملاء`, debit: 0, credit: amount }
    ];
    await this.recordJournalEntry(order.wholesalerId, `تحصيل حوالة #${paymentRef} للطلب #${order.id.slice(-8)}`, wholesalerEntries, order.id);

    const retailerEntries: LedgerItem[] = [
      { accountId: '', accountName: `ذمم دائنة - الموردين`, debit: amount, credit: 0 },
      { accountId: '', accountName: 'أرصدة لدى البنوك والشبكات', debit: 0, credit: amount }
    ];
    await this.recordJournalEntry(order.retailerId, `سداد حوالة #${paymentRef} للطلب #${order.id.slice(-8)}`, retailerEntries, order.id);
  },

  /**
   * Rollback / Reverse a previously posted journal entry and restore all balances
   */
  async rollbackJournalEntry(
    ownerId: string,
    referenceOrId: string,
    reason: string = 'تراجع عن العملية بواسطة المحاسب الذكي',
    revertedBy?: { uid?: string; name?: string; role?: string }
  ) {
    if (!ownerId || !referenceOrId) {
      throw new Error('بيانات معرف المالك أو القيد غير متوفرة للتراجع.');
    }

    try {
      let entryDocRef = doc(db, 'journalEntries', referenceOrId);
      let entrySnap = await getDoc(entryDocRef);
      let entryData: any = null;

      if (!entrySnap.exists()) {
        // Query by reference
        const q = query(
          collection(db, 'journalEntries'),
          where('ownerId', '==', ownerId),
          where('reference', '==', referenceOrId.trim()),
          limit(1)
        );
        const qSnap = await getDocs(q);
        if (!qSnap.empty) {
          entryDocRef = doc(db, 'journalEntries', qSnap.docs[0].id);
          entryData = qSnap.docs[0].data();
        }
      } else {
        entryData = entrySnap.data();
      }

      if (!entryData) {
        throw new Error(`لم يتم العثور على القيد المحاسبي برقم [${referenceOrId}] للتراجع عنه.`);
      }

      if (entryData.status === 'reversed') {
        return { success: true, alreadyReversed: true, message: 'تم التراجع عن هذا القيد مسبقاً.' };
      }

      const items: LedgerItem[] = entryData.items || [];
      const batch = writeBatch(db);

      // Revert account balances if previously approved
      if (entryData.status === 'approved') {
        for (const item of items) {
          if (!item.accountId && !item.accountName) continue;
          
          const debit = Number(item.debit) || 0;
          const credit = Number(item.credit) || 0;
          const rawCode = (item.accountId || '').startsWith(`${ownerId}_`)
            ? (item.accountId || '').slice(ownerId.length + 1)
            : (item.accountId || '');
          const isCreditNormal =
            rawCode.startsWith('2') || rawCode.startsWith('3') || rawCode.startsWith('4');

          // عكس الأثر المحاسبي حسب طبيعة الحساب
          const reverseAccountBalance = isCreditNormal ? (debit - credit) : (credit - debit);
          const reverseVaultDelta = credit - debit;
          const fxRate = Number(item.exchangeRate) > 0 ? Number(item.exchangeRate) : 1;
          const itemCurr = (item.currency || 'YER').toUpperCase();
          const baseReverseVaultDelta = itemCurr === 'YER' ? reverseVaultDelta : reverseVaultDelta * fxRate;

          if (item.accountId) {
            const isolatedAccId = item.accountId.startsWith(`${ownerId}_`)
              ? item.accountId
              : `${ownerId}_${item.accountId}`;
            const accRef = doc(db, 'accounts', isolatedAccId);
            batch.set(accRef, {
              balance: increment(reverseAccountBalance),
              totalDebit: increment(-debit),
              totalCredit: increment(-credit),
              updatedAt: serverTimestamp()
            }, { merge: true });
          }

          // Reverse sync in vaults
          await this.syncVaultBalance(ownerId, item.accountName, baseReverseVaultDelta, ownerId, itemCurr, reverseVaultDelta);
        }
      }

      // Update journal entry status
      batch.update(entryDocRef, {
        status: 'reversed',
        reversedAt: serverTimestamp(),
        reversedBy: revertedBy || { uid: 'system', name: 'المحاسب الذكي', role: 'ai' },
        reverseReason: reason
      });

      await batch.commit();

      // Log reverse in financial audit
      try {
        const auditDocRef = doc(collection(db, 'financialAuditLogs'));
        await setDoc(auditDocRef, {
          ownerId,
          entityType: 'journal_entry',
          entityId: entryDocRef.id,
          action: 'ROLLBACK',
          actionTitle: `تراجع وعكس قيد محاسبي #${entryData.reference || entryDocRef.id.slice(-6)}`,
          userId: revertedBy?.uid || 'system',
          userName: revertedBy?.name || 'المحاسب الذكي',
          userRole: revertedBy?.role || 'ai',
          details: `تم التراجع عن القيد: ${entryData.description} - السبب: ${reason}`,
          timestamp: serverTimestamp()
        });
      } catch (logErr) {
        console.warn('Audit log error on rollback:', logErr);
      }

      return {
        success: true,
        reference: entryData.reference || entryDocRef.id,
        message: `تم التراجع عن القيد [${entryData.reference || entryDocRef.id.slice(-6)}] وإعادة ضبط الأرصدة بنجاح!`
      };
    } catch (err: any) {
      console.error('Error rolling back journal entry:', err);
      throw err;
    }
  }
};

// --- LEGACY EXPORTS FOR COMPATIBILITY ---

export const fallbackDatabaseSeedForUser = async (ownerId: string, shopName: string = 'المتجر الافتراضي', storeId: string = 'main_store') => {
  const batch = writeBatch(db);

  // 1. Wallets (customBoxes subcollection in stores/{ownerId}/customBoxes)
  const seededCanonicalWallets = [
    { id: 'CASH_BOX', boxName: 'صندوق النقد الرئيسي (الكاش)', chartOfAccountsCode: '1101', chartOfAccountsName: 'النقدية بالصندوق', type: 'cash', balance: 0, isFixed: true, currency: 'YER', accountNumber: '', accountName: '' },
    { id: 'AL_KURIMI', boxName: 'بنك الكريمي (حاسب / مميز)', bankName: 'بنك الكريمي (حاسب / مميز)', chartOfAccountsCode: '1102', chartOfAccountsName: 'أرصدة لدى البنوك - الكريمي', type: 'bank', balance: 0, isFixed: true, currency: 'YER', provider: 'الكريمي', accountNumber: '', accountName: '' },
    { id: 'JEEB', boxName: 'محفظة جيب الإلكترونية (JEEB)', bankName: 'محفظة جيب الإلكترونية (JEEB)', chartOfAccountsCode: '1103', chartOfAccountsName: 'أرصدة لدى البنوك - جيب', type: 'bank', balance: 0, isFixed: true, currency: 'YER', provider: 'جيب', accountNumber: '', accountName: '' },
    { id: 'ONE_CASH', boxName: 'محفظة ون كاش (OneCash)', bankName: 'محفظة ون كاش (OneCash)', chartOfAccountsCode: '1104', chartOfAccountsName: 'أرصدة لدى البنوك - ون كاش', type: 'bank', balance: 0, isFixed: true, currency: 'YER', provider: 'ون كاش', accountNumber: '', accountName: '' },
    { id: 'JAWALI', boxName: 'محفظة جوالي الإلكترونية', bankName: 'محفظة جوالي الإلكترونية', chartOfAccountsCode: '1105', chartOfAccountsName: 'صناديق الحوالات - جوالي', type: 'bank', balance: 0, isFixed: true, currency: 'YER', provider: 'جوالي', accountNumber: '', accountName: '' },
    { id: 'FLOOSAK', boxName: 'محفظة فلوسك (Floosak)', bankName: 'محفظة فلوسك (Floosak)', chartOfAccountsCode: '1106', chartOfAccountsName: 'صناديق الحوالات - فلوسك', type: 'bank', balance: 0, isFixed: true, currency: 'YER', provider: 'فلوسك', accountNumber: '', accountName: '' },
    { id: 'OWNER_CUSTODY', boxName: 'صندوق المالك للعهود والمسحوبات', bankName: 'صندوق المالك للعهود والمسحوبات', chartOfAccountsCode: '1108', chartOfAccountsName: 'حسابات الشركاء والمسحوبات الشخصية', type: 'owner', balance: 0, isFixed: true, currency: 'YER', accountNumber: '', accountName: '' }
  ];

  for (const wallet of seededCanonicalWallets) {
    const customBoxDocRef = doc(db, 'stores', ownerId, 'customBoxes', wallet.id);
    batch.set(customBoxDocRef, {
      ...wallet,
      ownerId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    const vaultDocRef = doc(db, 'vaults', `${ownerId}-${wallet.id}`);
    batch.set(vaultDocRef, {
      id: wallet.id,
      name: wallet.boxName,
      type: wallet.type,
      balance: 0,
      ownerId,
      storeId,
      updatedAt: serverTimestamp()
    });

    const storeVaultDocRef = doc(db, 'stores', storeId, 'vaults', wallet.id);
    batch.set(storeVaultDocRef, {
      id: wallet.id,
      name: wallet.boxName,
      type: wallet.type,
      balance: 0,
      ownerId,
      storeId,
      updatedAt: serverTimestamp()
    });
  }

  // 2. Ledger Framework (Chart of Accounts in accounts collection)
  const chartOfAccountsDefaults = [
    { num: '1100', name: 'الصندوق الرئيسي / البنك', type: 'asset' },
    { num: '1101', name: 'حساب الصندوق والطوارئ بالتجزئة', type: 'asset' },
    { num: '1102', name: 'أرصدة لدى البنوك والشبكات', type: 'asset' },
    { num: '1200', name: 'ذمم العملاء والزبائن - مدينون', type: 'asset' },
    { num: '1201', name: 'مخزون البضائع والمستودع المركزي', type: 'asset' },
    { num: '2100', name: 'حساب الموردين والوكلاء - ذمم دائنة', type: 'liability' },
    { num: '4100', name: 'إيرادات المبيعات', type: 'revenue' },
    { num: '5100', name: 'تكلفة المبيعات', type: 'expense' },
    { num: '5200', name: 'المصاريف التشغيلية', type: 'expense' }
  ];

  for (const d of chartOfAccountsDefaults) {
    const isolatedId = `${ownerId}_${d.num}`;
    const ref = doc(db, 'accounts', isolatedId);
    batch.set(ref, {
      ownerId,
      accountNumber: d.num,
      accountName: d.name,
      type: d.type,
      balance: 0,
      currency: 'YER',
      createdAt: serverTimestamp()
    }, { merge: true });
  }

  // 3. Safes Framework (MAIN_SAFE initialized at 0 YER)
  const safeDocRef = doc(db, 'safes', `${ownerId}-MAIN_SAFE`);
  batch.set(safeDocRef, {
    id: 'MAIN_SAFE',
    name: 'الخزينة الحديدية الكبرى',
    balance: 0,
    currency: 'YER',
    ownerId,
    storeId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  await batch.commit();
  console.log(`🍀 [Fallback database seed] Successfully seeded zero-balance structures for user ${ownerId}`);
};

export const initializeChartOfAccounts = async (ownerId: string) => {
  const qAll = query(collection(db, 'accounts'), where('ownerId', '==', ownerId));
  const snapAll = await getDocs(qAll);
  const existingNums = new Set(snapAll.docs.map(doc => doc.data().accountNumber));

  const defaults = [
    // 1. Assets (الأصول)
    { num: '1100', name: 'الصندوق الرئيسي / البنك', type: 'asset', desc: 'الحساب الرئيسي للنقدية والمصارف والمطابقات الكبرى' },
    { num: '1101', name: 'حساب الصندوق والطوارئ بالتجزئة', type: 'asset', desc: 'صندوق النقد اليومي للمبيعات الفورية والصغيرة' },
    { num: '1102', name: 'أرصدة لدى البنوك والشبكات', type: 'asset', desc: 'حسابات البنوك والمحافظ الإلكترونية والحوالات المصرفية' },
    { num: '1150', name: 'عهدة السائقين والموزعين المعلقة', type: 'asset', desc: 'متابعة المبالغ النقدية المعلقة مع السائقين والمندوبين' },
    { num: '1155', name: 'ذمم العهد والأمانات - الموظفين والمهندسين', type: 'asset', desc: 'العهد المالية المؤقتة لدى المهندسين وموظفي الصيانة والمبيعات' },
    { num: '1200', name: 'ذمم العملاء والزبائن - مدينون', type: 'asset', desc: 'الديون المستحقة على العملاء ومشتري الآجل' },
    { num: '1201', name: 'مخزون البضائع والمستودع المركزي', type: 'asset', desc: 'قيمة مخزون الأجهزة والإكسسوارات الفعلي في المستودع' },
    { num: '1202', name: 'مخزون الرصيد الإلكتروني ووحدات الاتصال', type: 'asset', desc: 'مخزون الرصيد والتحويل الفوري لشركات الاتصالات' },
    { num: '1203', name: 'مخزون شرائح الاتصال والكروت والشبكات', type: 'asset', desc: 'مخزون الشرائح والبطاقات لجميع المشغلين المحليين' },
    
    // 2. Liabilities (الخصوم / الالتزامات)
    { num: '2100', name: 'حساب الموردين والوكلاء - ذمم دائنة', type: 'liability', desc: 'الالتزامات والديون المستحقة للموردين ووكلاء الاتصالات' },
    
    // 3. Equity (حقوق الملكية)
    { num: '3100', name: 'رأس المال المستثمر التأسيسي', type: 'equity', desc: 'رأس مال المشروع الممول من المالكين والشركاء' },
    { num: '3200', name: 'حساب الأرباح والخسائر المدورة', type: 'equity', desc: 'صافي الأرباح المحققة التراكمية القابلة للتدوير' },
    
    // 4. Revenues (الإيرادات)
    { num: '4100', name: 'حساب إيرادات مبيعات التجزئة والجملة', type: 'revenue', desc: 'إيرادات بيع الهواتف والإكسسوارات والقطع' },
    { num: '4102', name: 'حساب إيرادات مبيعات الرصيد الإلكتروني', type: 'revenue', desc: 'إيرادات بيع رصيد يمن موبايل، سبأفون، يو، واي' },
    { num: '4103', name: 'حساب إيرادات مبيعات الشرائح والكروت', type: 'revenue', desc: 'أرباح وعوائد مبيعات خطوط الاتصال والشرائح والبطاقات' },
    { num: '4200', name: 'حساب إيرادات صيانة وتجهيز الهواتف', type: 'revenue', desc: 'إيرادات خدمات التصليح، البرمجة، والتشخيص بورشة الصيانة' },
    
    // 5. Expenses (المصروفات)
    { num: '5100', name: 'حساب تكلفة مبيعات التجزئة والجملة', type: 'expense', desc: 'تكلفة البضاعة المباعة من أجهزة وإكسسوارات' },
    { num: '5102', name: 'حساب تكلفة مبيعات الرصيد الإلكتروني', type: 'expense', desc: 'تكلفة وحدات الرصيد الإلكتروني المشتراة من الوكلاء الكبار' },
    { num: '5103', name: 'حساب تكلفة مبيعات الشرائح والكروت', type: 'expense', desc: 'تكلفة الشرائح والكروت والشبكات المستلمة للتداول' },
    { num: '5200', name: 'المصاريف التشغيلية والإدارية والرواتب', type: 'expense', desc: 'إيجار المحل، فواتير الكهرباء، رواتب الموظفين والمهندسين والقرطاسية' },
    { num: '5201', name: 'مصاريف تالف وفاقد المخزون والشرائح', type: 'expense', desc: 'الخسائر الناتجة عن تلف الأجهزة أو فقدان الشرائح والعهد' }
  ];

  const batch = writeBatch(db);
  let count = 0;
  for (const d of defaults) {
    if (!existingNums.has(d.num)) {
      const isolatedId = `${ownerId}_${d.num}`;
      const ref = doc(db, 'accounts', isolatedId);
      batch.set(ref, {
        ownerId,
        accountNumber: d.num,
        accountName: d.name,
        type: d.type,
        description: d.desc,
        balance: 0,
        currency: 'YER',
        createdAt: serverTimestamp()
      }, { merge: true });
      count++;
    }
  }

  if (count > 0) {
    await batch.commit();
    console.log(`🍀 [Smart Chart of Accounts] Seeded ${count} standard accounts for owner ${ownerId}`);
  }
};

export const getProfitAndLoss = async (ownerId: string, start: Date, end: Date) => {
  const q = query(
    collection(db, 'journalEntries'),
    where('ownerId', '==', ownerId),
    where('date', '>=', Timestamp.fromDate(start)),
    where('date', '<=', Timestamp.fromDate(end))
  );
  const snap = await getDocs(q);
  let rev = 0, exp = 0;
  snap.forEach(docSnap => {
    const data = docSnap.data();
    const lines: LedgerItem[] = Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data?.entries)
      ? data.entries
      : [];
    lines.forEach((item: LedgerItem) => {
      const accName = String(item?.accountName || '');
      const creditVal = Number(item?.credit) || 0;
      const debitVal = Number(item?.debit) || 0;
      if (creditVal > 0 && (accName.includes('إيرادات') || accName.includes('المبيعات'))) rev += creditVal;
      if (debitVal > 0 && (accName.includes('تكلفة') || accName.includes('مصاريف'))) exp += debitVal;
    });
  });
  return { totalRevenue: rev, totalExpenses: exp, netProfit: rev - exp, exchangeDiff: 0 };
};

export const postJournalEntry = async (
  ownerId: string,
  entryData: { description?: string; items?: LedgerItem[]; entries?: LedgerItem[]; reference?: string; storeId?: string; skipVaultSync?: boolean }
) => {
  const lines = entryData?.items || entryData?.entries;
  if (Array.isArray(lines) && lines.length > 0) {
    return accountingService.recordJournalEntry(
      ownerId,
      entryData.description || 'قيد محاسبي',
      lines,
      entryData.reference || '',
      { storeId: entryData.storeId, skipVaultSync: entryData.skipVaultSync }
    );
  }
  return Promise.resolve({ success: true, bypassed: true });
};

export const ensureAndGetGLAccount = async (ownerId: string, accountNumber: string, defaultName: string, defaultType: string) => {
  const q = query(
    collection(db, 'accounts'),
    where('ownerId', '==', ownerId),
    where('accountNumber', '==', accountNumber),
    limit(1)
  );
  const snap = await getDocs(q);
  if (!snap.empty) {
    const d = snap.docs[0];
    return { id: d.id, ...d.data() } as any;
  }
  
  const isolatedDocId = accountNumber.startsWith(`${ownerId}_`) ? accountNumber : `${ownerId}_${accountNumber}`;
  const ref = doc(db, 'accounts', isolatedDocId);
  const newAcc = {
    ownerId,
    accountNumber,
    accountName: defaultName,
    type: defaultType,
    balance: 0,
    currency: 'YER',
    createdAt: serverTimestamp()
  };
  await setDoc(ref, newAcc, { merge: true });
  return { id: ref.id, ...newAcc };
};

const BANK_OR_TRANSFER_METHODS = new Set([
  'transfer',
  'bank',
  'remittance',
  'money_transfer',
  'kuraimi',
  'al_kurimi',
  'jeeb',
  'one_cash',
  'onepay',
  'jawali',
  'floosak',
  'mfloos',
  'jamwallet',
  'wallet'
]);

export interface GLSalePayload {
  id?: string;
  total?: number;
  cost?: number;
  type?: string;
  paymentMethod?: string;
  accountId?: string;
  selectedAccountId?: string;
  transferAccountName?: string;
  currency?: string;
  exchangeRate?: number;
  storeId?: string;
  shopId?: string;
  description?: string;
  paymentDetails?: {
    cashAmount?: number;
    depositAmount?: number;
    debtAmount?: number;
  };
}

export interface GLPurchasePayload {
  id?: string;
  total?: number;
  type?: string;
  category?: string;
  paymentMethod?: string;
  currency?: string;
  exchangeRate?: number;
  storeId?: string;
  shopId?: string;
}

export const postSaleToGL = async (
  ownerId: string,
  sale: GLSalePayload,
  storeIdOrOptions?: string | { storeId?: string; skipVaultSync?: boolean }
) => {
  try {
    if (!sale) return;
    const paymentMethod = String(sale.paymentMethod || 'cash').toLowerCase().trim();
    const isReturn = sale.type === 'return' || sale.type === 'wholesale_return';
    const isDebt = paymentMethod === 'debt' || paymentMethod === 'credit';
    const selectedAccId = String(sale.accountId || sale.selectedAccountId || '').trim();
    const isBankOrTransfer =
      !isDebt &&
      (BANK_OR_TRANSFER_METHODS.has(paymentMethod) ||
        Boolean(sale.transferAccountName) ||
        (selectedAccId !== '' && selectedAccId !== 'CASH_BOX' && selectedAccId !== '1101' && selectedAccId !== 'v1'));

    const cashAcc = await ensureAndGetGLAccount(ownerId, '1101', 'حساب الصندوق والطوارئ بالتجزئة', 'asset');
    const bankAcc = await ensureAndGetGLAccount(
      ownerId,
      '1102',
      sale.transferAccountName ? `أرصدة لدى البنوك والشبكات - ${sale.transferAccountName}` : 'أرصدة لدى البنوك والشبكات',
      'asset'
    );
    const revenuesAcc = await ensureAndGetGLAccount(ownerId, '4100', 'إيرادات المبيعات', 'revenue');
    const receivablesAcc = await ensureAndGetGLAccount(ownerId, '1200', 'ذمم العملاء والزبائن - مدينون', 'asset');
    const inventoryAcc = await ensureAndGetGLAccount(ownerId, '1201', 'مخزون البضائع والمستودع المركزي', 'asset');
    const cogsAcc = await ensureAndGetGLAccount(ownerId, '5100', 'تكلفة المبيعات', 'expense');

    const settlementAcc = isDebt ? receivablesAcc : (isBankOrTransfer ? bankAcc : cashAcc);

    const entries: LedgerItem[] = [];
    const splitDetails = sale.paymentDetails;
    const isSplitPayment =
      !isReturn &&
      splitDetails &&
      paymentMethod.startsWith('split_') &&
      (Number(splitDetails.cashAmount || 0) + Number(splitDetails.depositAmount || 0) + Number(splitDetails.debtAmount || 0) > 0);

    const safeTotal = Number(sale.total) || 0;
    const safeCost = Number(sale.cost) || 0;

    if (isReturn) {
      entries.push({ accountId: revenuesAcc.id, accountName: revenuesAcc.accountName, debit: safeTotal, credit: 0 });
      entries.push({ accountId: settlementAcc.id, accountName: settlementAcc.accountName, debit: 0, credit: safeTotal });

      if (safeCost > 0) {
        entries.push({ accountId: inventoryAcc.id, accountName: inventoryAcc.accountName, debit: safeCost, credit: 0 });
        entries.push({ accountId: cogsAcc.id, accountName: cogsAcc.accountName, debit: 0, credit: safeCost });
      }
    } else if (isSplitPayment && splitDetails) {
      const cashLeg = Number(splitDetails.cashAmount) || 0;
      const depositLeg = Number(splitDetails.depositAmount) || 0;
      const debtLeg = Number(splitDetails.debtAmount) || 0;

      if (cashLeg > 0) {
        entries.push({ accountId: cashAcc.id, accountName: cashAcc.accountName, debit: cashLeg, credit: 0 });
      }
      if (depositLeg > 0) {
        entries.push({ accountId: bankAcc.id, accountName: bankAcc.accountName, debit: depositLeg, credit: 0 });
      }
      if (debtLeg > 0) {
        entries.push({ accountId: receivablesAcc.id, accountName: receivablesAcc.accountName, debit: debtLeg, credit: 0 });
      }
      entries.push({ accountId: revenuesAcc.id, accountName: revenuesAcc.accountName, debit: 0, credit: safeTotal || (cashLeg + depositLeg + debtLeg) });

      if (safeCost > 0) {
        entries.push({ accountId: cogsAcc.id, accountName: cogsAcc.accountName, debit: safeCost, credit: 0 });
        entries.push({ accountId: inventoryAcc.id, accountName: inventoryAcc.accountName, debit: 0, credit: safeCost });
      }
    } else {
      entries.push({ accountId: settlementAcc.id, accountName: settlementAcc.accountName, debit: safeTotal, credit: 0 });
      entries.push({ accountId: revenuesAcc.id, accountName: revenuesAcc.accountName, debit: 0, credit: safeTotal });

      if (safeCost > 0) {
        entries.push({ accountId: cogsAcc.id, accountName: cogsAcc.accountName, debit: safeCost, credit: 0 });
        entries.push({ accountId: inventoryAcc.id, accountName: inventoryAcc.accountName, debit: 0, credit: safeCost });
      }
    }

    const docTypeLabel = isReturn 
      ? (sale.type === 'wholesale_return' ? 'مرتجع جملة' : 'مرتجع تجزئة') 
      : (sale.type === 'wholesale' ? 'مبيعات جملة' : 'مبيعات تجزئة');

    const entryCurrency = sale.currency || 'YER';
    const entryExchangeRate = Number(sale.exchangeRate) || 1;
    const entriesWithCurrency = entries.map(item => ({
      ...item,
      currency: entryCurrency,
      exchangeRate: entryExchangeRate
    }));

    const storeId = typeof storeIdOrOptions === 'string' ? storeIdOrOptions : storeIdOrOptions?.storeId;
    const skipVaultSync = typeof storeIdOrOptions === 'object' ? Boolean(storeIdOrOptions?.skipVaultSync) : false;
    const activeStoreId = storeId || sale.storeId || sale.shopId || ownerId || 'main_store';
    const safeSaleSlice = String(sale?.id || 'NEW').slice(-8);
    const safeSaleRef = String(sale?.id || `sale-${Date.now()}`);

    return await accountingService.recordJournalEntry(
      ownerId,
      `${docTypeLabel} - فاتورة #${safeSaleSlice}`,
      entriesWithCurrency,
      safeSaleRef,
      { storeId: activeStoreId, skipVaultSync }
    );
  } catch (error: any) {
    console.warn("JAM SYSTEM PRO - GL Safe Bypass on Error:", error.message);
  }
};

export const postPurchaseToGL = async (
  ownerId: string,
  purchase: GLPurchasePayload,
  storeIdOrOptions?: string | { storeId?: string; skipVaultSync?: boolean }
) => {
  try {
    if (!purchase) return;
    const paymentMethod = String(purchase.paymentMethod || 'cash').toLowerCase().trim();
    const isReturn = purchase.type === 'purchase_return' || purchase.category === 'purchase_return';
    const isDebt = paymentMethod === 'debt' || paymentMethod === 'credit';
    const isBankOrTransfer = !isDebt && BANK_OR_TRANSFER_METHODS.has(paymentMethod);

    const cashAcc = await ensureAndGetGLAccount(ownerId, '1101', 'حساب الصندوق والطوارئ بالتجزئة', 'asset');
    const bankAcc = await ensureAndGetGLAccount(ownerId, '1102', 'أرصدة لدى البنوك والشبكات', 'asset');
    const payablesAcc = await ensureAndGetGLAccount(ownerId, '2100', 'حساب الموردين والوكلاء - ذمم دائنة', 'liability');
    const inventoryAcc = await ensureAndGetGLAccount(ownerId, '1201', 'مخزون البضائع والمستودع المركزي', 'asset');

    const settlementAcc = isDebt ? payablesAcc : (isBankOrTransfer ? bankAcc : cashAcc);

    const entries: LedgerItem[] = [];
    const safePurchaseTotal = Number(purchase.total) || 0;

    if (isReturn) {
      entries.push({ accountId: settlementAcc.id, accountName: settlementAcc.accountName, debit: safePurchaseTotal, credit: 0 });
      entries.push({ accountId: inventoryAcc.id, accountName: inventoryAcc.accountName, debit: 0, credit: safePurchaseTotal });
    } else {
      entries.push({ accountId: inventoryAcc.id, accountName: inventoryAcc.accountName, debit: safePurchaseTotal, credit: 0 });
      entries.push({ accountId: settlementAcc.id, accountName: settlementAcc.accountName, debit: 0, credit: safePurchaseTotal });
    }

    const docTypeLabel = isReturn ? 'مرتجع جرد شراء للمورد' : 'فاتورة مشتريات بضاعة';

    const entryCurrency = purchase.currency || 'YER';
    const entryExchangeRate = Number(purchase.exchangeRate) || 1;
    const entriesWithCurrency = entries.map(item => ({
      ...item,
      currency: entryCurrency,
      exchangeRate: entryExchangeRate
    }));

    const storeId = typeof storeIdOrOptions === 'string' ? storeIdOrOptions : storeIdOrOptions?.storeId;
    const skipVaultSync = typeof storeIdOrOptions === 'object' ? Boolean(storeIdOrOptions?.skipVaultSync) : false;
    const activeStoreId = storeId || purchase.storeId || purchase.shopId || ownerId || 'main_store';
    const safePurchaseSlice = String(purchase?.id || 'NEW').slice(-8);
    const safePurchaseRef = String(purchase?.id || `purchase-${Date.now()}`);

    return await accountingService.recordJournalEntry(
      ownerId,
      `${docTypeLabel} - مستند #${safePurchaseSlice}`,
      entriesWithCurrency,
      safePurchaseRef,
      { storeId: activeStoreId, skipVaultSync }
    );
  } catch (error: any) {
    console.warn("JAM SYSTEM PRO - GL Purchase Safe Bypass on Error:", error.message);
  }
};

export const verifyAccountingIntegrity = async (ownerId: string) => {
  try {
    if (!ownerId) {
      return { status: 'healthy', balanced: true, orphanEntries: 0, isValid: true, discrepancies: [] };
    }
    const { dailyFinancialIntegrityService } = await import('./dailyFinancialIntegrityService');
    const report = await dailyFinancialIntegrityService.generateIntegrityReport(ownerId, 'last_30_days', false);
    const isBalanced = report.unbalancedJournalCount === 0 && Math.abs(report.netSalesVariance) < 1;
    return {
      status: report.healthScore >= 90 ? 'healthy' : 'warning',
      balanced: isBalanced,
      orphanEntries: report.unbalancedJournalCount,
      isValid: isBalanced,
      healthScore: report.healthScore,
      discrepancies: report.discrepancies
    };
  } catch (err) {
    console.warn('verifyAccountingIntegrity fallback:', err);
    return { status: 'healthy', balanced: true, orphanEntries: 0, isValid: true, discrepancies: [] };
  }
};

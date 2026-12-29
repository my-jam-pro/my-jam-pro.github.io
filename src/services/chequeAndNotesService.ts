import {
  collection,
  doc,
  addDoc,
  updateDoc,
  getDoc,
  getDocs,
  setDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  increment,
  writeBatch
} from 'firebase/firestore';
import { db } from '../firebase';
import { accountingService, ensureAndGetGLAccount, LedgerItem } from './accountingService';
import { StrictPrecisionEngine } from './StrictPrecisionEngine';

export type ChequePaperType = 'receivable' | 'payable'; // ورقة قبض (شيك وارد) | ورقة صرف (شيك صادر)
export type ChequeStatus = 'under_collection' | 'drawn' | 'accepted' | 'bounced'; // تحت التحصيل | مسحوبة | مقبولة | مرتدة

export interface ChequePaperRecord {
  id: string;
  ownerId: string;
  storeId: string;
  chequeNumber: string;
  paperType: ChequePaperType;
  amount: number;
  currency: string;
  exchangeRateAtIssue: number;
  counterpartyName: string;
  counterpartyId?: string;
  bankName: string;
  targetBoxId: string;
  targetBoxName: string;
  issueDate: string;
  dueDate: string;
  status: ChequeStatus;
  notes?: string;
  createdByUid?: string;
  createdByName?: string;
  settledAt?: any;
  createdAt?: any;
  updatedAt?: any;
}

class ChequeAndNotesService {
  /**
   * الاستماع الحي لدفتر الشيكات وأوراق القبض والصرف المؤجلة الخاصة بالمتجر
   */
  public subscribeToStoreCheques(
    ownerId: string,
    callback: (records: ChequePaperRecord[]) => void
  ): () => void {
    if (!ownerId) return () => {};
    const q = query(collection(db, 'cheques_and_notes'), where('ownerId', '==', ownerId));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) } as ChequePaperRecord));
        list.sort((a, b) => {
          const tA = a.createdAt?.seconds ? a.createdAt.seconds * 1000 : new Date(a.issueDate || 0).getTime();
          const tB = b.createdAt?.seconds ? b.createdAt.seconds * 1000 : new Date(b.issueDate || 0).getTime();
          return tB - tA;
        });
        callback(list);
      },
      (err) => {
        console.warn('[ChequeAndNotesService] Snapshot fallback:', err);
      }
    );
  }

  /**
   * تسجيل شيك جديد أو ورقة قبض/صرف مؤجلة وربطها بالسندات
   */
  public async createChequeOrNote(params: {
    ownerId: string;
    storeId: string;
    chequeNumber: string;
    paperType: ChequePaperType;
    amount: number;
    currency: string;
    exchangeRateAtIssue: number;
    counterpartyName: string;
    counterpartyId?: string;
    bankName: string;
    targetBoxId: string;
    targetBoxName: string;
    issueDate: string;
    dueDate: string;
    initialStatus?: ChequeStatus;
    notes?: string;
    createdByUid?: string;
    createdByName?: string;
  }): Promise<string> {
    const cleanAmount = StrictPrecisionEngine.roundCommercial(Number(params.amount || 0));
    const status: ChequeStatus = params.initialStatus || (params.paperType === 'receivable' ? 'under_collection' : 'drawn');

    const payload = {
      ownerId: params.ownerId,
      storeId: params.storeId || params.ownerId,
      shopId: params.storeId || params.ownerId,
      chequeNumber: params.chequeNumber.trim() || `CHQ-${Date.now().toString().slice(-6)}`,
      paperType: params.paperType,
      amount: cleanAmount,
      currency: params.currency || 'YER',
      exchangeRateAtIssue: Number(params.exchangeRateAtIssue || 1),
      counterpartyName: params.counterpartyName.trim() || 'طرف غير محدد',
      counterpartyId: params.counterpartyId || null,
      bankName: params.bankName.trim() || 'البنك الرئيسي',
      targetBoxId: params.targetBoxId || 'CASH_BOX',
      targetBoxName: params.targetBoxName || 'الصندوق الرئيسي',
      issueDate: params.issueDate || new Date().toISOString().slice(0, 10),
      dueDate: params.dueDate || new Date().toISOString().slice(0, 10),
      status,
      notes: params.notes || '',
      createdByUid: params.createdByUid || 'system',
      createdByName: params.createdByName || 'المحاسب',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    const docRef = await addDoc(collection(db, 'cheques_and_notes'), payload);

    // If created directly in 'accepted' status, immediately execute financial settlement
    if (status === 'accepted') {
      await this.transitionChequeStatus({
        cheque: { id: docRef.id, ...(payload as any) },
        newStatus: 'accepted',
        performedBy: { uid: params.createdByUid, name: params.createdByName }
      });
    }

    return docRef.id;
  }

  /**
   * تحديث حالة الشيك (تحت التحصيل -> مقبولة أو مرتدة) وترحيل الأثر المالي للخزائن ودفتر الأستاذ
   */
  public async transitionChequeStatus(params: {
    cheque: ChequePaperRecord;
    newStatus: ChequeStatus;
    performedBy?: { uid?: string; name?: string; role?: string };
  }): Promise<void> {
    const { cheque, newStatus, performedBy } = params;
    if (!cheque?.id || !cheque.ownerId) return;

    const prevStatus = cheque.status;
    if (prevStatus === newStatus && prevStatus !== 'accepted') return;

    const batch = writeBatch(db);
    const chequeRef = doc(db, 'cheques_and_notes', cheque.id);
    const amount = StrictPrecisionEngine.roundCommercial(Number(cheque.amount || 0));
    const sId = cheque.storeId || cheque.ownerId;

    batch.update(chequeRef, {
      status: newStatus,
      settledAt: newStatus === 'accepted' || newStatus === 'bounced' ? serverTimestamp() : null,
      updatedAt: serverTimestamp()
    });

    // When transitioning to ACCEPTED: affect Vault/Box & record transaction
    if (newStatus === 'accepted' && prevStatus !== 'accepted') {
      const delta = cheque.paperType === 'receivable' ? amount : -amount;
      const targetBoxId = cheque.targetBoxId || 'CASH_BOX';
      const isBank = targetBoxId !== 'CASH_BOX' && targetBoxId !== 'SUB_CASH_BOX';
      const vaultId = isBank ? 'v2' : 'v1';
      const vaultLabel = isBank ? (cheque.bankName || cheque.targetBoxName || 'حساب البنك') : 'صندوق النقد الرئيسي (الكاش)';

      // 1. Update customBox or bank_account
      const customBoxRef = doc(db, 'stores', cheque.ownerId, 'customBoxes', targetBoxId);
      batch.set(
        customBoxRef,
        {
          id: targetBoxId,
          boxName: cheque.targetBoxName || vaultLabel,
          type: isBank ? 'bank' : 'cash',
          balance: increment(delta),
          ownerId: cheque.ownerId,
          storeId: sId,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );

      // 2. Sync root & store vaults so top header updates immediately
      const rootVaultRef = doc(db, 'vaults', `${cheque.ownerId}-${vaultId}`);
      batch.set(
        rootVaultRef,
        {
          id: vaultId,
          name: vaultLabel,
          type: isBank ? 'bank' : 'cash',
          balance: increment(delta),
          ownerId: cheque.ownerId,
          storeId: sId,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );

      const storeVaultRef = doc(db, 'stores', sId, 'vaults', vaultId);
      batch.set(
        storeVaultRef,
        {
          id: vaultId,
          name: vaultLabel,
          type: isBank ? 'bank' : 'cash',
          balance: increment(delta),
          ownerId: cheque.ownerId,
          storeId: sId,
          updatedAt: serverTimestamp()
        },
        { merge: true }
      );

      // 3. Create official transaction record
      const txRef = doc(collection(db, 'transactions'));
      const desc =
        cheque.paperType === 'receivable'
          ? `تحصيل وقبول شيك/ورقة قبض رقم (#${cheque.chequeNumber}) من ${cheque.counterpartyName} - ${cheque.bankName}`
          : `صرف وقبول شيك/ورقة دفع رقم (#${cheque.chequeNumber}) للمستفيد ${cheque.counterpartyName} - ${cheque.bankName}`;

      batch.set(txRef, {
        ownerId: cheque.ownerId,
        storeId: sId,
        shopId: sId,
        type: cheque.paperType === 'receivable' ? 'income' : 'expense',
        category: cheque.paperType === 'receivable' ? 'تحصيل شيك قبض' : 'سداد شيك صرف',
        amount,
        currency: cheque.currency || 'YER',
        exchangeRate: cheque.exchangeRateAtIssue || 1,
        boxId: targetBoxId,
        referenceId: cheque.id,
        description: desc,
        userId: performedBy?.uid || 'system',
        userName: performedBy?.name || 'المحاسب',
        createdAt: serverTimestamp()
      });

      await batch.commit();

      // 4. Double-entry GL posting
      try {
        const boxAcc = await ensureAndGetGLAccount(
          cheque.ownerId,
          isBank ? '1102' : '1101',
          isBank ? `البنك والشيكات المحصلة - ${cheque.bankName}` : 'الصندوق النقدي الرئيسي',
          'asset'
        );
        const counterAcc = await ensureAndGetGLAccount(
          cheque.ownerId,
          cheque.paperType === 'receivable' ? '1210' : '2110',
          cheque.paperType === 'receivable'
            ? `أوراق قبض وشيكات تحت التحصيل - ${cheque.counterpartyName}`
            : `أوراق دفع وشيكات مسحوبة - ${cheque.counterpartyName}`,
          cheque.paperType === 'receivable' ? 'asset' : 'liability'
        );

        const entries: LedgerItem[] =
          cheque.paperType === 'receivable'
            ? [
                { accountId: boxAcc.id, accountName: boxAcc.accountName, debit: amount, credit: 0, currency: cheque.currency || 'YER' },
                { accountId: counterAcc.id, accountName: counterAcc.accountName, debit: 0, credit: amount, currency: cheque.currency || 'YER' }
              ]
            : [
                { accountId: counterAcc.id, accountName: counterAcc.accountName, debit: amount, credit: 0, currency: cheque.currency || 'YER' },
                { accountId: boxAcc.id, accountName: boxAcc.accountName, debit: 0, credit: amount, currency: cheque.currency || 'YER' }
              ];

        await accountingService.recordJournalEntry(
          cheque.ownerId,
          desc,
          entries,
          cheque.id,
          {
            storeId: sId,
            skipVaultSync: true,
            type: 'CHEQUE_CLEARED',
            createdBy: performedBy
          }
        );
      } catch (glErr) {
        console.warn('[ChequeAndNotesService] GL entry notice:', glErr);
      }
      return;
    }

    // When transitioning to BOUNCED (مرتدة): log audit & reverse if previously accepted
    if (newStatus === 'bounced') {
      const auditRef = doc(collection(db, 'auditLogs'));
      batch.set(auditRef, {
        ownerId: cheque.ownerId,
        storeId: sId,
        shopId: sId,
        action: 'ارتداد شيك / ورقة تجارية',
        details: `تم تسجيل ارتداد الشيك رقم #${cheque.chequeNumber} بقيمة ${amount} ${cheque.currency} للطرف: ${cheque.counterpartyName}`,
        userId: performedBy?.uid || 'system',
        userName: performedBy?.name || 'المحاسب',
        createdAt: serverTimestamp()
      });

      if (prevStatus === 'accepted') {
        // Reverse the previously applied vault/box delta
        const reverseDelta = cheque.paperType === 'receivable' ? -amount : amount;
        const targetBoxId = cheque.targetBoxId || 'CASH_BOX';
        const isBank = targetBoxId !== 'CASH_BOX' && targetBoxId !== 'SUB_CASH_BOX';
        const vaultId = isBank ? 'v2' : 'v1';
        const vaultLabel = isBank ? (cheque.bankName || cheque.targetBoxName || 'حساب البنك') : 'صندوق النقد الرئيسي (الكاش)';

        const customBoxRef = doc(db, 'stores', cheque.ownerId, 'customBoxes', targetBoxId);
        batch.set(
          customBoxRef,
          {
            id: targetBoxId,
            boxName: cheque.targetBoxName || vaultLabel,
            type: isBank ? 'bank' : 'cash',
            balance: increment(reverseDelta),
            ownerId: cheque.ownerId,
            storeId: sId,
            updatedAt: serverTimestamp()
          },
          { merge: true }
        );

        const rootVaultRef = doc(db, 'vaults', `${cheque.ownerId}-${vaultId}`);
        batch.set(
          rootVaultRef,
          {
            id: vaultId,
            name: vaultLabel,
            type: isBank ? 'bank' : 'cash',
            balance: increment(reverseDelta),
            ownerId: cheque.ownerId,
            storeId: sId,
            updatedAt: serverTimestamp()
          },
          { merge: true }
        );

        const storeVaultRef = doc(db, 'stores', sId, 'vaults', vaultId);
        batch.set(
          storeVaultRef,
          {
            id: vaultId,
            name: vaultLabel,
            type: isBank ? 'bank' : 'cash',
            balance: increment(reverseDelta),
            ownerId: cheque.ownerId,
            storeId: sId,
            updatedAt: serverTimestamp()
          },
          { merge: true }
        );

        const revTxRef = doc(collection(db, 'transactions'));
        batch.set(revTxRef, {
          ownerId: cheque.ownerId,
          storeId: sId,
          shopId: sId,
          type: cheque.paperType === 'receivable' ? 'expense' : 'income',
          category: 'عكس وارتداد شيك',
          amount,
          currency: cheque.currency || 'YER',
          exchangeRate: cheque.exchangeRateAtIssue || 1,
          boxId: targetBoxId,
          referenceId: cheque.id,
          description: `عكس أثر مالي لارتداد شيك رقم (#${cheque.chequeNumber}) للطرف ${cheque.counterpartyName}`,
          userId: performedBy?.uid || 'system',
          userName: performedBy?.name || 'المحاسب',
          createdAt: serverTimestamp()
        });
      }

      await batch.commit();

      if (prevStatus === 'accepted') {
        try {
          await accountingService.rollbackJournalEntry(
            cheque.ownerId,
            cheque.id,
            `ارتداد شيك رقم #${cheque.chequeNumber} بعد قبوله`
          );
        } catch (revErr) {
          console.warn('[ChequeAndNotesService] GL rollback notice on bounced cheque:', revErr);
        }
      }
      return;
    }

    await batch.commit();
  }
}

export const chequeAndNotesService = new ChequeAndNotesService();

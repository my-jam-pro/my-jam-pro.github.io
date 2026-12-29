import { 
  collection, 
  getDocs, 
  query, 
  where, 
  limit, 
  doc, 
  setDoc, 
  serverTimestamp, 
  writeBatch, 
  increment 
} from 'firebase/firestore';
import { db } from '../firebase';
import { accountingService } from './accountingService';
import Big from 'big.js';

/**
 * Ensures or dynamically boots up standard accounts in the database charts of accounts
 * using deterministic tenant-isolated document IDs (${ownerId}_${accountNumber})
 */
export const ensureAndGetAccount = async (ownerId: string, accountNumber: string, defaultName: string, defaultType: string) => {
  const cleanCode = String(accountNumber || '').replace(/^ACC-/i, '');
  const isolatedDocId = cleanCode.startsWith(`${ownerId}_`) ? cleanCode : `${ownerId}_${cleanCode}`;

  const q = query(
    collection(db, 'accounts'),
    where('ownerId', '==', ownerId),
    where('accountNumber', '==', cleanCode),
    limit(1)
  );
  const snap = await getDocs(q);
  if (!snap.empty) {
    const d = snap.docs[0];
    return { id: d.id, ...d.data() } as any;
  }
  
  const ref = doc(db, 'accounts', isolatedDocId);
  const newAcc = {
    ownerId,
    accountNumber: cleanCode,
    accountName: defaultName,
    type: defaultType,
    balance: 0,
    currency: 'YER',
    createdAt: serverTimestamp()
  };
  await setDoc(ref, newAcc, { merge: true });
  return { id: ref.id, ...newAcc };
};

/**
 * MISSION 3 CORE FUNCTION: Posts double-entry ledger lines and triggers atomic inventory counter modifications
 * DEBIT (مدين): Inventory / Asset Account (حساب المخزون المركزي - 1201)
 * CREDIT (دائن): Cash Room (حساب الصندوق والطوارئ - 1101) or Accounts Payable (حساب الموردين ذمم دائنة - 2100)
 */
export const postPurchaseToLedger = async (purchaseData: any) => {
  const { 
    ownerId, 
    storeId, 
    total, 
    paymentMethod, 
    items, 
    invoiceNumber, 
    supplierName 
  } = purchaseData;

  if (!ownerId) {
    throw new Error("Missing ownerId in billing purchase payload");
  }

  const safeTotal = parseFloat(new Big(Number(total) || 0).round(2).toString());
  if (safeTotal <= 0) {
    return { success: true, bypassed: true };
  }

  // 1. Standard Ledger Account Handshaking (1201 = مخزون البضائع والمستودع المركزي)
  const inventoryAcc = await ensureAndGetAccount(ownerId, '1201', 'مخزون البضائع والمستودع المركزي', 'asset');
  
  const isCredit = paymentMethod === 'credit' || paymentMethod === 'debt' || paymentMethod === 'on-credit';
  const creditAccountCode = isCredit ? '2100' : '1101';
  const creditAccountName = isCredit ? 'حساب الموردين والوكلاء - ذمم دائنة' : 'حساب الصندوق والطوارئ بالتجزئة';
  const creditAccountType = isCredit ? 'liability' : 'asset';

  const counterpartyAcc = await ensureAndGetAccount(ownerId, creditAccountCode, creditAccountName, creditAccountType);

  const debitEntry = {
    accountId: inventoryAcc.id,
    accountName: inventoryAcc.accountName,
    debit: safeTotal,
    credit: 0
  };

  const creditEntry = {
    accountId: counterpartyAcc.id,
    accountName: counterpartyAcc.accountName,
    debit: 0,
    credit: safeTotal
  };

  const description = `فاتورة توريد بضاعة للمستودع #${invoiceNumber || 'NEW'} ${supplierName ? `من المورد: ${supplierName}` : ''}`;
  const reference = invoiceNumber || `PUR-${Date.now()}`;

  // Log to standard General Journal
  await accountingService.recordJournalEntry(
    ownerId,
    description,
    [debitEntry, creditEntry],
    reference,
    { storeId: storeId || ownerId }
  );

  // 2. Perform Atomic Increment on Active Warehouse Store Pathway & Root Inventory
  if (items && items.length > 0) {
    const batch = writeBatch(db);
    for (const item of items) {
      if (!item.productId) continue;
      
      const qtyNew = Math.max(0, (Number(item.quantity) || 1) * (Number(item.qtyInPieces) || 1));
      const buyCost = parseFloat(new Big(Number(item.buyPrice) || 0).round(2).toString());

      const rootInvRef = doc(db, 'inventory', item.productId);
      batch.set(rootInvRef, {
        stock: increment(qtyNew),
        ...(buyCost > 0 ? { cost: buyCost, lastBuyPrice: buyCost } : {}),
        updatedAt: serverTimestamp()
      }, { merge: true });

      if (storeId) {
        const inventoryDocRef = doc(db, 'stores', storeId, 'inventory', item.productId);
        batch.set(inventoryDocRef, {
          stock: increment(qtyNew),
          ...(buyCost > 0 ? { cost: buyCost, lastBuyPrice: buyCost } : {}),
          updatedAt: serverTimestamp()
        }, { merge: true });
      }
    }
    await batch.commit();
  }

  return { success: true, reference };
};

export const PurchasesManagerService = {
  postPurchaseToLedger,
  ensureAndGetAccount
};

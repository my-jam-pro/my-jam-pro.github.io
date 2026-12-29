import { 
  collection, 
  doc, 
  writeBatch, 
  increment, 
  serverTimestamp, 
  getDocs, 
  query, 
  where, 
  limit,
  getDoc,
  setDoc,
  Timestamp
} from 'firebase/firestore';
import { db } from '../firebase';
import Big from 'big.js';

/**
 * 🛠️ ATOMIC ACCOUNTING & TRANSACTION SERVICE (المهمة العلاجية الثانية)
 * Guarantees 'All or Nothing' transactional consistency across Sales, Purchases, 
 * Inventory, General Ledger (GL), and Front-Facing Vaults using unified Firestore Write Batches.
 */
export class AtomicAccountingService {

  /**
   * Determines whether an account is credit-normal (Liabilities 2xxx, Equity 3xxx, Revenues 4xxx)
   */
  private static isCreditNormalAccount(accountNumber: string, defaultType?: string): boolean {
    const cleanNum = String(accountNumber || '').trim();
    return (
      cleanNum.startsWith('2') ||
      cleanNum.startsWith('3') ||
      cleanNum.startsWith('4') ||
      defaultType === 'liability' ||
      defaultType === 'equity' ||
      defaultType === 'revenue'
    );
  }

  /**
   * Helper to ensure GL account is resolved using deterministic tenant-isolated IDs
   * and added to the batch if newly created.
   */
  private static async getOrCreateGLAccountRef(
    ownerId: string,
    accountNumber: string,
    defaultName: string,
    defaultType: string,
    batch: any
  ) {
    const deterministicId = `${ownerId}_${accountNumber}`;
    const directRef = doc(db, 'accounts', deterministicId);
    const directSnap = await getDoc(directRef);
    if (directSnap.exists()) {
      return directRef;
    }

    const q = query(
      collection(db, 'accounts'),
      where('ownerId', '==', ownerId),
      where('accountNumber', '==', accountNumber),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const d = snap.docs[0];
      return doc(db, 'accounts', d.id);
    }

    // Account does not exist, pre-allocate deterministic doc ref and add set operation to the batch
    batch.set(directRef, {
      id: deterministicId,
      ownerId,
      accountNumber,
      code: accountNumber,
      accountName: defaultName,
      name: defaultName,
      type: defaultType,
      balance: 0,
      totalDebit: 0,
      totalCredit: 0,
      currency: 'YER',
      createdAt: serverTimestamp()
    }, { merge: true });
    return directRef;
  }

  /**
   * 1. 🛒 ATOMIC SALE WRITE PATHWAY (مسار المبيعات المتكامل والذري)
   * Saves:
   *  - Sales document
   *  - Inventory stock decrements
   *  - Transaction document
   *  - GL Journal Entry
   *  - GL Account Balance updates
   *  - Front-Facing Vaults, CustomBoxes, and Multi-Currency Cash Desks sync
   * ALL in a single Write Batch to ensure 100% financial matching.
   */
  static async saveAtomicSale(params: {
    ownerId: string;
    storeId: string;
    sellerId: string;
    sellerName: string;
    customerName: string;
    items: Array<{
      id: string;
      name: string;
      quantity: number;
      price: number;
      cost: number;
      discount: number;
    }>;
    total: number;
    profit: number;
    paymentMethod: 'cash' | 'debt' | 'wallet' | string;
    currency: string;
    exchangeRate: number;
    notes?: string;
    isReturn?: boolean;
    forceNetworkFailureSim?: boolean; // For simulation testing
  }) {
    const {
      ownerId,
      storeId,
      sellerId,
      sellerName,
      customerName,
      items,
      total,
      profit,
      paymentMethod,
      currency,
      exchangeRate,
      notes = '',
      isReturn = false,
      forceNetworkFailureSim = false
    } = params;

    const normCurrency = (currency || 'YER').trim().toUpperCase();
    const safeRate = normCurrency === 'YER' ? 1 : (Number(exchangeRate) > 0 ? Number(exchangeRate) : 1);

    console.log(`⚡ [Atomic Sale] Starting atomic write batch for sale. Total: ${total} ${normCurrency}. IsReturn: ${isReturn}`);

    const batch = writeBatch(db);

    // Pre-allocate document references
    const saleCol = isReturn ? 'returns' : 'sales';
    const saleRef = doc(collection(db, saleCol));
    const transactionRef = doc(collection(db, 'transactions'));
    const journalRef = doc(collection(db, 'journalEntries'));

    // Step 1: Write Sale Document
    const saleDocPayload = {
      ownerId,
      storeId,
      items,
      total,
      profit,
      paymentMethod,
      currency: normCurrency,
      exchangeRate: safeRate,
      customerName,
      notes,
      sellerId,
      sellerName,
      type: isReturn ? 'return' : 'sale',
      createdAt: serverTimestamp(),
      clientCreatedAt: new Date().toISOString(),
      syncedAt: serverTimestamp(),
      lastTransactionId: saleRef.id
    };
    batch.set(saleRef, saleDocPayload);

    // Step 2: Update Inventory Stock
    for (const item of items) {
      if (!item.id || item.id === 'manual') continue;
      const invRef = doc(db, 'inventory', item.id);
      
      // Stock goes UP for return, DOWN for sale
      const stockChange = isReturn ? item.quantity : -item.quantity;
      batch.update(invRef, {
        stock: increment(stockChange),
        updatedAt: serverTimestamp()
      });
    }

    // Step 3: Write Transaction Document (Cashier / Expense log)
    batch.set(transactionRef, {
      ownerId,
      storeId,
      type: isReturn ? 'expense' : 'income',
      amount: total,
      currency: normCurrency,
      exchangeRate: safeRate,
      category: isReturn ? 'sale_return' : 'sale',
      description: `${isReturn ? 'مرتجع مبيعات' : 'مبيعات نقدية'}: فاتورة #${saleRef.id.slice(-8)} للعميل ${customerName}`,
      boxId: paymentMethod === 'debt' ? 'RECEIVABLES' : 'CASH_BOX',
      createdAt: serverTimestamp()
    });

    // Step 4: Resolve GL Accounts inside the batch (pre-fetching and pre-allocating)
    const cashAccRef = await this.getOrCreateGLAccountRef(ownerId, '1101', 'الصندوق / البنك', 'asset', batch);
    const revenuesAccRef = await this.getOrCreateGLAccountRef(ownerId, '4101', 'إيرادات المبيعات', 'revenue', batch);
    const receivablesAccRef = await this.getOrCreateGLAccountRef(ownerId, '1103', 'ذمم مدينة - العملاء', 'asset', batch);
    const inventoryAccRef = await this.getOrCreateGLAccountRef(ownerId, '1104', 'المخازن', 'asset', batch);
    const cogsAccRef = await this.getOrCreateGLAccountRef(ownerId, '5101', 'تكلفة المبيعات', 'expense', batch);

    // Step 5: Construct Double-Entry Journal Lines
    const totalCost = items.reduce((sum, item) => sum + (item.cost * item.quantity), 0);
    const isDebt = paymentMethod === 'debt' || paymentMethod === 'credit';
    
    const ledgerLines: Array<{
      accountId: string;
      accountNumber: string;
      accountType: string;
      accountName: string;
      debit: number;
      credit: number;
      currency: string;
      exchangeRate: number;
    }> = [];

    if (isReturn) {
      if (isDebt) {
        ledgerLines.push({ accountId: revenuesAccRef.id, accountNumber: '4101', accountType: 'revenue', accountName: 'إيرادات المبيعات', debit: total, credit: 0, currency: normCurrency, exchangeRate: safeRate });
        ledgerLines.push({ accountId: receivablesAccRef.id, accountNumber: '1103', accountType: 'asset', accountName: 'ذمم مدينة - العملاء', debit: 0, credit: total, currency: normCurrency, exchangeRate: safeRate });
      } else {
        ledgerLines.push({ accountId: revenuesAccRef.id, accountNumber: '4101', accountType: 'revenue', accountName: 'إيرادات المبيعات', debit: total, credit: 0, currency: normCurrency, exchangeRate: safeRate });
        ledgerLines.push({ accountId: cashAccRef.id, accountNumber: '1101', accountType: 'asset', accountName: 'الصندوق / البنك', debit: 0, credit: total, currency: normCurrency, exchangeRate: safeRate });
      }

      if (totalCost > 0) {
        ledgerLines.push({ accountId: inventoryAccRef.id, accountNumber: '1104', accountType: 'asset', accountName: 'المخازن', debit: totalCost, credit: 0, currency: normCurrency, exchangeRate: safeRate });
        ledgerLines.push({ accountId: cogsAccRef.id, accountNumber: '5101', accountType: 'expense', accountName: 'تكلفة المبيعات', debit: 0, credit: totalCost, currency: normCurrency, exchangeRate: safeRate });
      }
    } else {
      if (isDebt) {
        ledgerLines.push({ accountId: receivablesAccRef.id, accountNumber: '1103', accountType: 'asset', accountName: 'ذمم مدينة - العملاء', debit: total, credit: 0, currency: normCurrency, exchangeRate: safeRate });
        ledgerLines.push({ accountId: revenuesAccRef.id, accountNumber: '4101', accountType: 'revenue', accountName: 'إيرادات المبيعات', debit: 0, credit: total, currency: normCurrency, exchangeRate: safeRate });
      } else {
        ledgerLines.push({ accountId: cashAccRef.id, accountNumber: '1101', accountType: 'asset', accountName: 'الصندوق / البنك', debit: total, credit: 0, currency: normCurrency, exchangeRate: safeRate });
        ledgerLines.push({ accountId: revenuesAccRef.id, accountNumber: '4101', accountType: 'revenue', accountName: 'إيرادات المبيعات', debit: 0, credit: total, currency: normCurrency, exchangeRate: safeRate });
      }

      if (totalCost > 0) {
        ledgerLines.push({ accountId: cogsAccRef.id, accountNumber: '5101', accountType: 'expense', accountName: 'تكلفة المبيعات', debit: totalCost, credit: 0, currency: normCurrency, exchangeRate: safeRate });
        ledgerLines.push({ accountId: inventoryAccRef.id, accountNumber: '1104', accountType: 'asset', accountName: 'المخازن', debit: 0, credit: totalCost, currency: normCurrency, exchangeRate: safeRate });
      }
    }

    // Step 6: Write GL Journal Entry Document
    batch.set(journalRef, {
      ownerId,
      date: serverTimestamp(),
      description: `${isReturn ? 'مرتجع مبيعات' : 'مبيعات'} - فاتورة #${saleRef.id.slice(-8)}`,
      reference: saleRef.id,
      items: ledgerLines,
      createdAt: serverTimestamp()
    });

    // Step 7: Apply GL Account Balances Changes and Vault Synchronization (All inside the SAME batch)
    for (const line of ledgerLines) {
      const lineAccRef = doc(db, 'accounts', line.accountId);
      const isCreditNormal = this.isCreditNormalAccount(line.accountNumber, line.accountType);
      const debitBig = new Big(line.debit || 0);
      const creditBig = new Big(line.credit || 0);
      const nativeChangeBig = isCreditNormal ? creditBig.minus(debitBig) : debitBig.minus(creditBig);
      const nativeBalanceChange = parseFloat(nativeChangeBig.round(2, Big.roundHalfUp).toString());
      const baseBalanceChangeYER = parseFloat(nativeChangeBig.times(safeRate).round(2, Big.roundHalfUp).toString());

      batch.set(lineAccRef, {
        balance: increment(baseBalanceChangeYER),
        totalDebit: increment(parseFloat(debitBig.times(safeRate).round(2, Big.roundHalfUp).toString())),
        totalCredit: increment(parseFloat(creditBig.times(safeRate).round(2, Big.roundHalfUp).toString())),
        updatedAt: serverTimestamp()
      }, { merge: true });

      // Synchronize Vaults & Cash Desks inside the batch
      const nameLower = (line.accountName || '').toLowerCase();
      let vaultId = '';
      let boxId = '';
      let boxName = '';

      if (nameLower.includes('صندوق') || nameLower.includes('كاش') || nameLower.includes('cash')) {
        vaultId = 'v1';
        boxId = 'CASH_BOX';
        boxName = 'صندوق النقد الرئيسي (الكاش)';
      } else if (nameLower.includes('بنك') || nameLower.includes('bank') || nameLower.includes('شبكة')) {
        vaultId = 'v2';
        boxId = 'v2';
        boxName = 'حساب البنك والشبكات المالي';
      }

      if (vaultId) {
        const rootVDocRef = doc(db, 'vaults', `${ownerId}-${vaultId}`);
        batch.set(rootVDocRef, {
          id: vaultId,
          name: boxName,
          balance: increment(baseBalanceChangeYER),
          ownerId,
          storeId,
          updatedAt: serverTimestamp()
        }, { merge: true });

        const storeVDocRef = doc(db, 'stores', storeId || ownerId, 'vaults', vaultId);
        batch.set(storeVDocRef, {
          balance: increment(baseBalanceChangeYER),
          updatedAt: serverTimestamp()
        }, { merge: true });
      }

      if (boxId) {
        const customRef = doc(db, 'stores', ownerId, 'customBoxes', boxId);
        batch.set(customRef, {
          id: boxId,
          boxName: boxName,
          balance: increment(baseBalanceChangeYER),
          [`balances.${normCurrency}`]: increment(nativeBalanceChange),
          ownerId,
          updatedAt: serverTimestamp()
        }, { merge: true });

        if (boxId === 'CASH_BOX' && (normCurrency === 'YER' || normCurrency === 'SAR' || normCurrency === 'USD')) {
          const deskKey = normCurrency.toLowerCase();
          const deskRef = doc(db, 'cash_desks', `${ownerId}_cash_desk_${deskKey}`);
          batch.set(deskRef, {
            id: `${ownerId}_cash_desk_${deskKey}`,
            ownerId,
            shopId: storeId || ownerId,
            currency: normCurrency,
            balance: increment(nativeBalanceChange),
            updatedAt: serverTimestamp()
          }, { merge: true });
        }
      }
    }

    // Step 8: Network Failure Simulation (For Testing)
    if (forceNetworkFailureSim) {
      console.warn("⚠️ [Simulation] Intentionally throwing simulated network offline failure before commit!");
      throw new Error("خطأ اتصال بالشبكة (محاكاة): فشل إرسال حزمة مبيعات متكاملة لـ Firestore. تم إلغاء كامل المعاملة بالتراجع.");
    }

    // Commit ALL 100% atomically
    await batch.commit();
    console.log(`✅ [Atomic Sale] Batch committed successfully. SaleId: ${saleRef.id}`);
    
    return {
      success: true,
      saleId: saleRef.id,
      journalId: journalRef.id,
      transactionId: transactionRef.id
    };
  }

  /**
   * 2. 📦 ATOMIC PURCHASE WRITE PATHWAY (مسار المشتريات المتكامل والذري)
   * Saves:
   *  - Purchases/Expenses document
   *  - Inventory stock increments (or decrements if purchase return)
   *  - Transaction document
   *  - GL Journal Entry
   *  - GL Account Balance updates
   *  - Front-Facing Vaults, CustomBoxes, and Multi-Currency Cash Desks sync
   * ALL in a single Write Batch to ensure 100% financial matching.
   */
  static async saveAtomicPurchase(params: {
    ownerId: string;
    storeId: string;
    supplierId: string;
    supplierName: string;
    items: Array<{
      id: string;
      name: string;
      quantity: number;
      price: number; // buy price
    }>;
    total: number;
    paymentMethod: 'cash' | 'credit' | 'debt' | string;
    currency: string;
    exchangeRate: number;
    notes?: string;
    isReturn?: boolean;
    forceNetworkFailureSim?: boolean; // For simulation testing
  }) {
    const {
      ownerId,
      storeId,
      supplierId,
      supplierName,
      items,
      total,
      paymentMethod,
      currency,
      exchangeRate,
      notes = '',
      isReturn = false,
      forceNetworkFailureSim = false
    } = params;

    const normCurrency = (currency || 'YER').trim().toUpperCase();
    const safeRate = normCurrency === 'YER' ? 1 : (Number(exchangeRate) > 0 ? Number(exchangeRate) : 1);

    console.log(`⚡ [Atomic Purchase] Starting atomic write batch for purchase. Total: ${total} ${normCurrency}. IsReturn: ${isReturn}`);

    const batch = writeBatch(db);

    // Pre-allocate document references
    const purchaseCol = isReturn ? 'purchase_returns' : 'purchases';
    const purchaseRef = doc(collection(db, purchaseCol));
    const transactionRef = doc(collection(db, 'transactions'));
    const journalRef = doc(collection(db, 'journalEntries'));

    // Step 1: Write Purchase Document
    const purchaseDocPayload = {
      ownerId,
      storeId,
      items,
      total,
      paymentMethod,
      currency: normCurrency,
      exchangeRate: safeRate,
      supplierId,
      supplierName,
      notes,
      type: isReturn ? 'purchase_return' : 'purchase',
      createdAt: serverTimestamp(),
      lastTransactionId: purchaseRef.id
    };
    batch.set(purchaseRef, purchaseDocPayload);

    // Step 2: Update Inventory Stock & Last Buy Price
    for (const item of items) {
      if (!item.id || item.id === 'manual') continue;
      const invRef = doc(db, 'inventory', item.id);
      
      // Stock goes DOWN for purchase return, UP for normal purchase
      const stockChange = isReturn ? -item.quantity : item.quantity;
      batch.update(invRef, {
        stock: increment(stockChange),
        lastBuyPrice: item.price,
        updatedAt: serverTimestamp()
      });
    }

    // Step 3: Write Transaction Document
    batch.set(transactionRef, {
      ownerId,
      storeId,
      type: isReturn ? 'income' : 'expense',
      amount: total,
      currency: normCurrency,
      exchangeRate: safeRate,
      category: isReturn ? 'purchase_return' : 'purchase',
      description: `${isReturn ? 'مرتجع مشتريات' : 'مشتريات بضاعة'}: مستند #${purchaseRef.id.slice(-8)} للمورد ${supplierName}`,
      boxId: paymentMethod === 'credit' ? 'PAYABLES' : 'CASH_BOX',
      createdAt: serverTimestamp()
    });

    // Step 4: Resolve GL Accounts inside the batch (pre-fetching and pre-allocating)
    const cashAccRef = await this.getOrCreateGLAccountRef(ownerId, '1101', 'الصندوق / البنك', 'asset', batch);
    const payablesAccRef = await this.getOrCreateGLAccountRef(ownerId, '2101', 'ذمم دائنة - الموردين', 'liability', batch);
    const inventoryAccRef = await this.getOrCreateGLAccountRef(ownerId, '1104', 'المخازن', 'asset', batch);

    // Step 5: Construct Double-Entry Journal Lines
    const isDebt = paymentMethod === 'credit' || paymentMethod === 'debt' || paymentMethod === 'on-credit';
    const ledgerLines: Array<{
      accountId: string;
      accountNumber: string;
      accountType: string;
      accountName: string;
      debit: number;
      credit: number;
      currency: string;
      exchangeRate: number;
    }> = [];

    if (isReturn) {
      if (isDebt) {
        ledgerLines.push({ accountId: payablesAccRef.id, accountNumber: '2101', accountType: 'liability', accountName: 'ذمم دائنة - الموردين', debit: total, credit: 0, currency: normCurrency, exchangeRate: safeRate });
        ledgerLines.push({ accountId: inventoryAccRef.id, accountNumber: '1104', accountType: 'asset', accountName: 'المخازن', debit: 0, credit: total, currency: normCurrency, exchangeRate: safeRate });
      } else {
        ledgerLines.push({ accountId: cashAccRef.id, accountNumber: '1101', accountType: 'asset', accountName: 'الصندوق / البنك', debit: total, credit: 0, currency: normCurrency, exchangeRate: safeRate });
        ledgerLines.push({ accountId: inventoryAccRef.id, accountNumber: '1104', accountType: 'asset', accountName: 'المخازن', debit: 0, credit: total, currency: normCurrency, exchangeRate: safeRate });
      }
    } else {
      if (isDebt) {
        ledgerLines.push({ accountId: inventoryAccRef.id, accountNumber: '1104', accountType: 'asset', accountName: 'المخازن', debit: total, credit: 0, currency: normCurrency, exchangeRate: safeRate });
        ledgerLines.push({ accountId: payablesAccRef.id, accountNumber: '2101', accountType: 'liability', accountName: 'ذمم دائنة - الموردين', debit: 0, credit: total, currency: normCurrency, exchangeRate: safeRate });
      } else {
        ledgerLines.push({ accountId: inventoryAccRef.id, accountNumber: '1104', accountType: 'asset', accountName: 'المخازن', debit: total, credit: 0, currency: normCurrency, exchangeRate: safeRate });
        ledgerLines.push({ accountId: cashAccRef.id, accountNumber: '1101', accountType: 'asset', accountName: 'الصندوق / البنك', debit: 0, credit: total, currency: normCurrency, exchangeRate: safeRate });
      }
    }

    // Step 6: Write GL Journal Entry Document
    batch.set(journalRef, {
      ownerId,
      date: serverTimestamp(),
      description: `${isReturn ? 'مرتجع مشتريات' : 'مشتريات'} - مستند #${purchaseRef.id.slice(-8)}`,
      reference: purchaseRef.id,
      items: ledgerLines,
      createdAt: serverTimestamp()
    });

    // Step 7: Apply GL Account Balances Changes and Vault Synchronization (All inside the SAME batch)
    for (const line of ledgerLines) {
      const lineAccRef = doc(db, 'accounts', line.accountId);
      const isCreditNormal = this.isCreditNormalAccount(line.accountNumber, line.accountType);
      const debitBig = new Big(line.debit || 0);
      const creditBig = new Big(line.credit || 0);
      const nativeChangeBig = isCreditNormal ? creditBig.minus(debitBig) : debitBig.minus(creditBig);
      const nativeBalanceChange = parseFloat(nativeChangeBig.round(2, Big.roundHalfUp).toString());
      const baseBalanceChangeYER = parseFloat(nativeChangeBig.times(safeRate).round(2, Big.roundHalfUp).toString());

      batch.set(lineAccRef, {
        balance: increment(baseBalanceChangeYER),
        totalDebit: increment(parseFloat(debitBig.times(safeRate).round(2, Big.roundHalfUp).toString())),
        totalCredit: increment(parseFloat(creditBig.times(safeRate).round(2, Big.roundHalfUp).toString())),
        updatedAt: serverTimestamp()
      }, { merge: true });

      // Synchronize Vaults & Cash Desks inside the batch
      const nameLower = (line.accountName || '').toLowerCase();
      let vaultId = '';
      let boxId = '';
      let boxName = '';

      if (nameLower.includes('صندوق') || nameLower.includes('كاش') || nameLower.includes('cash')) {
        vaultId = 'v1';
        boxId = 'CASH_BOX';
        boxName = 'صندوق النقد الرئيسي (الكاش)';
      } else if (nameLower.includes('بنك') || nameLower.includes('bank') || nameLower.includes('شبكة')) {
        vaultId = 'v2';
        boxId = 'v2';
        boxName = 'حساب البنك والشبكات المالي';
      }

      if (vaultId) {
        const rootVDocRef = doc(db, 'vaults', `${ownerId}-${vaultId}`);
        batch.set(rootVDocRef, {
          id: vaultId,
          name: boxName,
          balance: increment(baseBalanceChangeYER),
          ownerId,
          storeId,
          updatedAt: serverTimestamp()
        }, { merge: true });

        const storeVDocRef = doc(db, 'stores', storeId || ownerId, 'vaults', vaultId);
        batch.set(storeVDocRef, {
          balance: increment(baseBalanceChangeYER),
          updatedAt: serverTimestamp()
        }, { merge: true });
      }

      if (boxId) {
        const customRef = doc(db, 'stores', ownerId, 'customBoxes', boxId);
        batch.set(customRef, {
          id: boxId,
          boxName: boxName,
          balance: increment(baseBalanceChangeYER),
          [`balances.${normCurrency}`]: increment(nativeBalanceChange),
          ownerId,
          updatedAt: serverTimestamp()
        }, { merge: true });

        if (boxId === 'CASH_BOX' && (normCurrency === 'YER' || normCurrency === 'SAR' || normCurrency === 'USD')) {
          const deskKey = normCurrency.toLowerCase();
          const deskRef = doc(db, 'cash_desks', `${ownerId}_cash_desk_${deskKey}`);
          batch.set(deskRef, {
            id: `${ownerId}_cash_desk_${deskKey}`,
            ownerId,
            shopId: storeId || ownerId,
            currency: normCurrency,
            balance: increment(nativeBalanceChange),
            updatedAt: serverTimestamp()
          }, { merge: true });
        }
      }
    }

    // Step 8: Network Failure Simulation (For Testing)
    if (forceNetworkFailureSim) {
      console.warn("⚠️ [Simulation] Intentionally throwing simulated network offline failure before commit!");
      throw new Error("خطأ اتصال بالشبكة (محاكاة): فشل إرسال حزمة مشتريات متكاملة لـ Firestore. تم إلغاء كامل المعاملة بالتراجع.");
    }

    // Commit ALL 100% atomically
    await batch.commit();
    console.log(`✅ [Atomic Purchase] Batch committed successfully. PurchaseId: ${purchaseRef.id}`);
    
    return {
      success: true,
      purchaseId: purchaseRef.id,
      journalId: journalRef.id,
      transactionId: transactionRef.id
    };
  }
}

import { db } from '../firebase';
import { ensureAndGetAccount } from './PurchasesManagerService';
import { AutomatedJournalEngine } from './AutomatedJournalEngine';
import Big from 'big.js';

/**
 * MISSION 4 CORE FUNCTION - MAINTENANCE DOUBLE-ENTRY POSTING MODULE
 * DEBIT (مدين): Cash/Vault Account (Code: 1101) or Accounts Receivable (ذمم العملاء - Code: 1200)
 * CREDIT (دائن): Maintenance Revenue Account (إيرادات الصيانة - Code: 4200)
 * DEBIT (مدين): Engineer Commission Expense (مصاريف العمولات - Code: 5105) (if applicable)
 * CREDIT (دائن): Cash/Vault Account (Code: 1101) or Engineer Commission Liability/Accrued (Code: 1155)
 */
export const postMaintenanceToLedger = async (ticketData: any) => {
  const {
    ownerId,
    storeId,
    total,
    paidNow,
    debtAdded,
    advancePayment,
    paymentMethod,
    isPaid,
    engineerCommission, // amount or percentage
    engineerName,
    ticketNumber,
    customerName,
    skipVaultSync
  } = ticketData;

  if (!ownerId) {
    throw new Error("Missing ownerId in maintenance ledger transaction");
  }

  const hasExplicitSettlement = paidNow !== undefined || debtAdded !== undefined;
  const rawTotalBig = new Big(parseFloat(total) || 0);
  const advAmtBig = new Big(parseFloat(advancePayment) || 0);
  const netAfterAdvance = Math.max(0, parseFloat(rawTotalBig.minus(advAmtBig).round(2).toString()));

  const effectivePaidNow = hasExplicitSettlement
    ? Math.max(0, parseFloat(new Big(parseFloat(paidNow) || 0).round(2).toString()))
    : (isPaid ? netAfterAdvance : 0);
  const effectiveDebtAdded = hasExplicitSettlement
    ? Math.max(0, parseFloat(new Big(parseFloat(debtAdded) || 0).round(2).toString()))
    : (isPaid ? 0 : netAfterAdvance);

  const settlementTotal = parseFloat(new Big(effectivePaidNow).plus(effectiveDebtAdded).round(2).toString());
  const commissionAmt = Math.max(0, parseFloat(new Big(parseFloat(engineerCommission) || 0).round(2).toString()));

  if (settlementTotal <= 0 && commissionAmt <= 0) {
    return { success: true, bypassed: true };
  }

  // 1. Resolve Accounts
  const cashAcc = await ensureAndGetAccount(ownerId, '1101', 'حساب الصندوق والطوارئ بالتجزئة', 'asset');
  const bankAcc = await ensureAndGetAccount(ownerId, '1102', 'أرصدة لدى البنوك والشبكات', 'asset');
  const receivablesAcc = await ensureAndGetAccount(ownerId, '1200', 'ذمم العملاء والزبائن - مدينون', 'asset');
  const revenueAcc = await ensureAndGetAccount(ownerId, '4200', 'حساب إيرادات صيانة وتجهيز الهواتف', 'revenue');

  const entries: any[] = [];

  if (effectivePaidNow > 0) {
    const activeReceiptAcc = paymentMethod === 'bank' ? bankAcc : cashAcc;
    entries.push({
      accountId: activeReceiptAcc.id,
      accountName: activeReceiptAcc.accountName,
      debit: effectivePaidNow,
      credit: 0
    });
  }

  if (effectiveDebtAdded > 0) {
    entries.push({
      accountId: receivablesAcc.id,
      accountName: receivablesAcc.accountName,
      debit: effectiveDebtAdded,
      credit: 0
    });
  }

  if (settlementTotal > 0) {
    entries.push({
      accountId: revenueAcc.id,
      accountName: revenueAcc.accountName,
      debit: 0,
      credit: settlementTotal
    });
  }

  // 2. Post commission if any exists
  if (commissionAmt > 0) {
    const commissionExpenseAcc = await ensureAndGetAccount(
      ownerId, 
      '5105', 
      'حساب مصاريف عمولات المهندسين', 
      'expense'
    );
    entries.push({
      accountId: commissionExpenseAcc.id,
      accountName: commissionExpenseAcc.accountName,
      debit: commissionAmt,
      credit: 0
    });
    entries.push({
      accountId: cashAcc.id,
      accountName: cashAcc.accountName,
      debit: 0,
      credit: commissionAmt
    });
  }

  const description = `صيانة كرت #${ticketNumber || 'NEW'} للعميل: ${customerName || 'عام'} ${engineerName ? `بإشراف المهندس: ${engineerName}` : ''}`;
  const reference = ticketNumber ? `MNT-${ticketNumber}` : `MNT-${Date.now()}`;

  await AutomatedJournalEngine.postAutomatedJournal({
    ownerId,
    storeId,
    skipVaultSync,
    sourceModule: 'maintenance',
    description,
    reference,
    lines: entries,
    metadata: { engineerName, customerName, paidNow: effectivePaidNow, debtAdded: effectiveDebtAdded }
  });

  return { success: true, reference };
};

/**
 * MISSION 4 CORE FUNCTION - PETTY CASH & ADMINISTRATIVE EXPENSES & SALARIES
 * DEBIT (مدين): Admin, General expenses & salary accounts (Code: 5200)
 * CREDIT (دائن): Cash/Vault Account (Code: 1101)
 */
export const postPettyCashOrSalaryToLedger = async (transactionData: any) => {
  const {
    ownerId,
    amount,
    type, // 'salary' | 'expense' | 'petty-cash'
    description: userMsg,
    recipientName,
    voucherNumber
  } = transactionData;

  if (!ownerId) {
    throw new Error("Missing ownerId in petty cash ledger transaction");
  }

  const amt = parseFloat(new Big(parseFloat(amount) || 0).round(2).toString());
  if (amt <= 0) return { success: true, bypassed: true };

  const cashAcc = await ensureAndGetAccount(ownerId, '1101', 'حساب الصندوق والطوارئ بالتجزئة', 'asset');
  const expenseAcc = await ensureAndGetAccount(
    ownerId, 
    '5200', 
    'المصاريف التشغيلية والإدارية والرواتب', 
    'expense'
  );

  const entries = [
    {
      accountId: expenseAcc.id,
      accountName: expenseAcc.accountName,
      debit: amt,
      credit: 0
    },
    {
      accountId: cashAcc.id,
      accountName: cashAcc.accountName,
      debit: 0,
      credit: amt
    }
  ];

  const typeDesc = type === 'salary' ? 'صرف مرتبات وأجور' : 'مصروفات نقدية نثريات وإدارية';
  const description = `${typeDesc} ${recipientName ? `للمستفيد: ${recipientName}` : ''} - ${userMsg || ''}`;
  const reference = voucherNumber || `EXP-${Date.now()}`;

  await AutomatedJournalEngine.postAutomatedJournal({
    ownerId,
    sourceModule: 'payroll_deduction',
    description,
    reference,
    lines: entries,
    metadata: { employeeName: recipientName }
  });

  return { success: true, reference };
};

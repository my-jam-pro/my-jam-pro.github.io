/**
 * 💵 multiCurrencyCashDeskService.ts
 * -------------------------------------------------------------------------
 * محرك الرقابة النقدية الذكية وتعدد صناديق العملات (Multi-Currency Cash Desks)
 * - 3 صناديق نقدية مستقلة ومعزولة لكل عملة (ريال يمني، ريال سعودي، دولار)
 * - ربط الصناديق بسلال البيع، المشتريات، سندات القبض والصرف، وسندات المرتجع
 * - فرز تلقائي للمبالغ عند السداد (أحادي أو مختلط) وتوجيهها للصناديق فورياً
 * - تثبيت سعر الصرف لحظياً واحتساب وقيد فروقات العملة آلياً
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
  increment,
  writeBatch,
  Unsubscribe
} from 'firebase/firestore';
import { db } from '../firebase';
import { 
  MultiCurrencyCashDesk, 
  CashDeskLedgerEntry, 
  MultiCurrencyPaymentSplit,
  FxVarianceRecord 
} from '../types';
import { accountingService } from './accountingService';

export const OFFICIAL_EXCHANGE_RATES = {
  SAR_TO_YER: 400, // 1 SAR = 400 YER (سعر السوق المرجعي)
  USD_TO_YER: 1600, // 1 USD = 1600 YER
  USD_TO_SAR: 4.0
};

export const CANONICAL_DESK_KEYS = {
  YER: 'cash_desk_yer',
  SAR: 'cash_desk_sar',
  USD: 'cash_desk_usd'
} as const;

/**
 * تهيئة الصناديق النقدية الثلاثة المعزولة للمحل
 */
export async function ensureMultiCurrencyDesks(ownerId: string, shopId: string = ''): Promise<{
  yer: MultiCurrencyCashDesk;
  sar: MultiCurrencyCashDesk;
  usd: MultiCurrencyCashDesk;
}> {
  if (!ownerId) throw new Error('ownerId is required');

  const desksRef = collection(db, 'cash_desks');
  const deskSpecs: Array<Omit<MultiCurrencyCashDesk, 'createdAt' | 'updatedAt'>> = [
    {
      id: `${ownerId}_cash_desk_yer`,
      ownerId,
      shopId,
      name: 'صندوق النقدية - ريال يمني (YER)',
      currency: 'YER',
      balance: 0,
      code: '1101_YER',
      isDefault: true
    },
    {
      id: `${ownerId}_cash_desk_sar`,
      ownerId,
      shopId,
      name: 'صندوق النقدية - ريال سعودي (SAR)',
      currency: 'SAR',
      balance: 0,
      code: '1101_SAR',
      isDefault: false
    },
    {
      id: `${ownerId}_cash_desk_usd`,
      ownerId,
      shopId,
      name: 'صندوق النقدية - دولار أمريكي (USD)',
      currency: 'USD',
      balance: 0,
      code: '1101_USD',
      isDefault: false
    }
  ];

  const results: any = {};

  for (const spec of deskSpecs) {
    const docRef = doc(desksRef, spec.id);
    const snap = await getDoc(docRef);
    if (!snap.exists()) {
      const newDesk = {
        ...spec,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };
      await setDoc(docRef, newDesk);
      results[spec.currency.toLowerCase()] = newDesk;
    } else {
      results[spec.currency.toLowerCase()] = { id: snap.id, ...snap.data() };
    }
  }

  return {
    yer: results.yer,
    sar: results.sar,
    usd: results.usd
  };
}

/**
 * الاشتراك الحي برصيد صناديق العملات الثلاثة
 */
export function subscribeToMultiCurrencyDesks(
  ownerId: string, 
  callback: (desks: MultiCurrencyCashDesk[]) => void
): Unsubscribe {
  if (!ownerId) return () => {};

  const q = query(
    collection(db, 'cash_desks'),
    where('ownerId', '==', ownerId)
  );

  return onSnapshot(q, (snapshot) => {
    if (snapshot.empty) {
      // Auto bootstrap if empty
      ensureMultiCurrencyDesks(ownerId).catch(console.warn);
      callback([]);
      return;
    }
    const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as MultiCurrencyCashDesk));
    callback(list);
  }, (err) => {
    console.warn('Error in subscribeToMultiCurrencyDesks:', err);
  });
}

/**
 * تسجيل حركة مالية (قبض أو صرف) على صندوق عملة محدد وتحديث الرصيد والخزينة فوراً وبذرية تامة
 */
export async function recordCashDeskMovement(params: {
  ownerId: string;
  shopId?: string;
  currency: 'YER' | 'SAR' | 'USD';
  amount: number;
  type: 'inflow' | 'outflow';
  sourceType: CashDeskLedgerEntry['sourceType'];
  referenceId: string;
  exchangeRate?: number;
  notes?: string;
  performedBy?: string;
}): Promise<void> {
  const { ownerId, shopId = '', currency, amount, type, sourceType, referenceId, exchangeRate, notes, performedBy = 'كاشير' } = params;
  if (!ownerId || amount === 0) return;

  const deskId = `${ownerId}_cash_desk_${currency.toLowerCase()}`;
  const deskDocRef = doc(db, 'cash_desks', deskId);

  // Check if desk exists, bootstrap if needed, and read accurate balance
  let snap = await getDoc(deskDocRef);
  if (!snap.exists()) {
    await ensureMultiCurrencyDesks(ownerId, shopId);
    snap = await getDoc(deskDocRef);
  }

  const currentBalance = snap.exists() ? (Number(snap.data().balance) || 0) : 0;
  const cleanAmount = Math.round(Math.abs(Number(amount) || 0) * 100) / 100;
  const delta = type === 'inflow' ? cleanAmount : -cleanAmount;

  const defaultRate =
    currency === 'YER'
      ? 1
      : currency === 'SAR'
      ? OFFICIAL_EXCHANGE_RATES.SAR_TO_YER
      : OFFICIAL_EXCHANGE_RATES.USD_TO_YER;
  const safeRate = currency === 'YER' ? 1 : (Number(exchangeRate) > 0 ? Number(exchangeRate) : defaultRate);
  const baseDeltaYER = Math.round(delta * safeRate * 100) / 100;

  const batch = writeBatch(db);

  // 1. تحديث رصيد صندوق العملة المخصص
  batch.set(deskDocRef, {
    id: deskId,
    ownerId,
    shopId: shopId || ownerId,
    currency,
    balance: increment(delta),
    updatedAt: serverTimestamp()
  }, { merge: true });

  // 2. مزامنة صندوق النقد الرئيسي للمتجر (customBoxes/CASH_BOX) والخزينة (vaults) لمنع انشطار الأرصدة
  const customBoxRef = doc(db, 'stores', ownerId, 'customBoxes', 'CASH_BOX');
  batch.set(customBoxRef, {
    id: 'CASH_BOX',
    boxName: 'صندوق النقد الرئيسي (الكاش)',
    type: 'cash',
    ownerId,
    balance: increment(baseDeltaYER),
    [`balances.${currency}`]: increment(delta),
    updatedAt: serverTimestamp()
  }, { merge: true });

  const rootVaultRef = doc(db, 'vaults', `${ownerId}-v1`);
  batch.set(rootVaultRef, {
    id: 'v1',
    name: 'صندوق النقد الرئيسي (الكاش)',
    ownerId,
    storeId: shopId || ownerId,
    balance: increment(baseDeltaYER),
    updatedAt: serverTimestamp()
  }, { merge: true });

  // 3. تسجيل قيد الحركة في سجل الصناديق المستقل (Cash Desk Ledger)
  const ledgerDocRef = doc(collection(db, 'cash_desk_ledger'));
  const entry: CashDeskLedgerEntry = {
    id: ledgerDocRef.id,
    ownerId,
    shopId,
    cashDeskId: deskId,
    currency,
    amount: cleanAmount,
    balanceAfter: Math.round((currentBalance + delta) * 100) / 100,
    type,
    sourceType,
    referenceId,
    exchangeRate: safeRate,
    notes: notes || `حركة ${type === 'inflow' ? 'إيداع/قبض' : 'صرف'} من ${sourceType}`,
    performedBy,
    createdAt: serverTimestamp()
  };

  batch.set(ledgerDocRef, entry);
  await batch.commit();
}

/**
 * احتساب عمليات السداد المتعدد للعملات (Split Multi-Currency Math) بدقة عشرية
 */
export function calculateMultiCurrencySplit(params: {
  baseTotal: number;
  baseCurrency?: 'YER' | 'SAR' | 'USD';
  yerAmount: number;
  sarAmount: number;
  usdAmount: number;
  lockedSarRate?: number;
  lockedUsdRate?: number;
  officialSarRate?: number;
  officialUsdRate?: number;
}): MultiCurrencyPaymentSplit {
  const baseCurrency = params.baseCurrency || 'YER';
  const lockedSarRate = Number(params.lockedSarRate) > 0 ? Number(params.lockedSarRate) : OFFICIAL_EXCHANGE_RATES.SAR_TO_YER;
  const lockedUsdRate = Number(params.lockedUsdRate) > 0 ? Number(params.lockedUsdRate) : OFFICIAL_EXCHANGE_RATES.USD_TO_YER;
  const officialSarRate = Number(params.officialSarRate) > 0 ? Number(params.officialSarRate) : OFFICIAL_EXCHANGE_RATES.SAR_TO_YER;
  const officialUsdRate = Number(params.officialUsdRate) > 0 ? Number(params.officialUsdRate) : OFFICIAL_EXCHANGE_RATES.USD_TO_YER;

  const yer = Math.max(0, Number(params.yerAmount) || 0);
  const sar = Math.max(0, Number(params.sarAmount) || 0);
  const usd = Math.max(0, Number(params.usdAmount) || 0);

  // التحويل للمكافئ بالعملة الأساسية (غالباً ريال يمني)
  let totalEquivalent = 0;
  if (baseCurrency === 'YER') {
    totalEquivalent = yer + (sar * lockedSarRate) + (usd * lockedUsdRate);
  } else if (baseCurrency === 'SAR') {
    totalEquivalent = (yer / lockedSarRate) + sar + (usd * (lockedUsdRate / lockedSarRate));
  } else {
    totalEquivalent = (yer / lockedUsdRate) + (sar / (lockedUsdRate / lockedSarRate)) + usd;
  }

  const roundedEquivalent = Math.round(totalEquivalent * 100) / 100;
  const changeAmount = Math.max(0, Math.round((roundedEquivalent - (Number(params.baseTotal) || 0)) * 100) / 100);

  // احتساب فروقات العملة المعتمدة vs السعر المرجعي الدفتري
  const sarVariance = sar * (lockedSarRate - officialSarRate);
  const usdVariance = usd * (lockedUsdRate - officialUsdRate);
  const netFxVariance = Math.round((sarVariance + usdVariance) * 100) / 100;

  let fxType: 'gain' | 'loss' | 'none' = 'none';
  if (netFxVariance > 0.01) fxType = 'gain';
  else if (netFxVariance < -0.01) fxType = 'loss';

  const isSplit = (Number(yer > 0) + Number(sar > 0) + Number(usd > 0)) > 1;

  return {
    isSplit,
    baseCurrency,
    baseTotal: params.baseTotal,
    yerAmount: yer,
    sarAmount: sar,
    usdAmount: usd,
    lockedSarRate,
    lockedUsdRate,
    totalEquivalentPaidInBase: roundedEquivalent,
    changeAmount,
    changeCurrency: baseCurrency,
    fxGainLossAmount: Math.round(Math.abs(netFxVariance) * 100) / 100,
    fxGainLossType: fxType
  };
}

/**
 * تنفيذ السداد المتعدد وفرز الأموال لحظياً إلى الأدراج المطابقة مع قيد فروقات الصرف
 */
export async function executeMultiCurrencySalePayment(params: {
  ownerId: string;
  shopId?: string;
  saleId: string;
  invoiceNumber?: string;
  split: MultiCurrencyPaymentSplit;
  performedBy?: string;
}): Promise<void> {
  const { ownerId, shopId = '', saleId, split, performedBy = 'الكاشير' } = params;
  if (!ownerId) return;

  const batch = writeBatch(db);

  // 1. توجيه المبلغ اليمني لصندوق اليمني
  if (split.yerAmount > 0) {
    await recordCashDeskMovement({
      ownerId,
      shopId,
      currency: 'YER',
      amount: split.yerAmount,
      type: 'inflow',
      sourceType: 'sale',
      referenceId: saleId,
      exchangeRate: 1,
      notes: `مبيعات نقدية - ريال يمني فاتورة #${saleId.slice(-6)}`,
      performedBy
    });
  }

  // 2. توجيه المبلغ السعودي لصندوق السعودي
  if (split.sarAmount > 0) {
    await recordCashDeskMovement({
      ownerId,
      shopId,
      currency: 'SAR',
      amount: split.sarAmount,
      type: 'inflow',
      sourceType: 'sale',
      referenceId: saleId,
      exchangeRate: split.lockedSarRate,
      notes: `مبيعات نقدية - ريال سعودي بسعر صرف ${split.lockedSarRate} فاتورة #${saleId.slice(-6)}`,
      performedBy
    });
  }

  // 3. توجيه مبلغ الدولار لصندوق الدولار
  if (split.usdAmount > 0) {
    await recordCashDeskMovement({
      ownerId,
      shopId,
      currency: 'USD',
      amount: split.usdAmount,
      type: 'inflow',
      sourceType: 'sale',
      referenceId: saleId,
      exchangeRate: split.lockedUsdRate,
      notes: `مبيعات نقدية - دولار بسعر صرف ${split.lockedUsdRate} فاتورة #${saleId.slice(-6)}`,
      performedBy
    });
  }

  // 4. قيد وتثبيت فروقات سعر الصرف في حساب "أرباح/خسائر فروق العملة"
  if (split.fxGainLossType !== 'none' && split.fxGainLossAmount > 0) {
    const fxDocRef = doc(collection(db, 'fx_variance_records'));
    const fxRecord: FxVarianceRecord = {
      id: fxDocRef.id,
      ownerId,
      shopId,
      saleId,
      referenceType: 'sale',
      currency: split.sarAmount > 0 ? 'SAR' : 'USD',
      foreignAmount: split.sarAmount || split.usdAmount,
      appliedRate: split.sarAmount > 0 ? split.lockedSarRate : split.lockedUsdRate,
      officialRate: split.sarAmount > 0 ? OFFICIAL_EXCHANGE_RATES.SAR_TO_YER : OFFICIAL_EXCHANGE_RATES.USD_TO_YER,
      varianceInBase: split.fxGainLossAmount,
      type: split.fxGainLossType as 'gain' | 'loss',
      description: `فارق سعر صرف ${split.fxGainLossType === 'gain' ? 'أرباح' : 'خسائر'} بيع ناتج عن فاتورة #${saleId.slice(-6)}`,
      createdAt: serverTimestamp()
    };
    await setDoc(fxDocRef, fxRecord);

    // تسجيل القيد المحاسبي المزدوج المتوازن لفروقات العملة
    try {
      const isGain = split.fxGainLossType === 'gain';
      const fxAmount = Number(split.fxGainLossAmount) || 0;
      await accountingService.recordJournalEntry(
        ownerId,
        `فروق أسعار صرف نقدية - فاتورة #${saleId.slice(-6)}`,
        isGain
          ? [
              {
                accountId: '1101',
                accountName: 'صندوق النقدية (فروقات موجبة)',
                debit: fxAmount,
                credit: 0,
                currency: 'YER'
              },
              {
                accountId: '4301_FX_GAIN',
                accountName: 'أرباح فروق أسعار العملات',
                debit: 0,
                credit: fxAmount,
                currency: 'YER'
              }
            ]
          : [
              {
                accountId: '5301_FX_LOSS',
                accountName: 'خسائر فروق أسعار العملات',
                debit: fxAmount,
                credit: 0,
                currency: 'YER'
              },
              {
                accountId: '1101',
                accountName: 'صندوق النقدية (تسوية فروقات)',
                debit: 0,
                credit: fxAmount,
                currency: 'YER'
              }
            ],
        `${saleId}_fx`,
        { storeId: shopId || ownerId, skipVaultSync: true }
      );
    } catch (e) {
      console.warn('Accounting journal entry for FX variance skipped:', e);
    }
  }

  // 5. صرف الباقي النقدي للعميل بالعملة المحددة إن وجد
  if (split.changeAmount > 0) {
    const changeCurr = split.changeCurrency || 'YER';
    await recordCashDeskMovement({
      ownerId,
      shopId,
      currency: changeCurr,
      amount: split.changeAmount,
      type: 'outflow',
      sourceType: 'sale',
      referenceId: saleId,
      exchangeRate: 1,
      notes: `صرف باقي نقدي للزبون بالعملة ${changeCurr} فاتورة #${saleId.slice(-6)}`,
      performedBy
    });
  }
}

/**
 * صرف مرتجع نقدي من صندوق العملة المحدد (سندات المرتجع)
 */
export async function executeMultiCurrencyReturnRefund(params: {
  ownerId: string;
  shopId?: string;
  returnId: string;
  currency: 'YER' | 'SAR' | 'USD';
  amount: number;
  exchangeRate?: number;
  performedBy?: string;
}): Promise<void> {
  const { ownerId, shopId = '', returnId, currency, amount, exchangeRate = 1, performedBy = 'الكاشير' } = params;
  if (!ownerId || amount <= 0) return;

  await recordCashDeskMovement({
    ownerId,
    shopId,
    currency,
    amount,
    type: 'outflow',
    sourceType: 'return',
    referenceId: returnId,
    exchangeRate,
    notes: `صرف مرتجع نقدي للعميل - ${amount} ${currency} بموجب سند مرتجع #${returnId.slice(-6)}`,
    performedBy
  });
}


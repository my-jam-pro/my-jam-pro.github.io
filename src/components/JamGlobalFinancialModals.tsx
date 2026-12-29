import React, { useState, useEffect, useMemo } from 'react';
import { X, Check, ArrowDownLeft, ArrowUpRight, Wallet, UserCheck, Receipt, RefreshCw, Calendar, FileText, Printer, Send } from 'lucide-react';
import { db } from '../firebase';
import { collection, query, where, getDocs, addDoc, serverTimestamp, doc, updateDoc, increment, getDoc, setDoc } from 'firebase/firestore';
import { employeeDebtGuardService } from '../services/employeeDebtGuardService';
import { recordCashDeskMovement } from '../services/multiCurrencyCashDeskService';
import { FinancialMath } from '../utils/financialMath';
import { accountingService, ensureAndGetGLAccount, LedgerItem } from '../services/accountingService';
import { chequeAndNotesService, ChequePaperRecord, ChequePaperType, ChequeStatus } from '../services/chequeAndNotesService';
import { printVoucherReceipt, shareVoucherReceipt, VoucherPrintPayload } from '../utils/voucherPrintShare';
import SendToStoreProButton from './SendToStoreProButton';

interface Employee {
  uid: string;
  name: string;
  role: string;
}

interface Box {
  id: string;
  name: string;
}

interface JamGlobalFinancialModalsProps {
  profile: any;
  isOpen: boolean;
  type: 'receive' | 'send' | 'custody' | 'voucher' | 'payment' | 'expense' | 'cheque' | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export const JamGlobalFinancialModals: React.FC<JamGlobalFinancialModalsProps> = ({
  profile,
  isOpen,
  type,
  onClose,
  onSuccess
}) => {
  const [activeType, setActiveType] = useState<'receive' | 'send' | 'custody' | 'voucher' | 'payment' | 'expense' | 'cheque'>(type || 'voucher');
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [loading, setLoading] = useState(false);

  // Form states
  const [senderName, setSenderName] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('YER');
  const [remittanceNumber, setRemittanceNumber] = useState('');
  const [selectedBox, setSelectedBox] = useState('CASH_BOX');
  const [selectedEmployee, setSelectedEmployee] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('سند قبض مالي');
  const [currencyRates, setCurrencyRates] = useState<Record<string, { buy?: number; sell?: number }>>({});

  const resolvedExchangeRate = useMemo(() => {
    const curr = (currency || 'YER').toUpperCase();
    if (curr === 'YER') return 1;
    const rateObj = currencyRates?.[curr];
    if (rateObj && Number(rateObj.buy || rateObj.sell) > 0) {
      return Number(rateObj.buy || rateObj.sell);
    }
    return curr === 'USD' ? 535 : curr === 'SAR' ? 140 : 1;
  }, [currency, currencyRates]);

  // Checkbook & Deferred Notes states (دفتر الشيكات وأوراق القبض والصرف المؤجلة)
  const [chequesList, setChequesList] = useState<ChequePaperRecord[]>([]);
  const [chequePaperType, setChequePaperType] = useState<ChequePaperType>('receivable');
  const [chequeStatus, setChequeStatus] = useState<ChequeStatus>('under_collection');
  const [chequeBankName, setChequeBankName] = useState('بنك الكريمي الإسلامي');
  const [chequeDueDate, setChequeDueDate] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [chequeFilterStatus, setChequeFilterStatus] = useState<'all' | ChequeStatus>('all');
  const [completedVoucher, setCompletedVoucher] = useState<{ payload: VoucherPrintPayload; message: string } | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (type) setActiveType(type);
    setCompletedVoucher(null);
    setShareFeedback(null);
  }, [type, isOpen]);

  useEffect(() => {
    if (!profile?.ownerId || !isOpen) return;
    const unsub = chequeAndNotesService.subscribeToStoreCheques(profile.ownerId, (records) => {
      setChequesList(records);
    });
    return () => unsub();
  }, [profile?.ownerId, isOpen]);

  const voucherSerial = useMemo(() => `FIN-${Math.floor(10000 + Math.random() * 90000)}`, [isOpen, activeType]);
  const todayStr = useMemo(() => new Date().toLocaleDateString('ar-YE', { year: 'numeric', month: '2-digit', day: '2-digit' }), []);

  // Load employees, custom boxes & bank accounts
  useEffect(() => {
    if (!profile?.ownerId || !isOpen) return;

    const loadData = async () => {
      try {
        const empQuery = query(collection(db, 'users'), where('ownerId', '==', profile.ownerId));
        const empSnap = await getDocs(empQuery);
        const empList: Employee[] = [];
        empSnap.forEach(d => {
          const u = d.data();
          empList.push({ uid: d.id, name: u.name || '', role: u.role || '' });
        });
        setEmployees(empList);
        if (empList.length > 0) {
          setSelectedEmployee(empList[0].uid);
        }

        const boxList: Box[] = [
          { id: 'CASH_BOX', name: 'الصندوق المالي الرئيسي (الكاش)' },
          { id: 'SUB_CASH_BOX', name: 'الصندوق الفرعي / درج الطوارئ' }
        ];

        const boxesSnap = await getDocs(collection(db, 'stores', profile.ownerId, 'customBoxes'));
        boxesSnap.forEach(d => {
          if (!boxList.some(b => b.id === d.id)) {
            boxList.push({ id: d.id, name: d.data().boxName || d.data().name || 'صندوق فرعي' });
          }
        });

        const banksSnap = await getDocs(query(collection(db, 'bank_accounts'), where('ownerId', '==', profile.ownerId)));
        banksSnap.forEach(d => {
          if (!boxList.some(b => b.id === d.id)) {
            boxList.push({ id: d.id, name: `بنك: ${d.data().bankName || d.data().name || 'حساب بنكي'}` });
          }
        });

        setBoxes(boxList);
        setSelectedBox('CASH_BOX');

        const effectiveStoreId = profile?.shopId || profile?.storeId || profile.ownerId;
        const settingsSnap = await getDoc(doc(db, 'settings', effectiveStoreId));
        if (settingsSnap.exists() && settingsSnap.data()?.currencyRates) {
          setCurrencyRates(settingsSnap.data().currencyRates);
        }
      } catch (err) {
        console.error('Error loading metadata for financial modals:', err);
      }
    };

    loadData();
  }, [profile?.ownerId, isOpen]);

  // Reset fields on activeType change
  useEffect(() => {
    setSenderName('');
    setRecipientName('');
    setAmount('');
    setCurrency('YER');
    setRemittanceNumber('');
    setDescription('');
    if (activeType === 'custody') {
      setCategory('تسليم عهدة لموظف');
    } else if (activeType === 'receive') {
      setCategory('حوالة مستلمة');
    } else if (activeType === 'send') {
      setCategory('حوالة صادرة');
    } else if (activeType === 'payment') {
      setCategory('سند صرف نقدية');
    } else if (activeType === 'expense') {
      setCategory('مصروف تشغيلي');
    } else {
      setCategory('سند قبض مباشر');
    }
  }, [activeType]);

  const executeBoxBalanceUpdate = async (boxId: string, deltaAmount: number, activeCurr: string = currency): Promise<{ isBank: boolean; boxLabel: string }> => {
    const targetId = boxId || 'CASH_BOX';
    const fallbackLabel = boxes.find(b => b.id === targetId)?.name || (targetId === 'CASH_BOX' ? 'الصندوق المالي الرئيسي (الكاش)' : 'صندوق مالي');
    if (!profile?.ownerId) return { isBank: false, boxLabel: fallbackLabel };

    const ownerId = profile.ownerId;
    const sId = profile?.shopId || profile?.storeId || ownerId || 'main_store';
    const currUpper = (activeCurr || 'YER').toUpperCase();
    const balanceField = currUpper === 'USD' ? 'balanceUSD' : currUpper === 'SAR' ? 'balanceSAR' : 'balance';
    let isBank = false;
    let resolvedName = fallbackLabel;

    try {
      const bankRef = doc(db, 'bank_accounts', targetId);
      const bankSnap = await getDoc(bankRef);
      if (bankSnap.exists()) {
        isBank = true;
        resolvedName = bankSnap.data().bankName || bankSnap.data().name || fallbackLabel;
        await updateDoc(bankRef, {
          [balanceField]: increment(deltaAmount),
          updatedAt: serverTimestamp()
        });
      } else {
        const customRef = doc(db, 'stores', ownerId, 'customBoxes', targetId);
        const customSnap = await getDoc(customRef);
        if (customSnap.exists()) {
          const customData = customSnap.data();
          isBank = customData.type === 'bank' || ['AL_KURIMI', 'JEEB', 'ONE_CASH', 'JAWALI', 'FLOOSAK'].includes(targetId);
          resolvedName = customData.boxName || customData.name || fallbackLabel;
          await updateDoc(customRef, {
            [balanceField]: increment(deltaAmount),
            updatedAt: serverTimestamp()
          });
          if (customData.isLinkedToBank && customData.bankAccountId) {
            await updateDoc(doc(db, 'bank_accounts', customData.bankAccountId), {
              [balanceField]: increment(deltaAmount),
              updatedAt: serverTimestamp()
            });
          }
        } else {
          await setDoc(customRef, {
            id: targetId,
            boxName: resolvedName,
            type: 'cash',
            [balanceField]: increment(deltaAmount),
            ownerId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }, { merge: true });
        }
      }

      // Synchronize separated vaults: Cash -> v1, Bank -> v2 with currency-isolated balance fields (balance, balanceSAR, balanceUSD)
      const targetVaultId = isBank ? 'v2' : 'v1';
      const targetVaultName = isBank
        ? 'البنك والمحافظ الإلكترونية'
        : (targetId === 'CASH_BOX' ? 'صندوق النقد الرئيسي (الكاش)' : resolvedName);
      const rootVaultRef = doc(db, 'vaults', `${ownerId}-${targetVaultId}`);
      await setDoc(rootVaultRef, {
        id: targetVaultId,
        name: targetVaultName,
        type: isBank ? 'bank' : 'cash',
        [balanceField]: increment(deltaAmount),
        ownerId,
        storeId: sId,
        updatedAt: serverTimestamp()
      }, { merge: true });

      const storeVaultRef = doc(db, 'stores', sId, 'vaults', targetVaultId);
      await setDoc(storeVaultRef, {
        id: targetVaultId,
        name: targetVaultName,
        type: isBank ? 'bank' : 'cash',
        [balanceField]: increment(deltaAmount),
        ownerId,
        storeId: sId,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (err) {
      console.warn('executeBoxBalanceUpdate notice:', err);
    }

    return { isBank, boxLabel: resolvedName };
  };

  const postQuickVoucherToGL = async (params: {
    voucherType: 'receive' | 'send' | 'custody' | 'voucher' | 'payment' | 'expense';
    parsedAmount: number;
    isBank: boolean;
    boxLabel: string;
    descriptionText: string;
    referenceId: string;
    counterpartyName?: string;
  }) => {
    if (!profile?.ownerId) return;
    try {
      const ownerId = profile.ownerId;
      const sId = profile?.shopId || profile?.storeId || ownerId || 'main_store';
      const { voucherType, parsedAmount, isBank, boxLabel, descriptionText, referenceId, counterpartyName } = params;

      const boxAccCode = isBank ? '1102' : '1101';
      const boxAccDefaultName = isBank ? `أرصدة لدى البنوك والشبكات - ${boxLabel}` : 'حساب الصندوق والطوارئ بالتجزئة';
      const boxAcc = await ensureAndGetGLAccount(ownerId, boxAccCode, boxAccDefaultName, 'asset');

      let counterAcc: any;
      let isInflow = false;

      if (voucherType === 'receive' || voucherType === 'voucher') {
        isInflow = true;
        counterAcc = await ensureAndGetGLAccount(
          ownerId,
          '1200',
          counterpartyName ? `ذمم العملاء والزبائن - ${counterpartyName}` : 'ذمم العملاء والزبائن - مدينون',
          'asset'
        );
      } else if (voucherType === 'send' || voucherType === 'payment') {
        isInflow = false;
        counterAcc = await ensureAndGetGLAccount(
          ownerId,
          '2100',
          counterpartyName ? `حساب الموردين والوكلاء - ${counterpartyName}` : 'حساب الموردين والوكلاء - ذمم دائنة',
          'liability'
        );
      } else if (voucherType === 'custody') {
        isInflow = false;
        counterAcc = await ensureAndGetGLAccount(
          ownerId,
          '1155',
          counterpartyName ? `ذمم العهد والأمانات - ${counterpartyName}` : 'ذمم العهد والأمانات - الموظفين والمهندسين',
          'asset'
        );
      } else {
        // expense
        isInflow = false;
        counterAcc = await ensureAndGetGLAccount(
          ownerId,
          '5200',
          'المصاريف التشغيلية والإدارية والرواتب',
          'expense'
        );
      }

      const entries: LedgerItem[] = isInflow
        ? [
            { accountId: boxAcc.id, accountName: boxAcc.accountName, debit: parsedAmount, credit: 0, currency },
            { accountId: counterAcc.id, accountName: counterAcc.accountName, debit: 0, credit: parsedAmount, currency }
          ]
        : [
            { accountId: counterAcc.id, accountName: counterAcc.accountName, debit: parsedAmount, credit: 0, currency },
            { accountId: boxAcc.id, accountName: boxAcc.accountName, debit: 0, credit: parsedAmount, currency }
          ];

      await accountingService.recordJournalEntry(
        ownerId,
        descriptionText,
        entries,
        referenceId,
        {
          storeId: sId,
          skipVaultSync: true,
          type: voucherType.toUpperCase(),
          createdBy: { uid: profile?.uid, name: profile?.name, role: profile?.role }
        }
      );
    } catch (glErr) {
      console.warn('postQuickVoucherToGL notice:', glErr);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!amount || Number(amount) <= 0) {
      alert('الرجاء إدخال مبلغ صحيح.');
      return;
    }

    setLoading(true);
    try {
      const parsedAmount = Number(amount);
      const selectedBoxName = boxes.find(b => b.id === selectedBox)?.name || 'الصندوق الرئيسي';

      const effectiveStoreId = profile?.shopId || profile?.storeId || profile?.ownerId || 'main_store';

      if (activeType === 'receive') {
        const descText = `استلام حوالة رقم (${remittanceNumber || 'N/A'}) من المرسل ${senderName || 'غير مكتوب'} واردة إلى حساب [${selectedBoxName}]`;
        const transPayload = {
          type: 'income',
          category: 'حوالة مستلمة',
          amount: parsedAmount,
          currency: currency,
          exchangeRate: resolvedExchangeRate,
          boxId: selectedBox,
          description: descText,
          ownerId: profile?.ownerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          userId: profile?.uid,
          userName: profile?.name,
          createdAt: serverTimestamp(),
          timestamp: serverTimestamp()
        };
        const txDoc = await addDoc(collection(db, 'transactions'), transPayload);

        await addDoc(collection(db, 'auditLogs'), {
          ownerId: profile?.ownerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          action: 'استلام حوالة خاطف',
          details: `تم ترحيل حوالة بقيمة ${parsedAmount} ${currency} رقم #${remittanceNumber || 'لا يوجد'} من ${senderName}`,
          userId: profile?.uid,
          userName: profile?.name,
          createdAt: serverTimestamp()
        });

        const boxInfo = await executeBoxBalanceUpdate(selectedBox, parsedAmount);
        await postQuickVoucherToGL({
          voucherType: 'receive',
          parsedAmount,
          isBank: boxInfo.isBank,
          boxLabel: boxInfo.boxLabel,
          descriptionText: descText,
          referenceId: txDoc.id,
          counterpartyName: senderName
        });
        onSuccess(`✓ تم قبض واستلام الحوالة رقم ${remittanceNumber || 'بدون رقم'} بمبلغ ${parsedAmount} YER وتوريدها إلى ${selectedBoxName}.`);
      } 
      else if (activeType === 'send') {
        const descText = `إرسال حوالة وتوريدها للشركة رقم (#${remittanceNumber || 'N/A'}) إلى المستلم ${recipientName || 'غير مكتوب'} مخصومة من حساب [${selectedBoxName}]`;
        const transPayload = {
          type: 'expense',
          category: 'حوالة صادرة',
          amount: parsedAmount,
          currency: currency,
          exchangeRate: resolvedExchangeRate,
          boxId: selectedBox,
          description: descText,
          ownerId: profile?.ownerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          userId: profile?.uid,
          userName: profile?.name,
          createdAt: serverTimestamp(),
          timestamp: serverTimestamp()
        };
        const txDoc = await addDoc(collection(db, 'transactions'), transPayload);
        const boxInfo = await executeBoxBalanceUpdate(selectedBox, -parsedAmount);
        await postQuickVoucherToGL({
          voucherType: 'send',
          parsedAmount,
          isBank: boxInfo.isBank,
          boxLabel: boxInfo.boxLabel,
          descriptionText: descText,
          referenceId: txDoc.id,
          counterpartyName: recipientName
        });

        await addDoc(collection(db, 'auditLogs'), {
          ownerId: profile?.ownerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          action: 'إرسال حوالة صادرة',
          details: `تم تسجيل حوالة صادرة بمبلغ ${parsedAmount} ${currency} إلى ${recipientName} رقم #${remittanceNumber || 'لا يوجد'}`,
          userId: profile?.uid,
          userName: profile?.name,
          createdAt: serverTimestamp()
        });

        if (['YER', 'SAR', 'USD'].includes(currency)) {
          recordCashDeskMovement({
            ownerId: profile?.ownerId,
            currency: currency as any,
            amount: parsedAmount,
            type: 'outflow',
            sourceType: 'payment_voucher',
            referenceId: `send_${Date.now()}`,
            notes: `سند صرف / حوالة صادرة إلى: ${recipientName || 'N/A'} - عملة ${currency}`,
            performedBy: profile?.fullName || profile?.name || 'الصراف'
          }).catch(console.warn);
        }

        onSuccess(`✓ تم إرسال وتوريد الحوالة بنجاح بقيمة ${parsedAmount} ${currency} والخصم من ${selectedBoxName}.`);
      } 
      else if (activeType === 'custody') {
        const emp = employees.find(e => e.uid === selectedEmployee);
        const empName = emp ? emp.name : 'Unknown';
        const descText = `تسليم وصرف عهدة للموظف/السائق (${empName}) بمبلغ ${parsedAmount} YER مخصومة من [${selectedBoxName}] - ملاحظات: ${description}`;

        const transPayload = {
          type: 'expense',
          category: 'تسليم عهدة لموظف',
          amount: parsedAmount,
          currency: currency,
          exchangeRate: resolvedExchangeRate,
          boxId: selectedBox,
          description: descText,
          ownerId: profile?.ownerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          userId: profile?.uid,
          userName: profile?.name,
          createdAt: serverTimestamp(),
          timestamp: serverTimestamp()
        };
        const txDoc = await addDoc(collection(db, 'transactions'), transPayload);
        const boxInfo = await executeBoxBalanceUpdate(selectedBox, -parsedAmount);
        await postQuickVoucherToGL({
          voucherType: 'custody',
          parsedAmount,
          isBank: boxInfo.isBank,
          boxLabel: boxInfo.boxLabel,
          descriptionText: descText,
          referenceId: txDoc.id,
          counterpartyName: empName
        });

        const userRef = doc(db, 'users', selectedEmployee);
        await updateDoc(userRef, {
          custodyBalance: increment(parsedAmount)
        });

        // Also increment Custody Vault (v3) in the selected currency field so employee custodies are tracked accurately
        if (profile?.ownerId) {
          const custodyVaultId = 'v3';
          const custodyVaultName = 'عهدة الموظفين والمناديب';
          const currUpper = (currency || 'YER').toUpperCase();
          const custodyBalanceField = currUpper === 'USD' ? 'balanceUSD' : currUpper === 'SAR' ? 'balanceSAR' : 'balance';
          await setDoc(doc(db, 'vaults', `${profile.ownerId}-${custodyVaultId}`), {
            id: custodyVaultId,
            name: custodyVaultName,
            type: 'custody',
            [custodyBalanceField]: increment(parsedAmount),
            ownerId: profile.ownerId,
            storeId: effectiveStoreId,
            updatedAt: serverTimestamp()
          }, { merge: true });
          await setDoc(doc(db, 'stores', effectiveStoreId, 'vaults', custodyVaultId), {
            id: custodyVaultId,
            name: custodyVaultName,
            type: 'custody',
            [custodyBalanceField]: increment(parsedAmount),
            ownerId: profile.ownerId,
            storeId: effectiveStoreId,
            updatedAt: serverTimestamp()
          }, { merge: true });
        }

        await addDoc(collection(db, 'auditLogs'), {
          ownerId: profile?.ownerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          action: 'تسليم عهدة خاطف',
          details: `تم تسوية عهدة وتسليم مبلغ ${parsedAmount} YER للموظف: ${empName}`,
          userId: profile?.uid,
          userName: profile?.name,
          createdAt: serverTimestamp()
        });

        onSuccess(`✓ تم صرف وتسليم العهدة بمبلغ ${parsedAmount} YER للموظف (${empName}) وتحديث كشف حسابه آلياً.`);
      } 
      else if (activeType === 'voucher') {
        const descText = `سند قبض فوري من القباض/العميل (${senderName || 'غير محدد'}) - البيان: ${description || 'N/A'} - الصندوق المصادق: [${selectedBoxName}]`;
        const transPayload = {
          type: 'income',
          category: 'سند قبض نقدي',
          amount: parsedAmount,
          currency: currency,
          exchangeRate: resolvedExchangeRate,
          boxId: selectedBox,
          description: descText,
          ownerId: profile?.ownerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          userId: profile?.uid,
          userName: profile?.name,
          createdAt: serverTimestamp(),
          timestamp: serverTimestamp()
        };
        const txDoc = await addDoc(collection(db, 'transactions'), transPayload);
        const boxInfo = await executeBoxBalanceUpdate(selectedBox, parsedAmount);
        await postQuickVoucherToGL({
          voucherType: 'voucher',
          parsedAmount,
          isBank: boxInfo.isBank,
          boxLabel: boxInfo.boxLabel,
          descriptionText: descText,
          referenceId: txDoc.id,
          counterpartyName: senderName
        });

        await addDoc(collection(db, 'auditLogs'), {
          ownerId: profile?.ownerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          action: 'سند قبض خاطف',
          details: `تحرير سند قبض نقدي مباشر من: ${senderName || 'N/A'} بقيمة ${parsedAmount} ${currency}`,
          userId: profile?.uid,
          userName: profile?.name,
          createdAt: serverTimestamp()
        });

        if (senderName.trim()) {
          employeeDebtGuardService.settleCustomerDebtsByPayment({
            customerName: senderName,
            paidAmount: parsedAmount,
            receivedByUsername: profile?.username || profile?.uid || 'cashier',
            receivedByName: profile?.fullName || profile?.name || 'مستلم الصندوق',
            receivedByRole: profile?.role || 'cashier',
            receiptVoucherId: `VOUCH-${Date.now().toString().slice(-5)}`
          });
        }

        if (['YER', 'SAR', 'USD'].includes(currency)) {
          recordCashDeskMovement({
            ownerId: profile?.ownerId,
            currency: currency as any,
            amount: parsedAmount,
            type: 'inflow',
            sourceType: 'receipt_voucher',
            referenceId: `vouch_${Date.now()}`,
            notes: `سند قبض نقدي من: ${senderName || 'N/A'} - عملة ${currency}`,
            performedBy: profile?.fullName || profile?.name || 'مستلم الصندوق'
          }).catch(console.warn);
        }

        onSuccess(`✓ تم توليد وترحيل سند القبض المباشر بقيمة ${parsedAmount} ${currency} إلى ${selectedBoxName} بنجاح.`);
      }
      else if (activeType === 'payment') {
        const descText = `سند صرف للمستفيد (${recipientName || 'غير محدد'}) - البيان: ${description || 'سند صرف نقدية'} - الصندوق المصادق: [${selectedBoxName}]`;
        const transPayload = {
          type: 'expense',
          category: 'سند صرف نقدية',
          amount: parsedAmount,
          currency: currency,
          exchangeRate: resolvedExchangeRate,
          boxId: selectedBox,
          description: descText,
          ownerId: profile?.ownerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          userId: profile?.uid,
          userName: profile?.name,
          createdAt: serverTimestamp(),
          timestamp: serverTimestamp()
        };
        const txDoc = await addDoc(collection(db, 'transactions'), transPayload);
        const boxInfo = await executeBoxBalanceUpdate(selectedBox, -parsedAmount);
        await postQuickVoucherToGL({
          voucherType: 'payment',
          parsedAmount,
          isBank: boxInfo.isBank,
          boxLabel: boxInfo.boxLabel,
          descriptionText: descText,
          referenceId: txDoc.id,
          counterpartyName: recipientName
        });

        await addDoc(collection(db, 'auditLogs'), {
          ownerId: profile?.ownerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          action: 'سند صرف خاطف',
          details: `تحرير سند صرف نقدية للمستفيد: ${recipientName || 'N/A'} بقيمة ${parsedAmount} ${currency}`,
          userId: profile?.uid,
          userName: profile?.name,
          createdAt: serverTimestamp()
        });

        onSuccess(`✓ تم تحرير وترحيل سند الصرف بقيمة ${parsedAmount} ${currency} مخصومة من [${selectedBoxName}] بنجاح.`);
      }
      else if (activeType === 'expense') {
        const descText = `تسجيل مصروف يومي - البيان: ${description || 'مصروفات تشغيلية'} - مخصوم من [${selectedBoxName}]`;
        const transPayload = {
          type: 'expense',
          category: 'مصروف تشغيلي',
          amount: parsedAmount,
          currency: currency,
          exchangeRate: resolvedExchangeRate,
          boxId: selectedBox,
          description: descText,
          ownerId: profile?.ownerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          userId: profile?.uid,
          userName: profile?.name,
          createdAt: serverTimestamp(),
          timestamp: serverTimestamp()
        };
        const txDoc = await addDoc(collection(db, 'transactions'), transPayload);
        const boxInfo = await executeBoxBalanceUpdate(selectedBox, -parsedAmount);
        await postQuickVoucherToGL({
          voucherType: 'expense',
          parsedAmount,
          isBank: boxInfo.isBank,
          boxLabel: boxInfo.boxLabel,
          descriptionText: descText,
          referenceId: txDoc.id
        });

        await addDoc(collection(db, 'auditLogs'), {
          ownerId: profile?.ownerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          action: 'تسجيل مصروف يومي',
          details: `تسجيل مصروف بقيمة ${parsedAmount} ${currency} - البيان: ${description || 'تشغيلي'}`,
          userId: profile?.uid,
          userName: profile?.name,
          createdAt: serverTimestamp()
        });

        onSuccess(`✓ تم تقييد المصروف بمبلغ ${parsedAmount} ${currency} وخصمه من [${selectedBoxName}] بنجاح.`);
      }
      else if (activeType === 'cheque') {
        const counterparty = chequePaperType === 'receivable' ? (senderName || 'عميل') : (recipientName || 'مورد / مستفيد');
        await chequeAndNotesService.createChequeOrNote({
          ownerId: profile?.ownerId,
          storeId: effectiveStoreId,
          chequeNumber: remittanceNumber || `CHQ-${Date.now().toString().slice(-6)}`,
          paperType: chequePaperType,
          amount: parsedAmount,
          currency,
          exchangeRateAtIssue: resolvedExchangeRate,
          counterpartyName: counterparty,
          bankName: chequeBankName || selectedBoxName,
          targetBoxId: selectedBox,
          targetBoxName: selectedBoxName,
          issueDate: new Date().toISOString().slice(0, 10),
          dueDate: chequeDueDate,
          initialStatus: chequeStatus,
          notes: description,
          createdByUid: profile?.uid,
          createdByName: profile?.name
        });
        const statusAr = {
          under_collection: 'تحت التحصيل',
          drawn: 'مسحوبة',
          accepted: 'مقبولة (تم ترحيلها للخزنة)',
          bounced: 'مرتدة'
        }[chequeStatus];
        onSuccess(`✓ تم تسجيل ${chequePaperType === 'receivable' ? 'شيك/ورقة قبض' : 'شيك/ورقة صرف'} بمبلغ ${parsedAmount.toLocaleString()} ${currency} بحالة [${statusAr}] بنجاح.`);
      }

      const savedPayload = buildVoucherPayload();
      setCompletedVoucher({
        payload: savedPayload,
        message: `تم اعتماد وترحيل ${labels.title} بنجاح بمبلغ ${parsedAmount.toLocaleString()} ${currency}`
      });
    } catch (err: any) {
      console.error('Error committing quick financial modal transaction:', err);
      alert('حدث خطأ في معالجة القيد السريع: ' + (err.message || 'مشكلة في الاتصال بالشبكة'));
    } finally {
      setLoading(false);
    }
  };

  const handleFormKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) {
      if ((e.target as HTMLElement).tagName !== 'TEXTAREA') {
        e.preventDefault();
        handleSubmit();
      }
    }
  };

  if (!isOpen || !type) return null;

  const labels = {
    receive: {
      title: 'سند استلام حوالة ماليّة',
      icon: ArrowDownLeft,
    },
    send: {
      title: 'سند إرسال وصرف حوالة',
      icon: ArrowUpRight,
    },
    custody: {
      title: 'سند صرف وتسليم عهدة موظف',
      icon: UserCheck,
    },
    voucher: {
      title: 'سند قبض نقدي فوري',
      icon: Receipt,
    },
    payment: {
      title: 'سند صرف نقدي فوري',
      icon: ArrowUpRight,
    },
    expense: {
      title: 'سند قيد مصروف يومي',
      icon: Wallet,
    },
    cheque: {
      title: 'دفتر الشيكات وأوراق القبض والصرف المؤجلة',
      icon: FileText,
    }
  }[activeType];

  const CurrentIcon = labels.icon;

  const buildVoucherPayload = (): VoucherPrintPayload => {
    const selectedBoxName = boxes.find(b => b.id === selectedBox)?.name || 'الصندوق الرئيسي';
    const emp = employees.find(e => e.uid === selectedEmployee);
    const partyName =
      activeType === 'custody'
        ? (emp?.name || 'موظف')
        : activeType === 'send' || activeType === 'payment' || (activeType === 'cheque' && chequePaperType === 'payable')
        ? (recipientName || 'مستفيد')
        : (senderName || 'عميل / مرسل');

    return {
      title: labels.title,
      voucherTypeLabel: labels.title,
      voucherNumber: voucherSerial,
      dateStr: todayStr,
      storeName: profile?.storeName || profile?.shopName || 'JAM System Pro',
      cashierName: profile?.name || 'المحاسب',
      customerName: partyName,
      totalAmount: Number(amount) || 0,
      paidAmount: Number(amount) || 0,
      currency: currency || 'YER',
      paymentMethod: selectedBoxName,
      fields: [
        { label: 'الطرف المقابل', value: partyName },
        { label: 'الصندوق / الحساب', value: selectedBoxName },
        ...(remittanceNumber ? [{ label: 'رقم الحوالة / المرجع', value: remittanceNumber }] : []),
        ...(activeType === 'cheque' ? [
          { label: 'البنك المسحوب عليه', value: chequeBankName },
          { label: 'تاريخ الاستحقاق', value: chequeDueDate }
        ] : [])
      ],
      notes: description || category
    };
  };

  return (
    <div
      className="fixed inset-0 z-[11000] flex items-center justify-center p-2 sm:p-4 bg-black/40 animate-fade-in"
      dir="rtl"
      onKeyDown={handleFormKeyDown}
      onClick={onClose}
    >
      {/* نافذة السند المالي التقليدي المدمجة - تغطي جزءاً من الشاشة فقط */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[540px] max-h-[90vh] flex flex-col bg-[#0f141e] text-white rounded-2xl border-2 border-[#d4af37] shadow-[0_20px_60px_rgba(0,0,0,0.75)] overflow-hidden overflow-x-hidden text-right"
      >
        <div className="m-1.5 flex flex-col flex-1 min-h-0 border border-dashed border-[#d4af37]/45 rounded-xl overflow-hidden overflow-x-hidden bg-[#131926]">
          {/* ترويسة السند المالي */}
          <div className="px-3 py-2.5 bg-gradient-to-l from-[#1a2234] via-[#151c2c] to-[#1a2234] border-b-2 border-[#d4af37]/40 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#d4af37]/15 text-[#f5d77f] flex items-center justify-center border border-[#d4af37]/50 shrink-0">
                <CurrentIcon size={16} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="text-sm font-black text-[#f5d77f] truncate">{labels.title}</h3>
                  <span className="px-1.5 py-0.5 bg-[#d4af37]/15 text-[#f5d77f] text-[10px] font-mono font-black rounded border border-[#d4af37]/30 tabular-nums">
                    #{voucherSerial}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-bold text-amber-200/80 mt-0.5">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-[#f5d77f]" />
                    {todayStr}
                  </span>
                  <span className="text-slate-600">|</span>
                  <span className="text-emerald-400 font-black">مربوط بالخزائن والأستاذ</span>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/30 flex items-center justify-center text-rose-400 transition-colors cursor-pointer"
                title="إغلاق السند (ESC)"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* شريط اختيار نوع السند المدمج (يظهر فقط أثناء إدخال سند جديد قبل الاعتماد) */}
          {!completedVoucher && (
            <div className="px-2.5 py-2 bg-[#0b0f17] border-b border-slate-800 grid grid-cols-7 gap-1 shrink-0">
              {[
                { id: 'voucher', label: 'سند قبض' },
                { id: 'payment', label: 'سند صرف' },
                { id: 'expense', label: 'مصروف' },
                { id: 'receive', label: 'حوالة واردة' },
                { id: 'send', label: 'حوالة صادرة' },
                { id: 'custody', label: 'عهدة' },
                { id: 'cheque', label: 'دفتر الشيكات' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveType(tab.id as any)}
                  className={`py-1.5 px-1 rounded-lg text-[10px] font-black transition-all truncate cursor-pointer whitespace-nowrap shrink-0 ${
                    activeType === tab.id
                      ? 'bg-[#d4af37] text-slate-950 shadow-sm'
                      : 'bg-slate-900 text-slate-200 hover:text-white border border-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {/* شاشة ما بعد الاعتماد والحفظ — هنا فقط تظهر أزرار الطباعة والإرسال والمشاركة */}
          {completedVoucher ? (
            <div className="p-4 space-y-4 overflow-y-auto flex-1 text-right">
              <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
                  <Check size={22} />
                </div>
                <div className="min-w-0">
                  <h4 className="text-sm font-black text-emerald-300">تم حفظ واعتماد السند بنجاح</h4>
                  <p className="text-[11px] font-bold text-slate-200 mt-0.5">{completedVoucher.message}</p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0b0f17] border border-slate-800 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-bold">رقم السند:</span>
                  <span className="font-mono font-black text-[#f5d77f]">#{completedVoucher.payload.voucherNumber}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-bold">الطرف المقابل:</span>
                  <span className="font-black text-white">{completedVoucher.payload.customerName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-bold">المبلغ المعتمد:</span>
                  <span className="font-mono font-black text-emerald-400">
                    {Number(completedVoucher.payload.totalAmount || 0).toLocaleString()} {completedVoucher.payload.currency}
                  </span>
                </div>
              </div>

              {shareFeedback && (
                <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-black flex items-center gap-1.5">
                  <Check size={14} />
                  <span>{shareFeedback}</span>
                </div>
              )}

              <SendToStoreProButton
                mode="customer"
                kind="debt_payment"
                voucherNo={completedVoucher.payload.voucherNo || voucherSerial}
                title={completedVoucher.payload.title}
                summary={`${completedVoucher.payload.title} بمبلغ ${Number(completedVoucher.payload.totalAmount || 0).toLocaleString()} ${completedVoucher.payload.currency || 'YER'}`}
                senderStoreId={profile?.ownerId || profile?.shopId || profile?.uid || 'store'}
                senderShopName={profile?.shopName || profile?.name || 'المتجر المعتمد'}
                senderPhone={profile?.phone || profile?.shopPhone}
                recipientPhone={completedVoucher.payload.partyPhone}
                recipientName={completedVoucher.payload.partyName}
                totalAmount={completedVoucher.payload.totalAmount}
                paidAmount={completedVoucher.payload.totalAmount}
                currency={completedVoucher.payload.currency || 'YER'}
                notes={completedVoucher.payload.notes}
              />

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => printVoucherReceipt(completedVoucher.payload)}
                  className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#d4af37] to-amber-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Printer size={15} />
                  <span>طباعة السند</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await shareVoucherReceipt(completedVoucher.payload, 'whatsapp');
                    setShareFeedback(res.message);
                    setTimeout(() => setShareFeedback(null), 2500);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
                >
                  <Send size={15} />
                  <span>إرسال ومشاركة السند</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setAmount('');
                    setDescription('');
                    setRemittanceNumber('');
                    setCompletedVoucher(null);
                    setShareFeedback(null);
                  }}
                  className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-black text-xs cursor-pointer"
                >
                  تسجيل سند جديد
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          ) : (
          /* Form Body */
          <form onSubmit={handleSubmit} className="p-3.5 space-y-3 overflow-y-auto overflow-x-hidden flex-1 custom-scrollbar text-xs">
            {/* 0. Checkbook Specific Section */}
            {activeType === 'cheque' && (
              <div className="space-y-2.5 bg-[#0b0f17] p-2.5 rounded-xl border border-slate-800">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setChequePaperType('receivable');
                      setChequeStatus('under_collection');
                    }}
                    className={`py-2 px-3 rounded-lg font-black text-[11px] border transition-all cursor-pointer ${
                      chequePaperType === 'receivable'
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                        : 'bg-slate-900 border-slate-800 text-slate-300'
                    }`}
                  >
                    ورقة قبض (شيك وارد من عميل)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChequePaperType('payable');
                      setChequeStatus('drawn');
                    }}
                    className={`py-2 px-3 rounded-lg font-black text-[11px] border transition-all cursor-pointer ${
                      chequePaperType === 'payable'
                        ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                        : 'bg-slate-900 border-slate-800 text-slate-300'
                    }`}
                  >
                    ورقة صرف (شيك مسحوب لمورد)
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="font-black text-[#f5d77f] text-[10px] block">
                      {chequePaperType === 'receivable' ? 'اسم العميل الساحب للشيك *:' : 'اسم المورد / المستفيد *:'}
                    </label>
                    <input
                      type="text"
                      required
                      value={chequePaperType === 'receivable' ? senderName : recipientName}
                      onChange={(e) => chequePaperType === 'receivable' ? setSenderName(e.target.value) : setRecipientName(e.target.value)}
                      placeholder={chequePaperType === 'receivable' ? 'اسم العميل...' : 'اسم المورد...'}
                      className="w-full p-2 bg-slate-900 border border-slate-700 focus:border-[#d4af37] rounded-lg outline-none text-white font-bold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-black text-[#f5d77f] text-[10px] block">رقم الشيك / الورقة التجارية *:</label>
                    <input
                      type="text"
                      required
                      value={remittanceNumber}
                      onChange={(e) => setRemittanceNumber(e.target.value)}
                      placeholder="CHQ-90012"
                      className="w-full p-2 bg-slate-900 border border-slate-700 focus:border-[#d4af37] rounded-lg outline-none text-white font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="font-black text-[#f5d77f] text-[10px] block">البنك المسحوب عليه:</label>
                    <input
                      type="text"
                      value={chequeBankName}
                      onChange={(e) => setChequeBankName(e.target.value)}
                      placeholder="بنك الكريمي..."
                      className="w-full p-2 bg-slate-900 border border-slate-700 focus:border-[#d4af37] rounded-lg outline-none text-white font-bold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-black text-[#f5d77f] text-[10px] block">تاريخ الاستحقاق:</label>
                    <input
                      type="date"
                      value={chequeDueDate}
                      onChange={(e) => setChequeDueDate(e.target.value)}
                      className="w-full p-2 bg-slate-900 border border-slate-700 focus:border-[#d4af37] rounded-lg outline-none text-white font-mono tabular-nums"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-black text-[#f5d77f] text-[10px] block">حالة الورقة:</label>
                    <select
                      value={chequeStatus}
                      onChange={(e) => setChequeStatus(e.target.value as ChequeStatus)}
                      className="w-full p-2 bg-slate-900 border border-slate-700 focus:border-[#d4af37] rounded-lg outline-none text-white font-bold"
                    >
                      <option value="under_collection">تحت التحصيل</option>
                      <option value="drawn">مسحوبة</option>
                      <option value="accepted">مقبولة (توريد للخزنة)</option>
                      <option value="bounced">مرتدة</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* 1. Name Input depending on activeType */}
            {activeType === 'receive' && (
              <div className="space-y-1">
                <label className="font-black text-[#f5d77f] text-[11px] block">اسم المرسل (الشخص أو شبكة الصرافة) *:</label>
                <input
                  type="text"
                  required
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="أدخل اسم مرسل الحوالة..."
                  className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none text-white placeholder-slate-500 font-bold"
                  autoFocus
                />
              </div>
            )}

            {activeType === 'send' && (
              <div className="space-y-1">
                <label className="font-black text-[#f5d77f] text-[11px] block">اسم المستلم أو الشركة المستفيدة *:</label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="أدخل اسم الشخص أو الشركة..."
                  className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none text-white placeholder-slate-500 font-bold"
                  autoFocus
                />
              </div>
            )}

            {activeType === 'custody' && (
              <div className="space-y-1">
                <label className="font-black text-[#f5d77f] text-[11px] block">الموظف / السائق المستهدف بالعهدة *:</label>
                <select
                  value={selectedEmployee}
                  onChange={(e) => setSelectedEmployee(e.target.value)}
                  className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none text-white font-bold"
                >
                  {employees.map(emp => (
                    <option key={emp.uid} value={emp.uid}>
                      {emp.name} ({emp.role === 'manager' ? 'مدير' : emp.role === 'engineer' ? 'مهندس صيانة' : 'موظف'})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeType === 'voucher' && (
              <div className="space-y-1">
                <label className="font-black text-[#f5d77f] text-[11px] block">استلمنا من المكرم (العميل / الدافع) *:</label>
                <input
                  type="text"
                  required
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="مثال: صالح محمد اليافعي..."
                  className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none text-white placeholder-slate-500 font-bold"
                  autoFocus
                />
              </div>
            )}

            {activeType === 'payment' && (
              <div className="space-y-1">
                <label className="font-black text-[#f5d77f] text-[11px] block">يصرف للمكرم (المورد / المستفيد) *:</label>
                <input
                  type="text"
                  required
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="أدخل اسم المورد، الموظف، أو المستفيد..."
                  className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none text-white placeholder-slate-500 font-bold"
                  autoFocus
                />
              </div>
            )}

            {activeType === 'expense' && (
              <div className="space-y-1">
                <label className="font-black text-[#f5d77f] text-[11px] block">بند المصروف التشغيلي السريع:</label>
                <div className="flex flex-wrap gap-1">
                  {['ضيافة واستقبال', 'إيجار المحل', 'أدوات نظافة', 'كهرباء ومياه', 'عمولة مبيعات', 'صيانة وتجهيزات', 'نقل وتوصيل'].map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDescription(preset)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-all border ${
                        description === preset
                          ? 'bg-[#d4af37]/20 border-[#d4af37] text-[#f5d77f]'
                          : 'bg-[#0b0f17] border-slate-800 text-slate-200 hover:border-[#d4af37]/40'
                      }`}
                    >
                      + {preset}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 2. Amount and Currency row */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2 space-y-1">
                <label className="font-black text-[#f5d77f] text-[11px] block">المبلغ رقماً *:</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none text-base font-black text-center text-[#f5d77f] font-mono tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label className="font-black text-[#f5d77f] text-[11px] block">العملة:</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none text-white text-center font-black h-[42px]"
                >
                  <option value="YER">YER (يمني)</option>
                  <option value="SAR">SAR (سعودي)</option>
                  <option value="USD">USD (دولار)</option>
                </select>
              </div>
            </div>

            {/* 3. Safe/Box Destination selector */}
            <div className="space-y-1">
              <label className="font-black text-[#f5d77f] text-[11px] block">
                {activeType === 'receive' || activeType === 'voucher' || (activeType === 'cheque' && chequePaperType === 'receivable')
                  ? 'الصندوق / الحساب البنكي المستلم:'
                  : 'الصندوق / الحساب البنكي المخصوم منه:'}
              </label>
              <select
                value={selectedBox}
                onChange={(e) => setSelectedBox(e.target.value)}
                className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none text-white font-bold"
              >
                {boxes.map(bx => (
                  <option key={bx.id} value={bx.id}>
                    {bx.name} {bx.id === 'CASH_BOX' ? '⭐' : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* 4. Remittance Number field */}
            {(activeType === 'receive' || activeType === 'send') && (
              <div className="space-y-1">
                <label className="font-black text-[#f5d77f] text-[11px] block">رقم الحوالة / المرجع:</label>
                <input
                  type="text"
                  value={remittanceNumber}
                  onChange={(e) => setRemittanceNumber(e.target.value)}
                  placeholder="أدخل رقم إشعار الحوالة..."
                  className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none text-white font-mono placeholder-slate-500"
                />
              </div>
            )}

            {/* 5. description/reason */}
            <div className="space-y-1">
              <label className="font-black text-[#f5d77f] text-[11px] block">وذلك مقابل (بيان السند):</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="اكتب بيان السند أو الملاحظات..."
                className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none text-white font-bold"
              />
            </div>

            {/* 5.5 Live Checkbook Registry List inside Cheque Tab */}
            {activeType === 'cheque' && (
              <div className="space-y-2 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-black text-[#d4af37]">سجل الشيكات والأوراق التجارية ({chequesList.length})</span>
                  <div className="flex items-center gap-1">
                    {[
                      { id: 'all', label: 'الكل' },
                      { id: 'under_collection', label: 'تحت التحصيل' },
                      { id: 'drawn', label: 'مسحوبة' },
                      { id: 'accepted', label: 'مقبولة' },
                      { id: 'bounced', label: 'مرتدة' }
                    ].map(f => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setChequeFilterStatus(f.id as any)}
                        className={`px-2 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                          chequeFilterStatus === f.id ? 'bg-[#d4af37] text-slate-950' : 'bg-slate-900 text-slate-400 border border-slate-800'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="max-h-36 overflow-y-auto space-y-1.5 pr-0.5">
                  {chequesList
                    .filter(c => chequeFilterStatus === 'all' || c.status === chequeFilterStatus)
                    .slice(0, 15)
                    .map(chq => {
                      const statusMeta = {
                        under_collection: { text: 'تحت التحصيل', cls: 'text-amber-400 border-amber-500/30 bg-amber-500/10' },
                        drawn: { text: 'مسحوبة', cls: 'text-cyan-400 border-cyan-500/30 bg-cyan-500/10' },
                        accepted: { text: 'مقبولة', cls: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' },
                        bounced: { text: 'مرتدة', cls: 'text-rose-400 border-rose-500/30 bg-rose-500/10' }
                      }[chq.status] || { text: chq.status, cls: 'text-slate-400 border-slate-700' };

                      return (
                        <div key={chq.id} className="p-2 rounded-lg bg-[#0b0f17] border border-slate-800 flex items-center justify-between gap-2 text-[10px]">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 font-black text-white truncate">
                              <span className="font-mono text-[#d4af37] tabular-nums">#{chq.chequeNumber}</span>
                              <span>·</span>
                              <span className="truncate">{chq.counterpartyName}</span>
                              <span>·</span>
                              <span className="font-mono text-emerald-400 tabular-nums">{Number(chq.amount || 0).toLocaleString()} {chq.currency}</span>
                            </div>
                            <div className="text-slate-400 flex items-center gap-1.5 mt-0.5">
                              <span>{chq.paperType === 'receivable' ? 'ورقة قبض' : 'ورقة صرف'}</span>
                              <span>·</span>
                              <span>{chq.bankName}</span>
                              <span>·</span>
                              <span className="font-mono tabular-nums">استحقاق: {chq.dueDate}</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className={`px-1.5 py-0.5 rounded border text-[9px] font-bold ${statusMeta.cls}`}>
                              {statusMeta.text}
                            </span>
                            {chq.status !== 'accepted' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await chequeAndNotesService.transitionChequeStatus({
                                    cheque: chq,
                                    newStatus: 'accepted',
                                    performedBy: { uid: profile?.uid, name: profile?.name, role: profile?.role }
                                  });
                                }}
                                className="px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[9px] font-black cursor-pointer"
                                title="قبول وتحصيل في الخزنة"
                              >
                                قبول
                              </button>
                            )}
                            {chq.status !== 'bounced' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await chequeAndNotesService.transitionChequeStatus({
                                    cheque: chq,
                                    newStatus: 'bounced',
                                    performedBy: { uid: profile?.uid, name: profile?.name, role: profile?.role }
                                  });
                                }}
                                className="px-1.5 py-0.5 rounded bg-rose-600/80 hover:bg-rose-500 text-white text-[9px] font-black cursor-pointer"
                                title="تسجيل الشيك كمرتد"
                              >
                                مرتد
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  {chequesList.length === 0 && (
                    <div className="text-center py-3 text-slate-500 text-[10px]">
                      لا توجد شيكات أو أوراق تجارية مسجلة حالياً
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 6. Form control Actions */}
            <div className="flex gap-2 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-center cursor-pointer transition-all"
              >
                إغلاق
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-2.5 bg-gradient-to-r from-[#d4af37] to-amber-500 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black rounded-xl text-center flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <RefreshCw size={14} className="animate-spin" />
                    <span>جاري ترحيل السند...</span>
                  </>
                ) : (
                  <>
                    <Check size={15} />
                    <span>{activeType === 'cheque' ? 'حفظ وقيد الورقة التجارية' : 'اعتماد وترحيل السند الفوري'}</span>
                  </>
                )}
              </button>
            </div>
          </form>
          )}
        </div>
      </div>
    </div>
  );
};

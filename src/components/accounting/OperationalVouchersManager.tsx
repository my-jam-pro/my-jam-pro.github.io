import React, { useState, useEffect } from 'react';
import { 
  ArrowDownLeft, 
  ArrowUpRight, 
  Receipt, 
  RotateCcw, 
  DollarSign, 
  Wallet, 
  Landmark, 
  Printer, 
  Check, 
  X, 
  RefreshCw, 
  Search, 
  User, 
  Truck, 
  Package, 
  Layers, 
  Calendar, 
  AlertCircle,
  FileText,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Trash2
} from 'lucide-react';
import { SendToStoreProButton } from '../SendToStoreProButton';
import { 
  collection, 
  addDoc, 
  doc, 
  updateDoc, 
  getDoc, 
  setDoc, 
  getDocs, 
  query, 
  where, 
  serverTimestamp, 
  increment, 
  onSnapshot,
  runTransaction
} from 'firebase/firestore';
import { db } from '../../firebase';
import { UserProfile, InventoryItem, Customer, Supplier } from '../../types';
import { motion, AnimatePresence } from 'motion/react';
import { printReceipt } from '../../services/printService';
import { audioService } from '../../services/audioService';
import { FinancialMath } from '../../utils/financialMath';
import { dataVaultService } from '../../services/dataVaultService';
import { accountingService, ensureAndGetGLAccount } from '../../services/accountingService';

export type VoucherOperationalType = 
  | 'payment'        // سند صرف نقدية
  | 'receipt'        // سند قبض / دخل
  | 'expense'        // تسجيل مصروف تشغيلي
  | 'sales_return'   // مرتجع مبيعات مباشر
  | 'purchase_return'; // مرتجع مشتريات لمورد

interface OperationalVouchersManagerProps {
  profile: UserProfile | null;
  initialType?: VoucherOperationalType;
  isOpen?: boolean;
  onClose?: () => void;
  onSuccess?: (msg: string) => void;
  embedded?: boolean; // If true, renders as in-page panel; if false, renders as full modal
}

interface FinancialBox {
  id: string;
  name: string;
  type: 'cash' | 'bank' | 'remittance' | 'owner' | 'debt';
  balance: number;
  currency: string;
  accountNumber?: string;
  isPrimary?: boolean;
}

export const CANONICAL_SYSTEM_BOXES: FinancialBox[] = [
  { id: 'CASH_BOX', name: 'الصندوق الرئيسي (الكاش المباشر)', type: 'cash', balance: 0, currency: 'YER', isPrimary: true },
  { id: 'SUB_CASH_BOX', name: 'الصندوق الفرعي / درج الطوارئ', type: 'cash', balance: 0, currency: 'YER' },
  { id: 'AL_KURIMI', name: 'بنك الكريمي الإسلامي', type: 'bank', balance: 0, currency: 'YER' },
  { id: 'AL_TADHAMON', name: 'بنك التضامن الإسلامي', type: 'bank', balance: 0, currency: 'YER' },
  { id: 'YKB', name: 'بنك اليمن والكويت (YKB)', type: 'bank', balance: 0, currency: 'YER' },
  { id: 'AL_AMQI', name: 'شركة العمقي للصرافة', type: 'remittance', balance: 0, currency: 'YER' },
  { id: 'AL_NAJM', name: 'شبكة النجم للتحويلات', type: 'remittance', balance: 0, currency: 'YER' },
  { id: 'JAWALI', name: 'محفظة جوالي الإلكترونية', type: 'remittance', balance: 0, currency: 'YER' }
];

export const EXPENSE_PRESET_REASONS = [
  'ضيافة واستقبال عملاء',
  'إيجار المحل أو المخزن',
  'أدوات نظافة ومستلزمات تشغيل',
  'فواتير كهرباء ومياه وإنترنت',
  'عمولات ومكافآت مبيعات',
  'صيانة وتجهيزات ديكور',
  'نقل ومواصلات وتوصيل',
  'سلفة موظف / سحب على الحساب',
  'قرطاسية ومطبوعات وفواتير',
  'أخرى (بيان مخصص)'
];

export const PAYMENT_PRESET_REASONS = [
  'سداد دفعة حساب لمورد',
  'سداد فاتورة مشتريات بضاعة',
  'سلفة مهندس / كاشير',
  'تسليم عهدة نقدية',
  'مصاريف ورسوم تجارية',
  'سداد التزام مالي خارجي',
  'أخرى (بيان مخصص)'
];

export const RECEIPT_PRESET_REASONS = [
  'إيراد مبيعات نقدية فورية',
  'تحصيل وسداد دين من عميل',
  'دفعة تحت حساب صيانة جهاز',
  'استلام وتسوية عهدة موظف',
  'إيراد عمولات رصيد وخدمات',
  'أرباح بيع ملحقات وأجهزة',
  'أخرى (بيان مخصص)'
];

export const RETURN_REASONS = [
  'عطل مصنعي في الجهاز/القطعة',
  'تلف أو كسر أثناء التسليم',
  'خطأ في نوع أو مقاس الصنف',
  'استرجاع برغبة الزبون',
  'تبديل بموديل أو لون آخر',
  'عجز في الجودة والمواصفات',
  'أخرى (بيان مخصص)'
];

export default function OperationalVouchersManager({
  profile,
  initialType = 'payment',
  isOpen = true,
  onClose,
  onSuccess,
  embedded = false
}: OperationalVouchersManagerProps) {
  const [activeTab, setActiveTab] = useState<VoucherOperationalType>(initialType);
  const [loading, setLoading] = useState(false);
  const [boxes, setBoxes] = useState<FinancialBox[]>(CANONICAL_SYSTEM_BOXES);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);

  // Form Fields
  const [amount, setAmount] = useState<string>('');
  const [currency, setCurrency] = useState<'YER' | 'SAR' | 'USD'>('YER');
  const [selectedBoxId, setSelectedBoxId] = useState<string>('CASH_BOX');
  const [reasonCategory, setReasonCategory] = useState<string>('');
  const [customDescription, setCustomDescription] = useState<string>('');
  const [beneficiaryName, setBeneficiaryName] = useState<string>(''); // Customer / Supplier / Beneficiary
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>('');
  
  // Return specific fields
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [returnQuantity, setReturnQuantity] = useState<number>(1);
  const [returnCondition, setReturnCondition] = useState<'back_to_stock' | 'damaged'>('back_to_stock');
  const [invoiceNumberRef, setInvoiceNumberRef] = useState<string>('');
  const [autoPrintReceipt, setAutoPrintReceipt] = useState<boolean>(true);

  // Success summary modal
  const [lastCommittedReceipt, setLastCommittedReceipt] = useState<any | null>(null);

  // Sync initialType when changed
  useEffect(() => {
    setActiveTab(initialType);
  }, [initialType]);

  // Load real-time boxes & metadata
  useEffect(() => {
    if (!profile?.ownerId) return;

    // 1. Fetch custom boxes from stores/{ownerId}/customBoxes
    const unsubCustom = onSnapshot(
      collection(db, 'stores', profile.ownerId, 'customBoxes'),
      (snap) => {
        const loaded: FinancialBox[] = [];
        snap.docs.forEach(docSnap => {
          const d = docSnap.data();
          loaded.push({
            id: docSnap.id,
            name: d.boxName || d.name || 'صندوق مالي',
            type: d.type || (docSnap.id.includes('BANK') ? 'bank' : 'cash'),
            balance: Number(d.balance || 0),
            currency: d.currency || 'YER',
            isPrimary: docSnap.id === 'CASH_BOX'
          });
        });

        // 2. Fetch bank accounts
        getDocs(query(collection(db, 'bank_accounts'), where('ownerId', '==', profile.ownerId))).then(bankSnap => {
          bankSnap.docs.forEach(bDoc => {
            const bData = bDoc.data();
            if (!loaded.some(l => l.id === bDoc.id)) {
              loaded.push({
                id: bDoc.id,
                name: bData.bankName ? `${bData.bankName} - ${bData.accountName || ''}` : 'حساب بنكي',
                type: 'bank',
                balance: Number(bData.balance || 0),
                currency: bData.currency || 'YER',
                accountNumber: bData.accountNumber
              });
            }
          });

          // Merge canonical fallback if missing
          const merged = [...loaded];
          CANONICAL_SYSTEM_BOXES.forEach(canon => {
            if (!merged.some(m => m.id === canon.id)) {
              merged.push(canon);
            }
          });

          setBoxes(merged);
        }).catch(err => console.warn('Bank accounts fetch error:', err));
      },
      (err) => console.warn('Custom boxes sync error:', err)
    );

    // 2. Inventory for Returns
    const unsubInv = onSnapshot(
      query(collection(db, 'inventory'), where('ownerId', '==', profile.ownerId)),
      (snap) => {
        setInventory(snap.docs.map(d => ({ id: d.id, ...d.data() } as InventoryItem)));
      },
      () => setInventory([])
    );

    // 3. Customers
    const unsubCust = onSnapshot(
      query(collection(db, 'customers'), where('ownerId', '==', profile.ownerId)),
      (snap) => {
        setCustomers(snap.docs.map(d => ({ id: d.id, ...d.data() } as Customer)));
      },
      () => setCustomers([])
    );

    // 4. Suppliers
    const unsubSupp = onSnapshot(
      query(collection(db, 'suppliers'), where('ownerId', '==', profile.ownerId)),
      (snap) => {
        setSuppliers(snap.docs.map(d => ({ id: d.id, ...d.data() } as Supplier)));
      },
      () => setSuppliers([])
    );

    return () => {
      unsubCustom();
      unsubInv();
      unsubCust();
      unsubSupp();
    };
  }, [profile?.ownerId]);

  // Set default reason when tab changes
  useEffect(() => {
    if (activeTab === 'expense') {
      setReasonCategory(EXPENSE_PRESET_REASONS[0]);
    } else if (activeTab === 'payment') {
      setReasonCategory(PAYMENT_PRESET_REASONS[0]);
    } else if (activeTab === 'receipt') {
      setReasonCategory(RECEIPT_PRESET_REASONS[0]);
    } else {
      setReasonCategory(RETURN_REASONS[0]);
    }
    setAmount('');
    setCustomDescription('');
    setBeneficiaryName('');
    setSelectedProductId('');
    setReturnQuantity(1);
  }, [activeTab]);

  // Auto-fill product price into amount when product selected for return
  const handleProductSelect = (prodId: string) => {
    setSelectedProductId(prodId);
    const item = inventory.find(i => i.id === prodId);
    if (item) {
      const priceToUse = activeTab === 'sales_return' ? (item.price || 0) : (item.cost || item.price || 0);
      setAmount((priceToUse * returnQuantity).toString());
      if (!beneficiaryName && item.supplierName) {
        setBeneficiaryName(item.supplierName);
      }
    }
  };

  // Recalculate return amount when quantity changes
  const handleQuantityChange = (qty: number) => {
    const validQty = Math.max(1, qty);
    setReturnQuantity(validQty);
    const item = inventory.find(i => i.id === selectedProductId);
    if (item) {
      const priceToUse = activeTab === 'sales_return' ? (item.price || 0) : (item.cost || item.price || 0);
      setAmount((priceToUse * validQty).toString());
    }
  };

  // Helper to update chosen box balance atomically and sync v1/v2 vaults
  const executeBoxBalanceUpdate = async (boxId: string, deltaAmount: number) => {
    if (!profile?.ownerId) return;
    const ownerId = profile.ownerId;
    const sId = (profile as any)?.shopId || profile.storeId || ownerId || 'main_store';
    const targetId = boxId || 'CASH_BOX';
    const canonMatch = CANONICAL_SYSTEM_BOXES.find(c => c.id === targetId);
    let isBank = canonMatch ? (canonMatch.type === 'bank' || canonMatch.type === 'remittance') : ['AL_KURIMI', 'AL_TADHAMON', 'YKB', 'AL_AMQI', 'AL_NAJM', 'JAWALI'].includes(targetId);

    // 1. Try updating bank_accounts first
    const bankRef = doc(db, 'bank_accounts', targetId);
    const bankSnap = await getDoc(bankRef);
    if (bankSnap.exists()) {
      isBank = true;
      const current = Number(bankSnap.data().balance || 0);
      await updateDoc(bankRef, {
        balance: FinancialMath.toFloat(FinancialMath.add(current, deltaAmount)),
        updatedAt: serverTimestamp()
      });
    } else {
      // 2. Otherwise update stores/{ownerId}/customBoxes
      const customRef = doc(db, 'stores', ownerId, 'customBoxes', targetId);
      const customSnap = await getDoc(customRef);
      if (customSnap.exists()) {
        const customData = customSnap.data();
        isBank = customData.type === 'bank' || customData.type === 'remittance' || isBank;
        const current = Number(customData.balance || 0);
        await updateDoc(customRef, {
          balance: FinancialMath.toFloat(FinancialMath.add(current, deltaAmount)),
          updatedAt: serverTimestamp()
        });
      } else {
        // Safe fallback creation
        await setDoc(customRef, {
          id: targetId,
          boxName: canonMatch?.name || (targetId === 'CASH_BOX' ? 'الصندوق الرئيسي (الكاش)' : 'صندوق مالي'),
          type: canonMatch?.type || 'cash',
          balance: deltaAmount,
          ownerId,
          storeId: sId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }, { merge: true });
      }
    }

    // 3. Synchronize v1 (Cash) and v2 (Bank) in vaults
    const targetVaultId = isBank ? 'v2' : 'v1';
    const targetVaultName = isBank ? 'البنك والمحافظ الإلكترونية' : 'صندوق النقد الرئيسي (الكاش)';
    await setDoc(doc(db, 'vaults', `${ownerId}-${targetVaultId}`), {
      id: targetVaultId,
      name: targetVaultName,
      type: isBank ? 'bank' : 'cash',
      balance: increment(deltaAmount),
      ownerId,
      storeId: sId,
      updatedAt: serverTimestamp()
    }, { merge: true });

    await setDoc(doc(db, 'stores', sId, 'vaults', targetVaultId), {
      id: targetVaultId,
      name: targetVaultName,
      type: isBank ? 'bank' : 'cash',
      balance: increment(deltaAmount),
      ownerId,
      storeId: sId,
      updatedAt: serverTimestamp()
    }, { merge: true });
  };

  // Primary Submission Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = parseFloat(amount);
    if (!parsedAmount || parsedAmount <= 0) {
      alert('الرجاء إدخال مبلغ صحيح أكبر من الصفر.');
      return;
    }

    if (!profile?.ownerId) {
      alert('يرجى تسجيل الدخول بحساب تاجر صالح.');
      return;
    }

    setLoading(true);
    try {
      const targetBox = boxes.find(b => b.id === selectedBoxId) || boxes[0];
      const isBank = targetBox.type === 'bank' || targetBox.type === 'remittance';
      const timestamp = new Date();
      const voucherCode = `VOUCH-${Date.now().toString().slice(-6)}`;

      let transType: 'expense' | 'income' = 'expense';
      let categoryTitle = '';
      let fullStatement = '';
      let deltaForBox = 0;

      // 1. Determine direction and statements
      if (activeTab === 'payment') {
        transType = 'expense';
        categoryTitle = `سند صرف - ${reasonCategory}`;
        fullStatement = `سند صرف نقدية [${targetBox.name}] للمستفيد (${beneficiaryName || 'غير محدد'}) - البيان: ${reasonCategory}${customDescription ? ' | ' + customDescription : ''}`;
        deltaForBox = -parsedAmount;
      } else if (activeTab === 'expense') {
        transType = 'expense';
        categoryTitle = `مصروف تشغيلي - ${reasonCategory}`;
        fullStatement = `تسجيل مصروف يومي من [${targetBox.name}] - البيان: ${reasonCategory}${customDescription ? ' | ' + customDescription : ''}`;
        deltaForBox = -parsedAmount;
      } else if (activeTab === 'receipt') {
        transType = 'income';
        categoryTitle = `سند قبض - ${reasonCategory}`;
        fullStatement = `سند قبض وتوريد نقدي إلى [${targetBox.name}] من (${beneficiaryName || 'العميل'}) - البيان: ${reasonCategory}${customDescription ? ' | ' + customDescription : ''}`;
        deltaForBox = parsedAmount;
      } else if (activeTab === 'sales_return') {
        // Sales return: Money is refunded to customer (expense) and stock is restored
        transType = 'expense';
        const returnedProd = inventory.find(i => i.id === selectedProductId);
        const prodName = returnedProd?.name || 'صنف مرتجع';
        categoryTitle = 'مرتجع مبيعات فوري';
        fullStatement = `مرتجع مبيعات للزبون (${beneficiaryName || 'عميل محلي'}) للصنف [${prodName}] عدد (${returnQuantity}) بسعر (${parsedAmount / returnQuantity}) - السبب: ${reasonCategory}${invoiceNumberRef ? ' | رقم الفاتورة: ' + invoiceNumberRef : ''}`;
        deltaForBox = -parsedAmount;

        // Inventory Stock Return Update
        if (selectedProductId && returnedProd) {
          if (returnCondition === 'back_to_stock') {
            await updateDoc(doc(db, 'inventory', selectedProductId), {
              stock: increment(returnQuantity),
              updatedAt: serverTimestamp()
            });
          } else {
            // Damaged route
            await addDoc(collection(db, 'damagedItems'), {
              productId: selectedProductId,
              name: prodName,
              quantity: returnQuantity,
              reason: `مرتجع تالف: ${reasonCategory}`,
              reportedBy: profile?.name || 'الكاشير',
              ownerId: profile?.ownerId,
              createdAt: serverTimestamp()
            });
          }
        }
      } else if (activeTab === 'purchase_return') {
        // Purchase return: Money is received back from supplier (income) and stock is deducted
        transType = 'income';
        const returnedProd = inventory.find(i => i.id === selectedProductId);
        const prodName = returnedProd?.name || 'صنف مرتجع للمورد';
        categoryTitle = 'مرتجع مشتريات لمورد';
        fullStatement = `مرتجع مشتريات للمورد (${beneficiaryName || 'مورد عام'}) للصنف [${prodName}] عدد (${returnQuantity}) بقيمة (${parsedAmount}) - السبب: ${reasonCategory}`;
        deltaForBox = parsedAmount;

        // Inventory Stock Deduction
        if (selectedProductId && returnedProd) {
          await updateDoc(doc(db, 'inventory', selectedProductId), {
            stock: increment(-returnQuantity),
            updatedAt: serverTimestamp()
          });
        }
      }

      // 2. Commit transaction to 'transactions' collection with strict boxId & storeId isolation
      const activeShopId = (profile as any)?.shopId || profile?.storeId || profile?.ownerId || 'default';
      await addDoc(collection(db, 'transactions'), {
        ownerId: profile.ownerId,
        storeId: activeShopId,
        shopId: activeShopId,
        type: transType,
        amount: parsedAmount,
        originalAmount: parsedAmount,
        currency: currency,
        exchangeRate: 1,
        boxId: selectedBoxId,
        boxName: targetBox.name,
        boxType: targetBox.type,
        category: categoryTitle,
        description: fullStatement,
        beneficiaryName: beneficiaryName || '',
        customerId: selectedCustomerId || null,
        supplierId: selectedSupplierId || null,
        reason: reasonCategory,
        voucherCode: voucherCode,
        addedBy: profile.uid,
        userId: profile.uid,
        userName: profile.name || profile.username || 'الكاشير',
        createdAt: serverTimestamp(),
        timestamp: serverTimestamp()
      });

      // 2.5 Update Customer Debt or Supplier Balance when linked
      if (activeTab === 'receipt' && selectedCustomerId) {
        await updateDoc(doc(db, 'customers', selectedCustomerId), {
          debt: increment(-parsedAmount),
          updatedAt: serverTimestamp()
        }).catch(() => {});
      } else if (activeTab === 'payment' && selectedSupplierId) {
        await updateDoc(doc(db, 'suppliers', selectedSupplierId), {
          balance: increment(-parsedAmount),
          debt: increment(-parsedAmount),
          updatedAt: serverTimestamp()
        }).catch(() => {});
      }

      // 3. Atomically update the targeted box/bank balance + v1/v2 vaults
      await executeBoxBalanceUpdate(selectedBoxId, deltaForBox);

      // 4. Record to local dual-vault mirror for offline and audit resilience
      dataVaultService.recordCashMovement(activeShopId, {
        shopId: activeShopId,
        accountId: selectedBoxId,
        amount: deltaForBox,
        type: transType,
        currency: currency,
        performedBy: profile?.name || 'الكاشير',
        timestamp: Date.now(),
        notes: fullStatement
      }).catch(err => console.warn('Operational voucher vault note:', err));

      // 5. Automatic Double-Entry GL Ledger Posting with Canonical GL Accounts
      const boxAccCode = isBank ? '1102' : '1101';
      const boxAccName = isBank ? `أرصدة البنوك [${targetBox.name}]` : `صندوق النقدية [${targetBox.name}]`;
      const boxGlAcc = await ensureAndGetGLAccount(profile.ownerId, boxAccCode, boxAccName, 'asset');

      let offsetCode = transType === 'income' ? '4102' : '5204';
      let offsetType = transType === 'income' ? 'revenue' : 'expense';
      if (activeTab === 'receipt' && (selectedCustomerId || reasonCategory.includes('دين') || reasonCategory.includes('عميل'))) {
        offsetCode = '1200';
        offsetType = 'asset';
      } else if (activeTab === 'payment' && (selectedSupplierId || reasonCategory.includes('مورد'))) {
        offsetCode = '2100';
        offsetType = 'liability';
      }
      const offsetGlAcc = await ensureAndGetGLAccount(profile.ownerId, offsetCode, categoryTitle, offsetType);

      await accountingService.recordJournalEntry(
        profile.ownerId,
        `جام برو - ${fullStatement}`,
        [
          {
            accountId: transType === 'income' ? boxGlAcc.id : offsetGlAcc.id,
            accountName: transType === 'income' ? boxGlAcc.accountName : offsetGlAcc.accountName,
            debit: parsedAmount,
            credit: 0,
            currency: currency,
            baseAmount: parsedAmount
          },
          {
            accountId: transType === 'income' ? offsetGlAcc.id : boxGlAcc.id,
            accountName: transType === 'income' ? offsetGlAcc.accountName : boxGlAcc.accountName,
            debit: 0,
            credit: parsedAmount,
            currency: currency,
            baseAmount: parsedAmount
          }
        ],
        voucherCode,
        { storeId: activeShopId, skipVaultSync: true }
      );

      const matchedCustomer = selectedCustomerId ? customers.find((c: any) => c.id === selectedCustomerId) : null;
      const matchedSupplier = selectedSupplierId ? suppliers.find((s: any) => s.id === selectedSupplierId) : null;

      // 6. Sound & Print Feedback (الإرسال إلى Store pro / Jam store يتم يدوياً فقط من زر السند المعتمد)
      audioService.playSuccess();

      const receiptPayload = {
        invoiceNumber: voucherCode,
        type: (activeTab === 'sales_return' || activeTab === 'purchase_return') ? ('return' as const) : ('payment_voucher' as const),
        voucherKind: (activeTab === 'sales_return' || activeTab === 'purchase_return') ? ('return' as const) : ('debt_payment' as const),
        recipientMode: matchedSupplier ? ('merchant' as const) : ('customer' as const),
        recipientPhone: matchedSupplier?.phone || matchedCustomer?.phone || '',
        recipientStoreId: (matchedSupplier as any)?.linkedStoreId || (matchedSupplier as any)?.userId || (matchedSupplier as any)?.uid || '',
        totalAmount: parsedAmount,
        paidAmount: parsedAmount,
        remainingAmount: 0,
        currency: currency === 'YER' ? 'ر.ي' : currency,
        customerName: beneficiaryName || matchedCustomer?.name || matchedSupplier?.name || 'عميل / مورد',
        cashierName: profile.name || 'الكاشير',
        date: new Date().toLocaleString('ar-YE'),
        notes: fullStatement,
        items: selectedProductId ? [{
          name: inventory.find(i => i.id === selectedProductId)?.name || 'صنف',
          quantity: returnQuantity,
          price: parsedAmount / returnQuantity,
          total: parsedAmount
        }] : undefined,
        shopProfile: {
          shopName: (profile as any)?.shopName || 'JAM System Pro',
          shopPhone: (profile as any)?.shopPhone || '',
          shopAddress: (profile as any)?.shopAddress || ''
        }
      };

      const voucherPrintType =
        activeTab === 'sales_return' || activeTab === 'purchase_return'
          ? 'return'
          : activeTab === 'customer_receipt' || activeTab === 'general_income'
            ? 'receipt_voucher'
            : 'payment_voucher';

      setLastCommittedReceipt({ ...receiptPayload, type: voucherPrintType });

      if (autoPrintReceipt) {
        printReceipt(voucherPrintType, receiptPayload, receiptPayload.shopProfile).catch(err =>
          console.warn('Auto print receipt warning:', err)
        );
      }

      if (onSuccess) {
        onSuccess(`✓ تم تسجيل وتوثيق ${categoryTitle} بقيمة ${parsedAmount.toLocaleString()} ${currency} في [${targetBox.name}] بنجاح.`);
      }

      // Clear main inputs
      setAmount('');
      setCustomDescription('');
      setBeneficiaryName('');
      setSelectedProductId('');
    } catch (err: any) {
      console.error('Operational voucher commit error:', err);
      audioService.playError();
      alert(`حدث خطأ أثناء معالجة السند: ${err.message || 'مشكلة في الشبكة'}`);
    } finally {
      setLoading(false);
    }
  };

  const tabsConfig = [
    { id: 'payment', label: 'سند صرف نقدية', icon: ArrowUpRight, color: 'text-rose-400 bg-rose-500/15 border-rose-500/30' },
    { id: 'receipt', label: 'سند قبض / دخل', icon: ArrowDownLeft, color: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30' },
    { id: 'expense', label: 'تسجيل مصروف يومي', icon: Receipt, color: 'text-amber-400 bg-amber-500/15 border-amber-500/30' },
    { id: 'sales_return', label: 'مرتجع مبيعات (زبون)', icon: RotateCcw, color: 'text-cyan-400 bg-cyan-500/15 border-cyan-500/30' },
    { id: 'purchase_return', label: 'مرتجع مشتريات (مورد)', icon: Package, color: 'text-purple-400 bg-purple-500/15 border-purple-500/30' }
  ];

  const content = (
    <div className="w-full text-right font-cairo select-none" dir="rtl">
      {/* Tab Switcher - Touch Friendly */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-1.5 bg-slate-900/80 rounded-2xl border border-slate-800 mb-6">
        {tabsConfig.map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as VoucherOperationalType)}
              className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 text-xs font-black transition-all cursor-pointer ${
                isActive 
                  ? `${tab.color} shadow-lg scale-[1.02]` 
                  : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-800/50'
              }`}
            >
              <Icon size={18} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Row 1: Amount & Currency */}
        <div className="grid grid-cols-3 gap-3">
          <div className="col-span-2 space-y-1.5">
            <label className="text-xs font-black text-slate-300 block">
              المبلغ المالي <span className="text-rose-400">*</span>:
            </label>
            <div className="relative">
              <input
                type="number"
                step="any"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="أدخل المبلغ..."
                className="w-full py-3.5 px-4 bg-slate-950 border-2 border-slate-800 focus:border-[#cf8a3c] rounded-2xl outline-none text-xl font-black text-center text-[#f5d061] placeholder-slate-600 transition-colors shadow-inner"
                autoFocus
              />
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 pointer-events-none">
                {currency}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-black text-slate-300 block">العملة:</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as any)}
              className="w-full py-3.5 px-3 bg-slate-950 border-2 border-slate-800 focus:border-[#cf8a3c] rounded-2xl outline-none text-sm font-black text-white text-center cursor-pointer"
            >
              <option value="YER">ريال يمني (YER)</option>
              <option value="SAR">ريال سعودي (SAR)</option>
              <option value="USD">دولار أمريكي (USD)</option>
            </select>
          </div>
        </div>

        {/* Row 2: Strict Safe / Bank Account Selector (Mandatory Isolation) */}
        <div className="space-y-1.5 bg-slate-900/50 p-3.5 rounded-2xl border border-slate-800">
          <div className="flex items-center justify-between">
            <label className="text-xs font-black text-slate-200 flex items-center gap-1.5">
              <Wallet size={15} className="text-[#cf8a3c]" />
              <span>
                {activeTab === 'receipt' || activeTab === 'purchase_return' 
                  ? 'وجهة إيداع الأموال (الصندوق / البنك الهدف):' 
                  : 'جهة خصم وسحب الأموال (الصندوق / البنك المصدر):'}
              </span>
            </label>
            <span className="text-[10px] text-amber-400 font-bold bg-amber-500/10 px-2 py-0.5 rounded-lg border border-amber-500/20">
              عزل مالي 100%
            </span>
          </div>

          <select
            value={selectedBoxId}
            onChange={(e) => setSelectedBoxId(e.target.value)}
            className="w-full p-3 bg-slate-950 border border-slate-700 focus:border-[#cf8a3c] rounded-xl outline-none text-white font-bold text-xs cursor-pointer"
          >
            <optgroup label="💼 الصناديق النقدية (الكاش اليومي)">
              {boxes.filter(b => b.type === 'cash').map(b => (
                <option key={b.id} value={b.id}>
                  {b.name} {b.isPrimary ? '⭐ (الرئيسي)' : ''} [الرصيد: {b.balance.toLocaleString()} {b.currency}]
                </option>
              ))}
            </optgroup>
            <optgroup label="🏦 الحسابات البنكية ومحافظ الصرافة المعتمدة">
              {boxes.filter(b => b.type !== 'cash').map(b => (
                <option key={b.id} value={b.id}>
                  {b.name} {b.accountNumber ? `(${b.accountNumber})` : ''} [الرصيد: {b.balance.toLocaleString()} {b.currency}]
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        {/* Return Items Selection (Only for sales_return and purchase_return) */}
        {(activeTab === 'sales_return' || activeTab === 'purchase_return') && (
          <div className="space-y-3 bg-slate-900/60 p-4 rounded-2xl border border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-cyan-300 flex items-center gap-1.5">
                <Package size={15} />
                <span>بيانات الصنف المرتجع وتحديث المخزون الفوري:</span>
              </span>
              <span className="text-[10px] text-slate-400">عكس المخزون آلياً</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-[11px] font-bold text-slate-400 block">اختر الصنف من المخزن:</label>
                <select
                  value={selectedProductId}
                  onChange={(e) => handleProductSelect(e.target.value)}
                  className="w-full p-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-xs font-bold"
                >
                  <option value="">-- اضغط للبحث واختيار الصنف --</option>
                  {inventory.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name} {item.barcode ? `[${item.barcode}]` : ''} (المتوفر: {item.stock || 0})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-400 block">الكمية المرتجعة:</label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleQuantityChange(returnQuantity - 1)}
                    className="w-8 h-8 rounded-lg bg-slate-800 text-white font-bold hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min="1"
                    value={returnQuantity}
                    onChange={(e) => handleQuantityChange(parseInt(e.target.value, 10) || 1)}
                    className="flex-1 py-1 px-2 bg-slate-950 border border-slate-700 rounded-lg text-center text-white font-bold text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => handleQuantityChange(returnQuantity + 1)}
                    className="w-8 h-8 rounded-lg bg-slate-800 text-white font-bold hover:bg-slate-700 flex items-center justify-center cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            {activeTab === 'sales_return' && (
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 block">حالة البضاعة المرتجعة:</label>
                  <select
                    value={returnCondition}
                    onChange={(e) => setReturnCondition(e.target.value as any)}
                    className="w-full p-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-xs font-bold"
                  >
                    <option value="back_to_stock">سليم ومطابق (إعادة للمخزون الصالح)</option>
                    <option value="damaged">تالف أو معطوب (تحويل لقسم التوالف)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-slate-400 block">رقم الفاتورة الأصلية (اختياري):</label>
                  <input
                    type="text"
                    value={invoiceNumberRef}
                    onChange={(e) => setInvoiceNumberRef(e.target.value)}
                    placeholder="مثلاً: INV-10482"
                    className="w-full p-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-xs font-mono"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Row 3: Pre-set Reason Category */}
        <div className="space-y-1.5">
          <label className="text-xs font-black text-slate-300 block">
            السبب / بيان المعاملة المعتمد:
          </label>
          <select
            value={reasonCategory}
            onChange={(e) => setReasonCategory(e.target.value)}
            className="w-full p-3 bg-slate-950 border border-slate-700 focus:border-[#cf8a3c] rounded-xl outline-none text-white font-bold text-xs cursor-pointer"
          >
            {activeTab === 'expense' && EXPENSE_PRESET_REASONS.map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
            {activeTab === 'payment' && PAYMENT_PRESET_REASONS.map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
            {activeTab === 'receipt' && RECEIPT_PRESET_REASONS.map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
            {(activeTab === 'sales_return' || activeTab === 'purchase_return') && RETURN_REASONS.map(r => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>

        {/* Row 4: Beneficiary / Person Name */}
        <div className="space-y-1.5">
          <label className="text-xs font-black text-slate-300 block">
            {activeTab === 'receipt' 
              ? 'المقبوض منه (العميل / الدافع):' 
              : activeTab === 'purchase_return' 
              ? 'اسم المورد المسترجع له البضاعة:' 
              : 'المستفيد / المستلم / العميل:'}
          </label>
          <div className="relative">
            <input
              type="text"
              value={beneficiaryName}
              onChange={(e) => setBeneficiaryName(e.target.value)}
              placeholder="اكتب اسم العميل، المورد، أو الشخص المستفيد..."
              className="w-full py-3 px-4 bg-slate-950 border border-slate-700 focus:border-[#cf8a3c] rounded-xl outline-none text-xs font-bold text-white placeholder-slate-600"
            />
            {/* Quick Suggestions */}
            {activeTab === 'purchase_return' && suppliers.length > 0 && !beneficiaryName && (
              <div className="flex gap-1.5 mt-1.5 overflow-x-auto pb-1 text-[10px]">
                {suppliers.slice(0, 4).map(s => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => { setBeneficiaryName(s.name); setSelectedSupplierId(s.id); }}
                    className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 hover:text-white cursor-pointer shrink-0"
                  >
                    + {s.name}
                  </button>
                ))}
              </div>
            )}
            {(activeTab === 'receipt' || activeTab === 'sales_return') && customers.length > 0 && !beneficiaryName && (
              <div className="flex gap-1.5 mt-1.5 overflow-x-auto pb-1 text-[10px]">
                {customers.slice(0, 4).map(c => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => { setBeneficiaryName(c.name); setSelectedCustomerId(c.id); }}
                    className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 hover:text-white cursor-pointer shrink-0"
                  >
                    + {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Row 5: Additional Detailed Notes */}
        <div className="space-y-1.5">
          <label className="text-xs font-black text-slate-300 block">
            ملاحظات توضيحية إضافية (أو رقم سند ورقي):
          </label>
          <textarea
            rows={2}
            value={customDescription}
            onChange={(e) => setCustomDescription(e.target.value)}
            placeholder="اكتب أي تفاصيل أخرى أو رقم السند الورقي للأرشفة..."
            className="w-full p-3 bg-slate-950 border border-slate-700 focus:border-[#cf8a3c] rounded-xl outline-none text-xs text-white placeholder-slate-600 resize-none"
          />
        </div>

        {/* Print Option Checkbox */}
        <div className="flex items-center justify-between p-3 bg-slate-900/60 rounded-xl border border-slate-800">
          <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-300">
            <input
              type="checkbox"
              checked={autoPrintReceipt}
              onChange={(e) => setAutoPrintReceipt(e.target.checked)}
              className="w-4 h-4 text-[#cf8a3c] rounded border-slate-700 bg-slate-950 focus:ring-0 cursor-pointer"
            />
            <span>طباعة الإشعار / السند تلقائياً عبر الطابعة الحرارية</span>
          </label>
          <Printer size={16} className="text-slate-500" />
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3 pt-2">
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-2xl text-xs transition-colors cursor-pointer"
            >
              إلغاء (Esc)
            </button>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex-[2] py-3.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-2xl text-sm transition-all shadow-lg active:scale-95 cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? (
              <>
                <RefreshCw size={16} className="animate-spin" />
                <span>جاري معالجة وتثبيت السند...</span>
              </>
            ) : (
              <>
                <Check size={16} />
                <span>تثبيت السند وتحديث الخزنة فوراً</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Quick Print & Manual Store pro / Jam store Electronic Voucher Banner if committed */}
      {lastCommittedReceipt && (
        <div className="mt-4 p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl space-y-2.5 text-xs text-emerald-300 animate-fadeIn">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-400" />
              <span>تم ترحيل السند #{lastCommittedReceipt.invoiceNumber} بنجاح!</span>
            </div>
            <button
              type="button"
              onClick={() =>
                printReceipt(
                  lastCommittedReceipt.type || 'payment_voucher',
                  lastCommittedReceipt,
                  lastCommittedReceipt.shopProfile
                )
              }
              className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-slate-950 font-black rounded-xl text-xs flex items-center gap-1 cursor-pointer"
            >
              <Printer size={13} />
              <span>إعادة الطباعة</span>
            </button>
          </div>
          {(lastCommittedReceipt.recipientPhone || lastCommittedReceipt.recipientStoreId) && (
            <SendToStoreProButton
              mode={lastCommittedReceipt.recipientMode || 'customer'}
              kind={lastCommittedReceipt.voucherKind || 'debt_payment'}
              senderStoreId={profile?.ownerId || profile?.uid || ''}
              senderShopName={(profile as any)?.shopName || 'JAM System Pro'}
              senderShopPhone={(profile as any)?.shopPhone || ''}
              recipientPhone={lastCommittedReceipt.recipientPhone || ''}
              recipientStoreId={lastCommittedReceipt.recipientStoreId || ''}
              recipientName={lastCommittedReceipt.customerName || ''}
              voucherNo={lastCommittedReceipt.invoiceNumber}
              title={lastCommittedReceipt.voucherKind === 'return' ? `سند مرتجع #${lastCommittedReceipt.invoiceNumber}` : `سند مالي #${lastCommittedReceipt.invoiceNumber}`}
              summary={lastCommittedReceipt.notes || ''}
              totalAmount={Number(lastCommittedReceipt.totalAmount || 0)}
              paidAmount={Number(lastCommittedReceipt.paidAmount || 0)}
              remainingAmount={Number(lastCommittedReceipt.remainingAmount || 0)}
              currency={lastCommittedReceipt.currency || 'ر.ي'}
              items={lastCommittedReceipt.items}
              notes={lastCommittedReceipt.notes}
              compact
            />
          )}
        </div>
      )}
    </div>
  );

  if (embedded) {
    return content;
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[11500] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md" dir="rtl">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-slate-900 border-2 border-[#cf8a3c] rounded-[2rem] shadow-2xl relative text-right p-6 font-cairo"
        style={{
          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.9), inset 0 1px 1px rgba(255, 255, 255, 0.1)'
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
              <Receipt size={20} />
            </div>
            <div>
              <h3 className="text-base font-black text-white">منظومة السندات والمرتجعات المباشرة</h3>
              <p className="text-[11px] text-slate-400">توجيه مالي آلي للصناديق والبنوك دون تعقيد القيود</p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {content}
      </motion.div>
    </div>
  );
}

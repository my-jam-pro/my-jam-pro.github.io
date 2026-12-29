import { useState, useEffect } from 'react';
import { 
  Plus, 
  Search, 
  User, 
  Phone, 
  DollarSign, 
  History, 
  AlertCircle,
  X,
  Edit2,
  Trash2,
  MapPin,
  Printer,
  Undo,
  Loader2,
  MessageCircle,
  ShoppingBag,
  FileText,
  Send,
  Share2,
  Building2,
  ExternalLink,
  Layers,
  TrendingDown,
  ArrowRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { collection, addDoc, onSnapshot, query, orderBy, updateDoc, setDoc, doc, deleteDoc, serverTimestamp, where, getDoc, getDocs, increment } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Supplier, UserProfile } from '../types';
import { accountingService } from '../services/accountingService';
import { motion, AnimatePresence } from 'motion/react';
import { printReceipt } from '../services/printService';
import { format } from 'date-fns';
import { ar } from 'date-fns/locale';
import ConfirmModal from './ConfirmModal';
import { UniversalReportButton } from './UniversalReportButton';
import { UniversalReportPayload } from '../services/UniversalReportService';
import DirectMerchantPurchaseVoucherModal from './DirectMerchantPurchaseVoucherModal';

interface SuppliersProps {
  profile: UserProfile | null;
}

export default function Suppliers({ profile }: SuppliersProps) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isDirectPurchaseModalOpen, setIsDirectPurchaseModalOpen] = useState(false);
  const [preselectedSupplierForPurchase, setPreselectedSupplierForPurchase] = useState<Supplier | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [selectedSupplierForPayment, setSelectedSupplierForPayment] = useState<Supplier | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const navigate = useNavigate();

  // تفاصيل توصيل الدفعة المتقدمة (نقد / حوالة، خصم دين / فاتورة جديدة)
  const [deliveryType, setDeliveryType] = useState<'cash' | 'transfer'>('cash');
  const [paymentPurpose, setPaymentPurpose] = useState<'debt_deduction' | 'new_invoice_advance'>('debt_deduction');
  const [newInvoiceNumber, setNewInvoiceNumber] = useState('');
  const [transferRef, setTransferRef] = useState('');
  const [bankOrHawalaName, setBankOrHawalaName] = useState('');
  const [payoutNotes, setPayoutNotes] = useState('');

  // كشف حساب المورد (له وعليه)
  const [isStatementModalOpen, setIsStatementModalOpen] = useState(false);
  const [selectedSupplierForStatement, setSelectedSupplierForStatement] = useState<Supplier | null>(null);
  const [statementPurchases, setStatementPurchases] = useState<any[]>([]);
  const [statementPayments, setStatementPayments] = useState<any[]>([]);
  const [loadingStatement, setLoadingStatement] = useState(false);

  const openSupplierStatement = async (supplier: Supplier) => {
    setSelectedSupplierForStatement(supplier);
    setIsStatementModalOpen(true);
    setLoadingStatement(true);
    try {
      // 1. المشتريات
      const purQ = query(
        collection(db, 'purchases'),
        where('supplierId', '==', supplier.id)
      );
      const purSnap = await getDocs(purQ);
      const purList = purSnap.docs.map(d => ({ id: d.id, ...d.data() }));

      // 2. الدفعات المسددة
      const transQ = query(
        collection(db, 'transactions'),
        where('category', '==', 'supplier_payment')
      );
      const transSnap = await getDocs(transQ);
      const payList = transSnap.docs
        .map(d => ({ id: d.id, ...d.data() } as any))
        .filter(t => t.supplierId === supplier.id || t.description?.includes(supplier.name));

      setStatementPurchases(purList);
      setStatementPayments(payList);
    } catch (err) {
      console.warn('Error fetching supplier statement:', err);
    } finally {
      setLoadingStatement(false);
    }
  };

  useEffect(() => {
    if (status) {
      const timer = setTimeout(() => setStatus(null), 2500);
      return () => clearTimeout(timer);
    }
  }, [status]);

  const [isConfirmPaymentOpen, setIsConfirmPaymentOpen] = useState(false);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const [supplierToDelete, setSupplierToDelete] = useState<Supplier | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [selectedSupplierForHistory, setSelectedSupplierForHistory] = useState<Supplier | null>(null);
  const [supplierPurchases, setSupplierPurchases] = useState<any[]>([]);
  const [shopSettings, setShopSettings] = useState<any>(null);
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [selectedPurchaseForReturn, setSelectedPurchaseForReturn] = useState<any>(null);
  const [returnQuantity, setReturnQuantity] = useState(1);
  const [isReturning, setIsReturning] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    debt: 0
  });

  useEffect(() => {
    if (!profile?.ownerId) return;

    const q = query(
      collection(db, 'suppliers'), 
      where('ownerId', '==', profile.ownerId),
      orderBy('name', 'asc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setSuppliers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'suppliers');
    });
    return () => unsubscribe();
  }, [profile]);

  useEffect(() => {
    const fetchSettings = async () => {
      if (!profile?.ownerId) return;
      try {
        const docSnap = await getDoc(doc(db, 'settings', profile.ownerId));
        if (docSnap.exists()) {
          setShopSettings(docSnap.data());
        }
      } catch (error) {
        console.warn('Error fetching settings (falling back to default):', error);
      }
    };
    fetchSettings();
  }, [profile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      if (editingSupplier) {
        await updateDoc(doc(db, 'suppliers', editingSupplier.id), {
          ...formData,
          updatedAt: serverTimestamp()
        });
      } else {
        await addDoc(collection(db, 'suppliers'), {
          ...formData,
          ownerId: profile?.ownerId,
          createdAt: serverTimestamp()
        });
      }
      closeModal();
      setStatus({ type: 'success', message: 'تم حفظ بيانات المورد بنجاح' });
    } catch (error) {
      console.error('Error saving supplier:', error);
      setStatus({ type: 'error', message: 'حدث خطأ أثناء حفظ البيانات' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplierForPayment || paymentAmount <= 0 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const safeAmount = Number(paymentAmount) || 0;
      const isDebt = paymentPurpose === 'debt_deduction';
      const newDebt = isDebt 
        ? Math.max(0, (Number(selectedSupplierForPayment.debt) || 0) - safeAmount) 
        : selectedSupplierForPayment.debt;

      if (isDebt) {
        await updateDoc(doc(db, 'suppliers', selectedSupplierForPayment.id), {
          debt: increment(-safeAmount),
          updatedAt: serverTimestamp()
        });
      }

      const effectiveOwnerId = profile?.ownerId || '';
      const effectiveShopId = (profile as any)?.shopId || (profile as any)?.storeId || effectiveOwnerId;
      const isBankTransfer = deliveryType === 'transfer';

      // Deduct liquidity atomically from Vaults (v1 for cash, v2 for transfer/bank) and CASH_BOX
      if (effectiveOwnerId) {
        const targetVaultId = isBankTransfer ? 'v2' : 'v1';
        const targetVaultName = isBankTransfer ? 'البنك والمحافظ الإلكترونية' : 'صندوق النقد الرئيسي (الكاش)';
        try {
          await setDoc(doc(db, 'vaults', `${effectiveOwnerId}-${targetVaultId}`), {
            id: targetVaultId,
            name: targetVaultName,
            type: isBankTransfer ? 'bank' : 'cash',
            balance: increment(-safeAmount),
            ownerId: effectiveOwnerId,
            storeId: effectiveShopId,
            updatedAt: serverTimestamp()
          }, { merge: true });

          await setDoc(doc(db, 'stores', effectiveShopId, 'vaults', targetVaultId), {
            id: targetVaultId,
            name: targetVaultName,
            type: isBankTransfer ? 'bank' : 'cash',
            balance: increment(-safeAmount),
            ownerId: effectiveOwnerId,
            storeId: effectiveShopId,
            updatedAt: serverTimestamp()
          }, { merge: true });

          if (!isBankTransfer) {
            await setDoc(doc(db, 'stores', effectiveOwnerId, 'customBoxes', 'CASH_BOX'), {
              id: 'CASH_BOX',
              boxName: 'صندوق النقد الرئيسي (الكاش)',
              type: 'cash',
              balance: increment(-safeAmount),
              ownerId: effectiveOwnerId,
              updatedAt: serverTimestamp()
            }, { merge: true });
          }
        } catch (vaultErr) {
          console.warn('Supplier payment vault sync notice:', vaultErr);
        }
      }

      const receiptNo = `SUP-PAY-${Date.now().toString().slice(-6)}`;
      const desc = isDebt
        ? `تسديد دفعة خصم من الدين: للمورد ${selectedSupplierForPayment.name}. طريقة التسليم: ${deliveryType === 'cash' ? 'نقداً عبر الصندوق' : `حوالة عبر ${bankOrHawalaName || 'الصراف'} برقم ${transferRef}`}`
        : `دفعة مقدمة من قيمة فاتورة جديدة #${newInvoiceNumber || 'جديدة'}: للمورد ${selectedSupplierForPayment.name}. طريقة التسليم: ${deliveryType === 'cash' ? 'نقداً عبر الصندوق' : `حوالة عبر ${bankOrHawalaName || 'الصراف'} برقم ${transferRef}`}`;

      const txPayload = {
        ownerId: effectiveOwnerId,
        shopId: effectiveShopId,
        type: 'expense',
        amount: safeAmount,
        category: 'supplier_payment',
        supplierId: selectedSupplierForPayment.id,
        supplierName: selectedSupplierForPayment.name,
        deliveryType,
        paymentPurpose,
        newInvoiceNumber: newInvoiceNumber || null,
        transferRef: transferRef || null,
        bankOrHawalaName: bankOrHawalaName || null,
        receiptNo,
        payoutNotes: payoutNotes || null,
        description: desc,
        boxId: isBankTransfer ? (bankOrHawalaName || 'BANK_TRANSFER') : 'CASH_BOX',
        createdAt: serverTimestamp()
      };

      const txRef = await addDoc(collection(db, 'transactions'), txPayload);
      if (effectiveShopId) {
        await setDoc(doc(db, 'shops', effectiveShopId, 'transactions', txRef.id), txPayload).catch(() => {});
      }

      // Post Double-Entry to General Ledger (Debit: 2100 Accounts Payable, Credit: 1101 Cash or 1102 Bank)
      if (effectiveOwnerId) {
        try {
          await accountingService.recordJournalEntry({
            date: new Date().toISOString().split('T')[0],
            description: `سند صرف سداد للمورد: ${selectedSupplierForPayment.name} (${receiptNo})`,
            referenceType: 'voucher',
            referenceId: txRef.id,
            ownerId: effectiveOwnerId,
            createdBy: profile?.uid,
            skipVaultSync: true,
            entries: [
              {
                accountId: '2100',
                accountName: `ذمم الموردين (الدائنون) - ${selectedSupplierForPayment.name}`,
                debit: safeAmount,
                credit: 0
              },
              {
                accountId: isBankTransfer ? '1102' : '1101',
                accountName: isBankTransfer ? `البنك والمحافظ الإلكترونية (${bankOrHawalaName || 'حوالة'})` : 'الصندوق الرئيسي (الكاش)',
                debit: 0,
                credit: safeAmount
              }
            ]
          });
        } catch (glErr) {
          console.warn('Supplier payment GL posting notice:', glErr);
        }
      }

      // Update local state
      setSuppliers(prev => prev.map(s => s.id === selectedSupplierForPayment.id ? { ...s, debt: newDebt } : s));

      setIsPaymentModalOpen(false);
      setPaymentAmount(0);
      setTransferRef('');
      setBankOrHawalaName('');
      setNewInvoiceNumber('');
      setPayoutNotes('');
      setSelectedSupplierForPayment(null);
      setStatus({ 
        type: 'success', 
        message: `✅ تم توثيق توصيل الدفعة بنجاح! سند رقم #${receiptNo} بمبلغ ${safeAmount.toLocaleString()} ر.ي` 
      });
    } catch (error: any) {
      console.error('Error processing payment:', error);
      setStatus({ type: 'error', message: 'حدث خطأ أثناء معالجة الدفعة: ' + error.message });
    } finally {
      setIsSubmitting(false);
      setIsConfirmPaymentOpen(false);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingSupplier(null);
    setFormData({ name: '', phone: '', address: '', debt: 0 });
  };

  const editSupplier = (supplier: Supplier) => {
    setEditingSupplier(supplier);
    setFormData({ 
      name: supplier.name, 
      phone: supplier.phone, 
      address: supplier.address || '', 
      debt: supplier.debt 
    });
    setIsModalOpen(true);
  };

  const openHistory = (supplier: Supplier) => {
    setSelectedSupplierForHistory(supplier);
    setIsHistoryModalOpen(true);
    
    // Fetch purchases for this supplier
    const q = query(
      collection(db, 'purchases'), 
      where('ownerId', '==', profile?.ownerId),
      where('supplierId', '==', supplier.id),
      orderBy('createdAt', 'desc')
    );
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setSupplierPurchases(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      console.error('Error fetching supplier history:', error);
    });

    return unsubscribe;
  };

  const handleReturnPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPurchaseForReturn || returnQuantity <= 0 || isReturning) return;
    if (returnQuantity > selectedPurchaseForReturn.quantity) {
      setStatus({ type: 'error', message: 'الكمية المرتجعة أكبر من المتوفرة في الفاتورة' });
      return;
    }

    setIsReturning(true);
    try {
      const safeReturnQty = Number(returnQuantity) || 0;
      const returnTotal = safeReturnQty * (Number(selectedPurchaseForReturn.cost) || 0);
      const supplierDoc = doc(db, 'suppliers', selectedPurchaseForReturn.supplierId);
      const supplierSnap = await getDoc(supplierDoc);

      if (supplierSnap.exists()) {
        await updateDoc(supplierDoc, {
          debt: increment(-returnTotal),
          updatedAt: serverTimestamp()
        });
      }

      // Record return transaction
      const txRef = await addDoc(collection(db, 'transactions'), {
        ownerId: profile?.ownerId,
        shopId: (profile as any)?.shopId || profile?.ownerId,
        type: 'income',
        amount: returnTotal,
        category: 'purchase_return',
        description: `مردود مشتريات: ${selectedPurchaseForReturn.itemName} من ${selectedSupplierForHistory?.name}`,
        createdAt: serverTimestamp()
      });

      if (profile?.ownerId && returnTotal > 0) {
        try {
          await accountingService.recordJournalEntry({
            date: new Date().toISOString().split('T')[0],
            description: `مردود مشتريات: ${selectedPurchaseForReturn.itemName} للمورد ${selectedSupplierForHistory?.name || ''}`,
            referenceType: 'return',
            referenceId: txRef.id,
            ownerId: profile.ownerId,
            createdBy: profile.uid,
            skipVaultSync: true,
            entries: [
              {
                accountId: '2100',
                accountName: `ذمم الموردين (الدائنون) - ${selectedSupplierForHistory?.name || ''}`,
                debit: returnTotal,
                credit: 0
              },
              {
                accountId: '1300',
                accountName: 'المخزون (مردودات مشتريات)',
                debit: 0,
                credit: returnTotal
              }
            ]
          });
        } catch (glErr) {
          console.warn('Purchase return GL posting notice:', glErr);
        }
      }

      // Update inventory stock (decrement)
      const invQ = query(collection(db, 'inventory'), where('ownerId', '==', profile?.ownerId), where('name', '==', selectedPurchaseForReturn.itemName));
      const invSnap = await getDocs(invQ);
      if (!invSnap.empty) {
        const invDoc = invSnap.docs[0];
        await updateDoc(doc(db, 'inventory', invDoc.id), {
          stock: increment(-safeReturnQty)
        });
      }

      // Update purchase record quantity atomically
      await updateDoc(doc(db, 'purchases', selectedPurchaseForReturn.id), {
        quantity: increment(-safeReturnQty),
        returnedQuantity: increment(safeReturnQty)
      });

      setIsReturnModalOpen(false);
      setSelectedPurchaseForReturn(null);
      setReturnQuantity(1);
      setStatus({ type: 'success', message: 'تم تسجيل المردود وتحديث الرصيد بنجاح' });
    } catch (error) {
      console.error('Error processing return:', error);
      setStatus({ type: 'error', message: 'حدث خطأ أثناء معالجة المردود' });
    } finally {
      setIsReturning(false);
    }
  };

  const filteredSuppliers = suppliers.filter(s => 
    s.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    s.phone.includes(searchTerm)
  );

  return (
    <div className={`space-y-6 p-4 rounded-3xl min-h-screen transition-colors ${profile?.visualTheme === 'light' ? 'light-suppliers' : ''}`}>
      <AnimatePresence>
        {status && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] px-6 py-3 rounded-xl shadow-2xl flex items-center gap-3 font-bold ${
              status.type === 'success' ? 'bg-success text-white' : 'bg-danger text-white'
            }`}
          >
            {status.type === 'success' ? <AlertCircle size={20} /> : <AlertCircle size={20} />}
            {status.message}
            <button onClick={() => setStatus(null)} className="p-1 hover:bg-white/20 rounded-full transition-colors">
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-96">
          <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
          <input 
            type="text" 
            placeholder="بحث عن مورد..." 
            className="w-full pr-12 pl-4 py-3 bg-white dark:bg-navy-800 border border-gray-200 dark:border-navy-700 rounded-xl outline-none focus:ring-2 focus:ring-brand-primary/50"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <UniversalReportButton
            variant="emerald"
            buttonText="تقرير حسابات الموردين"
            payload={{
              title: 'تقرير كشف حسابات الموردين والالتزامات المالية',
              subtitle: 'كشف تفصيلي بحسابات الموردين، الأرصدة المستحقة (لهم)، وسجلات التواصل',
              currency: 'ر.ي',
              summaryCards: [
                { label: 'إجمالي عدد الموردين', value: suppliers.length, currency: 'مورد', color: 'blue' },
                { label: 'الموردين المستحقين لأموال', value: suppliers.filter(s => (s.debt || 0) > 0).length, currency: 'مورد', color: 'amber' },
                { label: 'إجمالي مستحقات الموردين (لهم)', value: suppliers.reduce((sum, s) => sum + (Number(s.debt) || 0), 0).toLocaleString(), currency: 'ر.ي', color: 'red' }
              ],
              columns: [
                { key: 'name', header: 'اسم المورد', type: 'text', width: 22 },
                { key: 'phone', header: 'رقم الهاتف', type: 'text', width: 14 },
                { key: 'company', header: 'الشركة / النشاط', type: 'text', width: 18, formatter: (val) => val || '-' },
                { key: 'address', header: 'العنوان', type: 'text', width: 18, formatter: (val) => val || '-' },
                { key: 'debt', header: 'المبلغ المستحق (له علينا)', type: 'currency', width: 16 }
              ],
              data: filteredSuppliers
            }}
          />
          
          <button
            type="button"
            onClick={() => {
              setPreselectedSupplierForPurchase(null);
              setIsDirectPurchaseModalOpen(true);
            }}
            className="flex items-center justify-center gap-2 px-5 py-3 bg-gradient-to-r from-[#d4af37] to-amber-500 hover:from-amber-400 hover:to-yellow-500 text-slate-950 rounded-xl font-black shadow-lg cursor-pointer"
          >
            <ShoppingBag size={19} />
            <span>⚡ فاتورة مشتريات مباشرة من تاجر (متعددة الأصناف)</span>
          </button>

          <button 
            onClick={() => setIsModalOpen(true)}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-navy-700 text-white rounded-xl font-bold bounce-hover shadow-lg cursor-pointer"
          >
            <Plus size={20} />
            إضافة مورد جديد
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {filteredSuppliers.map((supplier) => (
          <motion.div
            layout
            key={supplier.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="card-glass p-6 space-y-4 relative overflow-hidden"
          >
            <div className={`absolute top-0 right-0 w-2 h-full ${supplier.debt > 0 ? 'bg-warning' : 'bg-success'}`} />
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-navy-700/5 rounded-full flex items-center justify-center text-navy-700 dark:text-brand-primary">
                  <User size={24} />
                </div>
                <div>
                  <h3 className="font-bold text-lg">{supplier.name}</h3>
                  <p className="text-sm text-gray-500 flex items-center gap-1">
                    <Phone size={12} />
                    {supplier.phone}
                  </p>
                  {supplier.address && (
                    <p className="text-xs text-gray-400 flex items-center gap-1">
                      <MapPin size={10} />
                      {supplier.address}
                    </p>
                  )}
                </div>
              </div>
              <div className="flex gap-1">
                <button onClick={() => editSupplier(supplier)} className="p-2 hover:bg-navy-700/10 rounded-lg transition-colors text-gray-400 hover:text-navy-700">
                  <Edit2 size={16} />
                </button>
                {profile?.role === 'manager' && (
                  <button 
                    onClick={() => {
                      setSupplierToDelete(supplier);
                      setIsConfirmDeleteOpen(true);
                    }}
                    className="p-2 hover:bg-danger/10 rounded-lg transition-colors text-danger"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>

            <div className={`p-4 rounded-2xl flex items-center justify-between ${
              supplier.debt > 0 ? 'bg-warning/5 border border-warning/10' : 'bg-success/5 border border-success/10'
            }`}>
              <div>
                <p className="text-[10px] text-gray-400 uppercase font-bold">المستحقات له (دين)</p>
                <p className={`text-2xl font-black ${supplier.debt > 0 ? 'text-warning' : 'text-success'}`}>
                  {supplier.debt.toFixed(0)} ر.ي
                </p>
              </div>
              {supplier.debt > 0 && (
                <AlertCircle className="text-warning" size={24} />
              )}
            </div>

            {/* أزرار الإجراءات الخمسة المباشرة تحت اسم المورد */}
            <div className="space-y-2 pt-2 border-t border-gray-100 dark:border-navy-700">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {/* 1. زر مراسلة (ينقلك إلى صفحة الدردشة مع فتح المحادثة فوراً) */}
                <button 
                  type="button"
                  onClick={() => {
                    navigate(`/chat?contactId=${supplier.id}&contactName=${encodeURIComponent(supplier.name)}&phone=${encodeURIComponent(supplier.phone || '')}&type=supplier`);
                  }}
                  className="flex flex-col items-center justify-center p-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 transition text-[10px] font-bold gap-1 cursor-pointer border border-emerald-500/20"
                  title="مراسلة المورد وفتح المحادثة فوراً"
                >
                  <MessageCircle size={14} className="text-emerald-500" />
                  <span>مراسلة</span>
                </button>

                {/* 2. زر طلب بضاعة (ينقل إلى قسم النواقص لإنشاء طلب مقيد بالارتباط) */}
                <button 
                  type="button"
                  onClick={() => {
                    navigate(`/orders?supplierId=${supplier.id}&supplierName=${encodeURIComponent(supplier.name)}`);
                  }}
                  className="flex flex-col items-center justify-center p-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 transition text-[10px] font-bold gap-1 cursor-pointer border border-amber-500/20"
                  title="طلب بضاعة من النواقص مقيد بنظام الارتباط"
                >
                  <ShoppingBag size={14} className="text-amber-500" />
                  <span>طلب بضاعة</span>
                </button>

                {/* 3. زر كشف حساب (له وعليه) */}
                <button 
                  type="button"
                  onClick={() => openSupplierStatement(supplier)}
                  className="flex flex-col items-center justify-center p-2 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 transition text-[10px] font-bold gap-1 cursor-pointer border border-blue-500/20"
                  title="عرض كشف حساب تفصيلي له وعليه"
                >
                  <FileText size={14} className="text-blue-500" />
                  <span>كشف حساب</span>
                </button>

                {/* 4. زر عرض المنتجات (ينقل إلى السوق قسم منتجات التاجر) */}
                <button 
                  type="button"
                  onClick={() => {
                    navigate(`/market?merchantId=${supplier.id}&merchantName=${encodeURIComponent(supplier.name)}`);
                  }}
                  className="flex flex-col items-center justify-center p-2 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-400 transition text-[10px] font-bold gap-1 cursor-pointer border border-purple-500/20"
                  title="عرض منتجات المورد في السوق"
                >
                  <Layers size={14} className="text-purple-500" />
                  <span>عرض المنتجات</span>
                </button>

                {/* 5. زر توصيل دفعة */}
                <button 
                  type="button"
                  onClick={() => {
                    setSelectedSupplierForPayment(supplier);
                    setPaymentAmount(0);
                    setPaymentPurpose('debt_deduction');
                    setDeliveryType('cash');
                    setIsPaymentModalOpen(true);
                  }}
                  className="col-span-2 sm:col-span-1 flex flex-col items-center justify-center p-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 transition text-[10px] font-black gap-1 cursor-pointer shadow-sm"
                  title="توصيل دفعة مالية (نقد/حوالة)"
                >
                  <DollarSign size={14} />
                  <span>توصيل دفعة</span>
                </button>
              </div>

              {/* أدوات إضافية: فاتورة شراء مباشرة من هذا التاجر + طباعة وسجل التوريد */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setPreselectedSupplierForPurchase(supplier);
                    setIsDirectPurchaseModalOpen(true);
                  }}
                  className="py-1.5 px-2.5 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-600 dark:text-amber-300 text-[10px] font-black rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
                >
                  <ShoppingBag size={12} />
                  <span>⚡ فاتورة مشتريات مباشرة (متعددة الأصناف)</span>
                </button>
                <button 
                  type="button"
                  onClick={() => printReceipt('customer_debt', supplier, shopSettings)}
                  className="p-1.5 rounded-lg bg-gray-100 dark:bg-navy-800 text-gray-500 hover:text-navy-900 dark:hover:text-white transition cursor-pointer"
                  title="طباعة سند"
                >
                  <Printer size={13} />
                </button>
                <button 
                  type="button"
                  onClick={() => openHistory(supplier)}
                  className="flex-1 py-1.5 px-2 bg-gray-100 dark:bg-navy-800 hover:bg-gray-200 dark:hover:bg-navy-700 text-gray-600 dark:text-gray-300 text-[10px] font-bold rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
                >
                  <History size={12} />
                  <span>سجل التوريدات السابقة</span>
                </button>
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      <DirectMerchantPurchaseVoucherModal
        isOpen={isDirectPurchaseModalOpen}
        onClose={() => setIsDirectPurchaseModalOpen(false)}
        profile={profile}
        preselectedSupplier={preselectedSupplierForPurchase}
        onSuccess={() => setStatus({ type: 'success', message: 'تم اعتماد فاتورة المشتريات المباشرة وتحديث المخزون وحساب التاجر بنجاح!' })}
      />

      <AnimatePresence>
        {isPaymentModalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsPaymentModalOpen(false)} className="absolute inset-0 bg-navy-900/60 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="relative w-full max-w-lg bg-white dark:bg-navy-800 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col">
              <div className="p-5 bg-navy-900 text-white flex items-center justify-between border-b border-navy-700">
                <div className="flex items-center gap-2">
                  <DollarSign className="text-amber-400" size={22} />
                  <div>
                    <h3 className="text-lg font-black">توصيل وتسديد دفعة للمورد</h3>
                    <p className="text-xs text-gray-400">توثيق تسليم نقد أو حوالة وتحديد الغرض المحاسبي</p>
                  </div>
                </div>
                <button onClick={() => setIsPaymentModalOpen(false)} className="p-2 hover:bg-white/10 rounded-full transition-colors cursor-pointer"><X size={20} /></button>
              </div>
              
              <form onSubmit={handlePayment} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
                {/* كرت المورد والرصيد */}
                <div className="p-3.5 bg-gray-50 dark:bg-navy-900 rounded-2xl border border-gray-100 dark:border-navy-700 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-gray-400 block font-bold">اسم المورد:</span>
                    <span className="text-sm font-black text-navy-900 dark:text-white">{selectedSupplierForPayment?.name}</span>
                  </div>
                  <div className="text-left">
                    <span className="text-[10px] text-gray-400 block font-bold">المستحقات الحالية (له كدين):</span>
                    <span className="text-sm font-black text-warning font-mono">{selectedSupplierForPayment?.debt.toLocaleString()} ر.ي</span>
                  </div>
                </div>

                {/* المبلغ المدفوع */}
                <div className="space-y-1">
                  <label className="block text-xs font-black text-gray-700 dark:text-gray-300">
                    المبلغ المدفوع المسلّم (ر.ي) *
                  </label>
                  <input 
                    required 
                    type="number" 
                    min="1"
                    step="any"
                    placeholder="أدخل المبلغ..."
                    className="w-full p-3 rounded-xl border-2 border-brand-primary/40 bg-white dark:bg-navy-900 text-navy-900 dark:text-white font-black text-lg text-right focus:outline-none focus:border-brand-primary" 
                    value={paymentAmount || ''} 
                    onChange={(e) => setPaymentAmount(Number(e.target.value))}
                    autoFocus
                  />
                </div>

                {/* نوع التسليم: نقد أو حوالة */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                    نوع وطريقة التسليم *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDeliveryType('cash')}
                      className={`p-2.5 rounded-xl font-bold flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                        deliveryType === 'cash'
                          ? 'bg-emerald-500 text-slate-950 border-emerald-500 font-black'
                          : 'bg-gray-50 dark:bg-navy-900 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-navy-700'
                      }`}
                    >
                      <DollarSign size={15} />
                      <span>💵 نقداً عبر الصندوق</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeliveryType('transfer')}
                      className={`p-2.5 rounded-xl font-bold flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                        deliveryType === 'transfer'
                          ? 'bg-emerald-500 text-slate-950 border-emerald-500 font-black'
                          : 'bg-gray-50 dark:bg-navy-900 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-navy-700'
                      }`}
                    >
                      <Send size={15} />
                      <span>🏦 حوالة بنكية / صرافة</span>
                    </button>
                  </div>
                </div>

                {/* حقول الحوالة إن اختيرت */}
                {deliveryType === 'transfer' && (
                  <div className="p-3 bg-gray-50 dark:bg-navy-900/60 rounded-xl border border-gray-200 dark:border-navy-700 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 mb-1">اسم الصراف / البنك</label>
                        <input
                          type="text"
                          required
                          placeholder="مثلاً: الكريمي، النجم..."
                          value={bankOrHawalaName}
                          onChange={(e) => setBankOrHawalaName(e.target.value)}
                          className="w-full p-2 rounded-lg bg-white dark:bg-navy-800 border text-xs text-right"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-gray-400 mb-1">رقم الحوالة أو السند</label>
                        <input
                          type="text"
                          required
                          placeholder="رقم الإشعار..."
                          value={transferRef}
                          onChange={(e) => setTransferRef(e.target.value)}
                          className="w-full p-2 rounded-lg bg-white dark:bg-navy-800 border text-xs text-right font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* المطلوب من الدفعة: خصم دين أم فاتورة جديدة */}
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-gray-700 dark:text-gray-300">
                    المطلوب من الدفعة (الغرض المحاسبي) *
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentPurpose('debt_deduction')}
                      className={`p-2.5 rounded-xl font-bold flex items-center justify-center gap-1.5 border transition cursor-pointer text-[11px] ${
                        paymentPurpose === 'debt_deduction'
                          ? 'bg-blue-600 text-white border-blue-600 font-black'
                          : 'bg-gray-50 dark:bg-navy-900 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-navy-700'
                      }`}
                    >
                      <TrendingDown size={14} />
                      <span>خصم من رصيد الدين السابق</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentPurpose('new_invoice_advance')}
                      className={`p-2.5 rounded-xl font-bold flex items-center justify-center gap-1.5 border transition cursor-pointer text-[11px] ${
                        paymentPurpose === 'new_invoice_advance'
                          ? 'bg-blue-600 text-white border-blue-600 font-black'
                          : 'bg-gray-50 dark:bg-navy-900 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-navy-700'
                      }`}
                    >
                      <ShoppingBag size={14} />
                      <span>دفعة من قيمة فاتورة جديدة</span>
                    </button>
                  </div>
                </div>

                {/* حقل الفاتورة الجديدة إن اختيرت */}
                {paymentPurpose === 'new_invoice_advance' && (
                  <div>
                    <label className="block text-[10px] font-bold text-gray-400 mb-1">
                      رقم الفاتورة أو الطلبية الجديدة المطلوبة
                    </label>
                    <input
                      type="text"
                      placeholder="مثال: فاتورة طلبيات #4092..."
                      value={newInvoiceNumber}
                      onChange={(e) => setNewInvoiceNumber(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-gray-50 dark:bg-navy-900 border text-xs text-right font-mono"
                    />
                  </div>
                )}

                {/* ملاحظات */}
                <div>
                  <label className="block text-[10px] font-bold text-gray-400 mb-1">
                    ملاحظات وتوثيق السند
                  </label>
                  <input
                    type="text"
                    placeholder="أي ملاحظات إضافية بخصوص الدفعة..."
                    value={payoutNotes}
                    onChange={(e) => setPayoutNotes(e.target.value)}
                    className="w-full p-2 rounded-xl bg-gray-50 dark:bg-navy-900 border text-xs text-right"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2 border-t border-gray-100 dark:border-navy-700">
                  <button
                    type="button"
                    onClick={() => setIsPaymentModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-navy-700 text-gray-600 dark:text-gray-300 font-bold"
                  >
                    إلغاء
                  </button>
                  <button 
                    type="submit" 
                    disabled={isSubmitting || paymentAmount <= 0}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black shadow-md cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? 'جاري التوثيق...' : 'تأكيد توصيل الدفعة الآن'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal: كشف حساب المورد التفصيلي (له وعليه) */}
      {isStatementModalOpen && selectedSupplierForStatement && (
        <div className="fixed inset-0 z-[10020] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
          <div className="relative w-full max-w-3xl bg-white dark:bg-navy-900 border border-blue-500/30 rounded-3xl shadow-2xl p-5 sm:p-6 space-y-4 my-auto animate-in fade-in zoom-in-95 duration-200 max-h-[92vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-navy-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center font-bold">
                  <FileText size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-navy-900 dark:text-white">
                    كشف حساب المورد (له وعليه): {selectedSupplierForStatement.name}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    تقرير الالتزامات المالية، التوريدات السابقة، والدفعات المسددة
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsStatementModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-white rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* بطاقات الملخص المالي: ما له وما عليه */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-3 bg-gray-50 dark:bg-navy-800 rounded-2xl">
                <span className="text-gray-400 block text-[10px]">رقم الهاتف:</span>
                <span className="font-bold text-navy-900 dark:text-white font-mono">{selectedSupplierForStatement.phone}</span>
              </div>
              <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-2xl">
                <span className="text-blue-500 block text-[10px] font-bold">إجمالي المشتريات (له):</span>
                <span className="font-black text-blue-600 dark:text-blue-400 text-sm font-mono">
                  {statementPurchases.reduce((s, p) => s + (Number(p.total) || (p.cost * p.quantity) || 0), 0).toLocaleString()} ر.ي
                </span>
              </div>
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-2xl">
                <span className="text-emerald-500 block text-[10px] font-bold">إجمالي المسدد (عليه):</span>
                <span className="font-black text-emerald-600 dark:text-emerald-400 text-sm font-mono">
                  {statementPayments.reduce((s, p) => s + (Number(p.amount) || 0), 0).toLocaleString()} ر.ي
                </span>
              </div>
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 rounded-2xl">
                <span className="text-amber-500 block text-[10px] font-bold">الرصيد المتبقي له (دين):</span>
                <span className="font-black text-amber-600 dark:text-amber-400 text-sm font-mono">
                  {selectedSupplierForStatement.debt.toLocaleString()} ر.ي
                </span>
              </div>
            </div>

            {/* جدول سجل التوريدات والمشتريات */}
            <div className="flex-1 overflow-y-auto border border-gray-100 dark:border-navy-800 rounded-2xl max-h-[300px]">
              <table className="w-full text-right text-xs">
                <thead className="bg-gray-50 dark:bg-navy-800/80 text-gray-400 font-bold border-b border-gray-100 dark:border-navy-800 sticky top-0">
                  <tr>
                    <th className="p-2.5">التاريخ والرقم</th>
                    <th className="p-2.5">النوع</th>
                    <th className="p-2.5">المبلغ</th>
                    <th className="p-2.5">البيان والتفاصيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-navy-800">
                  {loadingStatement ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-gray-400">
                        جاري تحميل كشف الحساب...
                      </td>
                    </tr>
                  ) : (statementPurchases.length === 0 && statementPayments.length === 0) ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-gray-400">
                        لا توجد حركات مسجلة لهذا المورد حتى الآن.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {statementPurchases.map((pur) => (
                        <tr key={pur.id} className="hover:bg-gray-50 dark:hover:bg-navy-800/40">
                          <td className="p-2.5 font-mono">
                            <span className="font-bold text-navy-900 dark:text-white">#{pur.id.slice(-6)}</span>
                            <div className="text-[10px] text-gray-400">
                              {pur.createdAt?.toDate ? format(pur.createdAt.toDate(), 'yyyy-MM-dd') : 'مسجل'}
                            </div>
                          </td>
                          <td className="p-2.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/10 text-blue-500">
                              فاتورة شراء (له)
                            </span>
                          </td>
                          <td className="p-2.5 font-bold text-navy-900 dark:text-white">
                            {(Number(pur.total) || (pur.cost * pur.quantity) || 0).toLocaleString()} ر.ي
                          </td>
                          <td className="p-2.5 text-gray-500 max-w-xs truncate">
                            {pur.itemName || pur.name || 'بضاعة موردة'} (الكمية: {pur.quantity})
                          </td>
                        </tr>
                      ))}
                      {statementPayments.map((pay) => (
                        <tr key={pay.id} className="hover:bg-gray-50 dark:hover:bg-navy-800/40 bg-emerald-500/5">
                          <td className="p-2.5 font-mono">
                            <span className="font-bold text-emerald-600">#{pay.receiptNo || pay.id.slice(-6)}</span>
                            <div className="text-[10px] text-gray-400">
                              {pay.createdAt?.toDate ? format(pay.createdAt.toDate(), 'yyyy-MM-dd') : 'مسجل'}
                            </div>
                          </td>
                          <td className="p-2.5">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-600">
                              دفعة مسددة (عليه)
                            </span>
                          </td>
                          <td className="p-2.5 font-bold text-emerald-600">
                            {(Number(pay.amount) || 0).toLocaleString()} ر.ي
                          </td>
                          <td className="p-2.5 text-gray-500 max-w-xs truncate">
                            {pay.description || 'تسديد دفعة'}
                          </td>
                        </tr>
                      ))}
                    </>
                  )}
                </tbody>
              </table>
            </div>

            {/* أزرار طباعة ومشاركة واتساب */}
            <div className="pt-3 border-t border-gray-100 dark:border-navy-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => printReceipt('customer_debt', selectedSupplierForStatement, shopSettings)}
                className="px-4 py-2 rounded-xl bg-navy-900 dark:bg-white text-white dark:text-navy-900 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Printer size={14} />
                <span>طباعة كشف الحساب</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const msg = `*كشف حساب المورد: ${selectedSupplierForStatement.name}*\n` +
                      `المستحقات الحالية (الدين): ${selectedSupplierForStatement.debt.toLocaleString()} ر.ي\n` +
                      `عدد التوريدات: ${statementPurchases.length}\n` +
                      `صادر من: ${profile?.shopName || 'Jam System Pro'}`;
                    const url = `https://wa.me/${selectedSupplierForStatement.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`;
                    window.open(url, '_blank');
                  }}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm hover:bg-emerald-600 transition"
                >
                  <MessageCircle size={14} />
                  <span>إرسال واتساب</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsStatementModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-navy-800 text-gray-500 text-xs font-bold"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={isConfirmPaymentOpen}
        onClose={() => setIsConfirmPaymentOpen(false)}
        onConfirm={() => handlePayment({ preventDefault: () => {} } as any)}
        title="تأكيد تسليم مبلغ"
        message={`هل أنت متأكد من تسليم مبلغ ${paymentAmount} ر.ي للمورد ${selectedSupplierForPayment?.name}؟ سيتم خصم المبلغ من الصندوق.`}
        confirmText="تأكيد التسليم"
      />

      <ConfirmModal
        isOpen={isConfirmDeleteOpen}
        onClose={() => {
          setIsConfirmDeleteOpen(false);
          setSupplierToDelete(null);
        }}
        onConfirm={async () => {
          if (supplierToDelete) {
            try {
              await deleteDoc(doc(db, 'suppliers', supplierToDelete.id));
              setStatus({ type: 'success', message: 'تم حذف المورد بنجاح' });
            } catch (error) {
              setStatus({ type: 'error', message: 'حدث خطأ أثناء الحذف' });
            }
          }
        }}
        title="حذف مورد"
        message={`هل أنت متأكد من حذف المورد ${supplierToDelete?.name}؟ لا يمكن التراجع عن هذه العملية.`}
        confirmText="حذف نهائي"
        type="danger"
      />

      <AnimatePresence>
        {isHistoryModalOpen && selectedSupplierForHistory && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsHistoryModalOpen(false)} className="absolute inset-0 bg-navy-900/60 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="relative w-full max-w-2xl bg-white dark:bg-navy-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
              <div className="p-6 bg-navy-900 text-white flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold">سجل توريد المورد</h3>
                  <p className="text-xs text-gray-400">{selectedSupplierForHistory.name}</p>
                </div>
                <button onClick={() => setIsHistoryModalOpen(false)} className="p-2 hover:bg-white/10 rounded-full transition-colors"><X size={24} /></button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {supplierPurchases.length === 0 ? (
                  <div className="text-center py-12 text-gray-500">
                    <History size={48} className="mx-auto mb-4 opacity-20" />
                    <p>لا توجد عمليات توريد مسجلة لهذا المورد</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right">
                      <thead className="text-xs text-gray-400 uppercase bg-gray-50 dark:bg-navy-900">
                        <tr>
                          <th className="p-3">التاريخ</th>
                          <th className="p-3">الصنف</th>
                          <th className="p-3">العدد</th>
                          <th className="p-3">التكلفة</th>
                          <th className="p-3">الباركود</th>
                          <th className="p-3 text-center">إجراءات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 dark:divide-navy-700">
                        {supplierPurchases.map((purchase) => (
                          <tr key={purchase.id} className="text-sm">
                            <td className="p-3">
                              {purchase.createdAt ? format(new Date(purchase.createdAt.seconds * 1000), 'yyyy/MM/dd', { locale: ar }) : '-'}
                            </td>
                            <td className="p-3 font-bold">{purchase.itemName}</td>
                            <td className="p-3">{purchase.quantity}</td>
                            <td className="p-3">{purchase.cost} ر.ي</td>
                            <td className="p-3 text-xs font-mono">{purchase.barcode || '-'}</td>
                            <td className="p-3 text-center">
                              {purchase.quantity > 0 && (
                                <button 
                                  onClick={() => {
                                    setSelectedPurchaseForReturn(purchase);
                                    setReturnQuantity(purchase.quantity);
                                    setIsReturnModalOpen(true);
                                  }}
                                  className="p-1 px-2 text-warning hover:bg-warning/10 rounded-lg transition-colors border border-warning/20 flex items-center gap-1 mx-auto"
                                >
                                  <Undo size={12} />
                                  <span className="text-[10px] font-bold">مردود</span>
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeModal} className="absolute inset-0 bg-navy-900/60 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="relative w-full max-w-md bg-white dark:bg-navy-800 rounded-3xl shadow-2xl overflow-hidden">
              <div className="p-6 bg-navy-900 text-white flex items-center justify-between">
                <h3 className="text-xl font-bold">{editingSupplier ? 'تعديل بيانات مورد' : 'إضافة مورد جديد'}</h3>
                <button onClick={closeModal} className="p-2 hover:bg-white/10 rounded-full transition-colors"><X size={24} /></button>
              </div>
              <form onSubmit={handleSubmit} className="p-8 space-y-6">
                <div className="space-y-2">
                  <label className="label-field">اسم المورد</label>
                  <input required type="text" className="input-field" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <label className="label-field">رقم الهاتف</label>
                  <input required type="tel" className="input-field" value={formData.phone} onChange={(e) => setFormData({...formData, phone: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <label className="label-field">العنوان</label>
                  <input type="text" className="input-field" value={formData.address} onChange={(e) => setFormData({...formData, address: e.target.value})} />
                </div>
                <div className="space-y-2">
                  <label className="label-field">الرصيد الافتتاحي (مستحقات له)</label>
                  <input required type="number" step="1" className="input-field" value={formData.debt} onChange={(e) => setFormData({...formData, debt: Number(e.target.value)})} />
                </div>
                <button type="submit" className="btn-primary w-full py-5 text-xl">
                  {editingSupplier ? 'تحديث البيانات' : 'حفظ المورد'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isReturnModalOpen && selectedPurchaseForReturn && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsReturnModalOpen(false)} className="absolute inset-0 bg-navy-900/60 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="relative w-full max-w-md bg-white dark:bg-navy-800 rounded-3xl shadow-2xl overflow-hidden">
              <div className="p-6 bg-warning text-white flex items-center justify-between">
                <h3 className="text-xl font-bold">تسجيل مردود مشتريات</h3>
                <button onClick={() => setIsReturnModalOpen(false)} className="p-2 hover:bg-white/10 rounded-full transition-colors"><X size={24} /></button>
              </div>
              <form onSubmit={handleReturnPurchase} className="p-8 space-y-6">
                <div className="p-4 bg-warning/5 rounded-2xl border border-warning/10">
                  <p className="text-sm font-bold text-warning mb-1">الصنف: {selectedPurchaseForReturn.itemName}</p>
                  <p className="text-xs text-gray-500 font-bold uppercase tracking-widest">الكمية القصوى المتاحة: {selectedPurchaseForReturn.quantity}</p>
                </div>
                <div className="space-y-2">
                  <label className="label-field text-right block font-bold">الكمية المرتجعة</label>
                  <input 
                    required 
                    type="number" 
                    min="1" 
                    max={selectedPurchaseForReturn.quantity} 
                    className="input-field text-center text-2xl" 
                    value={returnQuantity} 
                    onChange={(e) => setReturnQuantity(Number(e.target.value))} 
                    autoFocus
                  />
                </div>
                <div className="p-4 bg-gray-50 dark:bg-navy-900 rounded-2xl">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-sm text-gray-500">سعر الوحدة</span>
                    <span className="font-bold">{selectedPurchaseForReturn.cost} ر.ي</span>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-gray-200 dark:border-navy-700">
                    <span className="text-sm font-bold">الإجمالي المرتجع (سيخصم من مديونية المورد)</span>
                    <span className="text-lg font-black text-warning">{(returnQuantity * selectedPurchaseForReturn.cost).toLocaleString()} ر.ي</span>
                  </div>
                </div>
                <button type="submit" disabled={isReturning} className="btn-primary w-full py-5 text-xl bg-warning border-warning text-white shadow-warning/20">
                  {isReturning ? <Loader2 className="animate-spin" /> : 'تأكيد المردود (خصم الرصيد)'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

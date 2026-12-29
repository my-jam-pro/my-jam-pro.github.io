import React, { useState, useEffect } from 'react';
import { 
  X, 
  CheckCircle2, 
  DollarSign, 
  CreditCard, 
  Wallet, 
  Building2, 
  User, 
  Phone, 
  UserPlus, 
  AlertCircle, 
  Printer, 
  Send, 
  FileText, 
  Layers, 
  Smartphone,
  Check,
  ShieldCheck,
  ArrowRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MaintenanceOrder, UserProfile, Customer } from '../../types';
import { db } from '../../firebase';
import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc, 
  serverTimestamp, 
  writeBatch, 
  increment,
  getDocs,
  query,
  where
} from 'firebase/firestore';
import { postMaintenanceToLedger } from '../../services/MaintenanceFinancialService';
import { printReceipt } from '../../services/printService';
import { sendWhatsApp } from '../../services/smsService';
import { logActivityDetailed } from '../../services/activityLogService';
import { ElectronicSignaturePad } from './ElectronicSignaturePad';

interface MaintenanceDeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  orders: MaintenanceOrder[];
  profile: UserProfile | null;
  customersList: Customer[];
  warehouses?: any[];
  onSuccess: (deliveredOrders: MaintenanceOrder[], settlementSummary: any) => void;
}

export const MaintenanceDeliveryModal: React.FC<MaintenanceDeliveryModalProps> = ({
  isOpen,
  onClose,
  orders,
  profile,
  customersList,
  onSuccess
}) => {
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'credit' | 'partial' | 'bank'>('cash');
  const [partialCashAmount, setPartialCashAmount] = useState<number>(0);
  const [bankName, setBankName] = useState('بنك الكريمي');
  const [bankReference, setBankReference] = useState('');
  
  // Matched customer state
  const [matchedCustomer, setMatchedCustomer] = useState<Customer | null>(null);
  const [isCreatingCustomer, setIsCreatingCustomer] = useState(false);
  const [newCustomerType, setNewCustomerType] = useState<'individual' | 'shop'>('individual');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [newCustomerShopName, setNewCustomerShopName] = useState('');
  const [newCustomerAddress, setNewCustomerAddress] = useState('');
  const [newCustomerCreditLimit, setNewCustomerCreditLimit] = useState<number>(100000);
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [shouldPrintReceipt, setShouldPrintReceipt] = useState(true);
  const [shouldSendWhatsApp, setShouldSendWhatsApp] = useState(true);
  const [deliverySignature, setDeliverySignature] = useState<string>('');

  // Reset or load existing deliverySignature when modal opens
  useEffect(() => {
    if (isOpen && orders.length > 0) {
      setDeliverySignature(orders[0]?.deliverySignature || '');
    }
  }, [isOpen, orders]);

  // Financial calculations
  const totalCost = orders.reduce((sum, o) => sum + (Number(o.cost) || 0), 0);
  const totalAdvance = orders.reduce((sum, o) => sum + (Number(o.advancePayment) || 0), 0);
  const netRemaining = Math.max(0, totalCost - totalAdvance);

  // Default partial cash to half when switching to partial
  useEffect(() => {
    if (paymentMethod === 'partial') {
      setPartialCashAmount(Math.round(netRemaining / 2));
    }
  }, [paymentMethod, netRemaining]);

  // Try to match customer from existing customer list by phone or name
  useEffect(() => {
    if (orders.length > 0 && customersList.length > 0) {
      const primaryOrder = orders[0];
      const cleanPhone = (primaryOrder.customerPhone || '').replace(/\D/g, '');
      const cleanName = (primaryOrder.customerName || '').trim().toLowerCase();
      
      const found = customersList.find(c => {
        const cPhone = (c.phone || '').replace(/\D/g, '');
        const cName = (c.name || '').trim().toLowerCase();
        const cShop = (c.shopName || '').trim().toLowerCase();
        return (cleanPhone && cPhone && (cPhone === cleanPhone || cPhone.endsWith(cleanPhone) || cleanPhone.endsWith(cPhone))) ||
               (cleanName && (cName === cleanName || (cShop && cShop === cleanName)));
      });

      if (found) {
        setMatchedCustomer(found);
      } else {
        setMatchedCustomer(null);
        // Pre-fill fields for creation
        setNewCustomerName(primaryOrder.customerName || '');
        setNewCustomerPhone(primaryOrder.customerPhone || '');
        setNewCustomerShopName(primaryOrder.shopName || '');
        setNewCustomerType(primaryOrder.clientType || 'individual');
      }
    }
  }, [orders, customersList]);

  if (!isOpen || orders.length === 0) return null;

  const primaryCustomerName = orders[0]?.customerName || 'عميل عام';
  const primaryCustomerPhone = orders[0]?.customerPhone || '';
  const isShopClient = orders[0]?.clientType === 'shop' || !!orders[0]?.shopName;

  // Calculate actual cash paid now and debt added
  let paidNow = 0;
  let debtAdded = 0;

  if (paymentMethod === 'cash') {
    paidNow = netRemaining;
    debtAdded = 0;
  } else if (paymentMethod === 'credit') {
    paidNow = 0;
    debtAdded = netRemaining;
  } else if (paymentMethod === 'partial') {
    paidNow = Math.min(netRemaining, Math.max(0, Number(partialCashAmount) || 0));
    debtAdded = Math.max(0, netRemaining - paidNow);
  } else if (paymentMethod === 'bank') {
    paidNow = netRemaining;
    debtAdded = 0;
  }

  // Handle instant customer creation
  const handleCreateCustomerAccount = async () => {
    if (!profile?.ownerId) return;
    if (!newCustomerName.trim()) {
      setErrorMessage('يرجى إدخال اسم العميل أو اسم المحل التجاري.');
      return;
    }
    if (!newCustomerPhone.trim()) {
      setErrorMessage('يرجى إدخال رقم هاتف العميل.');
      return;
    }

    try {
      setErrorMessage('');
      const newCustData: Partial<Customer> = {
        ownerId: profile.ownerId,
        shopId: profile.shopId || profile.ownerId,
        name: newCustomerName.trim(),
        phone: newCustomerPhone.trim(),
        shopName: newCustomerType === 'shop' ? (newCustomerShopName.trim() || newCustomerName.trim()) : '',
        address: newCustomerAddress.trim() || 'اليمن',
        businessTier: newCustomerType === 'shop' ? 'wholesale' : 'retail',
        allowCredit: true,
        creditLimit: Number(newCustomerCreditLimit) || 100000,
        debt: 0,
        accountType: newCustomerType,
        isFrozen: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      const docRef = await addDoc(collection(db, 'customers'), newCustData);
      const createdCust: Customer = {
        id: docRef.id,
        ...newCustData
      } as Customer;

      setMatchedCustomer(createdCust);
      setIsCreatingCustomer(false);
    } catch (err: any) {
      console.error('Error creating customer:', err);
      setErrorMessage('فشل فتح حساب العميل: ' + (err.message || 'خطأ غير معروف'));
    }
  };

  // Handle final delivery and financial settlement
  const handleConfirmDelivery = async () => {
    if (!profile?.ownerId) return;

    // Check if debt requested but no customer account exists
    if ((paymentMethod === 'credit' || paymentMethod === 'partial') && debtAdded > 0) {
      if (!matchedCustomer) {
        setErrorMessage('⚠️ لا يمكن ترحيل الدين بدون تحديد أو فتح حساب مسجل للعميل/المحل. يرجى الضغط على [فتح حساب جديد فوراً] أولاً.');
        setIsCreatingCustomer(true);
        return;
      }

      if (matchedCustomer.isFrozen) {
        setErrorMessage(`⚠️ حساب العميل (${matchedCustomer.name}) مجمّد إدارياً حالياً! يجب فك تجميد حسابه قبل ترحيل أي ديون جديدة أو تسليم أجهزته.`);
        return;
      }
    }

    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const batch = writeBatch(db);
      const orderIds = orders.map(o => o.id);
      const effectiveShopId = profile.shopId || profile.ownerId;

      const settlementSummary = {
        method: paymentMethod,
        totalCost,
        totalAdvance,
        netRemaining,
        paidNow,
        debtAdded,
        bankName: paymentMethod === 'bank' ? bankName : undefined,
        referenceNumber: paymentMethod === 'bank' ? bankReference : undefined,
        customerName: matchedCustomer?.name || primaryCustomerName,
        customerPhone: matchedCustomer?.phone || primaryCustomerPhone,
        customerId: matchedCustomer?.id,
        isShop: isShopClient,
        settledAt: new Date().toISOString(),
        settledBy: profile.name || profile.email || 'كاشير'
      };

      // 1. Update every maintenance order to delivered with financial settlement details
      for (const order of orders) {
        const orderRef = doc(db, 'maintenanceOrders', order.id);
        const orderShareRemaining = Math.max(0, (Number(order.cost) || 0) - (Number(order.advancePayment) || 0));
        
        // Apportion paidNow and debt proportionally if multi-device
        const proportion = netRemaining > 0 ? (orderShareRemaining / netRemaining) : 1;
        const orderPaidNow = Math.round(paidNow * proportion);
        const orderDebt = Math.max(0, orderShareRemaining - orderPaidNow);

        batch.update(orderRef, {
          status: 'delivered',
          deliveredAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          ...(deliverySignature ? {
            deliverySignature,
            deliverySignedAt: new Date().toISOString()
          } : {}),
          paymentDetails: {
            method: paymentMethod,
            paidAmount: orderPaidNow,
            debtAmount: orderDebt,
            bankName: paymentMethod === 'bank' ? bankName : '',
            referenceNumber: paymentMethod === 'bank' ? bankReference : '',
            settledAt: serverTimestamp(),
            settledBy: profile.name || 'الموظف'
          }
        });
      }

      // 2. If cash was paid now, record in Cash Drawer / Transactions
      if (paidNow > 0 && paymentMethod !== 'bank') {
        const transRef = doc(collection(db, 'transactions'));
        batch.set(transRef, {
          ownerId: profile.ownerId,
          shopId: effectiveShopId,
          type: 'income',
          category: 'صيانة وهواتف',
          amount: paidNow,
          description: `تسوية وتسليم ${orders.length} جهاز صيانة - العميل: ${matchedCustomer?.name || primaryCustomerName}`,
          reference: `DELIV-${orderIds.join('-').slice(0, 15)}`,
          orderIds: orderIds,
          customerId: matchedCustomer?.id || null,
          createdAt: serverTimestamp()
        });
      }

      // 3. If bank transfer, record in bank transactions and general transactions
      if (paymentMethod === 'bank' && paidNow > 0) {
        const bankTransRef = doc(collection(db, 'moneyTransfers'));
        batch.set(bankTransRef, {
          ownerId: profile.ownerId,
          shopId: effectiveShopId,
          amount: paidNow,
          senderName: primaryCustomerName,
          exchangerName: bankName,
          remittanceNumber: bankReference || `DEP-${Date.now().toString().slice(-6)}`,
          status: 'verified',
          notes: `إيداع تسليم صيانة ${orders.length} جهاز - العميل: ${primaryCustomerName}`,
          createdAt: serverTimestamp()
        });

        const transRef = doc(collection(db, 'transactions'));
        batch.set(transRef, {
          ownerId: profile.ownerId,
          shopId: effectiveShopId,
          type: 'income',
          category: 'صيانة وهواتف',
          amount: paidNow,
          paymentMethod: 'bank',
          bankName: bankName || 'حوالة بنكية',
          description: `تسوية وتسليم ${orders.length} جهاز صيانة (حوالة بنكية عبر ${bankName || 'البنك'}) - العميل: ${matchedCustomer?.name || primaryCustomerName}`,
          reference: bankReference || `DELIV-${orderIds.join('-').slice(0, 15)}`,
          orderIds: orderIds,
          customerId: matchedCustomer?.id || null,
          createdAt: serverTimestamp()
        });
      }

      // 4. If debt was added, update customer debt balance in Firestore
      if (debtAdded > 0 && matchedCustomer?.id) {
        const customerRef = doc(db, 'customers', matchedCustomer.id);
        batch.update(customerRef, {
          debt: increment(debtAdded),
          updatedAt: serverTimestamp()
        });

        // Record customer ledger debt entry
        const debtEntryRef = doc(collection(db, 'customer_ledger'));
        batch.set(debtEntryRef, {
          ownerId: profile.ownerId,
          shopId: effectiveShopId,
          customerId: matchedCustomer.id,
          customerName: matchedCustomer.name,
          type: 'debit',
          amount: debtAdded,
          description: `دين تسليم أجهزة صيانة (${orders.map(o => o.deviceModel).join('، ')})`,
          referenceId: `MNT-DELIV-${orderIds[0].slice(0, 8)}`,
          createdAt: serverTimestamp()
        });
      }

      // Commit batch
      await batch.commit();

      // 5. Post General Ledger Entry
      try {
        await postMaintenanceToLedger({
          ownerId: profile.ownerId,
          storeId: effectiveShopId,
          total: totalCost,
          paidNow,
          debtAdded,
          advancePayment: totalAdvance,
          paymentMethod,
          isPaid: debtAdded === 0,
          customerName: matchedCustomer?.name || primaryCustomerName,
          ticketNumber: orderIds[0].slice(0, 8),
          engineerName: orders[0]?.engineerId || ''
        });
      } catch (glErr) {
        console.warn('GL posting warning in maintenance delivery:', glErr);
      }

      // 6. Detailed Activity Log
      await logActivityDetailed(
        profile,
        'تسليم صيانة وتصفية مالية',
        `تم تسليم ${orders.length} جهاز للعميل ${primaryCustomerName}. الإجمالي: ${totalCost} ر.ي، المدفوع الآن: ${paidNow} ر.ي، المتبقي دين: ${debtAdded} ر.ي. طريقة الدفع: ${paymentMethod}`,
        'maintenance'
      );

      // 7. Optional Automatic WhatsApp message
      if (shouldSendWhatsApp && primaryCustomerPhone) {
        const devicesText = orders.map(o => `${o.deviceBrand} ${o.deviceModel}`).join('، ');
        const waMsg = `مرحباً بك عزيزنا ${primaryCustomerName} 🌹\nتم تسليم جهازك بنجاح من مركز الصيانة:\nالأجهزة: ${devicesText}\nإجمالي الحساب: ${totalCost.toLocaleString()} ر.ي\nالمسدد الآن: ${paidNow.toLocaleString()} ر.ي\nالمتبقي بحسابك: ${debtAdded.toLocaleString()} ر.ي\nشكراً لثقتكم بنا وبخدماتنا.`;
        try {
          sendWhatsApp(primaryCustomerPhone, waMsg);
        } catch (waErr) {
          console.warn('WhatsApp trigger warning:', waErr);
        }
      }

      // 8. Optional Receipt Print
      if (shouldPrintReceipt) {
        try {
          for (const ord of orders) {
            await printReceipt('maintenance', {
              ...ord,
              ownerId: profile.ownerId,
              customerName: primaryCustomerName,
              customerPhone: primaryCustomerPhone,
              deliverySignature: deliverySignature || ord.deliverySignature || '',
              advancePayment: (Number(ord.advancePayment) || 0) + Math.round(paidNow / orders.length),
            });
          }
        } catch (printErr) {
          console.warn('Print receipt notice:', printErr);
        }
      }

      onSuccess(orders, settlementSummary);
      onClose();
    } catch (err: any) {
      console.error('Delivery settlement error:', err);
      setErrorMessage(err.message || 'حدث خطأ أثناء إتمام تسليم الأجهزة والتسوية المالية.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-3 sm:p-5 overflow-y-auto rtl font-sans">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="relative w-full max-w-2xl bg-gradient-to-b from-slate-900 via-navy-950 to-slate-950 border border-emerald-500/40 rounded-3xl shadow-[0_0_50px_rgba(16,185,129,0.2)] text-white overflow-hidden my-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shadow-md">
              <CheckCircle2 size={24} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                <span>تسليم الأجهزة وإجراء التسوية المالية الإلزامية</span>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                  {orders.length} {orders.length === 1 ? 'جهاز' : 'أجهزة'}
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                العميل: <strong className="text-white">{primaryCustomerName}</strong> ({primaryCustomerPhone || 'بدون هاتف'})
                {isShopClient && <span className="mr-2 text-amber-400 font-bold">🏢 [صيانة كميات لمحل]</span>}
              </p>
            </div>
          </div>
          <button 
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-6 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* Error Banner */}
          {errorMessage && (
            <div className="p-3.5 bg-rose-500/15 border border-rose-500/40 rounded-2xl flex items-center gap-3 text-rose-300 text-xs sm:text-sm font-bold">
              <AlertCircle size={20} className="shrink-0 text-rose-400" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* 1. Devices List Summary */}
          <div className="space-y-2">
            <label className="text-xs font-black text-slate-300 flex items-center gap-1.5">
              <Smartphone size={14} className="text-emerald-400" />
              <span>الأجهزة المحددة للتسليم الآن ({orders.length}):</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {orders.map(order => {
                const orderRem = Math.max(0, (Number(order.cost) || 0) - (Number(order.advancePayment) || 0));
                return (
                  <div key={order.id} className="p-3 bg-slate-800/60 border border-slate-700/60 rounded-2xl flex items-center justify-between text-xs">
                    <div>
                      <div className="font-black text-white flex items-center gap-1.5">
                        <span>{order.deviceBrand}</span>
                        <span>{order.deviceModel}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 line-clamp-1">{order.issue}</div>
                    </div>
                    <div className="text-left shrink-0">
                      <div className="font-bold text-slate-300">{(Number(order.cost) || 0).toLocaleString()} ر.ي</div>
                      {orderRem > 0 ? (
                        <div className="text-[10px] font-black text-amber-400">متبقي: {orderRem.toLocaleString()}</div>
                      ) : (
                        <div className="text-[10px] font-black text-emerald-400">مسدد كامل ✅</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. Financial Overview Metrics */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3.5 bg-slate-800/80 border border-white/10 rounded-2xl text-center">
              <div className="text-[11px] text-slate-400 font-bold">إجمالي تكلفة الأجهزة</div>
              <div className="text-base sm:text-lg font-black text-white mt-1">
                {totalCost.toLocaleString()} <span className="text-[10px] text-slate-400">ر.ي</span>
              </div>
            </div>
            <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-center">
              <div className="text-[11px] text-emerald-400 font-bold">المدفوع مقدماً (العربون)</div>
              <div className="text-base sm:text-lg font-black text-emerald-300 mt-1">
                {totalAdvance.toLocaleString()} <span className="text-[10px] text-emerald-400/80">ر.ي</span>
              </div>
            </div>
            <div className="p-3.5 bg-amber-500/15 border border-amber-500/40 rounded-2xl text-center shadow-lg shadow-amber-500/5">
              <div className="text-[11px] text-amber-300 font-black">صافي المطلوب سداده</div>
              <div className="text-base sm:text-xl font-black text-amber-400 mt-1">
                {netRemaining.toLocaleString()} <span className="text-[10px] text-amber-300">ر.ي</span>
              </div>
            </div>
          </div>

          {/* 3. Flexible Settlement Payment Method */}
          <div className="space-y-3">
            <label className="text-xs font-black text-slate-200 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Wallet size={15} className="text-amber-400" />
                <span>اختر طريقة سداد وتسوية المبلغ المتبقي ({netRemaining.toLocaleString()} ر.ي):</span>
              </span>
              <span className="text-[11px] text-emerald-400 font-bold">تحديد مرن عند التسليم</span>
            </label>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {/* Option 1: Full Cash */}
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`p-3 rounded-2xl border text-right transition-all flex flex-col justify-between ${
                  paymentMethod === 'cash'
                    ? 'bg-emerald-600/25 border-emerald-400 text-white shadow-lg shadow-emerald-500/15 ring-2 ring-emerald-500/30'
                    : 'bg-slate-800/50 border-slate-700/60 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <DollarSign size={18} className={paymentMethod === 'cash' ? 'text-emerald-400' : 'text-slate-400'} />
                  {paymentMethod === 'cash' && <Check size={14} className="text-emerald-400 font-bold" />}
                </div>
                <div className="text-xs font-black">نقد فوري كامل</div>
                <div className="text-[10px] text-slate-400 mt-0.5">توريد كامل المتبقي للصندوق</div>
              </button>

              {/* Option 2: Full Credit */}
              <button
                type="button"
                onClick={() => setPaymentMethod('credit')}
                className={`p-3 rounded-2xl border text-right transition-all flex flex-col justify-between ${
                  paymentMethod === 'credit'
                    ? 'bg-amber-600/25 border-amber-400 text-white shadow-lg shadow-amber-500/15 ring-2 ring-amber-500/30'
                    : 'bg-slate-800/50 border-slate-700/60 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <CreditCard size={18} className={paymentMethod === 'credit' ? 'text-amber-400' : 'text-slate-400'} />
                  {paymentMethod === 'credit' && <Check size={14} className="text-amber-400 font-bold" />}
                </div>
                <div className="text-xs font-black">آجل بالكامل</div>
                <div className="text-[10px] text-slate-400 mt-0.5">ترحيل كامل المبلغ كدين</div>
              </button>

              {/* Option 3: Partial Payment */}
              <button
                type="button"
                onClick={() => setPaymentMethod('partial')}
                className={`p-3 rounded-2xl border text-right transition-all flex flex-col justify-between ${
                  paymentMethod === 'partial'
                    ? 'bg-cyan-600/25 border-cyan-400 text-white shadow-lg shadow-cyan-500/15 ring-2 ring-cyan-500/30'
                    : 'bg-slate-800/50 border-slate-700/60 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <Layers size={18} className={paymentMethod === 'partial' ? 'text-cyan-400' : 'text-slate-400'} />
                  {paymentMethod === 'partial' && <Check size={14} className="text-cyan-400 font-bold" />}
                </div>
                <div className="text-xs font-black">دفع جزئي + دين</div>
                <div className="text-[10px] text-slate-400 mt-0.5">جزء كاش والباقي آجل</div>
              </button>

              {/* Option 4: Bank Deposit */}
              <button
                type="button"
                onClick={() => setPaymentMethod('bank')}
                className={`p-3 rounded-2xl border text-right transition-all flex flex-col justify-between ${
                  paymentMethod === 'bank'
                    ? 'bg-indigo-600/25 border-indigo-400 text-white shadow-lg shadow-indigo-500/15 ring-2 ring-indigo-500/30'
                    : 'bg-slate-800/50 border-slate-700/60 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <div className="flex items-center justify-between w-full mb-1">
                  <Building2 size={18} className={paymentMethod === 'bank' ? 'text-indigo-400' : 'text-slate-400'} />
                  {paymentMethod === 'bank' && <Check size={14} className="text-indigo-400 font-bold" />}
                </div>
                <div className="text-xs font-black">تحويل / إيداع بنكي</div>
                <div className="text-[10px] text-slate-400 mt-0.5">قيد في الحساب البنكي</div>
              </button>
            </div>

            {/* Inputs based on chosen method */}
            {paymentMethod === 'partial' && (
              <div className="p-4 bg-cyan-950/40 border border-cyan-500/30 rounded-2xl space-y-3 animate-in fade-in">
                <div className="text-xs font-bold text-cyan-300">أدخل المبلغ المسدد نقداً الآن (سيتم ترحيل الفارق تلقائياً للدين):</div>
                <div className="flex items-center gap-3">
                  <div className="relative flex-1">
                    <input
                      type="number"
                      min={0}
                      max={netRemaining}
                      value={partialCashAmount}
                      onChange={(e) => setPartialCashAmount(Number(e.target.value) || 0)}
                      className="w-full bg-slate-900 border border-cyan-500/40 rounded-xl px-4 py-2.5 text-base font-black text-cyan-300 outline-none focus:border-cyan-400"
                      placeholder="المبلغ المدفوع كاش الآن"
                    />
                    <span className="absolute left-3 top-3 text-xs text-slate-400 font-bold">ر.ي كاش</span>
                  </div>
                  <div className="text-center px-4 py-2 bg-slate-900/80 rounded-xl border border-white/10 shrink-0">
                    <div className="text-[10px] text-slate-400 font-bold">المتبقي ديناً</div>
                    <div className="text-sm font-black text-amber-400">{debtAdded.toLocaleString()} ر.ي</div>
                  </div>
                </div>
              </div>
            )}

            {paymentMethod === 'bank' && (
              <div className="p-4 bg-indigo-950/40 border border-indigo-500/30 rounded-2xl grid grid-cols-1 sm:grid-cols-2 gap-3 animate-in fade-in">
                <div>
                  <label className="text-[11px] font-bold text-indigo-300 block mb-1">اسم البنك / المصرف المودع به:</label>
                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full bg-slate-900 border border-indigo-500/40 rounded-xl px-3 py-2 text-xs font-bold text-white outline-none"
                  >
                    <option value="بنك الكريمي">شركة بنك الكريمي للتمويل الأصغر</option>
                    <option value="شركة النجم للصرافة">شركة النجم للحوالات والصرافة</option>
                    <option value="شركة العمقي للصرافة">شركة العمقي وإخوانه للصرافة</option>
                    <option value="بنك التضامن">بنك التضامن الإسلامي</option>
                    <option value="بنك اليمن والكويت">بنك اليمن والكويت</option>
                    <option value="صندوق بنكي آخر">حساب بنكي آخر للمحل</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-bold text-indigo-300 block mb-1">رقم الإشعار أو مرجع الحوالة البنكية:</label>
                  <input
                    type="text"
                    value={bankReference}
                    onChange={(e) => setBankReference(e.target.value)}
                    className="w-full bg-slate-900 border border-indigo-500/40 rounded-xl px-3 py-2 text-xs font-bold text-white outline-none"
                    placeholder="مثال: 9482019"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 4. Customer Account Verification & Auto-Creation Gate */}
          <div className="p-4 bg-slate-800/60 border border-slate-700/80 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-200 flex items-center gap-1.5">
                <User size={15} className="text-emerald-400" />
                <span>حساب العميل المسجل في النظام:</span>
              </span>
              {matchedCustomer ? (
                <span className="text-xs font-bold text-emerald-400 flex items-center gap-1 bg-emerald-500/15 px-2.5 py-0.5 rounded-full border border-emerald-500/30">
                  <ShieldCheck size={14} />
                  <span>حساب معتمد</span>
                  {matchedCustomer.isFrozen && <span className="text-rose-400 font-black mr-1">(مجمّد 🔒)</span>}
                </span>
              ) : (
                <span className="text-xs font-bold text-amber-400 bg-amber-500/15 px-2.5 py-0.5 rounded-full border border-amber-500/30">
                  غير مسجل مسبقاً
                </span>
              )}
            </div>

            {matchedCustomer ? (
              <div className="p-3 bg-slate-900/80 border border-white/5 rounded-xl flex items-center justify-between text-xs">
                <div>
                  <div className="font-black text-white">{matchedCustomer.name}</div>
                  <div className="text-[11px] text-slate-400">
                    هاتف: {matchedCustomer.phone} {matchedCustomer.shopName ? `| محل: ${matchedCustomer.shopName}` : ''}
                  </div>
                </div>
                <div className="text-left">
                  <div className="text-[10px] text-slate-400">المديونية السابقة</div>
                  <div className="font-black text-amber-400">{(matchedCustomer.debt || 0).toLocaleString()} ر.ي</div>
                </div>
              </div>
            ) : (
              <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl space-y-2">
                <div className="text-xs text-amber-300 font-bold flex items-center gap-2">
                  <AlertCircle size={16} className="text-amber-400 shrink-0" />
                  <span>لم يتم العثور على حساب مسجل لهذا العميل في دفتر الديون.</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  في حال ترحيل دين (كلي أو جزئي)، يجب فتح حساب رسمي لتسجيل واستحقاق المديونية بضغطة زر دون الخروج من الصفحة.
                </p>
                {!isCreatingCustomer ? (
                  <button
                    type="button"
                    onClick={() => setIsCreatingCustomer(true)}
                    className="w-full py-2.5 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                  >
                    <UserPlus size={16} />
                    <span>فتح حساب جديد فوراً بضغطة زر للعميل/المحل</span>
                  </button>
                ) : null}
              </div>
            )}

            {/* Inline Fast Customer Account Creation Form */}
            {isCreatingCustomer && (
              <div className="p-4 bg-slate-900 border border-amber-500/40 rounded-2xl space-y-3 animate-in fade-in">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <div className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                    <UserPlus size={15} />
                    <span>فتح حساب جديد فوري في دفتر الديون:</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setNewCustomerType('individual')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-all ${
                        newCustomerType === 'individual'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      مواطن فردي
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewCustomerType('shop')}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-all ${
                        newCustomerType === 'shop'
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-800 text-slate-400 hover:text-white'
                      }`}
                    >
                      محل تجاري / صيانة جملة
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">اسم العميل / المستلم:</label>
                    <input
                      type="text"
                      value={newCustomerName}
                      onChange={(e) => setNewCustomerName(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold outline-none"
                      placeholder="الاسم الثلاثي"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">رقم الهاتف الجوال:</label>
                    <input
                      type="text"
                      value={newCustomerPhone}
                      onChange={(e) => setNewCustomerPhone(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold outline-none"
                      placeholder="77xxxxxxx"
                    />
                  </div>
                  {newCustomerType === 'shop' && (
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-1">اسم المحل التجاري:</label>
                      <input
                        type="text"
                        value={newCustomerShopName}
                        onChange={(e) => setNewCustomerShopName(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold outline-none"
                        placeholder="مثال: مركز النور للإلكترونيات"
                      />
                    </div>
                  )}
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">سقف الدين المسموح به (ر.ي):</label>
                    <input
                      type="number"
                      value={newCustomerCreditLimit}
                      onChange={(e) => setNewCustomerCreditLimit(Number(e.target.value) || 0)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold outline-none"
                      placeholder="100000"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsCreatingCustomer(false)}
                    className="px-3 py-1.5 bg-slate-800 text-slate-300 rounded-xl text-xs hover:bg-slate-700 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={handleCreateCustomerAccount}
                    className="px-4 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black rounded-xl text-xs flex items-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <Check size={14} />
                    <span>حفظ الحساب واعتماده للتسليم</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 4.5 Customer Electronic Signature on Receiving Repaired Device */}
          <ElectronicSignaturePad
            label="توقيع العميل الإلكتروني عند استلام الجهاز بعد الإصلاح"
            subtitle="إقرار العميل باستلام الجهاز بعد الفحص والإصلاح بحالة سليمة"
            value={deliverySignature}
            onChange={setDeliverySignature}
            badgeColor="emerald"
            compact
          />

          {/* 5. Additional Post-Delivery Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-800/40 border border-slate-700/60 rounded-2xl text-xs">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={shouldPrintReceipt}
                onChange={(e) => setShouldPrintReceipt(e.target.checked)}
                className="w-4 h-4 rounded text-emerald-600 focus:ring-0 bg-slate-900 border-slate-600"
              />
              <span className="text-slate-300 font-bold flex items-center gap-1">
                <Printer size={14} className="text-amber-400" />
                <span>طباعة سند تسليم الصيانة تلقائياً</span>
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={shouldSendWhatsApp}
                onChange={(e) => setShouldSendWhatsApp(e.target.checked)}
                className="w-4 h-4 rounded text-emerald-600 focus:ring-0 bg-slate-900 border-slate-600"
              />
              <span className="text-slate-300 font-bold flex items-center gap-1">
                <Send size={14} className="text-emerald-400" />
                <span>إرسال إشعار تسوية فوري عبر واتساب</span>
              </span>
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-white/10 bg-slate-900/80">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-5 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-colors cursor-pointer"
          >
            إلغاء
          </button>

          <button
            type="button"
            onClick={handleConfirmDelivery}
            disabled={isSubmitting}
            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm flex items-center gap-2 shadow-lg shadow-emerald-500/25 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>جاري معالجة التسليم والتسوية...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={18} />
                <span>تأكيد التسليم وتصفية الحساب ({netRemaining.toLocaleString()} ر.ي)</span>
              </>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default MaintenanceDeliveryModal;

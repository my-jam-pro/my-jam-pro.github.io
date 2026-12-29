import React, { useState, useEffect } from 'react';
import { 
  X, 
  Smartphone, 
  DollarSign, 
  FileText, 
  Printer, 
  Send, 
  Lock, 
  Unlock, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Share2, 
  Layers, 
  Building2, 
  User, 
  Calendar,
  CreditCard,
  Check,
  Receipt
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Customer, MaintenanceOrder, UserProfile } from '../../types';
import { db } from '../../firebase';
import { 
  collection, 
  query, 
  where, 
  onSnapshot, 
  doc, 
  updateDoc, 
  addDoc, 
  serverTimestamp, 
  increment 
} from 'firebase/firestore';
import { printReceipt } from '../../services/printService';
import { sendWhatsApp } from '../../services/smsService';
import { logActivityDetailed } from '../../services/activityLogService';

interface CustomerDeviceLedgerModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: Customer | null;
  profile: UserProfile | null;
  onCustomerUpdated?: (updatedCustomer: Customer) => void;
}

export const CustomerDeviceLedgerModal: React.FC<CustomerDeviceLedgerModalProps> = ({
  isOpen,
  onClose,
  customer,
  profile,
  onCustomerUpdated
}) => {
  const [orders, setOrders] = useState<MaintenanceOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentCustomer, setCurrentCustomer] = useState<Customer | null>(customer);
  
  // Quick payment voucher sub-modal
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [receiptAmount, setReceiptAmount] = useState<number>(0);
  const [receiptNotes, setReceiptNotes] = useState('');
  const [receiptMethod, setReceiptMethod] = useState<'cash' | 'bank'>('cash');
  const [receiptBankName, setReceiptBankName] = useState('بنك الكريمي');
  const [isSubmittingReceipt, setIsSubmittingReceipt] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setCurrentCustomer(customer);
    if (customer?.debt) {
      setReceiptAmount(customer.debt);
    }
  }, [customer]);

  // Fetch all maintenance orders belonging to this customer/shop
  useEffect(() => {
    if (!isOpen || !customer?.phone) {
      setOrders([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const cleanPhone = customer.phone.replace(/\D/g, '');
    const cleanName = (customer.name || '').trim();

    // Query maintenanceOrders for this store
    const q = query(
      collection(db, 'maintenanceOrders'),
      where('ownerId', '==', profile?.ownerId || customer.ownerId)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      const allOrders = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as MaintenanceOrder));
      
      // Match orders by phone or customer name
      const matched = allOrders.filter(o => {
        const oPhone = (o.customerPhone || '').replace(/\D/g, '');
        const oName = (o.customerName || '').trim();
        const oShop = (o.shopName || '').trim();
        return (cleanPhone && oPhone && (oPhone === cleanPhone || oPhone.endsWith(cleanPhone) || cleanPhone.endsWith(oPhone))) ||
               (cleanName && (oName === cleanName || (customer.shopName && oShop === customer.shopName)));
      }).sort((a, b) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return timeB - timeA;
      });

      setOrders(matched);
      setLoading(false);
    }, (err) => {
      console.error('Error fetching customer orders:', err);
      setLoading(false);
    });

    return unsub;
  }, [isOpen, customer, profile]);

  if (!isOpen || !currentCustomer) return null;

  const totalDeviceCount = orders.length;
  const readyDevices = orders.filter(o => o.status === 'ready');
  const inProgressDevices = orders.filter(o => o.status === 'working' || o.status === 'waiting');
  const deliveredDevices = orders.filter(o => o.status === 'delivered');
  const failedDevices = orders.filter(o => o.status === 'failed');

  // Toggle freeze customer account
  const handleToggleFreeze = async () => {
    if (!profile?.ownerId || !currentCustomer?.id) return;
    const newFreezeStatus = !currentCustomer.isFrozen;
    const actionText = newFreezeStatus ? 'تجميد الحساب' : 'فك تجميد الحساب';

    if (!confirm(`هل أنت متأكد من ${actionText} للعميل (${currentCustomer.name})؟ ${newFreezeStatus ? 'سيتم منع تسليم أي أجهزة أو فتح سندات صيانة جديدة له.' : ''}`)) {
      return;
    }

    try {
      const custRef = doc(db, 'customers', currentCustomer.id);
      await updateDoc(custRef, {
        isFrozen: newFreezeStatus,
        frozenReason: newFreezeStatus ? 'تجميد إداري لتصفية المتأخرات والديون' : '',
        updatedAt: serverTimestamp()
      });

      const updated = {
        ...currentCustomer,
        isFrozen: newFreezeStatus
      };
      setCurrentCustomer(updated);
      onCustomerUpdated?.(updated);

      await logActivityDetailed(
        profile,
        actionText,
        `تم ${actionText} للعميل: ${currentCustomer.name}. المديونية: ${currentCustomer.debt || 0} ر.ي`,
        'customers'
      );

      setStatusMessage({
        type: 'success',
        text: `تم ${actionText} بنجاح!`
      });
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err: any) {
      console.error('Freeze toggle error:', err);
      alert('خطأ أثناء تعديل حالة التجميد: ' + err.message);
    }
  };

  // Send WhatsApp Debt Claim Message
  const handleSendWhatsAppClaim = () => {
    if (!currentCustomer.phone) {
      alert('لا يوجد رقم هاتف مسجل للعميل.');
      return;
    }

    const readyText = readyDevices.length > 0
      ? `\n📲 الأجهزة الجاهزة للاستلام (${readyDevices.length}):\n` + readyDevices.map(d => `- ${d.deviceBrand} ${d.deviceModel} (المتبقي: ${Math.max(0, (Number(d.cost) || 0) - (Number(d.advancePayment) || 0)).toLocaleString()} ر.ي)`).join('\n')
      : '';

    const message = `السلام عليكم ورحمة الله، عزيزنا ${currentCustomer.name} المحترم 🌹\nنحيطكم علماً بأن إجمالي الرصيد والمديونية المستحقة على حسابكم بمركز الصيانة هو: *${(currentCustomer.debt || 0).toLocaleString()} ر.ي*.${readyText}\n\nيرجى التفضل بزيارتنا لتسوية الحساب واستلام أجهزتكم الكريمة.\nشاكرين ومقدرين حسن تعاونكم الدائم.`;

    sendWhatsApp(currentCustomer.phone, message);
  };

  // Detailed Account Statement Printing
  const handlePrintStatement = () => {
    printReceipt({
      title: 'كشف حساب الأجهزة والديون التفصيلي',
      customerName: currentCustomer.name,
      customerPhone: currentCustomer.phone,
      date: new Date().toLocaleDateString('ar-EG'),
      items: orders.map(o => {
        const rem = Math.max(0, (Number(o.cost) || 0) - (Number(o.advancePayment) || 0));
        const statusAr = o.status === 'ready' ? 'جاهز' : o.status === 'delivered' ? 'مستلم' : o.status === 'working' ? 'تحت الفحص' : o.status === 'failed' ? 'لا يصلح' : 'مستلم حديثاً';
        return {
          name: `${o.deviceBrand} ${o.deviceModel} [${statusAr}]`,
          price: Number(o.cost) || 0,
          quantity: 1,
          total: Number(o.cost) || 0
        };
      }),
      total: orders.reduce((acc, cur) => acc + (Number(cur.cost) || 0), 0),
      paid: orders.reduce((acc, cur) => acc + (Number(cur.advancePayment) || 0), 0),
      remaining: currentCustomer.debt || 0,
      paymentMethod: currentCustomer.isFrozen ? 'الحساب مجمّد 🔒' : 'نشط',
      shopName: profile?.shopName || 'مركز الصيانة المعتمد'
    });
  };

  // Receive Payment and issue Cash Receipt
  const handleProcessReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.ownerId || !currentCustomer?.id) return;
    if (receiptAmount <= 0) {
      alert('يرجى إدخال مبلغ صحيح.');
      return;
    }

    setIsSubmittingReceipt(true);
    try {
      const effectiveShopId = profile.shopId || profile.ownerId;
      const amt = Number(receiptAmount);

      // 1. Deduct customer debt
      const custRef = doc(db, 'customers', currentCustomer.id);
      await updateDoc(custRef, {
        debt: increment(-amt),
        updatedAt: serverTimestamp()
      });

      // 2. Add income transaction in Cash Box or Bank
      await addDoc(collection(db, 'transactions'), {
        ownerId: profile.ownerId,
        shopId: effectiveShopId,
        type: 'income',
        category: 'سداد ديون صيانة',
        amount: amt,
        description: `سند قبض نقدي وتصفية دين صيانة للعميل: ${currentCustomer.name} (${receiptNotes || 'سداد عادي'})`,
        paymentMethod: receiptMethod,
        bankName: receiptMethod === 'bank' ? receiptBankName : undefined,
        customerId: currentCustomer.id,
        createdAt: serverTimestamp()
      });

      // 3. Log in Customer Ledger
      await addDoc(collection(db, 'customer_ledger'), {
        ownerId: profile.ownerId,
        shopId: effectiveShopId,
        customerId: currentCustomer.id,
        customerName: currentCustomer.name,
        type: 'credit',
        amount: amt,
        description: `سند قبض مالي (${receiptMethod === 'cash' ? 'نقداً للصندوق' : receiptBankName}) - ${receiptNotes || 'دفعة من الحساب'}`,
        createdAt: serverTimestamp()
      });

      // Update local state
      const updatedCust: Customer = {
        ...currentCustomer,
        debt: Math.max(0, (currentCustomer.debt || 0) - amt)
      };
      setCurrentCustomer(updatedCust);
      onCustomerUpdated?.(updatedCust);

      // Print Cash Receipt
      printReceipt({
        title: 'سند قبض مالي رسمي',
        customerName: currentCustomer.name,
        customerPhone: currentCustomer.phone,
        date: new Date().toLocaleDateString('ar-EG'),
        items: [{
          name: `سداد دفعة من الحساب (${receiptNotes || 'تسوية حساب الصيانة'})`,
          price: amt,
          quantity: 1,
          total: amt
        }],
        total: amt,
        paid: amt,
        remaining: updatedCust.debt,
        paymentMethod: receiptMethod === 'cash' ? 'نقداً في الصندوق' : `إيداع في ${receiptBankName}`,
        shopName: profile.shopName || 'مركز الصيانة المعتمد'
      });

      setIsReceiptModalOpen(false);
      setReceiptNotes('');
      setStatusMessage({
        type: 'success',
        text: `✅ تم تسجيل وقيد سند القبض بمبلغ ${amt.toLocaleString()} ر.ي بنجاح وتوريده للصندوق!`
      });
      setTimeout(() => setStatusMessage(null), 4000);
    } catch (err: any) {
      console.error('Receipt process error:', err);
      alert('خطأ أثناء معالجة سند القبض: ' + err.message);
    } finally {
      setIsSubmittingReceipt(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[99998] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-3 sm:p-5 overflow-y-auto rtl font-sans">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="relative w-full max-w-4xl bg-gradient-to-b from-slate-900 via-navy-950 to-slate-950 border border-emerald-500/40 rounded-3xl shadow-[0_0_50px_rgba(16,185,129,0.2)] text-white overflow-hidden my-auto"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-md border ${
              currentCustomer.isFrozen 
                ? 'bg-rose-500/20 border-rose-500/40 text-rose-400' 
                : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
            }`}>
              {currentCustomer.isFrozen ? <Lock size={22} /> : <Smartphone size={22} />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white">
                  كشف الجوالات والأجهزة والديون: {currentCustomer.name}
                </h2>
                {currentCustomer.shopName && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[11px] font-bold">
                    🏢 {currentCustomer.shopName}
                  </span>
                )}
                {currentCustomer.isFrozen && (
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[11px] font-black animate-pulse flex items-center gap-1">
                    <Lock size={12} />
                    <span>حساب مجمّد</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                هاتف: {currentCustomer.phone || 'غير مسجل'} | إجمالي الأجهزة بالسجل: {totalDeviceCount} جهاز
              </p>
            </div>
          </div>

          <button 
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-6 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {/* Status Alert */}
          {statusMessage && (
            <div className={`p-3.5 rounded-2xl flex items-center gap-3 text-xs sm:text-sm font-bold border ${
              statusMessage.type === 'success' 
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' 
                : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
            }`}>
              <CheckCircle2 size={18} className="shrink-0" />
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* Frozen Warning Banner */}
          {currentCustomer.isFrozen && (
            <div className="p-4 bg-rose-950/60 border border-rose-500/50 rounded-2xl flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-3 text-rose-200">
                <AlertTriangle size={24} className="text-rose-400 shrink-0" />
                <div>
                  <div className="font-black text-rose-300 text-sm">هذا الحساب مجمّد إدارياً!</div>
                  <div className="text-[11px] text-rose-200/80">
                    يُمنع تسليم أي أجهزة جاهزة أو فتح سندات صيانة جديدة لهذا العميل حتى يتم تصفية المتأخرات والديون.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleFreeze}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black text-xs shrink-0 cursor-pointer shadow-md transition-all flex items-center gap-1.5"
              >
                <Unlock size={14} />
                <span>فك التجميد</span>
              </button>
            </div>
          )}

          {/* Metrics Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 bg-slate-800/80 border border-white/10 rounded-2xl text-center">
              <div className="text-[11px] text-slate-400 font-bold">المديونية الحالية</div>
              <div className="text-base sm:text-xl font-black text-amber-400 mt-1">
                {(currentCustomer.debt || 0).toLocaleString()} <span className="text-[10px]">ر.ي</span>
              </div>
            </div>

            <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl text-center">
              <div className="text-[11px] text-emerald-400 font-bold">جاهز للتسليم 🟢</div>
              <div className="text-base sm:text-xl font-black text-emerald-300 mt-1">
                {readyDevices.length} <span className="text-[10px]">أجهزة</span>
              </div>
            </div>

            <div className="p-3.5 bg-cyan-500/10 border border-cyan-500/30 rounded-2xl text-center">
              <div className="text-[11px] text-cyan-400 font-bold">تحت الفحص والصيانة ⚙️</div>
              <div className="text-base sm:text-xl font-black text-cyan-300 mt-1">
                {inProgressDevices.length} <span className="text-[10px]">أجهزة</span>
              </div>
            </div>

            <div className="p-3.5 bg-slate-800/50 border border-white/5 rounded-2xl text-center">
              <div className="text-[11px] text-slate-400 font-bold">تم تسليمها مسبقاً ✅</div>
              <div className="text-base sm:text-xl font-black text-slate-300 mt-1">
                {deliveredDevices.length} <span className="text-[10px]">أجهزة</span>
              </div>
            </div>
          </div>

          {/* Quick Action Control Bar (4 Required Action Buttons) */}
          <div className="p-3.5 bg-slate-900 border border-white/10 rounded-2xl flex flex-wrap items-center justify-between gap-2.5">
            <div className="text-xs font-black text-slate-300 flex items-center gap-1.5">
              <Layers size={15} className="text-amber-400" />
              <span>إجراءات الحساب والتحصيل:</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Button 1: Detailed Statement */}
              <button
                type="button"
                onClick={handlePrintStatement}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                title="طباعة وعرض كشف حساب تفصيلي بالأجهزة والديون"
              >
                <Printer size={14} className="text-cyan-400" />
                <span>كشف حساب تفصيلي</span>
              </button>

              {/* Button 2: Send WhatsApp Debt Claim */}
              <button
                type="button"
                onClick={handleSendWhatsAppClaim}
                className="px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/40 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-sm"
                title="إرسال رسالة مطالبة وتذكير بالدين والأجهزة الجاهزة عبر واتساب"
              >
                <Send size={14} className="text-emerald-400" />
                <span>إرسال مطالبة بالدين</span>
              </button>

              {/* Button 3: Toggle Freeze Account */}
              <button
                type="button"
                onClick={handleToggleFreeze}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-sm border ${
                  currentCustomer.isFrozen
                    ? 'bg-emerald-600 text-white border-emerald-500 hover:bg-emerald-500'
                    : 'bg-rose-600/20 text-rose-300 border-rose-500/40 hover:bg-rose-600/30'
                }`}
                title={currentCustomer.isFrozen ? 'فك تجميد الحساب والسماح بالتعامل' : 'تجميد الحساب لمنع تسليم الأجهزة أو فتح سندات جديدة'}
              >
                {currentCustomer.isFrozen ? (
                  <>
                    <Unlock size={14} />
                    <span>فك تجميد الحساب</span>
                  </>
                ) : (
                  <>
                    <Lock size={14} />
                    <span>تجميد الحساب 🔒</span>
                  </>
                )}
              </button>

              {/* Button 4: Cash Receipt / Debt Payment Voucher */}
              <button
                type="button"
                onClick={() => setIsReceiptModalOpen(true)}
                className="px-4 py-2 bg-gradient-to-r from-amber-600 to-amber-700 hover:from-amber-500 hover:to-amber-600 text-white rounded-xl text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer shadow-md"
              >
                <Receipt size={14} />
                <span>استلام وسند قبض مالي 💰</span>
              </button>
            </div>
          </div>

          {/* Dedicated Table: «كشف الجوالات والأجهزة» */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-slate-200 flex items-center gap-1.5">
                <Smartphone size={15} className="text-emerald-400" />
                <span>جدول كشف الجوالات والأجهزة المسجلة باسم العميل:</span>
              </h3>
              <span className="text-[11px] text-slate-400">
                مرتبة من الأحدث إلى الأقدم
              </span>
            </div>

            {loading ? (
              <div className="py-12 text-center text-slate-400 text-xs">جاري تحميل سجل الأجهزة...</div>
            ) : orders.length === 0 ? (
              <div className="py-10 text-center bg-slate-900/60 border border-white/5 rounded-2xl text-slate-400 text-xs">
                لا توجد أجهزة مسجلة باسم هذا العميل في مركز الصيانة حتى الآن.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/60">
                <table className="w-full text-right text-xs">
                  <thead className="bg-slate-950/80 border-b border-white/10 text-slate-400 font-bold">
                    <tr>
                      <th className="p-3">الجهاز والماركة</th>
                      <th className="p-3">العطل المشخص</th>
                      <th className="p-3">تاريخ الاستلام</th>
                      <th className="p-3">الحالة الفنية</th>
                      <th className="p-3">التكلفة</th>
                      <th className="p-3">العربون</th>
                      <th className="p-3">المتبقي</th>
                      <th className="p-3">طريقة السداد</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 font-medium text-slate-200">
                    {orders.map((order) => {
                      const cost = Number(order.cost) || 0;
                      const adv = Number(order.advancePayment) || 0;
                      const rem = Math.max(0, cost - adv);

                      let statusBadge = (
                        <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700 text-[10px]">
                          مستلم حديثاً
                        </span>
                      );
                      if (order.status === 'ready') {
                        statusBadge = (
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold">
                            جاهز للتسليم 🟢
                          </span>
                        );
                      } else if (order.status === 'working') {
                        statusBadge = (
                          <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 text-[10px]">
                            تحت الفحص ⚙️
                          </span>
                        );
                      } else if (order.status === 'delivered') {
                        statusBadge = (
                          <span className="px-2 py-0.5 rounded-full bg-slate-700/60 text-slate-400 text-[10px]">
                            تم التسليم ✅
                          </span>
                        );
                      } else if (order.status === 'failed') {
                        statusBadge = (
                          <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px]">
                            لا يصلح ❌
                          </span>
                        );
                      }

                      return (
                        <tr key={order.id} className="hover:bg-white/[0.02] transition-colors">
                          <td className="p-3 font-bold text-white">
                            <div className="flex items-center gap-1.5">
                              <span>{order.deviceBrand}</span>
                              <span>{order.deviceModel}</span>
                            </div>
                            {order.deviceSerialNumber && (
                              <div className="text-[10px] text-slate-500 font-mono">IMEI: {order.deviceSerialNumber}</div>
                            )}
                          </td>
                          <td className="p-3 text-slate-300 max-w-[180px] truncate" title={order.issue}>
                            {order.issue}
                          </td>
                          <td className="p-3 text-[11px] text-slate-400 font-mono">
                            {order.createdAt?.toDate ? order.createdAt.toDate().toLocaleDateString('ar-EG') : 'الآن'}
                          </td>
                          <td className="p-3">{statusBadge}</td>
                          <td className="p-3 font-bold text-white">{cost.toLocaleString()}</td>
                          <td className="p-3 text-emerald-400">{adv.toLocaleString()}</td>
                          <td className="p-3 font-black text-amber-400">
                            {rem > 0 ? `${rem.toLocaleString()} ر.ي` : 'خالص'}
                          </td>
                          <td className="p-3 text-[11px] text-slate-400">
                            {order.paymentDetails?.method === 'cash' ? 'نقداً' :
                             order.paymentDetails?.method === 'credit' ? 'آجل' :
                             order.paymentDetails?.method === 'partial' ? 'جزئي' :
                             order.paymentDetails?.method === 'bank' ? 'بنكي' : 'عند التسليم'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-white/10 bg-slate-900/80">
          <div className="text-xs text-slate-400 font-bold">
            صافي مديونية العميل: <span className="text-amber-400 font-black text-sm">{(currentCustomer.debt || 0).toLocaleString()} ر.ي</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-colors cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </motion.div>

      {/* Sub-Modal: Quick Cash Receipt (سند قبض مالي وتوريد للصندوق) */}
      <AnimatePresence>
        {isReceiptModalOpen && (
          <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 rtl">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md bg-gradient-to-b from-slate-900 via-navy-950 to-slate-950 border border-amber-500/40 rounded-3xl p-5 sm:p-6 shadow-2xl text-white space-y-4"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <Receipt size={20} className="text-amber-400" />
                  <h3 className="text-sm font-black text-white">إصدار سند قبض مالي للعميل</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsReceiptModalOpen(false)}
                  className="p-1 text-slate-400 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleProcessReceipt} className="space-y-4 text-xs">
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center justify-between">
                  <span className="text-slate-300 font-bold">المديونية الحالية على العميل:</span>
                  <span className="font-black text-amber-400 text-sm">{(currentCustomer.debt || 0).toLocaleString()} ر.ي</span>
                </div>

                <div>
                  <label className="text-slate-300 font-bold block mb-1">المبلغ المقبوض والمسدد (ر.ي):</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={receiptAmount}
                    onChange={(e) => setReceiptAmount(Number(e.target.value) || 0)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-base font-black text-emerald-300 outline-none focus:border-emerald-500"
                    placeholder="أدخل المبلغ المقبوض"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setReceiptMethod('cash')}
                    className={`py-2 rounded-xl border text-xs font-bold transition-all ${
                      receiptMethod === 'cash'
                        ? 'bg-emerald-600/30 border-emerald-400 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    نقداً للصندوق
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceiptMethod('bank')}
                    className={`py-2 rounded-xl border text-xs font-bold transition-all ${
                      receiptMethod === 'bank'
                        ? 'bg-indigo-600/30 border-indigo-400 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-400'
                    }`}
                  >
                    إيداع بنكي
                  </button>
                </div>

                {receiptMethod === 'bank' && (
                  <div>
                    <label className="text-slate-300 font-bold block mb-1">اسم البنك / المصرف:</label>
                    <select
                      value={receiptBankName}
                      onChange={(e) => setReceiptBankName(e.target.value)}
                      className="w-full bg-slate-900 border border-indigo-500/40 rounded-xl px-3 py-2 text-white font-bold outline-none"
                    >
                      <option value="بنك الكريمي">بنك الكريمي</option>
                      <option value="شركة النجم للصرافة">شركة النجم للصرافة</option>
                      <option value="شركة العمقي للصرافة">شركة العمقي للصرافة</option>
                      <option value="بنك التضامن">بنك التضامن</option>
                      <option value="حساب بنكي آخر">حساب بنكي آخر</option>
                    </select>
                  </div>
                )}

                <div>
                  <label className="text-slate-300 font-bold block mb-1">ملاحظات السند / البيان:</label>
                  <input
                    type="text"
                    value={receiptNotes}
                    onChange={(e) => setReceiptNotes(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none"
                    placeholder="مثال: سداد نقدي لتسوية متبقي صيانة أجهزة"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsReceiptModalOpen(false)}
                    className="px-4 py-2 bg-slate-800 text-slate-300 rounded-xl hover:bg-slate-700 font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingReceipt}
                    className="px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black rounded-xl shadow-md cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <Check size={14} />
                    <span>تأكيد وطباعة السند</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CustomerDeviceLedgerModal;

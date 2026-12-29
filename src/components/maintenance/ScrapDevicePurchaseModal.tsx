import React, { useState, useEffect } from 'react';
import { 
  X, 
  Smartphone, 
  DollarSign, 
  Cpu, 
  Check, 
  Plus, 
  AlertTriangle, 
  CheckCircle2, 
  Clock, 
  Layers, 
  User, 
  Phone, 
  Box, 
  ArrowRight,
  ShieldCheck,
  RefreshCw,
  Search,
  Filter
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile, ScrapDevicePurchase, InventoryItem, Customer } from '../../types';
import { db } from '../../firebase';
import { 
  collection, 
  doc, 
  addDoc, 
  updateDoc, 
  serverTimestamp, 
  onSnapshot, 
  query, 
  where, 
  writeBatch, 
  increment 
} from 'firebase/firestore';
import { logActivityDetailed } from '../../services/activityLogService';
import { printReceipt } from '../../services/printService';

interface ScrapDevicePurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  customersList?: Customer[];
  onPartsAddedToInventory?: () => void;
}

export const ScrapDevicePurchaseModal: React.FC<ScrapDevicePurchaseModalProps> = ({
  isOpen,
  onClose,
  profile,
  customersList = [],
  onPartsAddedToInventory
}) => {
  const [activeTab, setActiveTab] = useState<'new_purchase' | 'purchased_records'>('new_purchase');
  const [scrapRecords, setScrapRecords] = useState<ScrapDevicePurchase[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Form state
  const [sourceType, setSourceType] = useState<'customer_purchase' | 'trade_in'>('customer_purchase');
  const [deviceBrand, setDeviceBrand] = useState('Samsung');
  const [deviceModel, setDeviceModel] = useState('');
  const [imei, setImei] = useState('');
  const [sellerName, setSellerName] = useState('');
  const [sellerPhone, setSellerPhone] = useState('');
  const [agreedPrice, setAgreedPrice] = useState<number>(5000);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'free' | 'deferred_inspection' | 'customer_debt_deduction'>('cash');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [notes, setNotes] = useState('');

  // Rapid condition inspection checklist
  const [motherboardStatus, setMotherboardStatus] = useState<ScrapDevicePurchase['conditionCheck']['motherboard']>('working');
  const [screenStatus, setScreenStatus] = useState<ScrapDevicePurchase['conditionCheck']['screen']>('cracked_touch_ok');
  const [batteryStatus, setBatteryStatus] = useState<ScrapDevicePurchase['conditionCheck']['battery']>('good');
  const [camerasStatus, setCamerasStatus] = useState<ScrapDevicePurchase['conditionCheck']['cameras']>('both_working');
  const [housingStatus, setHousingStatus] = useState<ScrapDevicePurchase['conditionCheck']['housingAndButtons']>('good');
  
  // Salvageable parts for inventory insertion
  const [salvagedParts, setSalvagedParts] = useState<{ name: string; estimatedPrice: number; selected: boolean }[]>([
    { name: 'شاشة (صلحة / مكسورة الزجاج)', estimatedPrice: 3000, selected: true },
    { name: 'لوحة أم / بوردة تشليح', estimatedPrice: 4000, selected: true },
    { name: 'بطارية أصلية صالحة', estimatedPrice: 1500, selected: true },
    { name: 'كاميرا خلفية أصلية', estimatedPrice: 1200, selected: true },
    { name: 'فلاتة ومدخل شحن أصلي', estimatedPrice: 1000, selected: true },
    { name: 'سماعة أذن وسبيكر جرس', estimatedPrice: 800, selected: false },
    { name: 'أزرار وهيكل خارجي', estimatedPrice: 500, selected: false },
    { name: 'هوائي وبصمة', estimatedPrice: 600, selected: false }
  ]);

  const [customPartName, setCustomPartName] = useState('');
  const [customPartPrice, setCustomPartPrice] = useState<number>(1000);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Subscribe to existing scrap purchases
  useEffect(() => {
    if (!isOpen || !profile?.ownerId) return;
    setLoadingRecords(true);

    const effectiveShopId = profile.shopId || profile.ownerId;
    const q = query(
      collection(db, 'scrapDevicePurchases'),
      where('ownerId', '==', profile.ownerId)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      let records = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ScrapDevicePurchase));
      if (profile.role !== 'owner' && profile.role !== 'superadmin' && profile.shopId) {
        records = records.filter(r => r.shopId === profile.shopId);
      }
      records.sort((a, b) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
        return timeB - timeA;
      });
      setScrapRecords(records);
      setLoadingRecords(false);
    }, (err) => {
      console.error('Error fetching scrap device purchases:', err);
      setLoadingRecords(false);
    });

    return unsub;
  }, [isOpen, profile]);

  if (!isOpen) return null;

  const handleAddCustomPart = () => {
    if (!customPartName.trim()) return;
    setSalvagedParts(prev => [
      ...prev,
      { name: customPartName.trim(), estimatedPrice: customPartPrice || 1000, selected: true }
    ]);
    setCustomPartName('');
    setCustomPartPrice(1000);
  };

  const handleTogglePart = (index: number) => {
    setSalvagedParts(prev => prev.map((p, i) => i === index ? { ...p, selected: !p.selected } : p));
  };

  // Submit scrap device purchase
  const handleSubmitPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile?.ownerId) return;
    if (!deviceModel.trim()) {
      setStatusMessage({ type: 'error', text: 'يرجى إدخال موديل الجهاز التالف' });
      return;
    }
    if (!sellerName.trim()) {
      setStatusMessage({ type: 'error', text: 'يرجى إدخال اسم البائع أو العميل' });
      return;
    }

    setIsSubmitting(true);
    setStatusMessage(null);

    try {
      const batch = writeBatch(db);
      const effectiveShopId = profile.shopId || profile.ownerId;
      const price = paymentMethod === 'free' ? 0 : Number(agreedPrice) || 0;

      const selectedPartsList = salvagedParts.filter(p => p.selected);

      const scrapRecordRef = doc(collection(db, 'scrapDevicePurchases'));
      const scrapRecordData: ScrapDevicePurchase = {
        id: scrapRecordRef.id,
        ownerId: profile.ownerId,
        shopId: effectiveShopId,
        deviceBrand,
        deviceModel: deviceModel.trim(),
        imei: imei.trim() || undefined,
        sourceType,
        sellerName: sellerName.trim(),
        sellerPhone: sellerPhone.trim(),
        conditionCheck: {
          motherboard: motherboardStatus,
          screen: screenStatus,
          battery: batteryStatus,
          cameras: camerasStatus,
          housingAndButtons: housingStatus,
          salvagedParts: selectedPartsList.map(p => p.name)
        },
        agreedPrice: price,
        paymentMethod,
        paymentStatus: paymentMethod === 'deferred_inspection' ? 'pending_inspection_payout' : paymentMethod === 'customer_debt_deduction' ? 'deducted' : 'paid',
        payoutDate: paymentMethod === 'cash' ? serverTimestamp() : undefined,
        payoutRecordedBy: profile.name || 'الموظف',
        extractedPartsAddedToStock: selectedPartsList.length > 0,
        notes: notes.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      batch.set(scrapRecordRef, scrapRecordData);

      // 1. If cash paid now, record in Cash Drawer / Transactions
      if (paymentMethod === 'cash' && price > 0) {
        const transRef = doc(collection(db, 'transactions'));
        batch.set(transRef, {
          ownerId: profile.ownerId,
          shopId: effectiveShopId,
          type: 'expense',
          category: 'شراء أجهزة تالفة وتشليح',
          amount: price,
          description: `صرف وشراء جهاز تالف للتفكيك: ${deviceBrand} ${deviceModel} من البائع ${sellerName}`,
          reference: `SCRAP-${scrapRecordRef.id.slice(0, 8)}`,
          createdAt: serverTimestamp()
        });
      }

      // 2. If customer debt deduction, deduct from customer account in Firestore
      if (paymentMethod === 'customer_debt_deduction' && price > 0 && selectedCustomerId) {
        const custRef = doc(db, 'customers', selectedCustomerId);
        batch.update(custRef, {
          debt: increment(-price),
          updatedAt: serverTimestamp()
        });

        const custLedgerRef = doc(collection(db, 'customer_ledger'));
        batch.set(custLedgerRef, {
          ownerId: profile.ownerId,
          shopId: effectiveShopId,
          customerId: selectedCustomerId,
          customerName: sellerName,
          type: 'credit',
          amount: price,
          description: `خصم من الدين مقابل بيع جهاز تالف للتفكيك (${deviceBrand} ${deviceModel})`,
          createdAt: serverTimestamp()
        });
      }

      // 3. Automatically insert salvaged usable parts into Inventory (مخزن قطع الغيار المستعملة)
      for (const part of selectedPartsList) {
        const invRef = doc(collection(db, 'inventory'));
        const partInventoryItem: Partial<InventoryItem> = {
          ownerId: profile.ownerId,
          name: `${part.name} - ${deviceBrand} ${deviceModel} (تشليح)`,
          category: 'قطع غيار مستعملة',
          type: 'used_spare_part',
          stock: 1,
          minStock: 0,
          price: part.estimatedPrice,
          wholesalePrice: Math.round(part.estimatedPrice * 0.8),
          cost: Math.round(price / (selectedPartsList.length || 1)),
          model: deviceModel,
          barcode: `USED-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 100)}`,
          photo: '',
          shopId: effectiveShopId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        } as any;

        batch.set(invRef, partInventoryItem);
      }

      await batch.commit();

      await logActivityDetailed(
        profile,
        'شراء جهاز تالف وتفكيك قطع غيار',
        `تم شراء جهاز تالف ${deviceBrand} ${deviceModel} بقيمة ${price} ر.ي وإدخال ${selectedPartsList.length} قطعة غيار لمخزن التفكيك. طريقة الدفع: ${paymentMethod}`,
        'maintenance'
      );

      // Print intake voucher
      printReceipt({
        title: 'سند استلام وشراء جهاز تالف للتفكيك',
        customerName: sellerName,
        customerPhone: sellerPhone,
        date: new Date().toLocaleDateString('ar-EG'),
        items: [{
          name: `جهاز تالف: ${deviceBrand} ${deviceModel} (${sourceType === 'customer_purchase' ? 'شراء' : 'استبدال'})`,
          price: price,
          quantity: 1,
          total: price
        }],
        total: price,
        paid: paymentMethod === 'cash' ? price : 0,
        remaining: paymentMethod === 'deferred_inspection' ? price : 0,
        paymentMethod: paymentMethod === 'cash' ? 'نقداً فوري من الصندوق' : paymentMethod === 'deferred_inspection' ? 'آجل لحين اكتمال الفحص' : paymentMethod === 'free' ? 'مجان / تبرع' : 'خصم من دين العميل',
        shopName: profile.shopName || 'مركز الصيانة وتشليح الهواتف'
      });

      setStatusMessage({
        type: 'success',
        text: `✅ تم تسجيل شراء الجهاز وإضافة ${selectedPartsList.length} قطعة غيار صالحة لمخزن قطع الغيار المستعملة بنجاح!`
      });

      onPartsAddedToInventory?.();
      // Reset form
      setDeviceModel('');
      setImei('');
      setSellerName('');
      setSellerPhone('');
      setNotes('');
      setActiveTab('purchased_records');
    } catch (err: any) {
      console.error('Error submitting scrap purchase:', err);
      setStatusMessage({ type: 'error', text: 'خطأ: ' + (err.message || 'فشلت عملية حفظ الجهاز التالف') });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Quick Action: Pay out deferred inspection price to customer from Cash Box
  const handlePayoutDeferred = async (record: ScrapDevicePurchase) => {
    if (!profile?.ownerId || record.agreedPrice <= 0) return;
    if (!confirm(`هل أنت متأكد من صرف ودفع مبلغ ${record.agreedPrice.toLocaleString()} ر.ي نقداً للبائع (${record.sellerName}) بعد اكتمال الفحص والتفكيك؟`)) {
      return;
    }

    try {
      const batch = writeBatch(db);
      const effectiveShopId = profile.shopId || profile.ownerId;

      // 1. Update record status
      const recordRef = doc(db, 'scrapDevicePurchases', record.id);
      batch.update(recordRef, {
        paymentStatus: 'paid',
        payoutDate: serverTimestamp(),
        payoutRecordedBy: profile.name || 'الموظف'
      });

      // 2. Add expense transaction to Cash Drawer
      const transRef = doc(collection(db, 'transactions'));
      batch.set(transRef, {
        ownerId: profile.ownerId,
        shopId: effectiveShopId,
        type: 'expense',
        category: 'سداد تشليح مؤجل',
        amount: record.agreedPrice,
        description: `صرف قيمة جهاز تالف مؤجل بعد الفحص: ${record.deviceBrand} ${record.deviceModel} للزبون ${record.sellerName}`,
        reference: `SCRAP-PAY-${record.id.slice(0, 8)}`,
        createdAt: serverTimestamp()
      });

      await batch.commit();

      printReceipt({
        title: 'سند صرف نقدي - قيمة جهاز تالف',
        customerName: record.sellerName,
        customerPhone: record.sellerPhone,
        date: new Date().toLocaleDateString('ar-EG'),
        items: [{
          name: `قيمة جهاز تالف تم تفكيكه: ${record.deviceBrand} ${record.deviceModel}`,
          price: record.agreedPrice,
          quantity: 1,
          total: record.agreedPrice
        }],
        total: record.agreedPrice,
        paid: record.agreedPrice,
        remaining: 0,
        paymentMethod: 'نقداً من صندوق المحل',
        shopName: profile.shopName || 'مركز الصيانة'
      });

      setStatusMessage({
        type: 'success',
        text: `✅ تم صرف مبلغ ${record.agreedPrice.toLocaleString()} ر.ي نقداً للبائع وتقييد السند بالصندوق بنجاح!`
      });
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err: any) {
      console.error('Payout deferred error:', err);
      alert('خطأ أثناء عملية الصرف: ' + err.message);
    }
  };

  const filteredRecords = scrapRecords.filter(r => {
    const q = searchTerm.toLowerCase();
    return (r.deviceBrand?.toLowerCase().includes(q) ||
            r.deviceModel?.toLowerCase().includes(q) ||
            r.sellerName?.toLowerCase().includes(q) ||
            r.sellerPhone?.includes(q));
  });

  return (
    <div className="fixed inset-0 z-[99998] flex items-center justify-center bg-slate-950/85 backdrop-blur-md p-3 sm:p-5 overflow-y-auto rtl font-sans">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 15 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 15 }}
        className="relative w-full max-w-4xl bg-gradient-to-b from-slate-900 via-navy-950 to-slate-950 border border-amber-500/40 rounded-3xl shadow-[0_0_50px_rgba(245,158,11,0.2)] text-white overflow-hidden my-auto"
      >
        {/* Header with Navigation Tabs */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shadow-md">
              <Cpu size={24} />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                <span>شراء أجهزة تالفة للتفكيك وقطع الغيار (تشليح)</span>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30">
                  قسم تجارة القطع المستعملة
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                تسجيل وفحص الأجهزة المستعملة والتالفة، وإدخال قطع الغيار الصالحة للمخزن فورياً
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex bg-slate-800/80 p-1 rounded-xl border border-white/5">
              <button
                type="button"
                onClick={() => setActiveTab('new_purchase')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'new_purchase'
                    ? 'bg-amber-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                شراء جهاز جديد
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('purchased_records')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  activeTab === 'purchased_records'
                    ? 'bg-amber-600 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                سجل المشتريات ({scrapRecords.length})
              </button>
            </div>

            <button 
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 space-y-6 max-h-[75vh] overflow-y-auto custom-scrollbar">
          {statusMessage && (
            <div className={`p-3.5 rounded-2xl flex items-center gap-3 text-xs sm:text-sm font-bold border ${
              statusMessage.type === 'success' 
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' 
                : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
            }`}>
              {statusMessage.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {activeTab === 'new_purchase' ? (
            <form onSubmit={handleSubmitPurchase} className="space-y-6">
              {/* 1. Device & Seller Basic Info */}
              <div className="p-4 bg-slate-800/50 border border-white/10 rounded-2xl space-y-3">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                    <Smartphone size={15} />
                    <span>بيانات الجهاز التالف والبائع:</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] text-slate-300 font-bold">مصدر الجهاز:</label>
                    <select
                      value={sourceType}
                      onChange={(e) => setSourceType(e.target.value as any)}
                      className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-bold text-amber-400 outline-none"
                    >
                      <option value="customer_purchase">شراء مباشر من زبون</option>
                      <option value="trade_in">استبدال بجهاز آخر</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">الماركة:</label>
                    <select
                      value={deviceBrand}
                      onChange={(e) => setDeviceBrand(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold outline-none"
                    >
                      <option value="Samsung">سامسونج (Samsung)</option>
                      <option value="Apple">آبل (iPhone/iPad)</option>
                      <option value="Xiaomi">شاومي / ريدمي (Xiaomi)</option>
                      <option value="Huawei">هواوي (Huawei)</option>
                      <option value="Infinix">انفينكس (Infinix)</option>
                      <option value="Tecno">تكنو (Tecno)</option>
                      <option value="Oppo">أوبو (Oppo)</option>
                      <option value="Realme">ريلمي (Realme)</option>
                      <option value="أخرى">ماركة أخرى</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">موديل الجهاز التالف *:</label>
                    <input
                      type="text"
                      required
                      value={deviceModel}
                      onChange={(e) => setDeviceModel(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold outline-none focus:border-amber-500"
                      placeholder="مثال: Galaxy A52 أو iPhone 11"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">رقم الـ IMEI أو السيريال (اختياري):</label>
                    <input
                      type="text"
                      value={imei}
                      onChange={(e) => setImei(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none"
                      placeholder="اختياري للتوثيق"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">اسم البائع / الزبون *:</label>
                    <input
                      type="text"
                      required
                      value={sellerName}
                      onChange={(e) => setSellerName(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold outline-none focus:border-amber-500"
                      placeholder="اسم صاحب الجهاز"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">هاتف البائع:</label>
                    <input
                      type="text"
                      value={sellerPhone}
                      onChange={(e) => setSellerPhone(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none"
                      placeholder="77xxxxxxx"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">السعر المتفق عليه (ر.ي):</label>
                    <input
                      type="number"
                      min={0}
                      value={agreedPrice}
                      onChange={(e) => setAgreedPrice(Number(e.target.value) || 0)}
                      className="w-full bg-slate-900 border border-amber-500/50 rounded-xl px-3 py-2 text-amber-300 font-black text-sm outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Quick Technical Inspection Checklist */}
              <div className="p-4 bg-slate-800/50 border border-white/10 rounded-2xl space-y-3">
                <span className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <ShieldCheck size={15} />
                  <span>استمارة فحص حالة الجهاز السريعة:</span>
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">حالة البوردة والخريطة (Motherboard):</label>
                    <select
                      value={motherboardStatus}
                      onChange={(e) => setMotherboardStatus(e.target.value as any)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold outline-none"
                    >
                      <option value="working">سليمة وشغالة بالكامل (صالحة)</option>
                      <option value="dead">ميتة تماماً / شورت غير صالحة</option>
                      <option value="needs_reballing">تحتاج تسخين أو ريبولينج (قطع غيار)</option>
                      <option value="untested">غير مفحوصة</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">حالة الشاشة (Screen / LCD):</label>
                    <select
                      value={screenStatus}
                      onChange={(e) => setScreenStatus(e.target.value as any)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold outline-none"
                    >
                      <option value="original_clean">شاشة أصلية سليمة 100%</option>
                      <option value="cracked_touch_ok">مكسورة الزجاج واللمس يعمل (صالحة)</option>
                      <option value="dead_black">شاشة سوداء تالفة تماماً</option>
                      <option value="missing">مفقودة / منزوعة</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">حالة البطارية (Battery):</label>
                    <select
                      value={batteryStatus}
                      onChange={(e) => setBatteryStatus(e.target.value as any)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold outline-none"
                    >
                      <option value="good">بطارية أصلية صالحة وشغالة</option>
                      <option value="swollen_dead">منفوخة أو تالفة</option>
                      <option value="missing">مفقودة</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">الكاميرات (Cameras):</label>
                    <select
                      value={camerasStatus}
                      onChange={(e) => setCamerasStatus(e.target.value as any)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold outline-none"
                    >
                      <option value="both_working">الكاميرا الخلفية والأمامية شغالة</option>
                      <option value="rear_only">الخلفية فقط تعمل</option>
                      <option value="front_only">الأمامية فقط تعمل</option>
                      <option value="dead">الكاميرات تالفة أو مفقودة</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">الأزرار والهيكل (Housing & Buttons):</label>
                    <select
                      value={housingStatus}
                      onChange={(e) => setHousingStatus(e.target.value as any)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white font-bold outline-none"
                    >
                      <option value="good">الهيكل والأزرار سليمة</option>
                      <option value="scratched">مخدوش ومستعمل لكن صالح</option>
                      <option value="broken">مكسور أو مفقود الأزرار</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">ملاحظات الفحص:</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-white outline-none"
                      placeholder="مثال: الجهاز تعرض للماء، البوردة صالحة"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Automatic Spare Parts Salvage Generator for Stock */}
              <div className="p-4 bg-emerald-950/30 border border-emerald-500/40 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
                    <Box size={16} />
                    <span>توليد وتسكين القطع الصالحة تلقائياً في مخزن "قطع الغيار المستعملة":</span>
                  </span>
                  <span className="text-[10px] text-slate-400">
                    حدد القطع التي سيتم إدخالها كمخزون متاح للبيع والصيانة
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {salvagedParts.map((part, index) => (
                    <div 
                      key={index}
                      onClick={() => handleTogglePart(index)}
                      className={`p-2.5 rounded-xl border text-xs cursor-pointer select-none transition-all flex flex-col justify-between ${
                        part.selected 
                          ? 'bg-emerald-600/25 border-emerald-400 text-white shadow-sm' 
                          : 'bg-slate-900/60 border-slate-700/60 text-slate-400'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold line-clamp-1">{part.name}</span>
                        <div className={`w-4 h-4 rounded flex items-center justify-center ${part.selected ? 'bg-emerald-500 text-slate-950' : 'border border-slate-600'}`}>
                          {part.selected && <Check size={12} className="stroke-[3]" />}
                        </div>
                      </div>
                      <div className="text-[10px] text-emerald-400 font-mono text-left">
                        {part.estimatedPrice.toLocaleString()} ر.ي
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add Custom Part */}
                <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                  <input
                    type="text"
                    value={customPartName}
                    onChange={(e) => setCustomPartName(e.target.value)}
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white outline-none"
                    placeholder="إضافة قطعة أخرى للتفكيك (مثال: مدخل شحن، فلاش)..."
                  />
                  <input
                    type="number"
                    value={customPartPrice}
                    onChange={(e) => setCustomPartPrice(Number(e.target.value) || 0)}
                    className="w-24 bg-slate-900 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-white font-mono outline-none"
                    placeholder="السعر المقدر"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomPart}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus size={14} />
                    <span>إضافة</span>
                  </button>
                </div>
              </div>

              {/* 4. Payment Method & Financial Settlement */}
              <div className="p-4 bg-slate-800/50 border border-white/10 rounded-2xl space-y-3">
                <span className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                  <DollarSign size={15} />
                  <span>طريقة سداد ودفع قيمة الجهاز للبائع:</span>
                </span>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className={`p-3 rounded-2xl border text-right transition-all flex flex-col justify-between cursor-pointer ${
                      paymentMethod === 'cash'
                        ? 'bg-emerald-600/25 border-emerald-400 text-white shadow-md'
                        : 'bg-slate-900/60 border-slate-700 text-slate-300'
                    }`}
                  >
                    <div className="font-black text-xs">نقد فوري من الصندوق</div>
                    <div className="text-[10px] text-slate-400 mt-1">صرف المبلغ فورياً من الكاش</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('free')}
                    className={`p-3 rounded-2xl border text-right transition-all flex flex-col justify-between cursor-pointer ${
                      paymentMethod === 'free'
                        ? 'bg-amber-600/25 border-amber-400 text-white shadow-md'
                        : 'bg-slate-900/60 border-slate-700 text-slate-300'
                    }`}
                  >
                    <div className="font-black text-xs">مجان / تبرع</div>
                    <div className="text-[10px] text-slate-400 mt-1">ترك الجهاز دون مقابل</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('deferred_inspection')}
                    className={`p-3 rounded-2xl border text-right transition-all flex flex-col justify-between cursor-pointer ${
                      paymentMethod === 'deferred_inspection'
                        ? 'bg-cyan-600/25 border-cyan-400 text-white shadow-md'
                        : 'bg-slate-900/60 border-slate-700 text-slate-300'
                    }`}
                  >
                    <div className="font-black text-xs">آجل لحين اكتمال الفحص</div>
                    <div className="text-[10px] text-slate-400 mt-1">يُصرف لاحقاً بعد التفكيك</div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('customer_debt_deduction')}
                    className={`p-3 rounded-2xl border text-right transition-all flex flex-col justify-between cursor-pointer ${
                      paymentMethod === 'customer_debt_deduction'
                        ? 'bg-indigo-600/25 border-indigo-400 text-white shadow-md'
                        : 'bg-slate-900/60 border-slate-700 text-slate-300'
                    }`}
                  >
                    <div className="font-black text-xs">خصم من حساب عميل</div>
                    <div className="text-[10px] text-slate-400 mt-1">تسوية وتخفيض مديونيته</div>
                  </button>
                </div>

                {paymentMethod === 'customer_debt_deduction' && (
                  <div className="p-3 bg-indigo-950/40 border border-indigo-500/30 rounded-xl space-y-2">
                    <label className="text-[11px] text-indigo-300 font-bold block">اختر حساب العميل لخصم قيمة الجهاز من مديونيته:</label>
                    <select
                      value={selectedCustomerId}
                      onChange={(e) => {
                        setSelectedCustomerId(e.target.value);
                        const found = customersList.find(c => c.id === e.target.value);
                        if (found) {
                          setSellerName(found.name);
                          setSellerPhone(found.phone);
                        }
                      }}
                      className="w-full bg-slate-900 border border-indigo-500/40 rounded-xl px-3 py-2 text-xs font-bold text-white outline-none"
                    >
                      <option value="">-- اختر العميل --</option>
                      {customersList.map(c => (
                        <option key={c.id} value={c.id}>
                          {c.name} - (مديونيته: {(c.debt || 0).toLocaleString()} ر.ي)
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {/* Submit Button */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-3 bg-gradient-to-r from-amber-600 via-amber-700 to-amber-600 hover:from-amber-500 hover:to-amber-500 text-white font-black text-xs sm:text-sm rounded-2xl flex items-center gap-2 shadow-lg shadow-amber-500/20 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <span>جاري حفظ وتسكين قطع الغيار...</span>
                  ) : (
                    <>
                      <CheckCircle2 size={18} />
                      <span>اعتماد شراء الجهاز وإدخال القطع للمخزن</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* Tab 2: Records List with Quick Payout Button */
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search size={15} className="absolute right-3 top-3 text-slate-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="بحث في سجل الأجهزة التالفة المشتراة..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl pr-9 pl-4 py-2 text-xs text-white outline-none"
                  />
                </div>
                <div className="text-xs text-slate-400 font-bold">
                  إجمالي الأجهزة: {filteredRecords.length}
                </div>
              </div>

              {loadingRecords ? (
                <div className="py-12 text-center text-slate-400 text-xs">جاري تحميل سجل الأجهزة التالفة...</div>
              ) : filteredRecords.length === 0 ? (
                <div className="py-12 text-center bg-slate-900/60 border border-white/5 rounded-2xl text-slate-400 text-xs">
                  لا توجد أجهزة تالفة مسجلة تطابق البحث.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-900/60">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-950/80 border-b border-white/10 text-slate-400 font-bold">
                      <tr>
                        <th className="p-3">الجهاز التالف</th>
                        <th className="p-3">البائع / الزبون</th>
                        <th className="p-3">المصدر</th>
                        <th className="p-3">السعر</th>
                        <th className="p-3">حالة السداد</th>
                        <th className="p-3">القطع المستخرجة</th>
                        <th className="p-3">التاريخ</th>
                        <th className="p-3 text-center">إجراء مالي سريع</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 font-medium text-slate-200">
                      {filteredRecords.map((record) => (
                        <tr key={record.id} className="hover:bg-white/[0.02] transition-colors">
                          <td className="p-3 font-bold text-white">
                            <div>{record.deviceBrand} {record.deviceModel}</div>
                            {record.imei && <div className="text-[10px] text-slate-500 font-mono">IMEI: {record.imei}</div>}
                          </td>
                          <td className="p-3">
                            <div className="font-bold">{record.sellerName}</div>
                            <div className="text-[10px] text-slate-400">{record.sellerPhone || 'بدون هاتف'}</div>
                          </td>
                          <td className="p-3 text-[11px] text-slate-300">
                            {record.sourceType === 'customer_purchase' ? 'شراء' : 'استبدال'}
                          </td>
                          <td className="p-3 font-black text-amber-400">
                            {record.agreedPrice.toLocaleString()} ر.ي
                          </td>
                          <td className="p-3">
                            {record.paymentStatus === 'paid' ? (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                                تم الصرف ✅
                              </span>
                            ) : record.paymentStatus === 'pending_inspection_payout' ? (
                              <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[10px] font-bold animate-pulse">
                                مؤجل للفحص ⏳
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 text-[10px] font-bold">
                                خصم من دين
                              </span>
                            )}
                          </td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-[10px]">
                              {record.conditionCheck?.salvagedParts?.length || 0} قطع بالمخزن
                            </span>
                          </td>
                          <td className="p-3 text-[11px] text-slate-400 font-mono">
                            {record.createdAt?.toDate ? record.createdAt.toDate().toLocaleDateString('ar-EG') : 'الآن'}
                          </td>
                          <td className="p-3 text-center">
                            {record.paymentStatus === 'pending_inspection_payout' ? (
                              <button
                                type="button"
                                onClick={() => handlePayoutDeferred(record)}
                                className="px-3 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-[11px] font-black shadow-md cursor-pointer flex items-center gap-1 mx-auto transition-all"
                              >
                                <DollarSign size={13} />
                                <span>صرف ودفع للبائع</span>
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-500">مكتمل</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default ScrapDevicePurchaseModal;

import React, { useState, useEffect, useMemo } from 'react';
import {
  Smartphone,
  Wrench,
  ShoppingBasket,
  ShoppingCart,
  Package,
  Printer,
  Save,
  Loader2,
  QrCode,
  Wallet,
  User,
  UserPlus,
  Search,
  ChevronDown,
  X,
  Phone,
  Building2,
  Banknote,
  Sparkles,
  Camera,
  Plus,
  Trash2,
  Send,
  PauseCircle,
  BookmarkCheck,
  RotateCcw,
  Check
} from 'lucide-react';
import {
  collection,
  addDoc,
  setDoc,
  serverTimestamp,
  query,
  where,
  getDocs,
  doc,
  updateDoc,
  getDoc,
  writeBatch,
  increment,
  limit,
  onSnapshot
} from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile, InventoryItem, ShopSettings, MaintenanceOrder, Customer, Supplier } from '../types';
import { postSaleToGL, postPurchaseToGL } from '../services/accountingService';
import { marketService } from '../services/marketService';
import { printReceipt } from '../services/printService';
import { audioService } from '../services/audioService';
import { unifiedOfflineStoreEngine } from '../services/UnifiedOfflineStoreEngine';
import { BUSINESS_LABELS, BRANDS } from '../constants/labels';
import JAMPayModal from './JAMPayModal';
import BarcodeScanner from './BarcodeScanner';
import DirectMerchantPurchaseVoucherModal from './DirectMerchantPurchaseVoucherModal';
import CustomerQuickAddModal from './CustomerQuickAddModal';
import {
  printVoucherReceipt,
  shareVoucherReceipt,
  VoucherPrintSharePayload
} from '../utils/voucherPrintShare';
import SendToStoreProButton from './SendToStoreProButton';

interface QuickFormProps {
  profile: UserProfile | null;
  onSuccess: () => void;
}

function CompletedVoucherView({
  payload,
  successTitle,
  onNew,
  onClose,
  extraButton
}: {
  payload: VoucherPrintSharePayload;
  successTitle: string;
  onNew: () => void;
  onClose: () => void;
  extraButton?: { label: string; onClick: () => void };
}) {
  const [shareNote, setShareNote] = useState<string | null>(null);

  return (
    <div className="space-y-4 text-right text-xs w-full overflow-x-hidden py-1" dir="rtl">
      <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center shrink-0">
          <Check size={22} />
        </div>
        <div className="min-w-0">
          <h4 className="text-sm font-black text-emerald-300">{successTitle}</h4>
          <p className="text-[11px] font-bold text-slate-200 mt-0.5">
            تم ترحيل العملية وحفظها بنجاح — يمكنك الآن طباعة السند أو إرساله ومشاركته.
          </p>
        </div>
      </div>

      <div className="p-3.5 rounded-xl bg-[#0b0f17] border border-slate-800 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400 font-bold">نوع السند:</span>
          <span className="text-[#f5d77f] font-black truncate">{payload.title}</span>
        </div>
        {payload.voucherNo && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400 font-bold">رقم المرجع:</span>
            <span className="font-mono font-black text-amber-300">#{payload.voucherNo}</span>
          </div>
        )}
        {payload.partyName && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400 font-bold">{payload.partyLabel || 'الطرف المقابل'}:</span>
            <span className="font-black text-white truncate">{payload.partyName}</span>
          </div>
        )}
        {typeof payload.totalAmount === 'number' && payload.totalAmount > 0 && (
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
            <span className="text-slate-400 font-bold">الإجمالي المعتمد:</span>
            <span className="font-mono font-black text-emerald-400 text-sm">
              {payload.totalAmount.toLocaleString()} {payload.currency || 'ر.ي'}
            </span>
          </div>
        )}
      </div>

      {shareNote && (
        <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-black text-[11px] flex items-center gap-1.5">
          <Check size={14} />
          <span>{shareNote}</span>
        </div>
      )}

      <SendToStoreProButton
        mode={payload.title.includes('مشتريات') || payload.title.includes('مورد') ? 'merchant' : 'customer'}
        kind={
          payload.title.includes('صيانة')
            ? 'maintenance'
            : payload.title.includes('دين') || payload.title.includes('سداد') || payload.title.includes('قبض') || payload.title.includes('صرف')
            ? 'debt_payment'
            : payload.title.includes('مشتريات') || payload.title.includes('مورد')
            ? 'b2b_invoice'
            : 'sale'
        }
        voucherNo={payload.voucherNo || `QVK-${Date.now().toString().slice(-5)}`}
        title={payload.title}
        summary={payload.notes || `${payload.title} بمبلغ ${Number(payload.totalAmount || 0).toLocaleString()} ${payload.currency || 'ر.ي'}`}
        senderStoreId={payload.shopName ? (typeof window !== 'undefined' ? (localStorage.getItem('jam_active_owner_id') || localStorage.getItem('jam_store_id') || 'store') : 'store') : 'store'}
        senderShopName={payload.shopName || 'المتجر المعتمد'}
        senderPhone={payload.shopPhone}
        recipientPhone={payload.partyPhone}
        recipientName={payload.partyName}
        totalAmount={payload.totalAmount}
        paidAmount={payload.paidAmount}
        remainingAmount={payload.remainingAmount}
        currency={payload.currency || 'ر.ي'}
        paymentMethod={payload.paymentMethod}
        items={payload.items}
        notes={payload.notes}
      />

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => printVoucherReceipt(payload)}
          className="py-2.5 px-3 bg-gradient-to-r from-[#d4af37] to-amber-500 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
        >
          <Printer size={15} />
          <span>طباعة السند</span>
        </button>
        <button
          type="button"
          onClick={async () => {
            const res = await shareVoucherReceipt(payload, 'whatsapp');
            setShareNote(res.message);
            setTimeout(() => setShareNote(null), 2500);
          }}
          className="py-2.5 px-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
        >
          <Send size={15} />
          <span>إرسال ومشاركة السند</span>
        </button>
      </div>

      <div className={`grid ${extraButton ? 'grid-cols-3' : 'grid-cols-2'} gap-2 pt-1 border-t border-slate-800`}>
        <button
          type="button"
          onClick={onNew}
          className="py-2.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 font-black rounded-xl text-[11px] cursor-pointer"
        >
          عملية جديدة
        </button>
        {extraButton && (
          <button
            type="button"
            onClick={extraButton.onClick}
            className="py-2.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-[11px] cursor-pointer"
          >
            {extraButton.label}
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="py-2.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-[11px] cursor-pointer"
        >
          إغلاق
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 1. Quick Balance Form (سند شحن وتحويل رصيد فوري)
// ============================================================================
export function QuickBalanceForm({ profile, onSuccess }: QuickFormProps) {
  const [loading, setLoading] = useState(false);
  const [shopSettings, setShopSettings] = useState<ShopSettings | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [completedReceipt, setCompletedReceipt] = useState<VoucherPrintSharePayload | null>(null);

  useEffect(() => {
    const fetchSettings = async () => {
      if (!profile?.ownerId) return;
      const effectiveId = (profile as any)?.shopId || profile?.storeId || profile.ownerId;
      const docSnap = await getDoc(doc(db, 'settings', effectiveId));
      if (docSnap.exists()) {
        setShopSettings(docSnap.data() as ShopSettings);
      }
    };
    fetchSettings();
  }, [profile]);

  const [formData, setFormData] = useState({
    phone: '',
    amount: '',
    provider: 'يمن موبايل (Yemen Mobile)',
    notes: '',
    deductedFromProgram: '',
    amountReceived: ''
  });

  const buildVoucherPayload = (): VoucherPrintSharePayload => {
    const amount = Number(formData.amount) || 0;
    const received = Number(formData.amountReceived || amount);
    return {
      title: 'سند عملية رصيد واتصالات فوري',
      storeName: shopSettings?.shopName || profile?.shopName || 'العصر الحديث للأنظمة المحاسبية (MEAS)',
      storePhone: shopSettings?.shopPhone || profile?.phone,
      partyLabel: 'رقم المشترك',
      partyName: formData.phone || 'غير محدد',
      partyPhone: formData.phone,
      fields: [
        { label: 'الشبكة / المزود', value: formData.provider },
        { label: 'مبلغ الرصيد (الوحدات)', value: `${amount.toLocaleString()} ر.ي` },
        { label: 'المبلغ المستلم من العميل', value: `${received.toLocaleString()} ر.ي` }
      ],
      totalAmount: received,
      paidAmount: received,
      currency: shopSettings?.currency || 'ر.ي',
      paymentMethod: 'نقدي (Cash)',
      notes: formData.notes
    };
  };

  const handlePrintNow = () => {
    printVoucherReceipt(buildVoucherPayload());
  };

  const handleShareNow = async () => {
    const res = await shareVoucherReceipt(buildVoucherPayload(), 'whatsapp');
    setStatusMsg(res.message);
    setTimeout(() => setStatusMsg(null), 2500);
  };

  const handleSubmit = async (e: React.FormEvent, shouldPrintAfter = false) => {
    if (e) e.preventDefault();
    if (!profile?.ownerId) return;
    setLoading(true);
    try {
      const amount = Number(formData.amount) || 0;
      const deducted = Number(formData.deductedFromProgram || amount);
      const received = Number(formData.amountReceived || amount);

      const cost = deducted > 0 ? deducted : Math.round(amount * 0.97 * 100) / 100;
      const profit = received - cost;

      const batch = writeBatch(db);

      const storeId = (profile as any)?.shopId || profile.storeId || profile.ownerId;
      const balanceTransRef = doc(collection(db, 'balanceTransactions'));
      batch.set(balanceTransRef, {
        ownerId: profile.ownerId,
        storeId,
        shopId: storeId,
        type: 'sale',
        amount,
        cost,
        price: received,
        deductedFromProgram: deducted,
        amountReceived: received,
        profit,
        provider: formData.provider,
        phone: formData.phone,
        notes: formData.notes,
        createdAt: serverTimestamp()
      });

      const transRef = doc(collection(db, 'transactions'));
      batch.set(transRef, {
        ownerId: profile.ownerId,
        storeId,
        shopId: storeId,
        type: 'income',
        amount: received,
        category: 'mobile_balance',
        boxId: 'CASH_BOX',
        description: `بيع رصيد ${formData.provider} للرقم ${formData.phone} ${formData.notes ? '- ' + formData.notes : ''}`,
        createdAt: serverTimestamp()
      });

      if (received > 0) {
        batch.set(doc(db, 'stores', storeId, 'vaults', 'v1'), {
          id: 'v1',
          name: 'صندوق النقد الرئيسي (الكاش)',
          type: 'cash',
          balance: increment(received),
          ownerId: profile.ownerId,
          storeId,
          updatedAt: serverTimestamp()
        }, { merge: true });
        batch.set(doc(db, 'vaults', `${profile.ownerId}-v1`), {
          id: 'v1',
          name: 'صندوق النقد الرئيسي (الكاش)',
          type: 'cash',
          balance: increment(received),
          ownerId: profile.ownerId,
          storeId,
          updatedAt: serverTimestamp()
        }, { merge: true });
      }

      await batch.commit();

      await postSaleToGL(
        profile.ownerId,
        balanceTransRef.id,
        received,
        cost,
        received,
        'cash',
        undefined,
        `بيع رصيد فوري (${formData.provider}) - ${formData.phone}`
      );

      const savedPayload = {
        ...buildVoucherPayload(),
        voucherNo: balanceTransRef.id.slice(-6).toUpperCase()
      };
      if (shouldPrintAfter || shopSettings?.enableAutoPrint) {
        printVoucherReceipt(savedPayload);
      }

      if (shopSettings?.enableAudioUI) audioService.playSuccess();
      setCompletedReceipt(savedPayload);
    } catch (error) {
      if (shopSettings?.enableAudioUI) audioService.playError();
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  if (completedReceipt) {
    return (
      <CompletedVoucherView
        payload={completedReceipt}
        successTitle="تم حفظ واعتماد عملية الرصيد بنجاح"
        onNew={() => {
          setCompletedReceipt(null);
          setFormData({
            phone: '',
            amount: '',
            provider: formData.provider,
            notes: '',
            deductedFromProgram: '',
            amountReceived: ''
          });
        }}
        onClose={onSuccess}
      />
    );
  }

  return (
    <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-3 text-right text-xs w-full overflow-x-hidden" dir="rtl">
      {statusMsg && (
        <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-black text-[11px] flex items-center gap-1.5">
          <Check size={14} />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="space-y-1">
        <label className="block text-xs font-black text-[#f5d77f] px-1">
          رقم الهاتف المستفيد *:
        </label>
        <input
          required
          type="tel"
          className="w-full p-2.5 bg-[#0b0f17] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none text-center text-lg font-mono font-black tracking-wider"
          placeholder="77xxxxxxx"
          value={formData.phone}
          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="block text-xs font-black text-[#f5d77f] px-1">
            المبلغ / الوحدات *:
          </label>
          <input
            required
            type="number"
            placeholder="0"
            className="w-full p-2.5 bg-[#0b0f17] text-[#f5d77f] placeholder:text-slate-500 border border-[#d4af37]/60 focus:border-[#d4af37] rounded-xl outline-none text-center text-base font-mono font-black"
            value={formData.amount}
            onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-black text-white px-1">
            شركة الاتصالات:
          </label>
          <select
            className="w-full p-2.5 bg-[#0b0f17] text-white border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none font-black text-xs"
            value={formData.provider}
            onChange={(e) => setFormData({ ...formData, provider: e.target.value })}
          >
            <option value="يمن موبايل (Yemen Mobile)">يمن موبايل (Yemen Mobile)</option>
            <option value="سبأفون (Sabafon)">سبأفون (Sabafon)</option>
            <option value="يو (YOU)">يو (YOU)</option>
            <option value="واي (Y)">واي (Y)</option>
            <option value="يمن نت / فايبر (ADSL)">يمن نت / فايبر (ADSL)</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="block text-[11px] font-black text-slate-200 px-1">
            المخصوم من البرنامج (التكلفة):
          </label>
          <input
            type="number"
            className="w-full p-2 bg-[#0b0f17] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none text-center font-mono font-bold"
            placeholder={formData.amount || '0'}
            value={formData.deductedFromProgram}
            onChange={(e) => setFormData({ ...formData, deductedFromProgram: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-[11px] font-black text-emerald-300 px-1">
            المبلغ المستلم من العميل:
          </label>
          <input
            type="number"
            className="w-full p-2 bg-[#0b0f17] text-emerald-400 placeholder:text-slate-500 border border-emerald-500/40 focus:border-emerald-400 rounded-xl outline-none text-center font-mono font-black"
            placeholder={formData.amount || '0'}
            value={formData.amountReceived}
            onChange={(e) => setFormData({ ...formData, amountReceived: e.target.value })}
          />
        </div>
      </div>

      <div className="space-y-1">
        <label className="block text-[11px] font-black text-slate-200 px-1">
          ملاحظات / رقم المرجع:
        </label>
        <input
          type="text"
          className="w-full p-2.5 bg-[#0b0f17] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none font-bold"
          placeholder="رقم العملية أو ملاحظات إضافية..."
          value={formData.notes}
          onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
        />
      </div>

      {/* زر الاعتماد والحفظ (تظهر خيارات الطباعة والمشاركة فور إتمام العملية) */}
      <div className="pt-1">
        <button
          disabled={loading}
          type="submit"
          className="w-full py-2.5 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
        >
          {loading ? <Loader2 className="animate-spin" size={15} /> : <Smartphone size={15} />}
          <span>تأكيد وحفظ عملية الرصيد</span>
        </button>
      </div>
    </form>
  );
}

// ============================================================================
// 2. Quick Maintenance Form (سند استلام وصيانة جهاز فوري - ألوان عناوين واضحة 100%)
// ============================================================================
export function QuickMaintenanceForm({ profile, onSuccess }: QuickFormProps) {
  const [loading, setLoading] = useState(false);
  const [shopSettings, setShopSettings] = useState<ShopSettings | null>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);
  const [customerDevices, setCustomerDevices] = useState<any[]>([]);
  const [activeDeviceKey, setActiveDeviceKey] = useState<string>('new_device');
  const [recentOrders, setRecentOrders] = useState<MaintenanceOrder[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [completedReceipt, setCompletedReceipt] = useState<VoucherPrintSharePayload | null>(null);

  useEffect(() => {
    const fetchSettings = async () => {
      if (!profile?.ownerId) return;
      const effectiveId = (profile as any)?.shopId || profile?.storeId || profile.ownerId;
      const docSnap = await getDoc(doc(db, 'settings', effectiveId));
      if (docSnap.exists()) {
        setShopSettings(docSnap.data() as ShopSettings);
      }
    };
    fetchSettings();
  }, [profile]);

  useEffect(() => {
    if (!profile?.ownerId) return;
    const effectiveStoreId = (profile as any)?.shopId || profile.storeId || profile.ownerId;
    const matchesStore = (d: any) => !d.storeId || d.storeId === effectiveStoreId || d.shopId === effectiveStoreId;

    const unsubCust = onSnapshot(
      query(collection(db, 'customers'), where('ownerId', '==', profile.ownerId), limit(300)),
      (snapshot) => {
        setCustomers(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })).filter(matchesStore));
      },
      (err) => console.warn('QuickForms customer sync:', err)
    );

    const unsubOrders = onSnapshot(
      query(collection(db, 'maintenanceOrders'), where('ownerId', '==', profile.ownerId), limit(200)),
      (snapshot) => {
        setRecentOrders(snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as MaintenanceOrder)).filter(matchesStore));
      },
      (err) => console.warn('QuickForms orders sync:', err)
    );

    return () => {
      unsubCust();
      unsubOrders();
    };
  }, [profile]);

  const businessType = profile?.businessType || 'mobiles';
  const labels = BUSINESS_LABELS[businessType as keyof typeof BUSINESS_LABELS] || BUSINESS_LABELS.mobiles;

  const [formData, setFormData] = useState({
    customerName: '',
    customerPhone: '',
    deviceBrand: '',
    deviceModel: '',
    imei: '',
    lockPattern: '',
    appLockCode: '',
    issue: '',
    cost: '',
    advance: '',
    laborCost: '',
    engineerNotes: ''
  });

  const updateCustomerDevices = (phone: string, name: string) => {
    const cleanP = (phone || '').replace(/[\s\-\(\)]/g, '').trim();
    const cleanN = (name || '').trim().toLowerCase();
    if (!cleanP && !cleanN) {
      setCustomerDevices([]);
      return;
    }

    const matched = recentOrders.filter((o) => {
      const oP = (o.customerPhone || '').replace(/[\s\-\(\)]/g, '').trim();
      const oN = (o.customerName || '').trim().toLowerCase();
      return (
        (cleanP && oP && (oP === cleanP || oP.endsWith(cleanP) || cleanP.endsWith(oP))) ||
        (cleanN && oN && (oN.includes(cleanN) || cleanN.includes(oN)))
      );
    });

    const uniqueMap = new Map<string, any>();
    matched.forEach((o) => {
      if (!o.deviceModel) return;
      const key = `${o.deviceBrand || ''}_${o.deviceModel || ''}_${o.deviceSerialNumber || o.imei || ''}`.toLowerCase();
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, {
          id: o.id,
          deviceBrand: o.deviceBrand || '',
          deviceModel: o.deviceModel || '',
          imei: o.deviceSerialNumber || o.imei || '',
          lockPattern: o.lockPattern || '',
          appLockCode: (o as any).appLockCode || '',
          issue: o.issue || '',
          cost: o.cost || ''
        });
      }
    });

    setCustomerDevices(Array.from(uniqueMap.values()));
  };

  const handleSelectCustomer = (cust: any) => {
    setFormData((prev) => ({
      ...prev,
      customerName: cust.name || prev.customerName,
      customerPhone: cust.phone || prev.customerPhone
    }));
    setShowCustomerDropdown(false);
    setCustomerSearch('');
    updateCustomerDevices(cust.phone, cust.name);
    setActiveDeviceKey('new_device');
  };

  const handleSelectDevice = (dev: any) => {
    setActiveDeviceKey(dev.id);
    setFormData((prev) => ({
      ...prev,
      deviceBrand: dev.deviceBrand || prev.deviceBrand,
      deviceModel: dev.deviceModel || prev.deviceModel,
      imei: dev.imei || '',
      lockPattern: dev.lockPattern || '',
      appLockCode: dev.appLockCode || ''
    }));
  };

  const handleNewDeviceSelect = () => {
    setActiveDeviceKey('new_device');
    setFormData((prev) => ({
      ...prev,
      deviceBrand: '',
      deviceModel: '',
      imei: '',
      lockPattern: '',
      appLockCode: ''
    }));
  };

  const filteredCustomers = customerSearch.trim()
    ? customers
        .filter(
          (c) =>
            (c.name || '').toLowerCase().includes(customerSearch.toLowerCase()) ||
            (c.phone || '').includes(customerSearch)
        )
        .slice(0, 5)
    : [];

  const buildMaintenanceVoucherPayload = (ticketId?: string): VoucherPrintSharePayload => {
    const costNum = Number(formData.cost) || 0;
    const advNum = Number(formData.advance) || 0;
    const remNum = Math.max(0, costNum - advNum);
    return {
      voucherNo: ticketId ? ticketId.slice(-6).toUpperCase() : undefined,
      title: 'سند استلام جهاز للصيانة',
      statusBadge: 'قيد الفحص والصيانة',
      storeName: shopSettings?.shopName || profile?.shopName || 'العصر الحديث للأنظمة المحاسبية (MEAS)',
      storePhone: shopSettings?.shopPhone || profile?.phone,
      partyLabel: 'اسم العميل',
      partyName: formData.customerName || 'عميل صيانة',
      partyPhone: formData.customerPhone,
      fields: [
        { label: 'نوع وموديل الجهاز', value: `${formData.deviceBrand || ''} ${formData.deviceModel || ''}`.trim() },
        { label: 'الرقم التسلسلي (IMEI / S/N)', value: formData.imei || 'غير مسجل' },
        { label: 'وصف العطل', value: formData.issue || 'فحص عام' },
        { label: 'رمز قفل الشاشة / النقش', value: formData.lockPattern || '-' },
        { label: 'ملاحظات حالة الجهاز', value: formData.engineerNotes || '-' }
      ],
      totalAmount: costNum,
      paidAmount: advNum,
      remainingAmount: remNum,
      currency: shopSettings?.currency || 'ر.ي',
      footerNote: 'يرجى إبراز هذا السند عند استلام الجهاز • المحل غير مسؤول عن الأجهزة بعد 30 يوماً'
    };
  };

  const handlePrintNow = () => {
    printVoucherReceipt(buildMaintenanceVoucherPayload());
  };

  const handleShareNow = async () => {
    const res = await shareVoucherReceipt(buildMaintenanceVoucherPayload(), 'whatsapp');
    setStatusMsg(res.message);
    setTimeout(() => setStatusMsg(null), 2500);
  };

  const handleSubmit = async (e: React.FormEvent, shouldPrint = false) => {
    if (e) e.preventDefault();
    if (!profile?.ownerId) return;
    setLoading(true);
    try {
      const data = {
        ownerId: profile.ownerId,
        storeId: (profile as any)?.shopId || profile.storeId || profile.ownerId,
        customerName: formData.customerName,
        customerPhone: formData.customerPhone,
        deviceBrand: formData.deviceBrand || 'Other',
        deviceModel: formData.deviceModel,
        imei: formData.imei,
        lockPattern: formData.lockPattern,
        appLockCode: formData.appLockCode,
        orderType: 'hardware',
        issue: formData.issue,
        cost: Number(formData.cost) || 0,
        advancePayment: Number(formData.advance) || 0,
        laborCost: Number(formData.laborCost) || 0,
        status: 'waiting',
        engineerId: profile.uid,
        engineerNotes: formData.engineerNotes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        sparePartsUsed: []
      };

      const docRef = await addDoc(collection(db, 'maintenanceOrders'), data);

      if (data.advancePayment > 0) {
        const batch = writeBatch(db);
        const storeId = data.storeId;
        const txRef = doc(collection(db, 'transactions'));
        batch.set(txRef, {
          ownerId: profile.ownerId,
          storeId,
          shopId: storeId,
          type: 'income',
          amount: data.advancePayment,
          boxId: 'v1',
          category: 'maintenance_advance',
          description: `دفعة مقدمة صيانة: ${data.deviceModel} - ${data.customerName}`,
          createdAt: serverTimestamp()
        });
        batch.set(doc(db, 'stores', storeId, 'vaults', 'v1'), {
          id: 'v1',
          name: 'صندوق النقد الرئيسي (الكاش)',
          type: 'cash',
          balance: increment(data.advancePayment),
          ownerId: profile.ownerId,
          storeId,
          updatedAt: serverTimestamp()
        }, { merge: true });
        batch.set(doc(db, 'vaults', `${profile.ownerId}-v1`), {
          id: 'v1',
          name: 'صندوق النقد الرئيسي (الكاش)',
          type: 'cash',
          balance: increment(data.advancePayment),
          ownerId: profile.ownerId,
          storeId,
          updatedAt: serverTimestamp()
        }, { merge: true });
        await batch.commit();
      }

      const savedPayload = buildMaintenanceVoucherPayload(docRef.id);
      if (shouldPrint || shopSettings?.enableAutoPrint) {
        if (shopSettings?.enableAudioUI) audioService.playPrint();
        printVoucherReceipt(savedPayload);
      }

      if (shopSettings?.enableAudioUI) audioService.playSuccess();
      setCompletedReceipt(savedPayload);
    } catch (error) {
      if (shopSettings?.enableAudioUI) audioService.playError();
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  if (completedReceipt) {
    return (
      <CompletedVoucherView
        payload={completedReceipt}
        successTitle="تم حفظ واستلام جهاز الصيانة بنجاح"
        onNew={() => {
          setCompletedReceipt(null);
          setFormData({
            customerName: '',
            customerPhone: '',
            deviceBrand: 'Samsung',
            deviceModel: '',
            imei: '',
            lockPattern: '',
            appLockCode: '',
            issue: '',
            cost: '',
            advance: '',
            laborCost: '',
            engineerNotes: ''
          });
        }}
        onClose={onSuccess}
      />
    );
  }

  return (
    <form
      onSubmit={(e) => handleSubmit(e, false)}
      className="space-y-2.5 text-right text-xs w-full overflow-x-hidden"
      dir="rtl"
    >
      {statusMsg && (
        <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-black text-[11px] flex items-center gap-1.5">
          <Check size={14} />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* شريط البحث السريع عن عميل مسجل */}
      <div className="relative">
        <label className="block text-[11px] font-black text-[#f5d77f] mb-1 px-1">
          بحث سريع عن عميل مسجل سابقاً:
        </label>
        <input
          type="text"
          placeholder="🔍 ابحث بالاسم أو رقم الهاتف لجلب بيانات العميل وأجهزته..."
          className="w-full p-2.5 bg-[#0b0f17] text-white placeholder:text-slate-400 border border-[#d4af37]/40 focus:border-[#d4af37] rounded-xl text-xs font-bold outline-none"
          value={customerSearch}
          onChange={(e) => {
            setCustomerSearch(e.target.value);
            setShowCustomerDropdown(true);
          }}
          onFocus={() => setShowCustomerDropdown(true)}
        />

        {showCustomerDropdown && filteredCustomers.length > 0 && (
          <div className="absolute z-30 top-full start-0 end-0 mt-1 bg-[#0b0f17] border-2 border-[#d4af37]/60 rounded-xl shadow-2xl p-1 max-h-40 overflow-y-auto space-y-1">
            {filteredCustomers.map((cust) => (
              <button
                key={cust.id}
                type="button"
                onClick={() => handleSelectCustomer(cust)}
                className="w-full text-right p-2 hover:bg-[#d4af37]/20 rounded-lg flex items-center justify-between transition-colors cursor-pointer"
              >
                <div className="font-black text-white flex items-center gap-1.5">
                  <User size={13} className="text-[#f5d77f]" />
                  <span>{cust.name}</span>
                </div>
                <span className="text-[11px] font-mono text-amber-300">{cust.phone}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* اسم العميل ورقم الهاتف بعناوين واضحة وعالية التباين */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="block text-xs font-black text-white px-1">
            اسم العميل صاحب الجهاز *:
          </label>
          <input
            required
            placeholder="الاسم الكامل للعميل"
            className="w-full p-2.5 bg-[#0b0f17] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none font-bold text-xs"
            value={formData.customerName}
            onChange={(e) => {
              const val = e.target.value;
              setFormData({ ...formData, customerName: val });
              updateCustomerDevices(formData.customerPhone, val);
            }}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-xs font-black text-white px-1">
            رقم هاتف العميل *:
          </label>
          <input
            required
            type="tel"
            placeholder="77xxxxxxx"
            className="w-full p-2.5 bg-[#0b0f17] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none font-bold text-xs text-center font-mono"
            value={formData.customerPhone}
            onChange={(e) => {
              const val = e.target.value;
              setFormData({ ...formData, customerPhone: val });
              updateCustomerDevices(val, formData.customerName);
            }}
          />
        </div>
      </div>

      {/* سجل أجهزة العميل السابقة */}
      {customerDevices.length > 0 && (
        <div className="p-2.5 bg-[#0b0f17] rounded-xl border border-[#d4af37]/40 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-black text-[#f5d77f]">
            <span>سجل أجهزة العميل السابقة ({customerDevices.length}):</span>
            <span className="text-slate-300 font-bold text-[10px]">اضغط لتعبئة الجهاز</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={handleNewDeviceSelect}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-black border transition-all cursor-pointer ${
                activeDeviceKey === 'new_device'
                  ? 'bg-[#d4af37] text-slate-950 border-[#d4af37]'
                  : 'bg-slate-900 text-slate-200 border-slate-700'
              }`}
            >
              ✨ جهاز جديد
            </button>
            {customerDevices.map((dev) => (
              <button
                key={dev.id}
                type="button"
                onClick={() => handleSelectDevice(dev)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-black border transition-all flex items-center gap-1 cursor-pointer ${
                  activeDeviceKey === dev.id
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-900 text-white border-slate-700 hover:border-[#d4af37]'
                }`}
              >
                <Smartphone size={11} />
                <span>
                  {dev.deviceBrand} {dev.deviceModel}
                </span>
                {dev.imei && <span className="opacity-80 text-[9px]">({dev.imei.slice(-4)})</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* شركة الجهاز والموديل والرقم التسلسلي */}
      <div className="grid grid-cols-3 gap-2">
        <div className="space-y-1">
          <label className="block text-[11px] font-black text-[#f5d77f] px-1">
            {labels.deviceBrand}:
          </label>
          {businessType === 'mobiles' ? (
            <select
              className="w-full p-2.5 bg-[#0b0f17] text-white border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none font-bold text-xs"
              value={formData.deviceBrand}
              onChange={(e) => setFormData({ ...formData, deviceBrand: e.target.value })}
            >
              <option value="">اختر الشركة...</option>
              {BRANDS.map((brand) => (
                <option key={brand} value={brand}>
                  {brand}
                </option>
              ))}
              <option value="Other">أخرى</option>
            </select>
          ) : (
            <input
              className="w-full p-2.5 bg-[#0b0f17] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none font-bold text-xs"
              placeholder={labels.deviceBrand}
              value={formData.deviceBrand}
              onChange={(e) => setFormData({ ...formData, deviceBrand: e.target.value })}
            />
          )}
        </div>
        <div className="space-y-1">
          <label className="block text-[11px] font-black text-[#f5d77f] px-1">
            {labels.deviceModel} *:
          </label>
          <input
            required
            className="w-full p-2.5 bg-[#0b0f17] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none font-bold text-xs"
            placeholder="مثلاً: A54, iPhone 13..."
            value={formData.deviceModel}
            onChange={(e) => setFormData({ ...formData, deviceModel: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-[11px] font-black text-slate-200 px-1">
            {labels.imei}:
          </label>
          <input
            className="w-full p-2.5 bg-[#0b0f17] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none font-bold text-xs font-mono"
            placeholder="IMEI / S/N"
            value={formData.imei}
            onChange={(e) => setFormData({ ...formData, imei: e.target.value })}
          />
        </div>
      </div>

      {/* رمز قفل الشاشة ورمز قفل التطبيقات */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <label className="block text-[11px] font-black text-slate-100 px-1">
            رمز قفل الشاشة / النقش:
          </label>
          <input
            className="w-full p-2.5 bg-[#0b0f17] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none font-mono font-bold text-xs text-center"
            placeholder="مثال: 1234 أو نقش L"
            value={formData.lockPattern}
            onChange={(e) => setFormData({ ...formData, lockPattern: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-[11px] font-black text-cyan-300 px-1">
            رمز قفل التطبيقات (App PIN):
          </label>
          <input
            className="w-full p-2.5 bg-[#0b0f17] text-cyan-300 placeholder:text-slate-500 border border-cyan-500/40 focus:border-cyan-400 rounded-xl outline-none font-mono font-bold text-xs text-center"
            placeholder="رمز قفل البرامج (اختياري)"
            value={formData.appLockCode}
            onChange={(e) => setFormData({ ...formData, appLockCode: e.target.value })}
          />
        </div>
      </div>

      {/* وصف العطل */}
      <div className="space-y-1">
        <label className="block text-xs font-black text-[#f5d77f] px-1">
          {labels.issue} (وصف العطل بالتفصيل) *:
        </label>
        <input
          required
          className="w-full p-2.5 bg-[#0b0f17] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none font-bold text-xs"
          placeholder="مثال: تغيير شاشة وكالة / عطل شحن / صيانة آيسي..."
          value={formData.issue}
          onChange={(e) => setFormData({ ...formData, issue: e.target.value })}
        />
      </div>

      {/* البيانات المالية: التكلفة، العربون، أجور اليد */}
      <div className="grid grid-cols-3 gap-2">
        <div className="space-y-1">
          <label className="block text-[11px] font-black text-emerald-300 px-1">
            إجمالي التكلفة *:
          </label>
          <input
            required
            type="number"
            className="w-full p-2.5 bg-[#0b0f17] text-emerald-400 placeholder:text-slate-500 border border-emerald-500/50 focus:border-emerald-400 rounded-xl outline-none font-mono font-black text-sm text-center"
            placeholder="0"
            value={formData.cost}
            onChange={(e) => setFormData({ ...formData, cost: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-[11px] font-black text-amber-300 px-1">
            العربون المستلم (المقدم):
          </label>
          <input
            type="number"
            className="w-full p-2.5 bg-[#0b0f17] text-amber-300 placeholder:text-slate-500 border border-amber-500/50 focus:border-amber-400 rounded-xl outline-none font-mono font-black text-sm text-center"
            placeholder="0"
            value={formData.advance}
            onChange={(e) => setFormData({ ...formData, advance: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="block text-[11px] font-black text-slate-100 px-1">
            أجور اليد للفني:
          </label>
          <input
            type="number"
            className="w-full p-2.5 bg-[#0b0f17] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none font-mono font-bold text-xs text-center"
            placeholder="0"
            value={formData.laborCost}
            onChange={(e) => setFormData({ ...formData, laborCost: e.target.value })}
          />
        </div>
      </div>

      {/* ملاحظات الفني وحالة الجهاز */}
      <div className="space-y-1">
        <label className="block text-[11px] font-black text-slate-100 px-1">
          ملاحظات الفحص وحالة الجهاز عند الاستلام:
        </label>
        <textarea
          className="w-full p-2.5 bg-[#0b0f17] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none text-xs font-bold min-h-[46px] max-h-[68px] resize-none"
          value={formData.engineerNotes}
          onChange={(e) => setFormData({ ...formData, engineerNotes: e.target.value })}
          placeholder="مثال: الجهاز مطفأ، يوجد كسر بالظهر، بدون شريحة..."
        />
      </div>

      {/* زر حفظ واستلام الجهاز (تظهر أزرار الطباعة والإرسال مباشرة بعد الحفظ) */}
      <div className="pt-1">
        <button
          disabled={loading}
          type="submit"
          className="w-full py-2.5 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 rounded-xl font-black flex items-center justify-center gap-1.5 transition-all text-xs shadow-md cursor-pointer disabled:opacity-50"
        >
          {loading ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />}
          <span>حفظ واستلام الجهاز</span>
        </button>
      </div>
    </form>
  );
}

// ============================================================================
// 3. Quick Inventory / Sale & Purchase Form (فاتورة مبيع فوري أو شراء فوري متعددة الأصناف مع الحجز والتعليق والطباعة والإرسال)
// ============================================================================
export interface QuickInvoiceLineItem {
  lineId: string;
  itemId: string;
  name: string;
  model: string;
  barcode: string;
  quantity: number;
  price: number;
  cost: number;
  category?: string;
}

interface HeldQuickInvoice {
  id: string;
  createdAt: string;
  customerName: string;
  currency: string;
  paymentMethod: string;
  discount: string;
  notes: string;
  items: QuickInvoiceLineItem[];
}

export function QuickInventoryForm({
  profile,
  onSuccess,
  type = 'sale'
}: QuickFormProps & { type?: 'sale' | 'purchase' }) {
  const [purchaseModeView, setPurchaseModeView] = useState<'direct_merchant' | 'quick_simple'>('direct_merchant');
  const [loading, setLoading] = useState(false);
  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [isJAMPayOpen, setIsJAMPayOpen] = useState(false);
  const [categoryPrefix] = useState('');
  const [autoPricing] = useState(true);
  const [showCamera, setShowCamera] = useState(false);
  const [vaults, setVaults] = useState<any[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'info' | 'error'; text: string } | null>(null);
  const [completedReceipt, setCompletedReceipt] = useState<VoucherPrintSharePayload | null>(null);

  // سلة الأصناف المتعددة داخل الفاتورة السريعة
  const [invoiceItems, setInvoiceItems] = useState<QuickInvoiceLineItem[]>([]);

  // الفواتير المعلقة (Hold / Park)
  const heldStorageKey = `jam_quick_held_invoices_${type}_${profile?.ownerId || 'main'}`;
  const [heldInvoices, setHeldInvoices] = useState<HeldQuickInvoice[]>(() => {
    try {
      const raw = localStorage.getItem(heldStorageKey);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [showHeldList, setShowHeldList] = useState(false);

  // وضع الحجز بعربون
  const [reservationDeposit, setReservationDeposit] = useState('');
  const [showReservationBox, setShowReservationBox] = useState(false);

  const [formData, setFormData] = useState({
    barcode: '',
    quantity: '1',
    price: '',
    itemName: '',
    deviceModel: '',
    discount: '0',
    paymentMethod: 'cash',
    currency: 'YER',
    customerName: '',
    customerPhone: '',
    notes: '',
    simNewPurchaseCost: '0',
    simReplacementPurchaseCost: '0',
    simNewRetailPrice: '0',
    simReplacementRetailPrice: '0',
    transferRef: '',
    selectedVaultId: ''
  });
  const [foundItem, setFoundItem] = useState<InventoryItem | null>(null);
  const [shopSettings, setShopSettings] = useState<ShopSettings | null>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [showPartyPicker, setShowPartyPicker] = useState(false);
  const [partySearchQuery, setPartySearchQuery] = useState('');
  const [showInlineAddParty, setShowInlineAddParty] = useState(false);
  const [isFullCustomerModalOpen, setIsFullCustomerModalOpen] = useState(false);
  const [savingNewParty, setSavingNewParty] = useState(false);
  const [newPartyDraft, setNewPartyDraft] = useState({
    name: '',
    phone: '',
    shopOrAddress: '',
    initialDebt: ''
  });

  const showToast = (text: string, bannerType: 'success' | 'info' | 'error' = 'success') => {
    setStatusBanner({ type: bannerType, text });
    setTimeout(() => setStatusBanner(null), 3000);
  };

  useEffect(() => {
    if (!profile?.ownerId) return;
    const sId = (profile as any)?.shopId || profile.storeId || profile.ownerId || 'main_store';

    const qVaults = query(collection(db, 'stores', sId, 'vaults'));
    const unsubVaults = onSnapshot(qVaults, (snap) => {
      if (!snap.empty) {
        setVaults(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } else {
        const qRoot = query(collection(db, 'vaults'), where('ownerId', '==', profile.ownerId));
        getDocs(qRoot).then((rSnap) => {
          setVaults(rSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
        });
      }
    });

    const qInv = query(collection(db, 'inventory'), where('ownerId', '==', profile.ownerId), limit(500));
    const unsubInv = onSnapshot(qInv, (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as InventoryItem))
        .filter((it: any) => !it.storeId || it.storeId === sId || it.shopId === sId);
      setInventoryItems(items);
    });

    // تحميل عملاء المحل لحظياً + دمج عملاء المحرك المحلي
    const qCust = query(collection(db, 'customers'), where('ownerId', '==', profile.ownerId));
    const unsubCust = onSnapshot(qCust, async (snap) => {
      const cloudCusts = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      try {
        const localCusts = await unifiedOfflineStoreEngine.getAllCustomersLocal(profile.ownerId);
        const mergedMap = new Map<string, any>();
        (localCusts || []).forEach((c: any) => {
          if (c?.id) mergedMap.set(c.id, c);
        });
        cloudCusts.forEach((c: any) => {
          if (c?.id) mergedMap.set(c.id, c);
        });
        setCustomers(Array.from(mergedMap.values()));
      } catch {
        setCustomers(cloudCusts);
      }
    });

    // تحميل موردي المحل لحظياً
    const qSup = query(collection(db, 'suppliers'), where('ownerId', '==', profile.ownerId));
    const unsubSup = onSnapshot(qSup, (snap) => {
      setSuppliers(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Supplier)));
    });

    return () => {
      unsubVaults();
      unsubInv();
      unsubCust();
      unsubSup();
    };
  }, [profile]);

  const matchedSuggestions = useMemo(() => {
    const term = formData.itemName.trim().toLowerCase();
    const modelTerm = formData.deviceModel.trim().toLowerCase();
    if (term.length < 1 && modelTerm.length < 1) return [];
    return inventoryItems
      .filter((item) => {
        const matchName = item.name?.toLowerCase().includes(term);
        const matchModel =
          item.model?.toLowerCase().includes(modelTerm) || item.name?.toLowerCase().includes(modelTerm);
        return (matchName || matchModel) && item.name !== formData.itemName;
      })
      .slice(0, 5);
  }, [inventoryItems, formData.itemName, formData.deviceModel]);

  const selectSuggestion = (item: InventoryItem) => {
    setFoundItem(item);
    setFormData((prev) => ({
      ...prev,
      barcode: item.barcode || prev.barcode,
      itemName: item.name || '',
      deviceModel: item.model || '',
      price: (type === 'sale' ? item.price : item.cost).toString()
    }));
  };

  useEffect(() => {
    const fetchSettings = async () => {
      if (!profile?.ownerId) return;
      const effectiveId = (profile as any)?.shopId || profile?.storeId || profile.ownerId;
      const docSnap = await getDoc(doc(db, 'settings', effectiveId));
      if (docSnap.exists()) {
        setShopSettings(docSnap.data() as ShopSettings);
      }
    };
    fetchSettings();
  }, [profile]);

  // قائمة العملاء أو الموردين المفلترة حسب البحث
  const activePartyList = useMemo(() => {
    const sourceList = type === 'sale' ? customers : suppliers;
    const q = (partySearchQuery || formData.customerName || '').trim().toLowerCase();
    if (!q) return sourceList;
    return sourceList.filter((p: any) => {
      const pName = (p.name || '').toLowerCase();
      const pPhone = (p.phone || '').toLowerCase();
      const pShop = (p.shopName || p.address || '').toLowerCase();
      const pCode = (p.code || '').toLowerCase();
      return pName.includes(q) || pPhone.includes(q) || pShop.includes(q) || pCode.includes(q);
    });
  }, [type, customers, suppliers, partySearchQuery, formData.customerName]);

  // إضافة عميل جديد أو مورد جديد مباشرة من داخل الفاتورة واعتماده فوراً
  const handleQuickCreateParty = async () => {
    const cleanName = newPartyDraft.name.trim();
    const cleanPhone = newPartyDraft.phone.trim();
    const cleanShopOrAddress = newPartyDraft.shopOrAddress.trim();
    const openingDebt = Math.max(0, Number(newPartyDraft.initialDebt) || 0);

    if (!cleanName) {
      showToast(type === 'sale' ? 'يرجى كتابة اسم العميل الجديد' : 'يرجى كتابة اسم المورد الجديد', 'error');
      return;
    }
    if (!profile?.ownerId) return;

    setSavingNewParty(true);
    try {
      const ownerId = profile.ownerId;
      const storeId = (profile as any)?.shopId || profile.storeId || ownerId;

      if (type === 'sale') {
        const customerPayload: Partial<Customer> = {
          ownerId,
          shopId: storeId,
          createdBy: profile.uid || ownerId,
          createdByName: profile.name || 'المالك',
          name: cleanName,
          shopName: cleanShopOrAddress || undefined,
          phone: cleanPhone || '',
          address: cleanShopOrAddress || undefined,
          code: `CUST-${Math.floor(1000 + Math.random() * 9000)}`,
          businessTier: 'retail',
          tier: 'عميل معتمد',
          allowCredit: true,
          creditLimit: 500000,
          debt: openingDebt,
          status: 'active',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        const savedLocal = await unifiedOfflineStoreEngine.saveCustomerLocal(customerPayload as Customer, true);
        if (navigator.onLine) {
          await Promise.allSettled([
            setDoc(
              doc(db, 'customers', savedLocal.id),
              {
                ...customerPayload,
                id: savedLocal.id,
                storeId,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
              },
              { merge: true }
            ),
            setDoc(
              doc(db, 'stores', ownerId, 'customers', savedLocal.id),
              {
                ...customerPayload,
                id: savedLocal.id,
                storeId,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp()
              },
              { merge: true }
            )
          ]);
        }

        setCustomers((prev) => [savedLocal, ...prev.filter((c) => c.id !== savedLocal.id)]);
        setFormData((prev) => ({
          ...prev,
          customerName: cleanName,
          customerPhone: cleanPhone
        }));
        showToast(`✅ تمت إضافة العميل "${cleanName}" واختياره في الفاتورة بنجاح`, 'success');
      } else {
        const supRef = doc(collection(db, 'suppliers'));
        const newSup: Supplier = {
          id: supRef.id,
          ownerId,
          name: cleanName,
          phone: cleanPhone,
          address: cleanShopOrAddress,
          debt: openingDebt
        };
        await setDoc(supRef, {
          ...newSup,
          storeId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        setSuppliers((prev) => [newSup, ...prev.filter((s) => s.id !== newSup.id)]);
        setFormData((prev) => ({
          ...prev,
          customerName: cleanName,
          customerPhone: cleanPhone
        }));
        showToast(`✅ تمت إضافة المورد "${cleanName}" واختياره في الفاتورة بنجاح`, 'success');
      }

      setNewPartyDraft({ name: '', phone: '', shopOrAddress: '', initialDebt: '' });
      setShowInlineAddParty(false);
      setShowPartyPicker(false);
    } catch (err: any) {
      console.error('Quick create party error:', err);
      showToast('حدث خطأ أثناء حفظ البيانات: ' + (err?.message || ''), 'error');
    } finally {
      setSavingNewParty(false);
    }
  };

  const currentExchangeRate = useMemo(() => {
    if (!shopSettings?.currencyRates) return 1;
    const rateObj = shopSettings.currencyRates[formData.currency];
    if (!rateObj) return 1;
    return type === 'sale' ? rateObj.buy || 1 : rateObj.sell || 1;
  }, [shopSettings, formData.currency, type]);

  const discoverPrice = async (barcodeVal?: string, nameVal?: string) => {
    if (!autoPricing || !profile?.uid) return;
    setDiscoverLoading(true);
    try {
      const data = await marketService.discoverSmartPrice({
        barcode: barcodeVal,
        name: nameVal,
        userRole: profile.role,
        ownerId: profile.ownerId,
        businessType: profile.businessType
      });

      if (data) {
        setFormData((prev) => ({
          ...prev,
          price: (type === 'sale' ? data.sell : data.buy).toString()
        }));
        if (shopSettings?.enableAudioUI) audioService.playSuccess();
      }
    } finally {
      setDiscoverLoading(false);
    }
  };

  const handleBarcodeSearch = async (barcode: string) => {
    setFormData((prev) => ({ ...prev, barcode }));
    if (barcode.length >= 3 && profile?.ownerId) {
      const q = query(
        collection(db, 'inventory'),
        where('ownerId', '==', profile.ownerId),
        where('barcode', '==', barcode)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const item = { id: snap.docs[0].id, ...snap.docs[0].data() } as InventoryItem;
        setFoundItem(item);
        setFormData((prev) => ({
          ...prev,
          itemName: item.name,
          deviceModel: item.model || '',
          price: (type === 'sale' ? item.price : item.cost).toString()
        }));
      } else {
        setFoundItem(null);
        discoverPrice(barcode);
      }
    }
  };

  // إضافة الصنف الحالي إلى سلة الفاتورة المتعددة بدون إنهاء الفاتورة
  const handleAddItemToCart = () => {
    const trimmedName = formData.itemName.trim();
    if (!trimmedName) {
      showToast('يرجى اختيار أو كتابة اسم الصنف أولاً لإضافته للفاتورة', 'error');
      return;
    }
    const qty = Math.max(0.01, Number(formData.quantity) || 1);
    const unitPrice = Number(formData.price) || 0;
    const unitCost = foundItem?.cost !== undefined ? Number(foundItem.cost) : unitPrice;

    setInvoiceItems((prev) => {
      const existingIdx = prev.findIndex(
        (li) =>
          (foundItem?.id && li.itemId === foundItem.id) ||
          (li.name.toLowerCase() === trimmedName.toLowerCase() && li.price === unitPrice)
      );
      if (existingIdx !== -1) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          quantity: updated[existingIdx].quantity + qty
        };
        return updated;
      }
      return [
        ...prev,
        {
          lineId: `line-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          itemId: foundItem?.id || 'manual',
          name: trimmedName,
          model: formData.deviceModel || '',
          barcode: formData.barcode || '',
          quantity: qty,
          price: unitPrice,
          cost: unitCost,
          category: categoryPrefix || 'المحل'
        }
      ];
    });

    setFoundItem(null);
    setFormData((prev) => ({
      ...prev,
      barcode: '',
      itemName: '',
      deviceModel: '',
      quantity: '1',
      price: ''
    }));
    if (shopSettings?.enableAudioUI) audioService.playSuccess();
    showToast(`تمت إضافة "${trimmedName}" لقائمة أصناف الفاتورة ✓`, 'info');
  };

  const handleUpdateCartItemQty = (lineId: string, delta: number) => {
    setInvoiceItems((prev) =>
      prev.map((it) =>
        it.lineId === lineId ? { ...it, quantity: Math.max(1, Number(it.quantity) + delta) } : it
      )
    );
  };

  const handleUpdateCartItemPrice = (lineId: string, newPrice: number) => {
    setInvoiceItems((prev) =>
      prev.map((it) => (it.lineId === lineId ? { ...it, price: Math.max(0, newPrice) } : it))
    );
  };

  const handleRemoveCartItem = (lineId: string) => {
    setInvoiceItems((prev) => prev.filter((it) => it.lineId !== lineId));
  };

  // دمج الأصناف المضافة في القائمة + الصنف المكتوب حالياً في الحقول (إن وجد)
  const effectiveInvoiceItems = useMemo<QuickInvoiceLineItem[]>(() => {
    const list = [...invoiceItems];
    const currentName = formData.itemName.trim();
    if (currentName) {
      const qty = Math.max(0.01, Number(formData.quantity) || 1);
      const price = Number(formData.price) || 0;
      const cost = foundItem?.cost !== undefined ? Number(foundItem.cost) : price;
      list.push({
        lineId: 'current-draft-line',
        itemId: foundItem?.id || 'manual',
        name: currentName,
        model: formData.deviceModel || '',
        barcode: formData.barcode || '',
        quantity: qty,
        price,
        cost,
        category: categoryPrefix || 'المحل'
      });
    }
    return list;
  }, [invoiceItems, formData.itemName, formData.quantity, formData.price, formData.deviceModel, formData.barcode, foundItem, categoryPrefix]);

  const subtotalAmount = useMemo(
    () => effectiveInvoiceItems.reduce((sum, it) => sum + it.price * it.quantity, 0),
    [effectiveInvoiceItems]
  );
  const discountAmount = Number(formData.discount) || 0;
  const totalAmount = Math.max(0, subtotalAmount - discountAmount);

  // بناء بيانات الطباعة والمشاركة للفاتورة السريعة
  const buildInvoicePrintPayload = (statusLabel?: string, customVoucherNo?: string): VoucherPrintSharePayload => {
    const selectedCust = customers.find((c) => c.name === formData.customerName);
    const depositNum = Number(reservationDeposit) || 0;
    const isBooked = statusLabel?.includes('حجز');
    return {
      voucherNo: customVoucherNo,
      title:
        type === 'sale'
          ? isBooked
            ? 'سند حجز بضاعة / فاتورة مبيع محجوزة'
            : 'فاتورة مبيعات فورية'
          : 'فاتورة مشتريات وتوريد فورية',
      statusBadge:
        statusLabel ||
        (formData.paymentMethod === 'cash'
          ? 'مدفوعة نقداً'
          : formData.paymentMethod === 'transfer'
          ? 'مدفوعة بحوالة'
          : 'آجل / ذمة'),
      storeName: shopSettings?.shopName || profile?.shopName || 'العصر الحديث للأنظمة المحاسبية (MEAS)',
      storePhone: shopSettings?.shopPhone || profile?.phone,
      storeAddress: shopSettings?.shopAddress,
      partyLabel: type === 'sale' ? 'العميل' : 'المورد',
      partyName: formData.customerName || (type === 'sale' ? 'عميل نقدي' : 'مورد عام'),
      partyPhone: formData.customerPhone || selectedCust?.phone || '',
      items: effectiveInvoiceItems.map((it) => ({
        name: `${it.name}${it.model ? ' (' + it.model + ')' : ''}`,
        quantity: it.quantity,
        unitPrice: it.price,
        total: it.price * it.quantity
      })),
      subtotal: subtotalAmount,
      discount: discountAmount,
      totalAmount,
      paidAmount: isBooked
        ? depositNum
        : formData.paymentMethod === 'debt'
        ? 0
        : totalAmount,
      remainingAmount: isBooked
        ? Math.max(0, totalAmount - depositNum)
        : formData.paymentMethod === 'debt'
        ? totalAmount
        : 0,
      currency: formData.currency,
      paymentMethod:
        formData.paymentMethod === 'cash'
          ? 'نقدي (Cash)'
          : formData.paymentMethod === 'transfer'
          ? `حوالة (${formData.transferRef || 'بنكية'})`
          : 'آجل (على الحساب)',
      notes: formData.notes
    };
  };

  // طباعة الفاتورة الحالية فوراً
  const handlePrintCurrentInvoice = () => {
    if (effectiveInvoiceItems.length === 0) {
      showToast('أضف صنفاً واحداً على الأقل لطباعة الفاتورة', 'error');
      return;
    }
    printVoucherReceipt(buildInvoicePrintPayload());
  };

  // إرسال الفاتورة الحالية عبر واتساب / مشاركة
  const handleShareCurrentInvoice = async () => {
    if (effectiveInvoiceItems.length === 0) {
      showToast('أضف صنفاً واحداً على الأقل لإرسال الفاتورة', 'error');
      return;
    }
    const res = await shareVoucherReceipt(buildInvoicePrintPayload(), 'whatsapp');
    showToast(res.message, 'success');
  };

  // تعليق / انتظار الفاتورة (Hold / Park Invoice)
  const handleHoldCurrentInvoice = () => {
    if (effectiveInvoiceItems.length === 0) {
      showToast('لا توجد أصناف في الفاتورة لتعليقها', 'error');
      return;
    }
    const heldRecord: HeldQuickInvoice = {
      id: `HOLD-${Date.now().toString().slice(-5)}`,
      createdAt: new Date().toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' }),
      customerName: formData.customerName || 'عميل نقدي',
      currency: formData.currency,
      paymentMethod: formData.paymentMethod,
      discount: formData.discount,
      notes: formData.notes,
      items: effectiveInvoiceItems
    };
    const nextHeld = [heldRecord, ...heldInvoices];
    setHeldInvoices(nextHeld);
    try {
      localStorage.setItem(heldStorageKey, JSON.stringify(nextHeld));
    } catch {
      // ignore storage quota errors
    }
    setInvoiceItems([]);
    setFoundItem(null);
    setFormData((prev) => ({
      ...prev,
      barcode: '',
      itemName: '',
      deviceModel: '',
      quantity: '1',
      price: '',
      discount: '0',
      notes: ''
    }));
    showToast(`تم تعليق الفاتورة (${heldRecord.id}) بنجاح • يمكنك استرجاعها بأي وقت`, 'info');
  };

  const handleRestoreHeldInvoice = (held: HeldQuickInvoice) => {
    setInvoiceItems(held.items);
    setFormData((prev) => ({
      ...prev,
      customerName: held.customerName === 'عميل نقدي' ? '' : held.customerName,
      currency: held.currency,
      paymentMethod: held.paymentMethod,
      discount: held.discount,
      notes: held.notes,
      itemName: '',
      price: '',
      quantity: '1'
    }));
    const remaining = heldInvoices.filter((h) => h.id !== held.id);
    setHeldInvoices(remaining);
    try {
      localStorage.setItem(heldStorageKey, JSON.stringify(remaining));
    } catch {
      // ignore
    }
    setShowHeldList(false);
    showToast(`تم استرجاع الفاتورة المعلقة (${held.id}) وجميع أصنافها`, 'success');
  };

  // اعتماد الفاتورة (بيع / شراء / أو حجز بعربون)
  const executeInvoiceTransaction = async (options?: {
    isReservation?: boolean;
    shouldPrintAfter?: boolean;
  }) => {
    if (!profile?.ownerId) return;
    if (effectiveInvoiceItems.length === 0) {
      showToast('يرجى إدخال أو إضافة صنف واحد على الأقل في الفاتورة', 'error');
      return;
    }

    setLoading(true);
    try {
      const isReservation = Boolean(options?.isReservation);
      const shouldPrintAfter = Boolean(options?.shouldPrintAfter);
      const depositPaid = isReservation ? Number(reservationDeposit) || 0 : totalAmount;
      const batch = writeBatch(db);
      const totalCost = effectiveInvoiceItems.reduce((sum, it) => sum + it.cost * it.quantity, 0);
      const totalProfit = totalAmount - totalCost;
      const storeId = (profile as any)?.shopId || profile.storeId || profile.ownerId;

      if (type === 'sale') {
        // التحقق المسبق من عدم سقوط المخزون في السالب لأي صنف مرتبط بالمخزن
        for (const it of effectiveInvoiceItems) {
          if (it.itemId && it.itemId !== 'manual') {
            const matchedInv = inventoryItems.find((inv) => inv.id === it.itemId);
            if (matchedInv && typeof matchedInv.stock === 'number' && matchedInv.stock < it.quantity) {
              showToast(`الكمية المطلوبة للصنف "${it.name}" (${it.quantity}) أكبر من المتوفر بالمخزن (${matchedInv.stock})`, 'error');
              setLoading(false);
              return;
            }
          }
        }

        const saleRef = doc(collection(db, 'sales'));
        const matchedCustomer = customers.find(
          (c) =>
            (formData.customerPhone && c.phone === formData.customerPhone) ||
            (formData.customerName && c.name === formData.customerName)
        );
        const remainingDebt = isReservation
          ? Math.max(0, totalAmount - depositPaid)
          : formData.paymentMethod === 'debt'
          ? totalAmount
          : 0;

        batch.set(saleRef, {
          ownerId: profile.ownerId,
          storeId,
          shopId: storeId,
          status: isReservation ? 'reserved' : 'completed',
          isReservation,
          reservationDeposit: isReservation ? depositPaid : 0,
          remainingBalance: remainingDebt,
          items: effectiveInvoiceItems.map((it) => ({
            id: it.itemId,
            name: it.name,
            model: it.model,
            barcode: it.barcode,
            quantity: it.quantity,
            price: it.price,
            cost: it.cost,
            discount: 0
          })),
          subtotal: subtotalAmount,
          discount: discountAmount,
          total: totalAmount,
          profit: totalProfit,
          paymentMethod: isReservation ? 'reservation_deposit' : formData.paymentMethod,
          currency: formData.currency,
          exchangeRate: currentExchangeRate,
          customerId: matchedCustomer?.id || null,
          customerName: formData.customerName || 'عميل نقدي',
          customerPhone: formData.customerPhone || '',
          transferRef: formData.transferRef || '',
          selectedVaultId: formData.selectedVaultId || '',
          notes: isReservation
            ? `[حجز فاتورة بعربون ${depositPaid}] ${formData.notes || ''}`.trim()
            : formData.notes,
          sellerId: profile.uid,
          sellerName: profile.name,
          createdAt: serverTimestamp()
        });

        // خصم المخزون لكل صنف مرتبط بالمخزن
        for (const it of effectiveInvoiceItems) {
          if (it.itemId && it.itemId !== 'manual') {
            batch.update(doc(db, 'inventory', it.itemId), {
              stock: increment(-it.quantity),
              updatedAt: serverTimestamp()
            });
          }
        }

        const recordedIncome = isReservation
          ? depositPaid
          : formData.paymentMethod === 'debt'
          ? 0
          : totalAmount;

        const currencyKey = (formData.currency || 'YER').toUpperCase();
        const balanceField =
          currencyKey === 'USD' ? 'balanceUSD' : currencyKey === 'SAR' ? 'balanceSAR' : 'balance';

        if (recordedIncome > 0) {
          const isBank = formData.paymentMethod === 'transfer';
          const targetVaultId = formData.selectedVaultId || (isBank ? 'v2' : 'v1');
          const targetVaultName = isBank ? 'حساب البنك والشبكات المالي' : 'صندوق النقد الرئيسي (الكاش)';

          const transRef = doc(collection(db, 'transactions'));
          batch.set(transRef, {
            ownerId: profile.ownerId,
            storeId,
            shopId: storeId,
            type: 'income',
            amount: recordedIncome,
            currency: currencyKey,
            exchangeRate: currentExchangeRate,
            boxId: targetVaultId,
            category: isReservation ? 'حجز فاتورة بعربون' : 'sale',
            description: `${isReservation ? 'عربون حجز فاتورة' : 'بيع سريع'}: ${effectiveInvoiceItems
              .map((i) => `${i.name} (×${i.quantity})`)
              .join(' + ')} ${formData.notes ? '- ' + formData.notes : ''}`,
            createdAt: serverTimestamp()
          });

          // تحديث خزينة الفرع وخزينة المالك في نفس الدفعة الذرية (Atomic Batch)
          batch.set(doc(db, 'stores', storeId, 'vaults', targetVaultId), {
            id: targetVaultId,
            name: targetVaultName,
            type: isBank ? 'bank' : 'cash',
            [balanceField]: increment(recordedIncome),
            ownerId: profile.ownerId,
            storeId,
            updatedAt: serverTimestamp()
          }, { merge: true });

          batch.set(doc(db, 'vaults', `${profile.ownerId}-${targetVaultId}`), {
            id: targetVaultId,
            name: targetVaultName,
            type: isBank ? 'bank' : 'cash',
            [balanceField]: increment(recordedIncome),
            ownerId: profile.ownerId,
            storeId,
            updatedAt: serverTimestamp()
          }, { merge: true });
        }

        // تحديث مديونية العميل في حال البيع الآجل أو وجود متبقي على فاتورة محجوزة
        if (remainingDebt > 0 && matchedCustomer?.id) {
          batch.update(doc(db, 'customers', matchedCustomer.id), {
            debt: increment(remainingDebt),
            updatedAt: serverTimestamp()
          });
        }

        await batch.commit();

        if (!isReservation) {
          postSaleToGL(profile.ownerId, {
            id: saleRef.id,
            total: totalAmount,
            cost: totalCost,
            paymentMethod: formData.paymentMethod as any,
            currency: formData.currency as any,
            exchangeRate: currentExchangeRate,
            description: `بيع سريع فاتورة ${saleRef.id.slice(-6)} (${effectiveInvoiceItems.length} أصناف) للعميل ${
              formData.customerName || 'نقدي'
            }`
          });
        }

        const savedSalePayload = buildInvoicePrintPayload(
          isReservation ? 'محجوزة بعربون' : undefined,
          saleRef.id.slice(-6).toUpperCase()
        );
        if (shouldPrintAfter || shopSettings?.enableAutoPrint) {
          printVoucherReceipt(savedSalePayload);
        }
        setCompletedReceipt(savedSalePayload);
      } else {
        // منطق الشراء الفوري متعدد الأصناف مع تحديث الخزينة
        for (const it of effectiveInvoiceItems) {
          const matchedInv =
            it.itemId !== 'manual'
              ? inventoryItems.find((inv) => inv.id === it.itemId)
              : inventoryItems.find(
                  (inv) =>
                    (it.barcode && inv.barcode === it.barcode) ||
                    inv.name.toLowerCase() === it.name.toLowerCase()
                );

          if (matchedInv) {
            const newCost = it.price;
            let newSellPrice = matchedInv.price;
            if (shopSettings?.autoPricingEnabled) {
              const margin = (shopSettings as any).autoPricingProfitMargin || 15;
              newSellPrice = Math.round(newCost * (1 + margin / 100));
            }
            batch.update(doc(db, 'inventory', matchedInv.id), {
              stock: increment(it.quantity),
              cost: newCost,
              price: newSellPrice,
              updatedAt: serverTimestamp()
            });
          } else {
            const itemRef = doc(collection(db, 'inventory'));
            const newCost = it.price;
            const margin = (shopSettings as any)?.autoPricingProfitMargin || 20;
            const newSellPrice = Math.round(newCost * (1 + margin / 100));
            batch.set(itemRef, {
              ownerId: profile.ownerId,
              storeId,
              name: it.name,
              model: it.model,
              barcode: it.barcode,
              stock: it.quantity,
              minStock: 3,
              price: newSellPrice,
              cost: newCost,
              category: it.category || 'المحل',
              type: 'item',
              createdAt: serverTimestamp()
            });
          }
        }

        const currencyKey = (formData.currency || 'YER').toUpperCase();
        const balanceField =
          currencyKey === 'USD' ? 'balanceUSD' : currencyKey === 'SAR' ? 'balanceSAR' : 'balance';
        const isBank = formData.paymentMethod === 'transfer';
        const targetVaultId = formData.selectedVaultId || (isBank ? 'v2' : 'v1');
        const targetVaultName = isBank ? 'حساب البنك والشبكات المالي' : 'صندوق النقد الرئيسي (الكاش)';

        const transRef = doc(collection(db, 'transactions'));
        batch.set(transRef, {
          ownerId: profile.ownerId,
          storeId,
          shopId: storeId,
          type: 'expense',
          amount: totalAmount,
          currency: currencyKey,
          exchangeRate: currentExchangeRate,
          boxId: targetVaultId,
          category: 'inventory_purchase',
          description: `شراء سريع (${effectiveInvoiceItems.length} أصناف): ${effectiveInvoiceItems
            .map((i) => `${i.name} (×${i.quantity})`)
            .join(' + ')}`,
          createdAt: serverTimestamp()
        });

        if (formData.paymentMethod !== 'debt' && totalAmount > 0) {
          batch.set(doc(db, 'stores', storeId, 'vaults', targetVaultId), {
            id: targetVaultId,
            name: targetVaultName,
            type: isBank ? 'bank' : 'cash',
            [balanceField]: increment(-totalAmount),
            ownerId: profile.ownerId,
            storeId,
            updatedAt: serverTimestamp()
          }, { merge: true });

          batch.set(doc(db, 'vaults', `${profile.ownerId}-${targetVaultId}`), {
            id: targetVaultId,
            name: targetVaultName,
            type: isBank ? 'bank' : 'cash',
            [balanceField]: increment(-totalAmount),
            ownerId: profile.ownerId,
            storeId,
            updatedAt: serverTimestamp()
          }, { merge: true });
        } else if (formData.paymentMethod === 'debt' && totalAmount > 0 && formData.customerName.trim()) {
          const cleanSupName = formData.customerName.trim();
          const matchedSupplier = suppliers.find(
            (s) =>
              s.name.trim().toLowerCase() === cleanSupName.toLowerCase() ||
              (formData.customerPhone && s.phone === formData.customerPhone)
          );
          if (matchedSupplier) {
            batch.update(doc(db, 'suppliers', matchedSupplier.id), {
              debt: increment(totalAmount),
              updatedAt: serverTimestamp()
            });
          } else {
            const newSupRef = doc(collection(db, 'suppliers'));
            batch.set(newSupRef, {
              id: newSupRef.id,
              ownerId: profile.ownerId,
              storeId,
              name: cleanSupName,
              phone: formData.customerPhone || '',
              address: '',
              debt: totalAmount,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            });
          }
        }

        await batch.commit();

        try {
          await postPurchaseToGL(
            profile.ownerId,
            {
              id: `QPUR-${Date.now().toString().slice(-6)}`,
              total: totalAmount,
              paymentMethod: formData.paymentMethod as any,
              currency: formData.currency as any,
              exchangeRate: currentExchangeRate,
              supplierName: formData.customerName || 'تاجر مورد عام',
              description: `شراء سريع (${effectiveInvoiceItems.length} أصناف) من ${formData.customerName || 'مورد عام'}`
            },
            { storeId, skipVaultSync: true }
          );
        } catch (glErr) {
          console.warn('Quick purchase GL notice:', glErr);
        }

        const savedPurchasePayload = buildInvoicePrintPayload(undefined, transRef.id.slice(-6).toUpperCase());
        if (shouldPrintAfter || shopSettings?.enableAutoPrint) {
          printVoucherReceipt(savedPurchasePayload);
        }
        setCompletedReceipt(savedPurchasePayload);
      }

      if (shopSettings?.enableAudioUI) audioService.playSuccess();
    } catch (error) {
      if (shopSettings?.enableAudioUI) audioService.playError();
      console.error('QuickInventoryForm Error:', error);
      showToast('حدث خطأ أثناء حفظ الفاتورة، يرجى المحاولة مرة أخرى', 'error');
    } finally {
      setLoading(false);
    }
  };

  if (completedReceipt) {
    return (
      <CompletedVoucherView
        payload={completedReceipt}
        successTitle={type === 'sale' ? 'تم اعتماد وحفظ فاتورة المبيع بنجاح' : 'تم اعتماد وحفظ فاتورة الشراء بنجاح'}
        onNew={() => {
          setCompletedReceipt(null);
          setInvoiceItems([]);
          setShowReservationBox(false);
          setReservationDeposit('');
          setFormData((prev) => ({
            ...prev,
            barcode: '',
            quantity: '1',
            price: '',
            itemName: '',
            deviceModel: '',
            discount: '0',
            notes: ''
          }));
        }}
        onClose={onSuccess}
      />
    );
  }

  if (type === 'purchase' && purchaseModeView === 'direct_merchant') {
    return (
      <div className="space-y-3 w-full max-w-full overflow-x-hidden text-right" dir="rtl">
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#131926] border border-[#d4af37]/40">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-[#f5d77f]">⚡ نمط سند المشتريات:</span>
            <button
              type="button"
              onClick={() => setPurchaseModeView('direct_merchant')}
              className="px-3 py-1.5 rounded-xl bg-[#d4af37] text-slate-950 font-black text-xs cursor-pointer shadow"
            >
              📦 فاتورة مشتريات مباشرة من تاجر (متعددة الأصناف)
            </button>
            <button
              type="button"
              onClick={() => setPurchaseModeView('quick_simple')}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
            >
              🛒 إدخال شراء سريع مبسط
            </button>
          </div>
        </div>
        <DirectMerchantPurchaseVoucherModal
          inlineMode
          isOpen
          profile={profile}
          onSuccess={onSuccess}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 w-full max-w-full overflow-x-hidden text-right text-xs select-none" dir="rtl">
      {type === 'purchase' && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#131926] border border-[#d4af37]/40">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-[#f5d77f]">⚡ نمط سند المشتريات:</span>
            <button
              type="button"
              onClick={() => setPurchaseModeView('direct_merchant')}
              className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-[#d4af37] text-[#f5d77f] hover:text-slate-950 border border-[#d4af37]/50 font-black text-xs cursor-pointer transition-all"
            >
              📦 فاتورة مشتريات مباشرة من تاجر (متعددة الأصناف)
            </button>
            <button
              type="button"
              onClick={() => setPurchaseModeView('quick_simple')}
              className="px-3 py-1.5 rounded-xl bg-[#d4af37] text-slate-950 font-black text-xs cursor-pointer shadow"
            >
              🛒 إدخال شراء سريع مبسط
            </button>
          </div>
        </div>
      )}
      {/* شريط التنبيهات الفوري */}
      {statusBanner && (
        <div
          className={`p-2.5 rounded-xl border font-black text-xs flex items-center justify-between gap-2 ${
            statusBanner.type === 'error'
              ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
              : statusBanner.type === 'info'
              ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
              : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-[10px] opacity-80 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* الشريط العلوي الموزون: العملة + الفواتير المعلقة */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-[#0b0f17] rounded-xl border border-[#d4af37]/40">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center text-[#f5d77f] shrink-0">
            <ShoppingCart size={16} />
          </div>
          <div className="min-w-0">
            <h4 className="font-black text-xs sm:text-sm text-white truncate">
              {type === 'sale' ? 'فاتورة مبيع فوري (متعددة الأصناف)' : 'فاتورة شراء وتوريد فوري'}
            </h4>
            <p className="text-[10px] text-amber-300 font-bold">
              الأصناف بالفاتورة: {effectiveInvoiceItems.length} صنف
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* زر استرجاع الفواتير المعلقة */}
          <button
            type="button"
            onClick={() => setShowHeldList((prev) => !prev)}
            className={`px-2.5 py-1.5 rounded-lg border text-[10px] font-black flex items-center gap-1 transition-colors cursor-pointer ${
              heldInvoices.length > 0
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : 'bg-slate-900 border-slate-700 text-slate-300'
            }`}
          >
            <RotateCcw size={12} />
            <span>المعلقة ({heldInvoices.length})</span>
          </button>

          {/* أزرار العملة بدون scale-105 لمنع أي تمدد أفقي */}
          <div className="flex items-center bg-slate-900 p-0.5 rounded-lg border border-slate-700">
            {['YER', 'SAR', 'USD'].map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => setFormData((prev) => ({ ...prev, currency: curr }))}
                className={`px-2 py-1 rounded-md font-black text-[10px] transition-colors cursor-pointer ${
                  formData.currency === curr
                    ? 'bg-[#d4af37] text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {curr === 'YER' ? 'ر.ي' : curr === 'SAR' ? 'ر.س' : 'USD'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* قائمة الفواتير المعلقة عند فتحها */}
      {showHeldList && (
        <div className="p-2.5 bg-[#0b0f17] rounded-xl border border-amber-500/50 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-[#f5d77f]">
              الفواتير المعلقة المحفوظة ({heldInvoices.length}):
            </span>
            <button
              type="button"
              onClick={() => setShowHeldList(false)}
              className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
            >
              إغلاق
            </button>
          </div>
          {heldInvoices.length === 0 ? (
            <p className="text-[11px] text-slate-400 font-bold text-center py-2">
              لا توجد فواتير معلقة حالياً. يمكنك تعليق أي فاتورة بزر "تعليق الفاتورة" بالأسفل.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
              {heldInvoices.map((h) => (
                <div
                  key={h.id}
                  className="p-2 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate">
                      {h.customerName} • <span className="text-amber-300">{h.items.length} أصناف</span>
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono">
                      #{h.id} • الساعة {h.createdAt}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreHeldInvoice(h)}
                    className="px-2.5 py-1 bg-[#d4af37] text-slate-950 font-black rounded-lg text-[10px] cursor-pointer shrink-0"
                  >
                    استرجاع للفاتورة
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          executeInvoiceTransaction({ isReservation: false, shouldPrintAfter: false });
        }}
        className="space-y-3 w-full max-w-full overflow-x-hidden"
      >
        {/* قسم إدخال وإضافة الأصناف للفاتورة */}
        <div className="p-3 bg-[#0b0f17] rounded-xl border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-[#f5d77f] flex items-center gap-1.5">
              <ShoppingBasket size={14} />
              <span>بيانات الصنف (أضف صنفاً أو أكثر لنفس الفاتورة)</span>
            </span>
            {discoverLoading && <Loader2 size={13} className="animate-spin text-[#f5d77f]" />}
          </div>

          {/* الباركود + اسم الصنف */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <div className="sm:col-span-5 space-y-1 min-w-0">
              <label className="block text-[11px] font-black text-slate-100 px-1">
                الباركود (مسح أو كتابة):
              </label>
              <div className="relative flex items-center">
                <input
                  type="text"
                  className="w-full p-2 pl-16 bg-[#131926] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none font-mono text-xs font-bold"
                  placeholder="امسح الباركود..."
                  value={formData.barcode}
                  onChange={(e) => handleBarcodeSearch(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setShowCamera(true)}
                  className="absolute left-1.5 top-1/2 -translate-y-1/2 px-2 py-1 bg-[#d4af37] hover:bg-amber-400 text-slate-950 rounded-lg text-[10px] font-black flex items-center gap-1 cursor-pointer"
                >
                  <Camera size={11} />
                  <span>كاميرا</span>
                </button>
              </div>
            </div>

            <div className="sm:col-span-7 space-y-1 min-w-0 relative">
              <label className="block text-[11px] font-black text-[#f5d77f] px-1">
                اسم الصنف أو المنتج *:
              </label>
              <input
                type="text"
                required={invoiceItems.length === 0}
                className="w-full p-2 bg-[#131926] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-xl outline-none font-black text-xs"
                value={formData.itemName}
                onChange={(e) => setFormData({ ...formData, itemName: e.target.value })}
                placeholder="ابحث عن منتج في المخزن أو اكتب اسمه..."
              />

              {/* اقتراحات المخزون الفورية */}
              {matchedSuggestions.length > 0 && (
                <div className="mt-1 bg-[#0f141e] border-2 border-[#d4af37] rounded-xl p-1.5 shadow-2xl space-y-1 z-30 max-h-44 overflow-y-auto">
                  <p className="text-[10px] font-black text-[#f5d77f] px-1">
                    🔍 أصناف مطابقة في المخزن (اضغط للاختيار):
                  </p>
                  {matchedSuggestions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => selectSuggestion(item)}
                      className="w-full flex items-center justify-between text-right p-2 rounded-lg hover:bg-[#d4af37]/20 bg-[#131926] transition-colors text-xs font-black text-white cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 pl-2">
                        <div className="truncate">{item.name}</div>
                        <div className="text-[10px] text-slate-300 font-bold">
                          المخزون: {item.stock} {item.model ? `• الموديل: ${item.model}` : ''}
                        </div>
                      </div>
                      <span className="font-mono font-black text-[#f5d77f] shrink-0">
                        {Number(type === 'sale' ? item.price : item.cost).toLocaleString()} {formData.currency}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* الكمية + السعر + زر إضافة الصنف للفاتورة */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end pt-1">
            {/* الكمية */}
            <div className="sm:col-span-4 space-y-1 min-w-0">
              <label className="block text-[11px] font-black text-slate-100 px-1">
                الكمية:
              </label>
              <div className="flex items-center gap-1 bg-[#131926] p-1 rounded-xl border border-slate-700">
                <button
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      quantity: Math.max(1, Number(prev.quantity) - 1).toString()
                    }))
                  }
                  className="w-7 h-7 bg-slate-800 hover:bg-[#d4af37] hover:text-slate-950 text-white rounded-lg flex items-center justify-center font-black text-sm cursor-pointer shrink-0"
                >
                  -
                </button>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="w-full min-w-0 bg-transparent text-center font-mono font-black text-sm text-white outline-none"
                  value={formData.quantity}
                  onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                />
                <button
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({
                      ...prev,
                      quantity: (Number(prev.quantity) + 1).toString()
                    }))
                  }
                  className="w-7 h-7 bg-slate-800 hover:bg-[#d4af37] hover:text-slate-950 text-white rounded-lg flex items-center justify-center font-black text-sm cursor-pointer shrink-0"
                >
                  +
                </button>
              </div>
            </div>

            {/* سعر الوحدة */}
            <div className="sm:col-span-4 space-y-1 min-w-0">
              <label className="block text-[11px] font-black text-[#f5d77f] px-1">
                {type === 'sale' ? 'سعر البيع للوحدة *:' : 'سعر الشراء للوحدة *:'}
              </label>
              <input
                type="number"
                step="0.01"
                required={invoiceItems.length === 0}
                placeholder="0.00"
                className="w-full p-2 bg-[#131926] text-[#f5d77f] placeholder:text-slate-500 border border-[#d4af37]/60 focus:border-[#d4af37] rounded-xl outline-none text-center font-mono font-black text-sm"
                value={formData.price}
                onChange={(e) => setFormData({ ...formData, price: e.target.value })}
              />
            </div>

            {/* زر إضافة الصنف لقائمة الفاتورة */}
            <div className="sm:col-span-4 min-w-0">
              <button
                type="button"
                onClick={handleAddItemToCart}
                className="w-full py-2.5 px-3 bg-amber-500/20 hover:bg-[#d4af37] text-[#f5d77f] hover:text-slate-950 border border-[#d4af37] rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-sm"
              >
                <Plus size={15} />
                <span>إضافة صنف للفاتورة +</span>
              </button>
            </div>
          </div>
        </div>

        {/* جدول الأصناف المضافة في نفس الفاتورة (متعدد الأصناف) */}
        {effectiveInvoiceItems.length > 0 && (
          <div className="p-2.5 bg-[#0b0f17] rounded-xl border border-[#d4af37]/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#f5d77f]">
                قائمة أصناف الفاتورة الحالية ({effectiveInvoiceItems.length}):
              </span>
              {invoiceItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setInvoiceItems([])}
                  className="text-[10px] font-bold text-rose-400 hover:underline cursor-pointer"
                >
                  تفريغ القائمة
                </button>
              )}
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
              {effectiveInvoiceItems.map((it, idx) => {
                const isDraft = it.lineId === 'current-draft-line';
                return (
                  <div
                    key={it.lineId}
                    className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${
                      isDraft
                        ? 'bg-[#131926]/90 border-dashed border-amber-500/40'
                        : 'bg-[#131926] border-slate-800'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="w-4 h-4 rounded bg-[#d4af37]/20 text-[#f5d77f] font-mono text-[10px] font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-black text-white text-xs truncate">{it.name}</span>
                        {isDraft && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 font-bold shrink-0">
                            قيد الإدخال
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-300 font-mono mt-0.5">
                        {it.quantity} × {Number(it.price).toLocaleString()} ={' '}
                        <strong className="text-emerald-400">
                          {Number(it.quantity * it.price).toLocaleString()} {formData.currency}
                        </strong>
                      </div>
                    </div>

                    {!isDraft && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleUpdateCartItemQty(it.lineId, -1)}
                          className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-white font-black text-xs flex items-center justify-center cursor-pointer"
                        >
                          -
                        </button>
                        <span className="px-1.5 font-mono font-black text-xs text-white">
                          {it.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateCartItemQty(it.lineId, 1)}
                          className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 text-white font-black text-xs flex items-center justify-center cursor-pointer"
                        >
                          +
                        </button>
                        <input
                          type="number"
                          value={it.price}
                          onChange={(e) => handleUpdateCartItemPrice(it.lineId, Number(e.target.value))}
                          className="w-16 p-1 bg-[#0b0f17] border border-slate-700 rounded text-center font-mono font-bold text-[11px] text-[#f5d77f]"
                          title="تعديل سعر الوحدة"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveCartItem(it.lineId)}
                          className="w-6 h-6 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-400 flex items-center justify-center cursor-pointer"
                          title="حذف الصنف من الفاتورة"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* قسم طريقة الدفع والعميل والخصم - بتصميم موزون وواضح العناوين */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* طريقة السداد والصندوق */}
          <div className="p-3 bg-[#0b0f17] rounded-xl border border-slate-800 space-y-2">
            <label className="block text-xs font-black text-[#f5d77f] flex items-center gap-1.5">
              <Wallet size={13} />
              <span>طريقة الدفع والسداد:</span>
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {[
                { id: 'cash', label: 'نقدي', icon: '💵' },
                { id: 'transfer', label: 'حوالة', icon: '💳' },
                { id: 'debt', label: 'آجل/دين', icon: '👤' }
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setFormData({ ...formData, paymentMethod: m.id })}
                  className={`flex flex-col items-center justify-center gap-0.5 py-2 rounded-xl border font-black text-[11px] transition-colors cursor-pointer ${
                    formData.paymentMethod === m.id
                      ? 'bg-[#d4af37] text-slate-950 border-[#d4af37]'
                      : 'bg-[#131926] border-slate-700 text-slate-200 hover:border-[#d4af37]/50'
                  }`}
                >
                  <span className="text-sm">{m.icon}</span>
                  <span>{m.label}</span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => setIsJAMPayOpen(true)}
                className="flex flex-col items-center justify-center gap-0.5 py-2 rounded-xl border border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-black text-[10px] cursor-pointer"
              >
                <span className="text-sm">📱</span>
                <span>JAM Pay</span>
              </button>
            </div>

            {formData.paymentMethod === 'transfer' && (
              <div className="space-y-1 pt-1">
                <label className="block text-[11px] font-black text-amber-300">
                  رقم الحوالة / المرجع البنكي *:
                </label>
                <input
                  type="text"
                  required
                  className="w-full p-2 bg-[#131926] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-lg outline-none font-mono font-bold text-xs text-center"
                  placeholder="أدخل رقم الحوالة..."
                  value={formData.transferRef}
                  onChange={(e) => setFormData({ ...formData, transferRef: e.target.value })}
                />
              </div>
            )}

            {(formData.paymentMethod === 'cash' || formData.paymentMethod === 'transfer') && (
              <div className="space-y-1 pt-1">
                <label className="block text-[11px] font-black text-slate-200">
                  الصندوق / الحساب المستهدف:
                </label>
                <select
                  className="w-full p-2 bg-[#131926] text-white border border-slate-700 focus:border-[#d4af37] rounded-lg outline-none font-bold text-[11px]"
                  value={formData.selectedVaultId}
                  onChange={(e) => setFormData({ ...formData, selectedVaultId: e.target.value })}
                >
                  <option value="">
                    {formData.paymentMethod === 'transfer'
                      ? '🏦 الحساب البنكي الرئيسي الافتراضي'
                      : '💵 صندوق الكاشير النقدي الافتراضي'}
                  </option>
                  {vaults.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.type === 'bank' ? '🏦' : '💵'} {v.name || 'صندوق'} (
                      {Number(v.balance || 0).toLocaleString()} {v.currency || 'YER'})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* العميل / المورد + أزرار البحث والاختيار والإضافة الفورية + الخصم + الملاحظات */}
          <div className="p-3 bg-[#0b0f17] rounded-xl border border-slate-800 space-y-2.5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <label className="text-xs font-black text-[#f5d77f] flex items-center gap-1.5">
                  <User size={13} />
                  <span>{type === 'sale' ? 'اسم العميل:' : 'اسم المورد:'}</span>
                </label>

                <div className="flex items-center gap-1.5 flex-wrap">
                  {/* زر البحث وإظهار عملاء المحل أو موردي المحل */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowPartyPicker((prev) => !prev);
                      setShowInlineAddParty(false);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[10px] font-black flex items-center gap-1 transition-all cursor-pointer ${
                      showPartyPicker
                        ? 'bg-[#d4af37] text-slate-950 border-[#d4af37]'
                        : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-[#f5d77f]'
                    }`}
                  >
                    <Search size={11} />
                    <span>
                      {type === 'sale'
                        ? `بحث / عملاء المحل (${customers.length})`
                        : `بحث / إظهار الموردين (${suppliers.length})`}
                    </span>
                    <ChevronDown size={11} className={`transition-transform ${showPartyPicker ? 'rotate-180' : ''}`} />
                  </button>

                  {/* زر إضافة عميل جديد أو مورد جديد */}
                  <button
                    type="button"
                    onClick={() => {
                      setShowInlineAddParty((prev) => !prev);
                      setShowPartyPicker(false);
                    }}
                    className={`px-2.5 py-1 rounded-lg border text-[10px] font-black flex items-center gap-1 transition-all cursor-pointer ${
                      showInlineAddParty
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                        : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300'
                    }`}
                  >
                    <UserPlus size={11} />
                    <span>{type === 'sale' ? '+ إضافة عميل جديد' : '+ إضافة مورد جديد'}</span>
                  </button>
                </div>
              </div>

              {/* حقل البحث والكتابة المباشرة للعميل أو المورد */}
              <div className="relative flex items-center">
                <Search size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder={
                    type === 'sale'
                      ? 'عميل نقدي (أو ابحث/اختر من عملاء المحل)...'
                      : 'مورد نقدي (أو ابحث/اختر من موردي المحل)...'
                  }
                  className="w-full pr-8 pl-8 py-2 bg-[#131926] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-lg outline-none font-bold text-xs"
                  value={formData.customerName}
                  onFocus={() => setShowPartyPicker(true)}
                  onChange={(e) => {
                    setFormData({ ...formData, customerName: e.target.value });
                    setPartySearchQuery(e.target.value);
                    setShowPartyPicker(true);
                  }}
                />
                {formData.customerName && (
                  <button
                    type="button"
                    onClick={() => {
                      setFormData({ ...formData, customerName: '', customerPhone: '' });
                      setPartySearchQuery('');
                    }}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-400 cursor-pointer"
                    title="مسح الاختيار"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {/* نافذة الإضافة الفورية لعميل جديد أو مورد جديد من داخل الفاتورة */}
              {showInlineAddParty && (
                <div className="p-2.5 bg-[#131926] border-2 border-emerald-500/50 rounded-xl space-y-2 animate-fadeIn">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-emerald-300 flex items-center gap-1">
                      <UserPlus size={13} />
                      <span>
                        {type === 'sale'
                          ? 'إضافة عميل جديد للمحل واعتماده في الفاتورة:'
                          : 'إضافة مورد جديد للمحل واعتماده في الفاتورة:'}
                      </span>
                    </span>
                    <div className="flex items-center gap-1.5">
                      {type === 'sale' && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowInlineAddParty(false);
                            setIsFullCustomerModalOpen(true);
                          }}
                          className="px-2 py-0.5 rounded bg-amber-500/20 text-[#f5d77f] border border-amber-500/40 text-[9px] font-black cursor-pointer"
                        >
                          نموذج عميل متكامل (B2B)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowInlineAddParty(false)}
                        className="text-slate-400 hover:text-white text-[10px] cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      placeholder={type === 'sale' ? 'اسم العميل بالكامل *' : 'اسم المورد / الشركة *'}
                      value={newPartyDraft.name}
                      onChange={(e) => setNewPartyDraft({ ...newPartyDraft, name: e.target.value })}
                      className="w-full p-2 bg-[#0b0f17] text-white border border-slate-700 focus:border-emerald-400 rounded-lg text-xs font-bold outline-none"
                    />
                    <input
                      type="tel"
                      placeholder="رقم الهاتف / الجوال (77xxxxxxx)"
                      value={newPartyDraft.phone}
                      onChange={(e) => setNewPartyDraft({ ...newPartyDraft, phone: e.target.value })}
                      className="w-full p-2 bg-[#0b0f17] text-white border border-slate-700 focus:border-emerald-400 rounded-lg text-xs font-mono font-bold outline-none"
                    />
                    <input
                      type="text"
                      placeholder={type === 'sale' ? 'اسم المحل أو العنوان (اختياري)' : 'الشركة أو العنوان (اختياري)'}
                      value={newPartyDraft.shopOrAddress}
                      onChange={(e) => setNewPartyDraft({ ...newPartyDraft, shopOrAddress: e.target.value })}
                      className="w-full p-2 bg-[#0b0f17] text-white border border-slate-700 focus:border-emerald-400 rounded-lg text-xs font-bold outline-none"
                    />
                    <input
                      type="number"
                      placeholder="رصيد/دين سابق إن وجد (0)"
                      value={newPartyDraft.initialDebt}
                      onChange={(e) => setNewPartyDraft({ ...newPartyDraft, initialDebt: e.target.value })}
                      className="w-full p-2 bg-[#0b0f17] text-white border border-slate-700 focus:border-emerald-400 rounded-lg text-xs font-mono font-bold outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={savingNewParty}
                    onClick={handleQuickCreateParty}
                    className="w-full py-2 bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow"
                  >
                    {savingNewParty ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                    <span>
                      {type === 'sale' ? 'حفظ العميل واختياره في الفاتورة' : 'حفظ المورد واختياره في الفاتورة'}
                    </span>
                  </button>
                </div>
              )}

              {/* قائمة البحث والاختيار من عملاء المحل أو موردي المحل */}
              {showPartyPicker && (
                <div className="p-2 bg-[#131926] border-2 border-[#d4af37] rounded-xl space-y-1.5 shadow-2xl max-h-52 overflow-y-auto z-30">
                  <div className="flex items-center justify-between px-1 pb-1 border-b border-slate-800">
                    <span className="text-[10px] font-black text-[#f5d77f]">
                      {type === 'sale'
                        ? `قائمة عملاء المحل (${activePartyList.length}):`
                        : `قائمة موردي المحل (${activePartyList.length}):`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPartyPicker(false)}
                      className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
                    >
                      إغلاق ✕
                    </button>
                  </div>

                  {/* خيار نقدي عابر */}
                  <button
                    type="button"
                    onClick={() => {
                      setFormData({ ...formData, customerName: '', customerPhone: '' });
                      setPartySearchQuery('');
                      setShowPartyPicker(false);
                    }}
                    className="w-full flex items-center justify-between p-2 rounded-lg bg-[#0b0f17] hover:bg-[#d4af37]/20 border border-slate-800 text-right text-xs font-black text-white cursor-pointer"
                  >
                    <span>{type === 'sale' ? '💵 عميل نقدي عابر (بدون حساب)' : '📦 مورد نقدي عام'}</span>
                    <span className="text-[10px] text-amber-300 font-bold">اختيار سريع</span>
                  </button>

                  {activePartyList.length === 0 ? (
                    <div className="p-3 text-center space-y-2">
                      <p className="text-[11px] text-slate-400 font-bold">
                        {type === 'sale' ? 'لا يوجد عميل مطابق للبحث' : 'لا يوجد مورد مطابق للبحث'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setNewPartyDraft((prev) => ({
                            ...prev,
                            name: formData.customerName || partySearchQuery
                          }));
                          setShowPartyPicker(false);
                          setShowInlineAddParty(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <UserPlus size={12} />
                        <span>
                          {type === 'sale'
                            ? `+ إضافة "${formData.customerName || 'عميل جديد'}" الآن`
                            : `+ إضافة "${formData.customerName || 'مورد جديد'}" الآن`}
                        </span>
                      </button>
                    </div>
                  ) : (
                    activePartyList.map((party: any) => (
                      <button
                        key={party.id}
                        type="button"
                        onClick={() => {
                          setFormData({
                            ...formData,
                            customerName: party.name || '',
                            customerPhone: party.phone || ''
                          });
                          setPartySearchQuery('');
                          setShowPartyPicker(false);
                        }}
                        className="w-full flex items-center justify-between p-2 rounded-lg bg-[#0b0f17] hover:bg-[#d4af37]/20 border border-slate-800/80 text-right transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 flex-1 pl-2">
                          <div className="font-black text-xs text-white truncate">
                            {party.name}
                            {(party.shopName || party.address) && (
                              <span className="text-[10px] text-slate-400 font-bold mr-1">
                                ({party.shopName || party.address})
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400 font-mono flex items-center gap-2 mt-0.5">
                            {party.phone && <span>📞 {party.phone}</span>}
                            {Number(party.debt || 0) > 0 && (
                              <span className="text-rose-400 font-bold">
                                الرصيد/الدين: {Number(party.debt).toLocaleString()}
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="text-[10px] font-black text-[#f5d77f] shrink-0">اختيار ✓</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="block text-[11px] font-black text-rose-300 flex items-center gap-1">
                  <Banknote size={12} />
                  <span>الخصم ({formData.currency}):</span>
                </label>
                <input
                  type="number"
                  className="w-full p-2 bg-[#131926] text-rose-400 placeholder:text-slate-500 border border-rose-500/40 focus:border-rose-400 rounded-lg outline-none font-mono font-black text-xs text-center"
                  placeholder="0"
                  value={formData.discount}
                  onChange={(e) => setFormData({ ...formData, discount: e.target.value })}
                />
              </div>

              <div className="space-y-1">
                <label className="block text-[11px] font-black text-slate-200">
                  ملاحظات الفاتورة:
                </label>
                <input
                  type="text"
                  className="w-full p-2 bg-[#131926] text-white placeholder:text-slate-500 border border-slate-700 focus:border-[#d4af37] rounded-lg outline-none font-bold text-xs"
                  placeholder="بيان أو ملاحظة..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                />
              </div>
            </div>
          </div>
        </div>

        {/* خيار الحجز بعربون عند تفعيله */}
        {showReservationBox && (
          <div className="p-3 bg-amber-500/10 rounded-xl border-2 border-amber-500/50 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-[#f5d77f] flex items-center gap-1.5">
                <BookmarkCheck size={15} />
                <span>تأكيد حجز الفاتورة للعميل (حجز بضاعة بعربون أو بدون عربون)</span>
              </span>
              <button
                type="button"
                onClick={() => setShowReservationBox(false)}
                className="text-[10px] text-slate-300 hover:text-white cursor-pointer"
              >
                إغلاق
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
              <div>
                <label className="block text-[11px] font-black text-white mb-1">
                  مبلغ العربون المستلم الآن ({formData.currency}):
                </label>
                <input
                  type="number"
                  placeholder="0 (اتركه 0 إذا كان حجز بدون عربون)"
                  value={reservationDeposit}
                  onChange={(e) => setReservationDeposit(e.target.value)}
                  className="w-full p-2 bg-[#0b0f17] text-amber-300 border border-amber-500/50 rounded-lg font-mono font-black text-center text-xs outline-none"
                />
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => executeInvoiceTransaction({ isReservation: true, shouldPrintAfter: true })}
                className="py-2.5 px-3 bg-gradient-to-r from-amber-500 to-[#d4af37] text-slate-950 font-black rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
              >
                <BookmarkCheck size={15} />
                <span>اعتماد الحجز وطباعة سند الحجز</span>
              </button>
            </div>
          </div>
        )}

        {/* ملخص الإجمالي وأزرار العمليات الشاملة (بيع، حجز، تعليق، طباعة، إرسال) */}
        <div className="p-3.5 bg-[#0b0f17] rounded-2xl border-2 border-[#d4af37]/50 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div>
              <span className="text-[11px] text-slate-300 font-black block">
                الصافي النهائي المستحق ({effectiveInvoiceItems.length} أصناف)
              </span>
              <div className="flex items-baseline gap-1.5 mt-0.5">
                <span className="text-2xl sm:text-3xl font-black text-[#f5d77f] font-mono tabular-nums">
                  {totalAmount.toLocaleString()}
                </span>
                <span className="text-xs font-black text-amber-300">{formData.currency}</span>
              </div>
            </div>

            {formData.currency !== 'YER' && (
              <div className="text-left bg-[#131926] px-3 py-1.5 rounded-xl border border-slate-800">
                <span className="text-[10px] text-slate-400 font-bold block">المعادل بالعملة</span>
                <span className="text-sm font-black font-mono text-white tabular-nums">
                  {(totalAmount / currentExchangeRate).toFixed(2)} {formData.currency}
                </span>
              </div>
            )}
          </div>

          {/* شريط أزرار الحجز والتعليق قبل الاعتماد النهائي (تظهر الطباعة والمشاركة بعد حفظ العملية) */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setShowReservationBox((prev) => !prev)}
              className="py-2 px-2 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-black rounded-xl text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <BookmarkCheck size={14} />
              <span>حجز الفاتورة</span>
            </button>

            <button
              type="button"
              onClick={handleHoldCurrentInvoice}
              className="py-2 px-2 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 font-black rounded-xl text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <PauseCircle size={14} />
              <span>تعليق / انتظار</span>
            </button>
          </div>

          {/* زر الاعتماد والحفظ النهائي (بعد الحفظ تظهر خيارات الطباعة والمشاركة مباشرة) */}
          <div>
            <button
              disabled={loading || effectiveInvoiceItems.length === 0}
              type="submit"
              className={`w-full py-3 px-4 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all shadow-lg cursor-pointer disabled:opacity-40 ${
                type === 'sale'
                  ? 'bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950'
                  : 'bg-gradient-to-r from-rose-500 to-rose-600 hover:from-rose-400 hover:to-rose-500 text-white'
              }`}
            >
              {loading ? (
                <Loader2 className="animate-spin" size={18} />
              ) : type === 'sale' ? (
                <ShoppingCart size={18} />
              ) : (
                <Package size={18} />
              )}
              <span>
                {type === 'sale'
                  ? `اعتماد وحفظ فاتورة البيع (${effectiveInvoiceItems.length})`
                  : `اعتماد وحفظ فاتورة الشراء (${effectiveInvoiceItems.length})`}
              </span>
            </button>
          </div>
        </div>
      </form>

      <JAMPayModal isOpen={isJAMPayOpen} onClose={() => setIsJAMPayOpen(false)} />

      <CustomerQuickAddModal
        isOpen={isFullCustomerModalOpen}
        onClose={() => setIsFullCustomerModalOpen(false)}
        profile={profile}
        defaultTier="retail"
        onCustomerCreated={(newCustomer) => {
          setCustomers((prev) => [newCustomer, ...prev.filter((c) => c.id !== newCustomer.id)]);
          setFormData((prev) => ({
            ...prev,
            customerName: newCustomer.name || '',
            customerPhone: newCustomer.phone || ''
          }));
          showToast(`✅ تمت إضافة العميل "${newCustomer.name}" واختياره في الفاتورة`, 'success');
        }}
      />

      {showCamera && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center z-[9999] p-4 text-right">
          <div className="bg-[#0f141e] border-2 border-[#d4af37] p-5 rounded-3xl max-w-md w-full space-y-4 shadow-2xl">
            <h4 className="text-white font-black text-base text-center">
              📷 قارئ الباركود الذكي بالكاميرا
            </h4>
            <div className="rounded-2xl overflow-hidden border border-slate-700 bg-black max-h-[280px]">
              <BarcodeScanner
                onScan={(code) => {
                  handleBarcodeSearch(code);
                  setShowCamera(false);
                }}
                onClose={() => setShowCamera(false)}
              />
            </div>
            <button
              type="button"
              onClick={() => setShowCamera(false)}
              className="w-full py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-black rounded-xl text-xs cursor-pointer"
            >
              إغلاق الكاميرا
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. Unified Debt & Customer Account Voucher Form (سند إدارة الديون والحسابات المدمج)
// ============================================================================
export function QuickDebtAccountVoucherForm({
  profile,
  customers = [],
  onSuccess,
  onOpenFullLedger
}: QuickFormProps & { customers?: any[]; onOpenFullLedger?: () => void }) {
  const [mode, setMode] = useState<'pay_debt' | 'add_debt' | 'new_account'>('pay_debt');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [creditLimit, setCreditLimit] = useState('500000');
  const [amount, setAmount] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [completedReceipt, setCompletedReceipt] = useState<VoucherPrintSharePayload | null>(null);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const buildPayload = (): VoucherPrintSharePayload => {
    const numAmount = Number(amount) || 0;
    const prevDebt = Number(selectedCustomer?.debt) || 0;
    const newDebt =
      mode === 'new_account'
        ? numAmount
        : mode === 'pay_debt'
        ? Math.max(0, prevDebt - numAmount)
        : prevDebt + numAmount;

    return {
      title:
        mode === 'pay_debt'
          ? 'سند قبض دفعة تسديد دين'
          : mode === 'add_debt'
          ? 'سند قيد دين آجل على حساب'
          : 'سند فتح حساب ذمة جديد',
      partyLabel: 'اسم العميل / الحساب',
      partyName: selectedCustomer?.name || customerName || 'غير محدد',
      partyPhone: selectedCustomer?.phone || customerPhone || '',
      fields: [
        { label: 'نوع القيد', value: mode === 'pay_debt' ? 'قبض تسديد ذمة' : mode === 'add_debt' ? 'إضافة دين جديد' : 'فتح حساب جديد' },
        { label: 'الرصيد السابق', value: `${prevDebt.toLocaleString()} ر.ي` },
        { label: 'الرصيد المتبقي بعد السند', value: `${newDebt.toLocaleString()} ر.ي` }
      ],
      totalAmount: numAmount,
      remainingAmount: newDebt,
      currency: 'ر.ي',
      notes
    };
  };

  const handlePrint = () => {
    printVoucherReceipt(buildPayload());
  };

  const handleShare = async () => {
    const res = await shareVoucherReceipt(buildPayload(), 'whatsapp');
    setShareMsg(res.message);
    setTimeout(() => setShareMsg(null), 2500);
  };

  const handleSubmit = async (e: React.FormEvent, shouldPrintAfter = false) => {
    if (e) e.preventDefault();
    if (!profile?.ownerId) return;
    setLoading(true);
    try {
      const numAmount = Number(amount) || 0;
      const storeId = (profile as any)?.shopId || profile.storeId || profile.ownerId;
      if (mode === 'new_account') {
        if (!customerName.trim()) return;
        await addDoc(collection(db, 'customers'), {
          ownerId: profile.ownerId,
          storeId,
          shopId: storeId,
          name: customerName.trim(),
          phone: customerPhone.trim(),
          debt: numAmount,
          creditLimit: Number(creditLimit) || 500000,
          notes: notes || 'فتح حساب ذمة من السند الفوري',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } else {
        if (!selectedCustomer && !customerName.trim()) return;
        const delta = mode === 'pay_debt' ? -numAmount : numAmount;
        const batch = writeBatch(db);
        if (selectedCustomer) {
          batch.update(doc(db, 'customers', selectedCustomer.id), {
            debt: increment(delta),
            updatedAt: serverTimestamp()
          });
        }
        const txRef = doc(collection(db, 'transactions'));
        batch.set(txRef, {
          ownerId: profile.ownerId,
          storeId,
          shopId: storeId,
          type: mode === 'pay_debt' ? 'income' : 'expense',
          category: mode === 'pay_debt' ? 'سند قبض تسديد دين' : 'سند قيد دين آجل',
          amount: numAmount,
          boxId: 'v1',
          description: `${mode === 'pay_debt' ? 'قبض تسديد ذمة من' : 'قيد دين على'} العميل: ${
            selectedCustomer?.name || customerName
          } ${notes ? '- ' + notes : ''}`,
          createdAt: serverTimestamp()
        });
        // عند قبض دفعة تسديد دين نقدية يتم توريدها فوراً لصندوق النقد الرئيسي (v1)
        if (mode === 'pay_debt' && numAmount > 0) {
          batch.set(doc(db, 'stores', storeId, 'vaults', 'v1'), {
            id: 'v1',
            name: 'صندوق النقد الرئيسي (الكاش)',
            type: 'cash',
            balance: increment(numAmount),
            ownerId: profile.ownerId,
            storeId,
            updatedAt: serverTimestamp()
          }, { merge: true });
          batch.set(doc(db, 'vaults', `${profile.ownerId}-v1`), {
            id: 'v1',
            name: 'صندوق النقد الرئيسي (الكاش)',
            type: 'cash',
            balance: increment(numAmount),
            ownerId: profile.ownerId,
            storeId,
            updatedAt: serverTimestamp()
          }, { merge: true });
        }
        await batch.commit();
      }
      const savedPayload = buildPayload();
      if (shouldPrintAfter) {
        printVoucherReceipt(savedPayload);
      }
      audioService.playSuccess();
      setCompletedReceipt(savedPayload);
    } catch (err) {
      console.error(err);
      audioService.playError();
    } finally {
      setLoading(false);
    }
  };

  if (completedReceipt) {
    return (
      <CompletedVoucherView
        payload={completedReceipt}
        successTitle="تم اعتماد وترحيل سند الديون والحساب بنجاح"
        onNew={() => {
          setCompletedReceipt(null);
          setAmount('');
          setNotes('');
        }}
        onClose={onSuccess}
        extraButton={onOpenFullLedger ? { label: 'دفتر الديون', onClick: onOpenFullLedger } : undefined}
      />
    );
  }

  return (
    <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-3 text-xs w-full overflow-x-hidden">
      {shareMsg && (
        <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-black text-[11px] flex items-center gap-1.5">
          <Check size={14} />
          <span>{shareMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0b0f17] rounded-xl border border-slate-800">
        {[
          { id: 'pay_debt', label: 'سند قبض دين' },
          { id: 'add_debt', label: 'سند قيد دين' },
          { id: 'new_account', label: 'فتح حساب ذمة' }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMode(tab.id as any)}
            className={`py-2 px-1.5 rounded-lg font-black text-[11px] transition-all cursor-pointer ${
              mode === tab.id ? 'bg-[#d4af37] text-slate-950 shadow-sm' : 'text-slate-200 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {mode !== 'new_account' ? (
        <div className="space-y-1">
          <label className="block text-xs font-black text-[#f5d77f]">
            حساب العميل / التاجر المدين *:
          </label>
          <select
            required
            value={selectedCustomerId}
            onChange={(e) => setSelectedCustomerId(e.target.value)}
            className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-bold outline-none"
          >
            <option value="">-- اختر الحساب من القائمة المعتمدة --</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} (الدين الحالي: {Number(c.debt || 0).toLocaleString()} ر.ي)
              </option>
            ))}
          </select>
          {selectedCustomer && (
            <div className="flex justify-between items-center px-2.5 py-1.5 bg-[#0b0f17] rounded-lg border border-slate-800 text-[11px]">
              <span className="text-slate-200 font-bold">الرصيد السابق:</span>
              <span className="font-mono font-black text-rose-400">
                {Number(selectedCustomer.debt || 0).toLocaleString()} ر.ي
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-xs font-black text-[#f5d77f] mb-1">
              اسم الحساب / العميل *:
            </label>
            <input
              required
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="اسم العميل أو المحل"
              className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-bold outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-black text-white mb-1">
              رقم الهاتف:
            </label>
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="77xxxxxxx"
              className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-mono font-bold outline-none"
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <div className={mode === 'new_account' ? '' : 'col-span-2'}>
          <label className="block text-xs font-black text-[#f5d77f] mb-1">
            {mode === 'pay_debt'
              ? 'المبلغ المقبوض (ريال) *:'
              : mode === 'add_debt'
              ? 'مبلغ الدين المضاف *:'
              : 'الرصيد الافتتاحي (اختياري):'}
          </label>
          <input
            required={mode !== 'new_account'}
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="w-full p-2.5 bg-[#0b0f17] border border-[#d4af37]/60 focus:border-[#d4af37] rounded-xl text-[#f5d77f] font-mono font-black text-center text-base outline-none"
          />
        </div>
        {mode === 'new_account' && (
          <div>
            <label className="block text-xs font-black text-white mb-1">
              سقف الائتمان المسموح:
            </label>
            <input
              type="number"
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-mono font-bold text-center outline-none"
            />
          </div>
        )}
      </div>

      <div>
        <label className="block text-xs font-black text-white mb-1">
          البيان / ملاحظات السند:
        </label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="مقابل دفعة حساب / فاتورة آجلة..."
          className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-bold outline-none"
        />
      </div>

      <div className="pt-1 flex gap-2">
        <button
          disabled={loading}
          type="submit"
          className="flex-1 py-2.5 bg-gradient-to-r from-[#d4af37] to-amber-500 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
        >
          {loading ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />}
          <span>اعتماد وترحيل السند</span>
        </button>
        {onOpenFullLedger && (
          <button
            type="button"
            onClick={onOpenFullLedger}
            className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-[11px] cursor-pointer"
          >
            دفتر الديون
          </button>
        )}
      </div>
    </form>
  );
}

// ============================================================================
// 5. Unified Expense & Voucher Form (سند المصروفات والقبض والصرف الفوري)
// ============================================================================
export function QuickExpenseVoucherForm({
  profile,
  onSuccess,
  onOpenFullFinances
}: QuickFormProps & { onOpenFullFinances?: () => void }) {
  const [vType, setVType] = useState<'expense' | 'payment' | 'receipt'>('expense');
  const [category, setCategory] = useState('نثريات وضيافة');
  const [targetName, setTargetName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('YER');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [completedReceipt, setCompletedReceipt] = useState<VoucherPrintSharePayload | null>(null);

  const buildPayload = (): VoucherPrintSharePayload => {
    const numAmount = Number(amount) || 0;
    return {
      title:
        vType === 'expense'
          ? 'سند صرف مصروفات تشغيلية'
          : vType === 'payment'
          ? 'سند صرف نقدي'
          : 'سند قبض نقدي',
      partyLabel: vType === 'expense' ? 'بند المصروف' : vType === 'payment' ? 'المستفيد (يُصرف لـ)' : 'المودع (استلمنا من)',
      partyName: vType === 'expense' ? category : targetName || 'غير محدد',
      totalAmount: numAmount,
      paidAmount: numAmount,
      currency,
      notes
    };
  };

  const handlePrint = () => {
    printVoucherReceipt(buildPayload());
  };

  const handleShare = async () => {
    const res = await shareVoucherReceipt(buildPayload(), 'whatsapp');
    setShareMsg(res.message);
    setTimeout(() => setShareMsg(null), 2500);
  };

  const handleSubmit = async (e: React.FormEvent, shouldPrintAfter = false) => {
    if (e) e.preventDefault();
    if (!profile?.ownerId || !amount) return;
    setLoading(true);
    try {
      const numAmount = Number(amount) || 0;
      const storeId = (profile as any)?.shopId || profile.storeId || profile.ownerId;
      const currKey = (currency || 'YER').toUpperCase();
      const balanceField = currKey === 'USD' ? 'balanceUSD' : currKey === 'SAR' ? 'balanceSAR' : 'balance';
      const signedDelta = vType === 'receipt' ? numAmount : -numAmount;

      const batch = writeBatch(db);
      const txRef = doc(collection(db, 'transactions'));
      batch.set(txRef, {
        ownerId: profile.ownerId,
        storeId,
        shopId: storeId,
        type: vType === 'receipt' ? 'income' : 'expense',
        category:
          vType === 'expense' ? category : vType === 'payment' ? 'سند صرف نقدي' : 'سند قبض نقدي',
        amount: numAmount,
        currency: currKey,
        boxId: 'v1',
        description: `${
          vType === 'expense'
            ? `مصروف (${category})`
            : vType === 'payment'
            ? `سند صرف لـ ${targetName}`
            : `سند قبض من ${targetName}`
        } ${notes ? '- ' + notes : ''}`,
        createdAt: serverTimestamp()
      });

      if (numAmount > 0) {
        batch.set(doc(db, 'stores', storeId, 'vaults', 'v1'), {
          id: 'v1',
          name: 'صندوق النقد الرئيسي (الكاش)',
          type: 'cash',
          [balanceField]: increment(signedDelta),
          ownerId: profile.ownerId,
          storeId,
          updatedAt: serverTimestamp()
        }, { merge: true });
        batch.set(doc(db, 'vaults', `${profile.ownerId}-v1`), {
          id: 'v1',
          name: 'صندوق النقد الرئيسي (الكاش)',
          type: 'cash',
          [balanceField]: increment(signedDelta),
          ownerId: profile.ownerId,
          storeId,
          updatedAt: serverTimestamp()
        }, { merge: true });
      }
      await batch.commit();
      const savedPayload = { ...buildPayload(), voucherNo: txRef.id.slice(-6).toUpperCase() };
      if (shouldPrintAfter) {
        printVoucherReceipt(savedPayload);
      }
      audioService.playSuccess();
      setCompletedReceipt(savedPayload);
    } catch (err) {
      console.error(err);
      audioService.playError();
    } finally {
      setLoading(false);
    }
  };

  if (completedReceipt) {
    return (
      <CompletedVoucherView
        payload={completedReceipt}
        successTitle="تم حفظ وترحيل السند المالي بنجاح"
        onNew={() => {
          setCompletedReceipt(null);
          setAmount('');
          setNotes('');
          setTargetName('');
        }}
        onClose={onSuccess}
        extraButton={onOpenFullFinances ? { label: 'سجل المالية', onClick: onOpenFullFinances } : undefined}
      />
    );
  }

  return (
    <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-3 text-xs w-full overflow-x-hidden">
      {shareMsg && (
        <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-black text-[11px] flex items-center gap-1.5">
          <Check size={14} />
          <span>{shareMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0b0f17] rounded-xl border border-slate-800">
        {[
          { id: 'expense', label: 'سند مصروفات' },
          { id: 'payment', label: 'سند صرف نقدي' },
          { id: 'receipt', label: 'سند قبض نقدي' }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setVType(tab.id as any)}
            className={`py-2 px-1.5 rounded-lg font-black text-[11px] transition-all cursor-pointer ${
              vType === tab.id ? 'bg-[#d4af37] text-slate-950 shadow-sm' : 'text-slate-200 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {vType === 'expense' ? (
        <div>
          <label className="block text-xs font-black text-[#f5d77f] mb-1">
            تصنيف المصروف *:
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-bold outline-none"
          >
            <option value="نثريات وضيافة">نثريات وضيافة</option>
            <option value="إيجار المحل">إيجار المحل</option>
            <option value="فواتير كهرباء وإنترنت">فواتير كهرباء وإنترنت</option>
            <option value="رواتب وأجور">رواتب وأجور وسلف</option>
            <option value="نقل وشحن بضائع">نقل وشحن بضائع</option>
            <option value="مصروفات أخرى">مصروفات أخرى</option>
          </select>
        </div>
      ) : (
        <div>
          <label className="block text-xs font-black text-[#f5d77f] mb-1">
            {vType === 'payment' ? 'اسم المستفيد (يُصرف إلى السيد) *:' : 'اسم المودع (استلمنا من السيد) *:'}
          </label>
          <input
            required
            type="text"
            value={targetName}
            onChange={(e) => setTargetName(e.target.value)}
            placeholder="اكتب الاسم الكامل..."
            className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-bold outline-none"
          />
        </div>
      )}

      <div className="grid grid-cols-3 gap-2.5">
        <div className="col-span-2">
          <label className="block text-xs font-black text-[#f5d77f] mb-1">
            المبلغ المعتمد *:
          </label>
          <input
            required
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            className="w-full p-2.5 bg-[#0b0f17] border border-[#d4af37]/60 focus:border-[#d4af37] rounded-xl text-[#f5d77f] font-mono font-black text-center text-base outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-black text-white mb-1">
            العملة:
          </label>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-black text-center outline-none"
          >
            <option value="YER">ريال (YER)</option>
            <option value="SAR">سعودي (SAR)</option>
            <option value="USD">دولار (USD)</option>
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-black text-white mb-1">
          البيان / التفاصيل:
        </label>
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="وصف العملية..."
          className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-bold outline-none"
        />
      </div>

      <div className="pt-1 flex gap-2">
        <button
          disabled={loading}
          type="submit"
          className="flex-1 py-2.5 bg-gradient-to-r from-[#d4af37] to-amber-500 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
        >
          {loading ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />}
          <span>حفظ وترحيل السند</span>
        </button>
        {onOpenFullFinances && (
          <button
            type="button"
            onClick={onOpenFullFinances}
            className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-[11px] cursor-pointer"
          >
            سجل المالية
          </button>
        )}
      </div>
    </form>
  );
}

// ============================================================================
// 6. Quick SIM Card Sale / Activation Voucher (سند بيع وتفعيل شريحة فوري)
// ============================================================================
export function QuickSimSaleForm({
  profile,
  onSuccess,
  onOpenFullSims
}: QuickFormProps & { onOpenFullSims?: () => void }) {
  const [operator, setOperator] = useState('يمن موبايل');
  const [simType, setSimType] = useState<'new' | 'replace'>('new');
  const [buyerName, setBuyerName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [iccid, setIccid] = useState('');
  const [price, setPrice] = useState('3500');
  const [cost, setCost] = useState('2500');
  const [loading, setLoading] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [completedReceipt, setCompletedReceipt] = useState<VoucherPrintSharePayload | null>(null);

  const buildPayload = (): VoucherPrintSharePayload => {
    const numPrice = Number(price) || 0;
    return {
      title: `سند بيع وتفعيل شريحة (${operator})`,
      partyLabel: 'اسم المشترك',
      partyName: buyerName || 'مشترك جديد',
      partyPhone: phoneNumber,
      fields: [
        { label: 'شركة الاتصالات', value: operator },
        { label: 'نوع الشريحة', value: simType === 'new' ? 'شريحة رقم جديد' : 'شريحة بدل فاقد' },
        { label: 'رقم الهاتف المفعل', value: phoneNumber || '-' },
        { label: 'الرقم التسلسلي ICCID', value: iccid || '-' }
      ],
      totalAmount: numPrice,
      paidAmount: numPrice,
      currency: 'ر.ي'
    };
  };

  const handlePrint = () => {
    printVoucherReceipt(buildPayload());
  };

  const handleShare = async () => {
    const res = await shareVoucherReceipt(buildPayload(), 'whatsapp');
    setShareMsg(res.message);
    setTimeout(() => setShareMsg(null), 2500);
  };

  const handleSubmit = async (e: React.FormEvent, shouldPrintAfter = false) => {
    if (e) e.preventDefault();
    if (!profile?.ownerId || !buyerName) return;
    setLoading(true);
    try {
      const numPrice = Number(price) || 0;
      const numCost = Number(cost) || 0;
      const storeId = (profile as any)?.shopId || profile.storeId || profile.ownerId;
      const batch = writeBatch(db);
      const simRef = doc(collection(db, 'simCards'));
      batch.set(simRef, {
        ownerId: profile.ownerId,
        storeId,
        shopId: storeId,
        operator,
        type: simType,
        buyerName,
        phoneNumber,
        iccid,
        price: numPrice,
        cost: numCost,
        profit: numPrice - numCost,
        status: 'sold',
        createdAt: serverTimestamp()
      });
      const txRef = doc(collection(db, 'transactions'));
      batch.set(txRef, {
        ownerId: profile.ownerId,
        storeId,
        shopId: storeId,
        type: 'income',
        category: 'مبيعات شرائح',
        amount: numPrice,
        boxId: 'v1',
        description: `بيع شريحة ${operator} (${simType === 'new' ? 'جديد' : 'بدل فاقد'}) رقم ${phoneNumber} للعميل ${buyerName}`,
        createdAt: serverTimestamp()
      });
      if (numPrice > 0) {
        batch.set(doc(db, 'stores', storeId, 'vaults', 'v1'), {
          id: 'v1',
          name: 'صندوق النقد الرئيسي (الكاش)',
          type: 'cash',
          balance: increment(numPrice),
          ownerId: profile.ownerId,
          storeId,
          updatedAt: serverTimestamp()
        }, { merge: true });
        batch.set(doc(db, 'vaults', `${profile.ownerId}-v1`), {
          id: 'v1',
          name: 'صندوق النقد الرئيسي (الكاش)',
          type: 'cash',
          balance: increment(numPrice),
          ownerId: profile.ownerId,
          storeId,
          updatedAt: serverTimestamp()
        }, { merge: true });
      }
      await batch.commit();
      const savedPayload = { ...buildPayload(), voucherNo: simRef.id.slice(-6).toUpperCase() };
      if (shouldPrintAfter) {
        printVoucherReceipt(savedPayload);
      }
      audioService.playSuccess();
      setCompletedReceipt(savedPayload);
    } catch (err) {
      console.error(err);
      audioService.playError();
    } finally {
      setLoading(false);
    }
  };

  if (completedReceipt) {
    return (
      <CompletedVoucherView
        payload={completedReceipt}
        successTitle="تم اعتماد سند الشريحة بنجاح"
        onNew={() => {
          setCompletedReceipt(null);
          setBuyerName('');
          setPhoneNumber('');
          setIccid('');
        }}
        onClose={onSuccess}
        extraButton={onOpenFullSims ? { label: 'سجل الشرائح', onClick: onOpenFullSims } : undefined}
      />
    );
  }

  return (
    <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-3 text-xs w-full overflow-x-hidden">
      {shareMsg && (
        <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-black text-[11px] flex items-center gap-1.5">
          <Check size={14} />
          <span>{shareMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-4 gap-1.5 p-1 bg-[#0b0f17] rounded-xl border border-slate-800">
        {['يمن موبايل', 'سبأفون', 'YOU', 'واي'].map((op) => (
          <button
            key={op}
            type="button"
            onClick={() => setOperator(op)}
            className={`py-2 px-1 rounded-lg font-black text-[11px] transition-all cursor-pointer ${
              operator === op ? 'bg-[#d4af37] text-slate-950 shadow-sm' : 'text-slate-200 hover:text-white'
            }`}
          >
            {op}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setSimType('new')}
          className={`py-2 rounded-xl border font-black text-[11px] cursor-pointer ${
            simType === 'new'
              ? 'bg-purple-500/20 border-purple-400 text-purple-200'
              : 'bg-[#0b0f17] border-slate-800 text-slate-300'
          }`}
        >
          شريحة رقم جديد
        </button>
        <button
          type="button"
          onClick={() => setSimType('replace')}
          className={`py-2 rounded-xl border font-black text-[11px] cursor-pointer ${
            simType === 'replace'
              ? 'bg-amber-500/20 border-amber-400 text-amber-200'
              : 'bg-[#0b0f17] border-slate-800 text-slate-300'
          }`}
        >
          شريحة بدل فاقد
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div>
          <label className="block text-xs font-black text-[#f5d77f] mb-1">
            اسم المشترك / العميل *:
          </label>
          <input
            required
            type="text"
            value={buyerName}
            onChange={(e) => setBuyerName(e.target.value)}
            placeholder="الاسم الرباعي للمشترك"
            className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-bold outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-black text-[#f5d77f] mb-1">
            رقم الهاتف المفعل *:
          </label>
          <input
            required
            type="tel"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="77xxxxxxx"
            className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-mono font-bold outline-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div>
          <label className="block text-xs font-black text-white mb-1">
            الرقم التسلسلي ICCID:
          </label>
          <input
            type="text"
            value={iccid}
            onChange={(e) => setIccid(e.target.value)}
            placeholder="89967..."
            className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-mono text-[11px] outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-black text-slate-200 mb-1">
            التكلفة:
          </label>
          <input
            type="number"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-mono font-bold text-center outline-none"
          />
        </div>
        <div>
          <label className="block text-xs font-black text-[#f5d77f] mb-1">
            سعر البيع *:
          </label>
          <input
            required
            type="number"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full p-2.5 bg-[#0b0f17] border border-[#d4af37]/60 focus:border-[#d4af37] rounded-xl text-[#f5d77f] font-mono font-black text-center outline-none"
          />
        </div>
      </div>

      <div className="pt-1 flex gap-2">
        <button
          disabled={loading}
          type="submit"
          className="flex-1 py-2.5 bg-gradient-to-r from-[#d4af37] to-amber-500 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
        >
          {loading ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />}
          <span>اعتماد سند الشريحة</span>
        </button>
        {onOpenFullSims && (
          <button
            type="button"
            onClick={onOpenFullSims}
            className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-[11px] cursor-pointer"
          >
            سجل الشرائح
          </button>
        )}
      </div>
    </form>
  );
}

// ============================================================================
// 7. Unified Commission Voucher Form (سند قيد وصرف العمولات الفوري)
// ============================================================================
export function QuickCommissionVoucherForm({
  profile,
  employees = [],
  onSuccess,
  onOpenFullCommissions
}: QuickFormProps & { employees?: any[]; onOpenFullCommissions?: () => void }) {
  const [commMode, setCommMode] = useState<'payout' | 'accrue'>('payout');
  const [beneficiaryName, setBeneficiaryName] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [shareMsg, setShareMsg] = useState<string | null>(null);
  const [completedReceipt, setCompletedReceipt] = useState<VoucherPrintSharePayload | null>(null);

  const buildPayload = (): VoucherPrintSharePayload => {
    const numAmount = Number(amount) || 0;
    return {
      title: commMode === 'payout' ? 'سند صرف وتسليم عمولة' : 'سند قيد عمولة مستحقة',
      partyLabel: 'اسم المستفيد / المندوب',
      partyName: beneficiaryName || 'غير محدد',
      totalAmount: numAmount,
      paidAmount: commMode === 'payout' ? numAmount : 0,
      remainingAmount: commMode === 'accrue' ? numAmount : 0,
      currency: 'ر.ي',
      notes: reason
    };
  };

  const handlePrint = () => {
    printVoucherReceipt(buildPayload());
  };

  const handleShare = async () => {
    const res = await shareVoucherReceipt(buildPayload(), 'whatsapp');
    setShareMsg(res.message);
    setTimeout(() => setShareMsg(null), 2500);
  };

  const handleSubmit = async (e: React.FormEvent, shouldPrintAfter = false) => {
    if (e) e.preventDefault();
    if (!profile?.ownerId || !amount) return;
    setLoading(true);
    try {
      const numAmount = Number(amount) || 0;
      const storeId = (profile as any)?.shopId || profile.storeId || profile.ownerId;
      const batch = writeBatch(db);
      const txRef = doc(collection(db, 'transactions'));
      batch.set(txRef, {
        ownerId: profile.ownerId,
        storeId,
        shopId: storeId,
        type: 'expense',
        category: commMode === 'payout' ? 'صرف عمولة' : 'استحقاق عمولة',
        amount: numAmount,
        boxId: 'v1',
        description: `${
          commMode === 'payout' ? 'سند صرف عمولة للمستفيد' : 'سند قيد عمولة مستحقة لـ'
        }: ${beneficiaryName} ${reason ? '- ' + reason : ''}`,
        createdAt: serverTimestamp()
      });
      if (commMode === 'payout' && numAmount > 0) {
        batch.set(doc(db, 'stores', storeId, 'vaults', 'v1'), {
          id: 'v1',
          name: 'صندوق النقد الرئيسي (الكاش)',
          type: 'cash',
          balance: increment(-numAmount),
          ownerId: profile.ownerId,
          storeId,
          updatedAt: serverTimestamp()
        }, { merge: true });
        batch.set(doc(db, 'vaults', `${profile.ownerId}-v1`), {
          id: 'v1',
          name: 'صندوق النقد الرئيسي (الكاش)',
          type: 'cash',
          balance: increment(-numAmount),
          ownerId: profile.ownerId,
          storeId,
          updatedAt: serverTimestamp()
        }, { merge: true });
      }
      await batch.commit();
      const savedPayload = { ...buildPayload(), voucherNo: txRef.id.slice(-6).toUpperCase() };
      if (shouldPrintAfter) {
        printVoucherReceipt(savedPayload);
      }
      audioService.playSuccess();
      setCompletedReceipt(savedPayload);
    } catch (err) {
      console.error(err);
      audioService.playError();
    } finally {
      setLoading(false);
    }
  };

  if (completedReceipt) {
    return (
      <CompletedVoucherView
        payload={completedReceipt}
        successTitle="تم اعتماد وترحيل سند العمولة بنجاح"
        onNew={() => {
          setCompletedReceipt(null);
          setBeneficiaryName('');
          setAmount('');
          setReason('');
        }}
        onClose={onSuccess}
        extraButton={onOpenFullCommissions ? { label: 'سجل العمولات', onClick: onOpenFullCommissions } : undefined}
      />
    );
  }

  return (
    <form onSubmit={(e) => handleSubmit(e, false)} className="space-y-3 text-xs w-full overflow-x-hidden">
      {shareMsg && (
        <div className="p-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-black text-[11px] flex items-center gap-1.5">
          <Check size={14} />
          <span>{shareMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0b0f17] rounded-xl border border-slate-800">
        <button
          type="button"
          onClick={() => setCommMode('payout')}
          className={`py-2 px-2 rounded-lg font-black text-[11px] transition-all cursor-pointer ${
            commMode === 'payout' ? 'bg-[#d4af37] text-slate-950 shadow-sm' : 'text-slate-200 hover:text-white'
          }`}
        >
          سند صرف وتسليم عمولة
        </button>
        <button
          type="button"
          onClick={() => setCommMode('accrue')}
          className={`py-2 px-2 rounded-lg font-black text-[11px] transition-all cursor-pointer ${
            commMode === 'accrue' ? 'bg-[#d4af37] text-slate-950 shadow-sm' : 'text-slate-200 hover:text-white'
          }`}
        >
          سند قيد عمولة مستحقة
        </button>
      </div>

      <div>
        <label className="block text-xs font-black text-[#f5d77f] mb-1">
          اسم المندوب / الموظف / التاجر المستفيد *:
        </label>
        <input
          required
          type="text"
          list="comm-beneficiaries"
          value={beneficiaryName}
          onChange={(e) => setBeneficiaryName(e.target.value)}
          placeholder="اختر أو اكتب اسم المستفيد..."
          className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-bold outline-none"
        />
        <datalist id="comm-beneficiaries">
          {employees.map((e: any) => (
            <option key={e.id || e.uid} value={e.name} />
          ))}
        </datalist>
      </div>

      <div>
        <label className="block text-xs font-black text-[#f5d77f] mb-1">
          مبلغ العمولة (ريال) *:
        </label>
        <input
          required
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.00"
          className="w-full p-2.5 bg-[#0b0f17] border border-[#d4af37]/60 focus:border-[#d4af37] rounded-xl text-[#f5d77f] font-mono font-black text-center text-base outline-none"
        />
      </div>

      <div>
        <label className="block text-xs font-black text-white mb-1">
          البيان / سبب العمولة:
        </label>
        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="مثال: عمولة مبيعات جملة / تفعيل حسابات..."
          className="w-full p-2.5 bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] rounded-xl text-white font-bold outline-none"
        />
      </div>

      <div className="pt-1 flex gap-2">
        <button
          disabled={loading}
          type="submit"
          className="flex-1 py-2.5 bg-gradient-to-r from-[#d4af37] to-amber-500 text-slate-950 font-black rounded-xl text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
        >
          {loading ? <Loader2 className="animate-spin" size={15} /> : <Save size={15} />}
          <span>اعتماد سند العمولة</span>
        </button>
        {onOpenFullCommissions && (
          <button
            type="button"
            onClick={onOpenFullCommissions}
            className="px-3 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-xl text-[11px] cursor-pointer"
          >
            سجل العمولات
          </button>
        )}
      </div>
    </form>
  );
}

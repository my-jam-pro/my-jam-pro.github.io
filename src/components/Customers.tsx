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
  MessageCircle,
  Bell,
  Send,
  Printer,
  Crown,
  Lock,
  Unlock,
  ShieldAlert,
  Building2,
  Sparkles,
  ShieldCheck,
  CreditCard,
  WifiOff,
  RefreshCw,
  ExternalLink,
  Loader2,
  TrendingUp,
  TrendingDown,
  FileText,
  Settings as SettingsIcon,
  Share2,
  Smartphone
} from 'lucide-react';
import { collection, addDoc, onSnapshot, query, orderBy, updateDoc, doc, deleteDoc, setDoc, increment, serverTimestamp, where, getDoc, getDocs, Timestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Customer, UserProfile, VipClient } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { sendSMS, sendWhatsApp, templates, parseTemplate } from '../services/smsService';
import { printReceipt } from '../services/printService';
import { accountingService } from '../services/accountingService';
import { unifiedNotificationService } from '../services/UnifiedNotificationService';
import { format } from 'date-fns';
import { ar } from 'date-fns/locale';
import ConfirmModal from './ConfirmModal';
import MessageModal from './MessageModal';
import VipActivationModal from './VipActivationModal';
import B2BInvitationModal from './B2BInvitationModal';
import { UniversalReportButton } from './UniversalReportButton';
import { UniversalReportPayload } from '../services/UniversalReportService';
import { b2bOnboardingService } from '../services/b2bOnboardingService';
import { smartCommerceService } from '../services/smartCommerceService';
import { DebtCollectionHub } from './DebtCollectionHub';
import { MessageSquare } from 'lucide-react';
import { safeDeleteCustomer } from '../services/safeDeletionService';
import SendToStoreProButton from './SendToStoreProButton';
import { sendManualVoucherToStorePro } from '../services/electronicVoucherService';
import { InstantCacheService } from '../services/instantCacheService';
import { ImportFromContactsButton } from './ImportFromContactsButton';
import { employeeDebtGuardService } from '../services/employeeDebtGuardService';
import { isRetailOnlyProfile } from '../utils/merchantTierPolicy';
import { StoreQueueEngine } from '../services/StoreQueueEngine';
import { unifiedOfflineStoreEngine } from '../services/UnifiedOfflineStoreEngine';
import CustomerDeviceLedgerModal from './maintenance/CustomerDeviceLedgerModal';

interface CustomersProps {
  profile: UserProfile | null;
}

export default function Customers({ profile }: CustomersProps) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [selectedCustomerForDeviceLedger, setSelectedCustomerForDeviceLedger] = useState<Customer | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [notificationChoice, setNotificationChoice] = useState<{
    customer: Customer | { name: string; phone: string };
    message: string;
  } | null>(null);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 6;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm]);

  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [selectedCustomerForPayment, setSelectedCustomerForPayment] = useState<Customer | null>(null);
  const [paymentAmount, setPaymentAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank'>('cash');
  const [selectedSubWalletId, setSelectedSubWalletId] = useState<string>('AL_KURIMI');
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const updateBoxBalance = async (boxId: string, amountChange: number) => {
    if (!profile?.ownerId || !boxId) return;
    try {
      const safeChange = Number(amountChange) || 0;
      const bankRef = doc(db, 'bank_accounts', boxId);
      const bankSnap = await getDoc(bankRef);
      if (bankSnap.exists()) {
        await updateDoc(bankRef, {
          balance: increment(safeChange),
          updatedAt: serverTimestamp()
        });
        return;
      }

      const customRef = doc(db, 'stores', profile.ownerId, 'customBoxes', boxId);
      const customSnap = await getDoc(customRef);
      if (customSnap.exists()) {
        await updateDoc(customRef, {
          balance: increment(safeChange),
          updatedAt: serverTimestamp()
        });
      } else {
        await setDoc(customRef, {
          id: boxId,
          boxName: boxId === 'CASH_BOX' ? 'صندوق النقد الرئيسي (الكاش)' : boxId,
          type: boxId === 'CASH_BOX' ? 'cash' : 'bank',
          balance: increment(safeChange),
          ownerId: profile.ownerId,
          updatedAt: serverTimestamp()
        }, { merge: true });
      }
    } catch (err) {
      console.error('Error updating vault balance from customers invoice:', err);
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
  const [isDebtCollectionOpen, setIsDebtCollectionOpen] = useState(false);
  const [isBulkNotifyOpen, setIsBulkNotifyOpen] = useState(false);
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [selectedCustomerForHistory, setSelectedCustomerForHistory] = useState<Customer | null>(null);
  const [customerSales, setCustomerSales] = useState<any[]>([]);
  const [shopSettings, setShopSettings] = useState<any>(null);
  const [customerTab, setCustomerTab] = useState<'all' | 'active' | 'debtors' | 'blocked' | 'vip'>('all');
  const [vipClients, setVipClients] = useState<VipClient[]>([]);
  const [loadingVip, setLoadingVip] = useState(false);

  // 1. Credit Limit Management (رفع/خفض السقف)
  const [isCreditLimitModalOpen, setIsCreditLimitModalOpen] = useState(false);
  const [selectedCustomerForCreditLimit, setSelectedCustomerForCreditLimit] = useState<Customer | null>(null);
  const [creditLimitInput, setCreditLimitInput] = useState<number>(100000);
  const [isUpdatingCreditLimit, setIsUpdatingCreditLimit] = useState(false);

  // 2. Statement of Account (كشف حساب العميل)
  const [isStatementModalOpen, setIsStatementModalOpen] = useState(false);
  const [selectedCustomerForStatement, setSelectedCustomerForStatement] = useState<Customer | null>(null);
  const [statementInvoices, setStatementInvoices] = useState<any[]>([]);
  const [loadingStatement, setLoadingStatement] = useState(false);

  const openAccountStatement = async (cust: Customer) => {
    setSelectedCustomerForStatement(cust);
    setIsStatementModalOpen(true);
    setLoadingStatement(true);
    try {
      const qSales = query(
        collection(db, 'sales'),
        where('customerId', '==', cust.id)
      );
      const snapSales = await getDocs(qSales);
      const salesDocs = snapSales.docs.map(d => ({ id: d.id, ...d.data() }));

      // Also fetch debt repayment transactions so customer statement reflects all payments
      let paymentDocs: any[] = [];
      if (profile?.ownerId) {
        try {
          const qTx = query(
            collection(db, 'transactions'),
            where('ownerId', '==', profile.ownerId),
            where('category', '==', 'debt_repayment')
          );
          const snapTx = await getDocs(qTx);
          paymentDocs = snapTx.docs
            .map(d => ({ id: d.id, ...d.data() }))
            .filter((tx: any) => tx.customerId === cust.id || (tx.description && tx.description.includes(cust.name)))
            .map((tx: any) => ({
              id: tx.id,
              invoiceNumber: `سند قبض #${tx.id.slice(-5).toUpperCase()}`,
              createdAt: tx.createdAt,
              totalAmount: Number(tx.amount || 0),
              paidAmount: Number(tx.amount || 0),
              remainingAmount: 0,
              paymentMethod: tx.boxId === 'CASH_BOX' ? 'cash' : 'transfer',
              isRepaymentVoucher: true,
              notes: tx.description || 'تسديد دفعة من الحساب الجاري'
            }));
        } catch (txErr) {
          console.warn('Statement repayment fetch notice:', txErr);
        }
      }

      const docs = [...salesDocs, ...paymentDocs];
      docs.sort((a: any, b: any) => {
        const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : new Date(a.createdAt || 0).getTime();
        const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : new Date(b.createdAt || 0).getTime();
        return timeB - timeA;
      });
      setStatementInvoices(docs);
    } catch (err) {
      console.warn('Error fetching statement invoices:', err);
      setStatementInvoices([]);
    } finally {
      setLoadingStatement(false);
    }
  };

  const handleSaveCreditLimit = async (newLimit: number) => {
    if (!selectedCustomerForCreditLimit) return;
    setIsUpdatingCreditLimit(true);
    try {
      const custRef = doc(db, 'customers', selectedCustomerForCreditLimit.id);
      await updateDoc(custRef, {
        creditLimit: Number(newLimit) || 0,
        updatedAt: serverTimestamp()
      });
      setCustomers(prev => prev.map(c => c.id === selectedCustomerForCreditLimit.id ? { ...c, creditLimit: Number(newLimit) } : c));
      setStatus({ type: 'success', message: `✅ تم تعديل سقف الدين للعميل ${selectedCustomerForCreditLimit.name} إلى ${newLimit.toLocaleString()} ر.ي بنجاح!` });
      setIsCreditLimitModalOpen(false);
    } catch (e: any) {
      alert('خطأ أثناء حفظ سقف الائتمان: ' + e.message);
    } finally {
      setIsUpdatingCreditLimit(false);
    }
  };

  useEffect(() => {
    const activeStoreId = profile?.ownerId || profile?.uid || (profile as any)?.shopId;
    if (customerTab === 'vip' && activeStoreId) {
      setLoadingVip(true);
      // استخدام مجموعة المتجر المعزولة: stores/{storeId}/customers
      const storeCustCol = collection(db, 'stores', activeStoreId, 'customers');
      const unsubscribe = onSnapshot(storeCustCol, (snapshot) => {
        const list = snapshot.docs.map(doc => {
          const data = doc.data();
          return {
            id: doc.id,
            uid: data.uid || doc.id,
            storeId: activeStoreId,
            phone: data.phone || '',
            name: data.name || '',
            password: data.password || data.portalPassword || '',
            points: Number(data.points ?? 0),
            totalSpent: Number(data.totalSpent ?? 0),
            repairCount: Number(data.repairCount ?? 0),
            saleCount: Number(data.saleCount ?? 0),
            createdAt: data.createdAt
          } as VipClient;
        });
        setVipClients(list);
        setLoadingVip(false);
      }, (error) => {
        console.error('Error listening to store customers:', error);
        setLoadingVip(false);
      });
      return () => unsubscribe();
    }
  }, [customerTab, profile?.ownerId, profile?.uid]);

  const getCustomerTier = (c: any) => {
    if (c.tier) return c.tier;
    const nameL = c.name.toLowerCase();
    if (nameL.includes('مستورد') || nameL.includes('توكيلات') || nameL.includes('توكيل') || nameL.includes('وكيل') || nameL.includes('جملة') || nameL.includes('سوبر') || nameL.includes('شركة') || nameL.includes('مؤسسة') || nameL.includes('importer') || nameL.includes('import')) {
      return 'طبقة المستوردين العليا 👑';
    }
    return 'زبون عادي 👤';
  };

  const handleToggleBlockCustomer = async (c: any) => {
    try {
      if (c.status === 'blocked') {
        if (window.confirm(`هل تريد بالتأكيد فك حظر حساب الزبون ${c.name}؟`)) {
          await updateDoc(doc(db, 'customers', c.id), {
            status: 'active',
            banReason: '',
            updatedAt: serverTimestamp()
          });
          alert('تم فك الحظر بنجاح ✅');
        }
      } else {
        const reason = prompt('أدخل سبب حظر هذا الحساب:');
        if (reason) {
          await updateDoc(doc(db, 'customers', c.id), {
            status: 'blocked',
            banReason: reason,
            updatedAt: serverTimestamp()
          });
          alert('تم حظر الحساب بنجاح 🔒');
        }
      }
    } catch (e) {
      console.error(e);
      alert('خطأ أثناء تعديل حالة الحظر');
    }
  };

  const [messageModal, setMessageModal] = useState<{
    isOpen: boolean;
    phone: string;
    message: string;
    title: string;
  }>({
    isOpen: false,
    phone: '',
    message: '',
    title: ''
  });

  const [isVipModalOpen, setIsVipModalOpen] = useState(false);
  const [isVipLicenseAlertOpen, setIsVipLicenseAlertOpen] = useState(false);
  const [vipAlertReason, setVipAlertReason] = useState<'offline' | 'unlicensed' | 'expired'>('unlicensed');
  const [isCheckingVipAccess, setIsCheckingVipAccess] = useState(false);

  const checkVipAccessAndExecute = async (action: () => void) => {
    // 1. Connection check
    if (!navigator.onLine) {
      setVipAlertReason('offline');
      setIsVipLicenseAlertOpen(true);
      return;
    }

    // 2. SuperAdmin bypass
    const isSuper = profile?.role === 'superadmin' || (profile as any)?.isSuperAdmin === true;
    if (isSuper) {
      action();
      return;
    }

    setIsCheckingVipAccess(true);
    try {
      let liveProfile = profile as any;
      let liveSettings = shopSettings;
      
      if (profile?.ownerId) {
        try {
          const snap = await getDoc(doc(db, 'users', profile.ownerId));
          if (snap.exists()) {
            liveProfile = { ...liveProfile, ...snap.data() };
          }
          const setSnap = await getDoc(doc(db, 'settings', profile.ownerId));
          if (setSnap.exists()) {
            liveSettings = { ...liveSettings, ...setSnap.data() };
          }
        } catch (e) {
          console.warn('Live license check network notice:', e);
        }
      }

      // Check Expiry
      const expiry = liveProfile?.customerAppLicenseExpiry || liveProfile?.vipExpiry || liveSettings?.customerAppLicenseExpiry || liveSettings?.vipExpiry;
      if (expiry) {
        const expDate = expiry?.toDate ? expiry.toDate() : new Date(expiry);
        if (expDate < new Date()) {
          setVipAlertReason('expired');
          setIsVipLicenseAlertOpen(true);
          setIsCheckingVipAccess(false);
          return;
        }
      }

      // Check License status
      const isLicenseActive = 
        liveProfile?.customer_app_license === 'active' || 
        liveProfile?.customerAppLicenseActive === true || 
        liveProfile?.vipSubscriptionActive === true || 
        liveSettings?.customer_app_license === 'active' ||
        liveSettings?.vipSubscriptionActive === true;

      if (!isLicenseActive) {
        setVipAlertReason('unlicensed');
        setIsVipLicenseAlertOpen(true);
        setIsCheckingVipAccess(false);
        return;
      }

      action();
    } catch (err) {
      console.error('Error during VIP access check:', err);
      const isFallbackActive = profile?.customer_app_license === 'active' || (profile as any)?.vipSubscriptionActive === true;
      if (isFallbackActive) {
        action();
      } else {
        setVipAlertReason('unlicensed');
        setIsVipLicenseAlertOpen(true);
      }
    } finally {
      setIsCheckingVipAccess(false);
    }
  };

  const retailOnlyMerchant = isRetailOnlyProfile(profile);

  const [formData, setFormData] = useState({
    name: '',
    shopName: '',
    phone: '',
    address: '',
    code: '',
    businessTier: (retailOnlyMerchant ? 'individual' : 'retail') as 'retail' | 'wholesale' | 'mega_wholesale' | 'importer' | 'individual',
    allowCredit: false,
    creditLimit: 0,
    debt: 0
  });
  const [b2bInviteCustomer, setB2bInviteCustomer] = useState<Customer | null>(null);

  useEffect(() => {
    const effectiveOwnerId = profile?.ownerId || profile?.uid || (profile as any)?.shopId || '';
    if (!effectiveOwnerId) return;

    const ownerIds = Array.from(new Set([profile?.ownerId, profile?.uid, (profile as any)?.shopId].filter(Boolean))).map(String);

    // Helper: Verify a customer belongs to THIS store or is explicitly linked to THIS store via associatedStores / linkedStores
    const belongsToThisStore = (c: any): boolean => {
      if (!c) return false;
      const recordStores = [
        c.storeId,
        c.ownerId,
        c.shopId,
        c.primaryStoreId,
        c.createdByMerchantId,
        ...(Array.isArray(c.associatedStores) ? c.associatedStores : []),
        ...(Array.isArray(c.linkedStores) ? c.linkedStores : [])
      ]
        .filter(Boolean)
        .map((v: any) => String(v).trim());
      return recordStores.some((sId) => ownerIds.includes(sId));
    };

    // ⚡ Instant Cache Hydration (0ms load time, strictly filtered by store)
    const cacheKey = `customers_${effectiveOwnerId}`;
    const cached = InstantCacheService.get<Customer[]>(cacheKey);
    if (cached && cached.length > 0) {
      setCustomers(cached.filter(belongsToThisStore));
    }

    // Hydrate immediately from local IndexedDB
    unifiedOfflineStoreEngine.getAllCustomersLocal(effectiveOwnerId).then(localList => {
      if (localList && localList.length > 0) {
        const isolatedLocal = localList.filter(belongsToThisStore);
        setCustomers(prev => {
          const map = new Map<string, Customer>();
          prev.filter(belongsToThisStore).forEach(c => { if (c.id) map.set(c.id, c); });
          isolatedLocal.forEach(c => { if (c.id) map.set(c.id, c); });
          return Array.from(map.values()).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));
        });
      }
    }).catch(() => {});

    // Listen to real-time Firestore updates with strict multi-tenant shop isolation (even for Project Owner)
    const qCustomers = ownerIds.length > 1
      ? query(collection(db, 'customers'), where('ownerId', 'in', ownerIds.slice(0, 10)))
      : query(collection(db, 'customers'), where('ownerId', '==', effectiveOwnerId));

    // Also include customers linked to multiple stores where associatedStores contains this store
    const qMultiStoreCustomers = query(
      collection(db, 'customers'),
      where('associatedStores', 'array-contains', effectiveOwnerId)
    );

    // Also listen to store-isolated subcollection: stores/{storeId}/customers
    const qStoreSubCustomers = collection(db, 'stores', effectiveOwnerId, 'customers');

    let remoteCustomers: Customer[] = [];
    let remoteMultiStoreCustomers: Customer[] = [];
    let remoteStoreSubCustomers: Customer[] = [];

    const getCleanPhone = (p?: string) => (p || '').replace(/[\s\-\(\)\+]/g, '').trim();

    const combineAndSet = async () => {
      const localList = (await unifiedOfflineStoreEngine.getAllCustomersLocal(effectiveOwnerId).catch(() => [])).filter(belongsToThisStore);
      const mergedMap = new Map<string, Customer>();

      // 1. Add local customers strictly belonging to this store
      localList.forEach(c => {
        const phoneKey = getCleanPhone(c.phone);
        const mapKey = phoneKey ? `p_${phoneKey}` : (c.id || `id_${Math.random()}`);
        mergedMap.set(mapKey, c);
      });

      // 2. Add store subcollection customers
      remoteStoreSubCustomers.forEach(c => {
        if (!belongsToThisStore(c)) return;
        const phoneKey = getCleanPhone(c.phone);
        const mapKey = phoneKey ? `p_${phoneKey}` : (c.id || `id_${Math.random()}`);
        if (mergedMap.has(mapKey)) {
          const existing = mergedMap.get(mapKey)!;
          mergedMap.set(mapKey, { ...existing, ...c, id: existing.id || c.id });
        } else {
          mergedMap.set(mapKey, c);
        }
      });

      // 3. Add remote root customers & multi-store linked customers
      [...remoteCustomers, ...remoteMultiStoreCustomers].forEach(c => {
        if (!belongsToThisStore(c)) return;
        const phoneKey = getCleanPhone(c.phone);
        const mapKey = phoneKey ? `p_${phoneKey}` : (c.id || `id_${Math.random()}`);
        if (mergedMap.has(mapKey)) {
          const existing = mergedMap.get(mapKey)!;
          mergedMap.set(mapKey, { ...existing, ...c });
        } else {
          mergedMap.set(mapKey, c);
        }
      });

      const finalList = Array.from(mergedMap.values()).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));
      InstantCacheService.set(cacheKey, finalList);
      setCustomers(finalList);
    };

    const unsubCustomers = onSnapshot(qCustomers, (snapshot) => {
      remoteCustomers = snapshot.docs
        .map(d => ({ id: d.id, ...d.data() } as Customer))
        .filter(c => (c as any).status !== 'deleted' && (c as any).isDeleted !== true && belongsToThisStore(c));
      combineAndSet();
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'customers');
    });

    const unsubMultiStore = onSnapshot(qMultiStoreCustomers, (snapshot) => {
      remoteMultiStoreCustomers = snapshot.docs
        .map(d => ({ id: d.id, ...d.data() } as Customer))
        .filter(c => (c as any).status !== 'deleted' && (c as any).isDeleted !== true && belongsToThisStore(c));
      combineAndSet();
    }, () => {});

    const unsubStoreSub = onSnapshot(qStoreSubCustomers, (snapshot) => {
      remoteStoreSubCustomers = snapshot.docs
        .map(d => ({ id: d.id, storeId: effectiveOwnerId, ...d.data() } as Customer))
        .filter(c => (c as any).status !== 'deleted' && (c as any).isDeleted !== true);
      combineAndSet();
    }, (err) => {
      console.warn('Real-time store subcollection customers sync notice:', err.message);
    });

    const handleSyncEvent = () => {
      combineAndSet();
    };
    window.addEventListener('jam:customers_synced', handleSyncEvent);

    return () => {
      unsubCustomers();
      unsubMultiStore();
      unsubStoreSub();
      window.removeEventListener('jam:customers_synced', handleSyncEvent);
    };
  }, [profile?.ownerId, profile?.uid]);

  useEffect(() => {
    const fetchShopSettings = async () => {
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
    fetchShopSettings();
  }, [profile]);

  const openMessageModal = (customer: { name: string; phone: string; debt?: number }, type: 'debt' | 'debt_payment' | 'custom', customMessage?: string) => {
    const data = {
      name: customer.name,
      amount: customer.debt || 0,
      store: shopSettings?.shopName || 'المحل'
    };

    let message = customMessage || '';
    let title = 'إرسال رسالة';

    if (!customMessage) {
      if (type === 'debt') {
        const template = shopSettings?.messageTemplates?.debt || 'عزيزي {name}، نود تذكيركم بأن لديكم مديونية متبقية قدرها {amount} في {store}. نرجو التكرم بالسداد في أقرب وقت.';
        message = parseTemplate(template, data);
        title = 'تذكير بالمديونية';
      } else if (type === 'debt_payment') {
        const template = shopSettings?.messageTemplates?.debt_payment || 'تم استلام مبلغ {amount} من العميل {name}. شكراً لتعاملكم مع {store}.';
        message = parseTemplate(template, data);
        title = 'إشعار استلام مبلغ';
      }
    }

    setMessageModal({
      isOpen: true,
      phone: customer.phone,
      message,
      title
    });
  };

  const handleCreateCustomerSubmit = async (formDataVal: { name: string; phone: string; password?: string }) => {
    try {
      const shopOwnerId = profile?.ownerId || profile?.uid; 
      if (!shopOwnerId) return;

      // 1. توليد الباسورد المستقر من 6 خانات ورقم السند
      const randomPassword = formDataVal.password || Math.floor(100000 + Math.random() * 900000).toString();
      const voucherNum = `VIP-${Math.floor(100000 + Math.random() * 900000)}`;

      // 2. ترحيل وتوثيق الحساب سحابياً عبر الخدمة الموحدة (smartCommerceService)
      await smartCommerceService.getOrCreateLead(formDataVal.phone, shopOwnerId, formDataVal.name, randomPassword).catch(() => {});

      const linkedShopName = profile?.shopName || profile?.name || 'المتجر المعتمد';
      // Send official store linkage electronic voucher ONLY if the customer already has an active Store pro account
      sendManualVoucherToStorePro({
        kind: 'linkage',
        voucherNo: voucherNum,
        title: `ارتباط جديد بمتجر ${linkedShopName}`,
        summary: `قام متجر (${linkedShopName}) بربط حسابك رسمياً ليصبح ضمن متاجرك المعتمدة في تطبيق Store pro.`,
        senderStoreId: shopOwnerId,
        senderShopName: linkedShopName,
        senderPhone: profile?.phone || profile?.shopPhone,
        recipientPhone: formDataVal.phone,
        recipientName: formDataVal.name,
        notes: `رقم سند الاعتماد: ${voucherNum}`
      }).catch(() => {});

      // 3. صياغة رسالة الترحيب والاعتماد بالصيغة الرسمية الجديدة مع إشعار الربط وتحديث كلمة السر
      const shopName = profile?.shopName || profile?.name || 'المتجر المعتمد';
      const customerApkUrl = 'https://github.com/a777503191-web/Nambar1-Releases/releases/latest/download/Store-Pro.apk';
      const facebookUrl = 'https://www.facebook.com/share/1A56EEyqL6/';
      const websiteUrl = 'https://my-jam-pro.github.io/';

      const whatsappMessage =
`✨ *أهلاً ومرحباً بك أخي الكريم (${formDataVal.name})* ✨
يسعدنا انضمامك إلى قائمة عملائنا المميزين لدى *(${shopName})*.

✅ *سند اعتماد وتفعيل حساب عميل*
• *رقم السند:* ${voucherNum}
• *اسم المستخدم:* ${formDataVal.phone}
• *كلمة المرور الجديدة:* ${randomPassword}
• *تصنيف الحساب:* عميل VIP

🔗 *إشعار ربط وتحديث حسابك بالمتجر:*
تم ربط حسابك بمتجر *(${shopName})* وتحديث كلمة السر السابقة بكلمة المرور الجديدة الموضحة أعلاه. يمكنك الدخول باسم المستخدم وكلمة السر الجديدة لمتابعة عروض وحسابات أي محل مرتبط بك عبر اختيار المتجر من داخل التطبيق.

🎁 *مزايا حسابك:*
يمكنك الآن متابعة أحدث العروض الحصرية، وتصفح منتجاتنا، والاطلاع على كشف حسابك وفواتيرك أولاً بأول عبر تطبيق **(JAM - بوابة العملاء)**.

📲 *رابط تحميل تطبيق العملاء (أندرويد):*
${customerApkUrl}

━━━━━━━━━━━━━━━
🏢 *منظومة JAM للأنظمة المحاسبية والتجارية*
تطوير: شركة العصر الحديث للأنظمة المحاسبية والتقنية
• 💬 *للدعم الفني والشكاوى (الإدارة):* https://wa.me/967777652705
• 📘 *صفحتنا على فيسبوك:* ${facebookUrl}
• 🌐 *الموقع الرسمي ومركز التحميل:* ${websiteUrl}`;
      
      try {
        const encodedMessage = encodeURIComponent(whatsappMessage);
        if (typeof window !== 'undefined' && window.open) {
          window.open(`https://wa.me/${formDataVal.phone}?text=${encodedMessage}`, '_blank');
        }
      } catch (openErr) {
        console.warn('Could not launch window.open for WhatsApp:', openErr);
      }
      
    } catch (err) {
      console.error('Error in local creation logic:', err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      const isB2B = formData.businessTier !== 'individual';
      let autoTier = 'زبون عادي 👤';
      if (formData.businessTier === 'retail') autoTier = 'تجزئة 🏪';
      else if (formData.businessTier === 'wholesale') autoTier = 'جملة 📦';
      else if (formData.businessTier === 'mega_wholesale') autoTier = 'جملة الجملة 🏛️';
      else if (formData.businessTier === 'importer') autoTier = 'مستورد 🚢';

      if (editingCustomer) {
        const updatedCustomerData = {
          id: editingCustomer.id,
          name: formData.name.trim(),
          shopName: formData.shopName.trim(),
          phone: formData.phone.trim(),
          address: formData.address.trim(),
          code: formData.code.trim(),
          businessTier: formData.businessTier,
          allowCredit: formData.allowCredit,
          creditLimit: formData.allowCredit ? Number(formData.creditLimit) || 0 : 0,
          isB2BClient: isB2B,
          debt: Number(formData.debt) || 0,
          ownerId: effectiveOwnerId,
          shopId: profile?.shopId || effectiveOwnerId,
          tier: autoTier,
          updatedAt: new Date().toISOString()
        };
        await unifiedOfflineStoreEngine.saveCustomerLocal(updatedCustomerData as Customer, true);

        if (navigator.onLine) {
          await updateDoc(doc(db, 'customers', editingCustomer.id), {
            name: formData.name.trim(),
            shopName: formData.shopName.trim(),
            phone: formData.phone.trim(),
            address: formData.address.trim(),
            code: formData.code.trim(),
            businessTier: formData.businessTier,
            allowCredit: formData.allowCredit,
            creditLimit: formData.allowCredit ? Number(formData.creditLimit) || 0 : 0,
            isB2BClient: isB2B,
            debt: Number(formData.debt) || 0,
            ownerId: effectiveOwnerId,
            shopId: profile?.shopId || effectiveOwnerId,
            tier: autoTier,
            updatedAt: serverTimestamp()
          }).catch(e => console.warn('Deferred online customer update:', e));
        }
        setStatus({ type: 'success', message: 'تم تحديث بيانات العميل بنجاح (محلياً وسحابياً)' });
      } else {
        const customerData: Partial<Customer> = {
          name: formData.name.trim(),
          shopName: formData.shopName.trim(),
          phone: formData.phone.trim(),
          address: formData.address.trim(),
          code: formData.code.trim(),
          businessTier: formData.businessTier,
          allowCredit: formData.allowCredit,
          creditLimit: formData.allowCredit ? Number(formData.creditLimit) || 0 : 0,
          isB2BClient: isB2B,
          debt: Number(formData.debt) || 0,
          ownerId: effectiveOwnerId,
          shopId: profile?.shopId || effectiveOwnerId,
          createdBy: profile?.uid || effectiveOwnerId,
          createdByName: profile?.name || 'المالك',
          linkedUid: null,
          tier: autoTier,
          status: 'active',
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        // 1. Save immediately in local database
        const savedCustomer = await unifiedOfflineStoreEngine.saveCustomerLocal(customerData as Customer, true);

        // 2. Direct online sync to Firestore store subcollection & root customers registry
        if (navigator.onLine) {
          const defaultPass = Math.floor(100000 + Math.random() * 900000).toString();
          handleCreateCustomerSubmit({ name: formData.name, phone: formData.phone, password: defaultPass }).catch(() => {});
          const targetId = savedCustomer.id;
          // زبائن VIP يدخلون برقم الهاتف الصافي بدون أي حرف بادئ
          const cleanPhone = formData.phone.trim().replace(/\D/g, '');

          const syncOnlineUser = async () => {
            if (!cleanPhone) return;
            try {
              const userRef = doc(db, 'users', cleanPhone);
              const userSnap = await getDoc(userRef);
              if (userSnap.exists()) {
                const uData = userSnap.data();
                const existingStores: string[] = Array.isArray(uData.associatedStores)
                  ? [...uData.associatedStores]
                  : (Array.isArray(uData.linkedStores) ? [...uData.linkedStores] : [uData.ownerId, uData.primaryStoreId].filter(Boolean));
                if (!existingStores.includes(effectiveOwnerId)) {
                  existingStores.push(effectiveOwnerId);
                }
                const existingTiers = { ...(uData.storePricingTiers || {}) };
                existingTiers[effectiveOwnerId] = formData.businessTier;

                // ربط الحساب بالمتجر الجديد وتحديث الاسم وكلمة المرور السابقة بالجديدة
                await setDoc(userRef, {
                  name: formData.name.trim(),
                  password: defaultPass,
                  currentPassword: defaultPass,
                  passwordHash: defaultPass,
                  associatedStores: existingStores,
                  linkedStores: existingStores,
                  storePricingTiers: existingTiers,
                  updatedAt: serverTimestamp()
                }, { merge: true });
              } else {
                await setDoc(userRef, {
                  userId: cleanPhone,
                  uid: cleanPhone,
                  phone: cleanPhone,
                  name: formData.name.trim(),
                  role: 'CUSTOMER',
                  status: 'ACTIVE',
                  isActivated: true,
                  associatedStores: [effectiveOwnerId],
                  linkedStores: [effectiveOwnerId],
                  primaryStoreId: effectiveOwnerId,
                  storePricingTiers: {
                    [effectiveOwnerId]: formData.businessTier
                  },
                  password: defaultPass,
                  currentPassword: defaultPass,
                  passwordHash: defaultPass,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp()
                }, { merge: true });
              }
            } catch (err) {
              console.warn('Customer multi-tenant linking notice:', err);
            }
          };

          await Promise.allSettled([
            setDoc(doc(db, 'stores', effectiveOwnerId, 'customers', targetId), {
              ...customerData,
              id: targetId,
              storeId: effectiveOwnerId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            }, { merge: true }),
            setDoc(doc(db, 'customers', targetId), {
              ...customerData,
              id: targetId,
              storeId: effectiveOwnerId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            }, { merge: true }),
            syncOnlineUser()
          ]).catch(e => console.warn('Deferred online customer create:', e));
        }
        setStatus({ type: 'success', message: 'تمت إضافة العميل الجديد وتثبيت حسابه محلياً وسحابياً بنجاح' });
      }
      closeModal();
    } catch (error) {
      console.error('Error saving customer:', error);
      setStatus({ type: 'error', message: 'حدث خطأ أثناء حفظ بيانات العميل' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerForPayment || paymentAmount <= 0 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const targetBoxId = paymentMethod === 'cash' ? 'CASH_BOX' : selectedSubWalletId;
      const newDebt = Math.max(0, selectedCustomerForPayment.debt - paymentAmount);

      // ⚡ Enqueue to StoreQueueEngine for 0ms Deduplication & Math Audit
      StoreQueueEngine.enqueueTask(
        profile?.ownerId || 'master',
        'debt_repayment',
        'transactions',
        {
          customerId: selectedCustomerForPayment.id,
          customerName: selectedCustomerForPayment.name,
          amount: paymentAmount,
          newDebt,
          paymentMethod,
          boxId: targetBoxId
        },
        profile
      ).catch(err => console.warn('Debt repayment StoreQueueEngine enqueue notice:', err));

      await updateDoc(doc(db, 'customers', selectedCustomerForPayment.id), {
        debt: increment(-paymentAmount),
        updatedAt: serverTimestamp()
      });

      // Also sync store-isolated customer record if present
      if (profile?.ownerId) {
        try {
          await setDoc(doc(db, 'stores', profile.ownerId, 'customers', selectedCustomerForPayment.id), {
            debt: increment(-paymentAmount),
            updatedAt: serverTimestamp()
          }, { merge: true });
        } catch {}
      }

      // Adjust wallet balance in database
      await updateBoxBalance(targetBoxId, paymentAmount);

      // Update separated Vaults (v1 for Cash, v2 for Bank/Wallet)
      const isBankPay = paymentMethod !== 'cash';
      if (profile?.ownerId) {
        const targetVaultId = isBankPay ? 'v2' : 'v1';
        const targetVaultName = isBankPay ? 'البنك والمحافظ الإلكترونية' : 'صندوق النقد الرئيسي (الكاش)';
        const sId = (profile as any)?.shopId || (profile as any)?.storeId || profile.ownerId;
        try {
          await setDoc(doc(db, 'vaults', `${profile.ownerId}-${targetVaultId}`), {
            id: targetVaultId,
            name: targetVaultName,
            type: isBankPay ? 'bank' : 'cash',
            balance: increment(paymentAmount),
            ownerId: profile.ownerId,
            storeId: sId,
            updatedAt: serverTimestamp()
          }, { merge: true });
          await setDoc(doc(db, 'stores', sId, 'vaults', targetVaultId), {
            id: targetVaultId,
            name: targetVaultName,
            type: isBankPay ? 'bank' : 'cash',
            balance: increment(paymentAmount),
            ownerId: profile.ownerId,
            storeId: sId,
            updatedAt: serverTimestamp()
          }, { merge: true });
        } catch {}
      }

      const txRef = await addDoc(collection(db, 'transactions'), {
        ownerId: profile?.ownerId,
        customerId: selectedCustomerForPayment.id,
        customerName: selectedCustomerForPayment.name,
        type: 'income',
        amount: paymentAmount,
        category: 'debt_repayment',
        description: `تسديد قسط/دفعة من الدين: العميل ${selectedCustomerForPayment.name}. طريقة الدفع: ${paymentMethod === 'cash' ? 'نقداً عبر الصندوق الرئيسي' : 'إيداع بنكي/قيد مالي'}`,
        boxId: targetBoxId,
        createdAt: serverTimestamp()
      });

      // Post Customer Debt Repayment to General Ledger (GL) with skipVaultSync
      if (profile?.ownerId) {
        try {
          await accountingService.recordJournalEntry({
            date: new Date().toISOString().split('T')[0],
            description: `سند قبض تسديد مديونية العميل: ${selectedCustomerForPayment.name}`,
            referenceType: 'voucher',
            referenceId: txRef.id,
            ownerId: profile.ownerId,
            createdBy: profile.uid,
            skipVaultSync: true,
            entries: [
              {
                accountId: isBankPay ? '1102' : '1101',
                accountName: isBankPay ? 'البنك والمحافظ الإلكترونية' : 'الصندوق الرئيسي (الكاش)',
                debit: paymentAmount,
                credit: 0
              },
              {
                accountId: '1200',
                accountName: `ذمم العملاء (المدينون) - ${selectedCustomerForPayment.name}`,
                debit: 0,
                credit: paymentAmount
              }
            ]
          });
        } catch (glErr) {
          console.warn('Customer debt repayment GL notice:', glErr);
        }
      }

      // Settle and free up employee credit ceiling if customer was indebted on an employee's guarantee
      employeeDebtGuardService.settleCustomerDebtsByPayment({
        customerName: selectedCustomerForPayment.name,
        customerPhone: selectedCustomerForPayment.phone,
        paidAmount: paymentAmount,
        receivedByUsername: profile?.username || 'cashier',
        receivedByName: profile?.fullName || 'صراف الصندوق الرئيسي',
        receivedByRole: profile?.role || 'cashier',
        receiptVoucherId: `REC-${Date.now().toString().slice(-5)}`
      });

      // Electronic debt payment voucher is now sent manually via the dedicated "إرسال السند إلى Store pro" button inside the modal below.

      // Send SMS Notification
      try {
        const data = {
          name: selectedCustomerForPayment.name,
          amount: paymentAmount,
          store: shopSettings?.shopName || 'المحل'
        };
        const template = shopSettings?.messageTemplates?.debt_payment || templates.debtRepayment(paymentAmount, newDebt);
        const message = parseTemplate(template, data);
        setNotificationChoice({ 
          customer: selectedCustomerForPayment, 
          message 
        });
      } catch (smsError) {
        console.error('Failed to prepare notification:', smsError);
      }

      setIsPaymentModalOpen(false);
      setPaymentAmount(0);
      setSelectedCustomerForPayment(null);
    } catch (error) {
      console.error('Error processing payment:', error);
    } finally {
      setIsSubmitting(false);
      setIsConfirmPaymentOpen(false);
    }
  };

  const handleBulkNotify = async () => {
    const debtors = customers.filter(c => c.debt > 0);
    if (debtors.length === 0) return;

    if (!window.confirm(`هل أنت متأكد من رغبتك في إرسال رسائل تذكير لعدد (${debtors.length}) من العملاء؟`)) return;

    setIsSubmitting(true);
    let successCount = 0;
    let failCount = 0;

    for (const customer of debtors) {
      try {
        const data = {
          name: customer.name,
          amount: customer.debt,
          store: shopSettings?.shopName || 'المحل'
        };
        const template = shopSettings?.messageTemplates?.debt || 'عزيزي {name}، تذكير بمديونيتكم: {amount} ريال.';
        const message = parseTemplate(template, data);
        
        await sendSMS(customer.phone, message);
        successCount++;
      } catch (err) {
        console.error(`Failed to notify ${customer.name}:`, err);
        failCount++;
      }
    }

    setStatus({ 
      type: successCount > 0 ? 'success' : 'error', 
      message: `تم الإرسال لـ ${successCount} عملاء. ${failCount > 0 ? `فشل الإرسال لـ ${failCount} عملاء.` : ''}` 
    });
    setIsSubmitting(false);
    setIsBulkNotifyOpen(false);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingCustomer(null);
    setFormData({
      name: '',
      shopName: '',
      phone: '',
      address: '',
      code: '',
      businessTier: retailOnlyMerchant ? 'individual' : 'retail',
      allowCredit: false,
      creditLimit: 0,
      debt: 0
    });
  };

  const editCustomer = (customer: Customer) => {
    setEditingCustomer(customer);
    setFormData({
      name: customer.name || '',
      shopName: customer.shopName || '',
      phone: customer.phone || '',
      address: customer.address || '',
      code: customer.code || '',
      businessTier: retailOnlyMerchant ? 'individual' : (customer.businessTier || 'retail'),
      allowCredit: customer.allowCredit || (customer.creditLimit ? customer.creditLimit > 0 : false),
      creditLimit: customer.creditLimit || 0,
      debt: customer.debt || 0
    });
    setIsModalOpen(true);
  };

  const filteredCustomers = customers.filter(c => {
    const q = searchTerm.toLowerCase().trim();
    const matchesSearch = 
      (c.name || '').toLowerCase().includes(q) || 
      (c.phone || '').includes(q) ||
      (c.shopName || '').toLowerCase().includes(q) ||
      (c.code || '').toLowerCase().includes(q);
    if (!matchesSearch) return false;

    if (customerTab === 'active') {
      return (c.status !== 'blocked' && c.debt === 0);
    }
    if (customerTab === 'debtors') {
      return (c.debt > 0);
    }
    if (customerTab === 'blocked') {
      return (c.status === 'blocked');
    }
    return true; // 'all'
  });

  const paginatedCustomers = filteredCustomers.slice((currentPage - 1) * ITEMS_PER_PAGE, currentPage * ITEMS_PER_PAGE);
  const totalPages = Math.ceil(filteredCustomers.length / ITEMS_PER_PAGE);

  const openHistory = (customer: Customer) => {
    setSelectedCustomerForHistory(customer);
    setIsHistoryModalOpen(true);
    
    // Fetch sales for this customer
    const q = query(
      collection(db, 'sales'), 
      where('ownerId', '==', profile?.ownerId),
      where('customerId', '==', customer.id),
      orderBy('createdAt', 'desc')
    );
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setCustomerSales(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      console.error('Error fetching customer history:', error);
    });

    return unsubscribe;
  };

  return (
    <div className={`customers-ui-frozen space-y-6 p-4 rounded-3xl min-h-screen transition-colors ${profile?.visualTheme === 'light' ? 'light-customers' : ''}`}>
      {/* Notification Choice Modal */}
      <AnimatePresence>
        {notificationChoice && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setNotificationChoice(null)}
              className="absolute inset-0 bg-navy-900/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative bg-white dark:bg-navy-800 rounded-3xl p-8 max-w-md w-full shadow-2xl border border-white/10"
            >
              <div className="text-center space-y-4">
                <div className="w-20 h-20 bg-brand-primary/10 text-brand-primary rounded-full flex items-center justify-center mx-auto">
                  <Bell size={40} />
                </div>
                <h3 className="text-2xl font-black text-navy-900 dark:text-white">إرسال تنبيه للعميل</h3>
                <p className="text-gray-500 dark:text-gray-400">
                  اختر طريقة إرسال السند الإلكتروني أو التنبيه للعميل ({notificationChoice.customer.name}).
                </p>

                <div className="pt-2">
                  <SendToStoreProButton
                    mode="customer"
                    kind="debt_payment"
                    voucherNo={`PAY-${Date.now().toString().slice(-6)}`}
                    title={`سند سداد / تسوية دين — ${shopSettings?.shopName || profile?.shopName || 'المتجر'}`}
                    summary={notificationChoice.message}
                    senderStoreId={profile?.ownerId || profile?.shopId || profile?.uid || 'store'}
                    senderShopName={shopSettings?.shopName || profile?.shopName || 'المتجر المعتمد'}
                    senderPhone={shopSettings?.shopPhone || profile?.phone}
                    recipientPhone={notificationChoice.customer.phone}
                    recipientName={notificationChoice.customer.name}
                    remainingAmount={Number(notificationChoice.customer.debt || 0)}
                    currency="ر.ي"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4 pt-2">
                  <button
                    onClick={async () => {
                      try {
                        await sendSMS(notificationChoice.customer.phone, notificationChoice.message);
                        setNotificationChoice(null);
                        setStatus({ type: 'success', message: 'تم إرسال الرسالة بنجاح' });
                      } catch (err: any) {
                        console.error('SMS failed:', err);
                        setStatus({ type: 'error', message: err.message || 'فشل إرسال الرسالة. يرجى التحقق من الإعدادات.' });
                      }
                    }}
                    className="flex flex-col items-center gap-3 p-6 bg-navy-700 hover:bg-navy-800 text-white rounded-2xl transition-all group"
                  >
                    <div className="w-12 h-12 bg-white/10 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform">
                      <Phone size={24} />
                    </div>
                    <span className="font-bold">رسالة SMS</span>
                  </button>

                  <button
                    onClick={() => {
                      openMessageModal(notificationChoice.customer, 'custom', notificationChoice.message);
                      setNotificationChoice(null);
                    }}
                    className="flex flex-col items-center gap-3 p-6 bg-success hover:bg-success/90 text-white rounded-2xl transition-all group"
                  >
                    <div className="w-12 h-12 bg-white/10 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform">
                      <MessageCircle size={24} />
                    </div>
                    <span className="font-bold">واتساب</span>
                  </button>
                </div>

                <button
                  onClick={() => setNotificationChoice(null)}
                  className="w-full py-3 text-gray-500 hover:text-navy-900 dark:hover:text-white font-bold transition-colors"
                >
                  إغلاق بدون إرسال
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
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
            {status.type === 'success' ? <Bell size={20} /> : <AlertCircle size={20} />}
            {status.message}
            <button onClick={() => setStatus(null)} className="p-1 hover:bg-white/20 rounded-full transition-colors">
              <X size={16} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Smart Status Tabs for unified Customers Management */}
      <div className="flex bg-gray-100 dark:bg-navy-900/50 p-1.5 rounded-2xl max-w-2xl mx-auto mb-6 border border-gray-200/50 dark:border-white/5 flex-wrap gap-1">
        <button
          onClick={() => setCustomerTab('all')}
          className={`flex-1 min-w-[100px] py-3 text-xs font-black rounded-xl transition-all border-none outline-none cursor-pointer ${
            customerTab === 'all' 
              ? 'bg-navy-700 text-white dark:bg-brand-primary dark:text-navy-950 shadow-md' 
              : 'bg-transparent text-gray-500 hover:text-navy-950 dark:hover:text-white'
          }`}
        >
          كل العملاء الموحدين 👥
        </button>
        <button
          onClick={() => setCustomerTab('active')}
          className={`flex-1 min-w-[100px] py-3 text-xs font-black rounded-xl transition-all border-none outline-none cursor-pointer ${
            customerTab === 'active' 
              ? 'bg-navy-700 text-white dark:bg-brand-primary dark:text-navy-950 shadow-md' 
              : 'bg-transparent text-gray-500 hover:text-navy-950 dark:hover:text-white'
          }`}
        >
          العملاء النشطين 🟢
        </button>
        <button
          onClick={() => setCustomerTab('debtors')}
          className={`flex-1 min-w-[100px] py-3 text-xs font-black rounded-xl transition-all border-none outline-none cursor-pointer ${
            customerTab === 'debtors' 
              ? 'bg-navy-700 text-white dark:bg-brand-primary dark:text-navy-950 shadow-md' 
              : 'bg-transparent text-gray-500 hover:text-navy-950 dark:hover:text-white'
          }`}
        >
          سجل المدنيين والديون ⌛
        </button>
        <button
          onClick={() => setCustomerTab('blocked')}
          className={`flex-1 min-w-[100px] py-3 text-xs font-black rounded-xl transition-all border-none outline-none cursor-pointer ${
            customerTab === 'blocked' 
              ? 'bg-navy-700 text-white dark:bg-brand-primary dark:text-navy-950 shadow-md' 
              : 'bg-transparent text-gray-500 hover:text-navy-950 dark:hover:text-white'
          }`}
        >
          ملاك الحسابات المحظورة 🔒
        </button>
        {/* VIP Portal Tab - Guarded by subscription & online connection */}
        <button
          onClick={() => checkVipAccessAndExecute(() => setCustomerTab('vip'))}
          disabled={isCheckingVipAccess}
          className={`flex-1 min-w-[100px] py-3 text-xs font-black rounded-xl transition-all border-none outline-none cursor-pointer flex items-center justify-center gap-1.5 ${
            customerTab === 'vip' 
              ? 'bg-[#d4af37] text-slate-950 shadow-md font-bold' 
              : 'bg-transparent text-amber-500 hover:text-amber-400 font-bold'
          }`}
        >
          {isCheckingVipAccess ? (
            <span className="flex items-center justify-center gap-1.5">
              <Loader2 size={14} className="animate-spin text-amber-500" />
              التحقق...
            </span>
          ) : (
            <>
              <span>بوابة زبائن VIP 👑</span>
              {vipClients.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-md text-[10px] bg-slate-900/30 text-slate-900 font-black">
                  {vipClients.length}
                </span>
              )}
            </>
          )}
        </button>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-96">
          <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
          <input 
            type="text" 
            placeholder="بحث بالاسم أو رقم الهاتف..." 
            className="w-full pr-12 pl-4 py-3 bg-white dark:bg-navy-800 border border-gray-200 dark:border-navy-700 rounded-xl outline-none focus:ring-2 focus:ring-brand-primary/50"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <UniversalReportButton
            variant="emerald"
            buttonText="تقرير حسابات العملاء"
            payload={{
              title: 'تقرير كشف حسابات وأرصدة العملاء والمديونيات',
              subtitle: customerTab === 'debtors' ? 'كشف العملاء المدينين وأرصدة الديون المعلقة' : customerTab === 'blocked' ? 'كشف الحسابات المحظورة' : 'سجل بيانات العملاء الشامل والأرصدة الائتمانية',
              currency: 'ر.ي',
              summaryCards: [
                { label: 'إجمالي عدد العملاء', value: customers.length, currency: 'عميل', color: 'blue' },
                { label: 'العملاء المدينين', value: customers.filter(c => (c.debt || 0) > 0).length, currency: 'عميل', color: 'amber' },
                { label: 'إجمالي مديونيات العملاء (عليهم)', value: customers.reduce((sum, c) => sum + (Number(c.debt) || 0), 0).toLocaleString(), currency: 'ر.ي', color: 'red' },
                { label: 'سقف الائتمان الممنوح', value: customers.reduce((sum, c) => sum + (Number(c.creditLimit) || 0), 0).toLocaleString(), currency: 'ر.ي', color: 'purple' }
              ],
              columns: [
                { key: 'name', header: 'اسم العميل', type: 'text', width: 22 },
                { key: 'phone', header: 'رقم الهاتف', type: 'text', width: 14 },
                { key: 'shopName', header: 'المحل / النشاط', type: 'text', width: 18, formatter: (val) => val || '-' },
                { key: 'businessTier', header: 'الفئة', type: 'text', width: 12, formatter: (val) => val === 'wholesale' ? 'جملة' : 'تجزئة' },
                { key: 'debt', header: 'المديونية الحالية (علية)', type: 'currency', width: 15 },
                { key: 'creditLimit', header: 'سقف الائتمان', type: 'currency', width: 14 },
                { key: 'status', header: 'الحالة', type: 'text', width: 12, formatter: (val) => val === 'blocked' ? 'محظور' : 'نشط' }
              ],
              data: filteredCustomers
            }}
          />
          
          <button 
            onClick={() => setIsModalOpen(true)}
            className="flex items-center justify-center gap-2 px-6 py-3 bg-navy-700 text-white rounded-xl font-bold bounce-hover shadow-lg cursor-pointer border-none"
          >
            <Plus size={20} />
            إضافة عميل جديد
          </button>
        </div>

        <button 
          type="button"
          onClick={() => checkVipAccessAndExecute(() => setIsVipModalOpen(true))}
          disabled={isCheckingVipAccess}
          className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-500 text-slate-950 rounded-xl font-black bounce-hover shadow-lg shadow-amber-500/20 border border-amber-400 cursor-pointer disabled:opacity-75"
        >
          {isCheckingVipAccess ? (
            <>
              <Loader2 size={20} className="animate-spin text-slate-950" />
              <span>جاري التحقق من الترخيص...</span>
            </>
          ) : (
            <>
              <Crown size={20} className="text-slate-950 animate-bounce" />
              <span>إنشاء حسابات الزبائن [VIP]</span>
            </>
          )}
        </button>
        
        {customers.some(c => c.debt > 0) && (
          <>
            <button 
              onClick={() => setIsDebtCollectionOpen(true)}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-black bounce-hover shadow-lg shadow-emerald-600/25 cursor-pointer transition-all"
            >
              <MessageSquare size={20} />
              مركز التحصيل الآلي للديون 📲
            </button>
            <button 
              onClick={() => setIsBulkNotifyOpen(true)}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-6 py-3 bg-orange-500 text-white rounded-xl font-bold bounce-hover shadow-lg"
            >
              <Bell size={20} />
              مراسلة سريعة للمدينين
            </button>
          </>
        )}
      </div>

      {customerTab === 'vip' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {loadingVip ? (
            <div className="col-span-full text-center py-12 text-[#d4af37]">
              <Loader2 className="animate-spin inline-block mr-2" size={24} />
              <span className="font-bold">جاري جلب زبائن تطبيق VIP...</span>
            </div>
          ) : (
            vipClients.map((client) => (
              <motion.div
                layout
                key={client.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="card-glass p-6 space-y-4 relative overflow-hidden border-2 border-indigo-500/10"
              >
                <div className="absolute top-0 right-0 w-2 h-full bg-[#d4af37]" />
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-indigo-500/10 rounded-full flex items-center justify-center text-indigo-400">
                      <Crown size={22} className="text-[#d4af37] animate-pulse" />
                    </div>
                    <div>
                      <h3 className="font-bold text-lg text-white">{client.name || 'العميل'}</h3>
                      <p className="text-sm text-gray-400 flex items-center gap-1 font-mono">
                        <Phone size={12} />
                        {client.phone}
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 text-[8.5px] bg-[#d4af37]/10 text-[#d4af37] border border-[#d4af37]/20 rounded-full font-black">
                     حساب موثق VIP ✨
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 p-4 bg-navy-950/40 rounded-2xl border border-navy-700/20 text-xs">
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase font-bold">رصيد نقاط الولاء</p>
                    <p className="text-lg font-black text-success mt-0.5">
                      {client.points ?? 0} نقطة
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase font-bold">إجمالي المشتريات والصرف</p>
                    <p className="text-lg font-black text-white mt-0.5">
                      {(client.totalSpent ?? 0).toLocaleString()} ر.ي
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase font-bold">عمليات الإصلاح والصيانة</p>
                    <p className="text-sm font-bold text-gray-400 mt-0.5">
                      {client.repairCount ?? 0} أجهزة
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-gray-500 uppercase font-bold">البريد المعتمد</p>
                    <p className="text-[10.5px] font-semibold text-indigo-400 mt-0.5 font-mono select-all font-bold">
                      {client.phone}@jam-system.pro
                    </p>
                  </div>
                </div>

                <div className="flex justify-between items-center bg-navy-950/20 px-3 py-2 rounded-xl text-[10px] text-gray-500 font-bold">
                  <span>التفعيل آلي عبر Firebase Auth</span>
                  <span className="font-bold text-[#d4af37] bg-[#d4af37]/10 px-2 py-1 rounded-md">رمز الدخول: {client.password || '---'}</span>
                </div>
              </motion.div>
            ))
          )}
          {!loadingVip && vipClients.length === 0 && (
            <div className="col-span-full text-center py-12 text-gray-400 bg-navy-900/10 border border-navy-700/10 rounded-2xl italic font-bold">
              لا يوجد زبائن VIP مسجلين أو مفعلين لهذا المتجر حالياً. اضغط على زر "إنشاء حسابات الزبائن [VIP]" لتوليد حساب جديد.
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {paginatedCustomers.map((customer) => (
            <motion.div
              layout
              key={customer.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="card-glass p-6 space-y-4 relative overflow-hidden"
            >
              <div className={`absolute top-0 right-0 w-2 h-full ${customer.status === 'blocked' ? 'bg-red-600' : (customer.debt > 0 ? 'bg-danger' : 'bg-success')}`} />
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-navy-700/5 rounded-full flex items-center justify-center text-navy-700 dark:text-brand-primary">
                    {customer.status === 'blocked' ? <Lock size={22} className="text-red-500 animate-pulse" /> : <User size={24} />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-lg">{customer.name}</h3>
                      {customer.shopName && (
                        <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
                          ({customer.shopName})
                        </span>
                      )}
                      <span className="px-2 py-0.5 text-[9px] bg-brand-primary/10 text-brand-primary rounded-full font-black">
                        {customer.businessTier === 'retail' ? 'تجزئة 🏪' :
                         customer.businessTier === 'wholesale' ? 'جملة 📦' :
                         customer.businessTier === 'mega_wholesale' ? 'جملة الجملة 🏛️' :
                         customer.businessTier === 'importer' ? 'مستورد 🚢' :
                         getCustomerTier(customer)}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-gray-500 mt-1 flex-wrap">
                      <p className="flex items-center gap-1 font-mono">
                        <Phone size={12} />
                        {customer.phone}
                      </p>
                      {customer.code && (
                        <span className="font-mono text-[11px] text-amber-500 font-bold">
                          🏷️ {customer.code}
                        </span>
                      )}
                      {customer.address && (
                        <span className="text-[11px] text-gray-400">
                          📍 {customer.address}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex gap-1">
                  {!retailOnlyMerchant && b2bOnboardingService.isEligibleForB2BInvite(profile, customer).isEligible && (
                    <button
                      onClick={() => setB2bInviteCustomer(customer)}
                      className="p-2 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-lg transition-colors border border-amber-500/20"
                      title="دعوة انضمام ذكية B2B للكتالوج والطلب المباشر"
                    >
                      <Sparkles size={16} />
                    </button>
                  )}
                  <button 
                    onClick={() => handleToggleBlockCustomer(customer)} 
                    className={`p-2 rounded-lg transition-colors ${customer.status === 'blocked' ? 'bg-success/10 text-success' : 'hover:bg-red-500/10 text-red-500'}`}
                    title={customer.status === 'blocked' ? 'إلغاء حظر الحساب' : 'حظر الحساب'}
                  >
                    {customer.status === 'blocked' ? <Unlock size={16} /> : <Lock size={16} />}
                  </button>
                  <button onClick={() => editCustomer(customer)} className="p-2 hover:bg-navy-700/10 rounded-lg transition-colors text-gray-400 hover:text-navy-700">
                    <Edit2 size={16} />
                  </button>
                  {profile?.role === 'manager' && (
                    <button 
                      onClick={() => {
                        setCustomerToDelete(customer);
                        setIsConfirmDeleteOpen(true);
                      }}
                      className="p-2 hover:bg-danger/10 rounded-lg transition-colors text-danger"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>

              {customer.status === 'blocked' && (
                <div className="p-3 bg-red-500/10 text-red-500 text-xs font-black rounded-xl border border-red-500/15 flex items-start gap-2">
                  <ShieldAlert size={16} className="shrink-0 mt-0.5 animate-pulse" />
                  <div>
                    <p>🚫 الحساب محظور حالياً بموجب قرار الحماية</p>
                    <p className="text-[10px] text-gray-400 mt-1 font-bold">السبب: {customer.banReason || 'تحذير أمني تجاري'}</p>
                  </div>
                </div>
              )}

              <div className={`p-4 rounded-2xl flex items-center justify-between ${
                customer.debt > 0 ? 'bg-danger/5 border border-danger/10' : 'bg-success/5 border border-success/10'
              }`}>
                <div>
                  <p className="text-[10px] text-gray-400 uppercase font-bold">إجمالي الديون</p>
                  <p className={`text-2xl font-black ${customer.debt > 0 ? 'text-danger' : 'text-success'}`}>
                    {customer.debt.toFixed(0)} ر.ي
                  </p>
                  {customer.creditLimit ? (
                    <p className="text-[10px] text-emerald-500 font-bold mt-0.5">
                      سقف الائتمان: {customer.creditLimit.toLocaleString()} ر.ي
                    </p>
                  ) : null}
                </div>
                {customer.debt > 0 && (
                  <AlertCircle className="text-danger" size={24} />
                )}
              </div>

              {/* أزرار الإجراءات الرئيسية والمباشرة تحت اسم العميل */}
              <div className="space-y-2 pt-2 border-t border-gray-100 dark:border-navy-700">
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {/* 1. إعدادات العميل */}
                  <button 
                    type="button"
                    onClick={() => editCustomer(customer)}
                    className="flex flex-col items-center justify-center p-2 rounded-xl bg-gray-100/80 dark:bg-navy-700/80 hover:bg-gray-200 dark:hover:bg-navy-600 text-gray-700 dark:text-gray-200 transition text-[10px] font-bold gap-1 cursor-pointer border border-gray-200/50 dark:border-navy-600/50"
                    title="تعديل بيانات وإعدادات العميل"
                  >
                    <SettingsIcon size={14} className="text-gray-500" />
                    <span>الإعدادات</span>
                  </button>

                  {/* 2. رفع أو خفض السقف */}
                  <button 
                    type="button"
                    onClick={() => {
                      setSelectedCustomerForCreditLimit(customer);
                      setCreditLimitInput(customer.creditLimit || 100000);
                      setIsCreditLimitModalOpen(true);
                    }}
                    className="flex flex-col items-center justify-center p-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 transition text-[10px] font-bold gap-1 cursor-pointer border border-amber-500/20"
                    title="رفع السقف الائتماني أو خفضه"
                  >
                    <TrendingUp size={14} className="text-amber-500" />
                    <span>سقف الدين</span>
                  </button>

                  {/* 3. كشف حساب */}
                  <button 
                    type="button"
                    onClick={() => openAccountStatement(customer)}
                    className="flex flex-col items-center justify-center p-2 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 transition text-[10px] font-bold gap-1 cursor-pointer border border-blue-500/20"
                    title="كشف حساب تفصيلي له وعليه"
                  >
                    <FileText size={14} className="text-blue-500" />
                    <span>كشف حساب</span>
                  </button>

                  {/* 4. إرسال رسالة */}
                  <button 
                    type="button"
                    onClick={() => openMessageModal(customer, 'debt')}
                    className="flex flex-col items-center justify-center p-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 transition text-[10px] font-bold gap-1 cursor-pointer border border-emerald-500/20"
                    title="إرسال رسالة واتساب للعميل"
                  >
                    <MessageCircle size={14} className="text-emerald-500" />
                    <span>مراسلة</span>
                  </button>

                  {/* 5. تجميد / تفعيل الحساب */}
                  <button 
                    type="button"
                    onClick={() => handleToggleBlockCustomer(customer)}
                    className={`flex flex-col items-center justify-center p-2 rounded-xl transition text-[10px] font-bold gap-1 cursor-pointer border ${
                      customer.status === 'blocked'
                        ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                        : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border-rose-500/20'
                    }`}
                    title={customer.status === 'blocked' ? 'فك التجميد وتفعيل الحساب' : 'تجميد الحساب ومنع الشراء بالدين'}
                  >
                    {customer.status === 'blocked' ? <Unlock size={14} /> : <Lock size={14} />}
                    <span>{customer.status === 'blocked' ? 'تفعيل' : 'تجميد'}</span>
                  </button>

                  {/* 6. توصيل دفعة */}
                  <button 
                    type="button"
                    onClick={() => {
                      setSelectedCustomerForPayment(customer);
                      setIsPaymentModalOpen(true);
                    }}
                    className="flex flex-col items-center justify-center p-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 transition text-[10px] font-black gap-1 cursor-pointer shadow-sm"
                    title="توصيل وتسديد دفعة مالية"
                  >
                    <DollarSign size={14} />
                    <span>توصيل دفعة</span>
                  </button>
                </div>

                {/* شريط الإجراءات المساعدة: طباعة وسجل مشتريات */}
                <div className="flex items-center gap-1.5 pt-1">
                  <button 
                    type="button"
                    onClick={() => printReceipt('customer_debt', customer, shopSettings)}
                    className="p-1.5 rounded-lg bg-gray-100 dark:bg-navy-800 text-gray-500 hover:text-navy-900 dark:hover:text-white transition cursor-pointer"
                    title="طباعة سند مديونية"
                  >
                    <Printer size={13} />
                  </button>
                  <button 
                    type="button"
                    onClick={() => openHistory(customer)}
                    className="flex-1 py-1.5 px-2 bg-gray-100 dark:bg-navy-800 hover:bg-gray-200 dark:hover:bg-navy-700 text-gray-600 dark:text-gray-300 text-[10px] font-bold rounded-lg transition flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <History size={12} />
                    <span>سجل المشتريات</span>
                  </button>
                </div>

                {/* زر كشف الجوالات والأجهزة المدمج للعميل */}
                <button
                  type="button"
                  onClick={() => setSelectedCustomerForDeviceLedger(customer)}
                  className="w-full mt-2 py-2 px-3 bg-gradient-to-r from-emerald-600/20 via-teal-600/20 to-emerald-600/20 hover:from-emerald-600/30 hover:to-teal-600/30 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer"
                  title="عرض كشف الجوالات والأجهزة والديون المرتبطة به"
                >
                  <Smartphone size={14} className="text-emerald-500" />
                  <span>كشف الجوالات والأجهزة 📱</span>
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {customerTab !== 'vip' && totalPages > 1 && (
        <div className="flex justify-center items-center gap-4 pt-6" dir="rtl">
          <button
            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
            disabled={currentPage === 1}
            className="px-5 py-2.5 rounded-xl bg-navy-700 hover:bg-navy-800 dark:bg-navy-800 dark:hover:bg-navy-700 text-white disabled:opacity-50 transition-all font-bold text-sm flex items-center gap-1 shadow-md"
          >
            السابق
          </button>
          <span className="font-bold text-sm text-gray-600 dark:text-gray-300">
            صفحة {currentPage} من {totalPages}
          </span>
          <button
            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
            disabled={currentPage === totalPages}
            className="px-5 py-2.5 rounded-xl bg-navy-700 hover:bg-navy-800 dark:bg-navy-800 dark:hover:bg-navy-700 text-white disabled:opacity-50 transition-all font-bold text-sm flex items-center gap-1 shadow-md"
          >
            التالي
          </button>
        </div>
      )}

      <AnimatePresence>
        {isPaymentModalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsPaymentModalOpen(false)} className="absolute inset-0 bg-navy-900/60 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="relative w-full max-w-md bg-white dark:bg-navy-800 rounded-3xl shadow-2xl overflow-hidden">
              <div className="p-6 bg-navy-900 text-white flex items-center justify-between">
                <h3 className="text-xl font-bold">تسديد مبلغ من الدين</h3>
                <button onClick={() => setIsPaymentModalOpen(false)} className="p-2 hover:bg-white/10 rounded-full transition-colors"><X size={24} /></button>
              </div>
              <form onSubmit={handlePayment} className="p-8 space-y-6">
                <div className="p-4 bg-gray-50 dark:bg-navy-900 rounded-2xl border border-gray-100 dark:border-navy-700">
                  <p className="text-xs text-gray-400 mb-1">العميل:</p>
                  <p className="font-bold">{selectedCustomerForPayment?.name}</p>
                  <p className="text-xs text-danger mt-1">الدين الحالي: {selectedCustomerForPayment?.debt.toFixed(0)} ر.ي</p>
                </div>
                <div className="space-y-4">
                  <div className="space-y-1">
                    <label className="label-field block text-right font-bold text-xs text-amber-500">طريقة القبض والإيداع المالي</label>
                    <div className="grid grid-cols-2 gap-2 mt-1" dir="rtl">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('cash')}
                        className={`py-3 rounded-xl border font-bold text-xs transition-all cursor-pointer ${paymentMethod === 'cash' ? 'bg-amber-500 text-slate-950 border-amber-500' : 'bg-transparent text-gray-400 border-white/10 hover:text-white'}`}
                      >
                        💵 كاش بالصندوق
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod('bank')}
                        className={`py-3 rounded-xl border font-bold text-xs transition-all cursor-pointer ${paymentMethod === 'bank' ? 'bg-amber-500 text-slate-950 border-amber-500' : 'bg-transparent text-gray-400 border-white/10 hover:text-white'}`}
                      >
                        🏦 تحويل/إيداع بنكي
                      </button>
                    </div>
                  </div>

                  {paymentMethod === 'bank' && (
                    <div className="space-y-1" dir="rtl">
                      <label className="label-field block text-right font-bold text-xs text-amber-500">اختر البنك أو المصرف للإيداع</label>
                      <select
                        className="input-field bg-navy-900 border border-white/10 p-3 rounded-xl text-white w-full h-[46px] text-xs font-bold"
                        value={selectedSubWalletId}
                        onChange={(e) => setSelectedSubWalletId(e.target.value)}
                      >
                        <option value="AL_KURIMI">بنك الكريمي الإسلامي (1102)</option>
                        <option value="AL_TADHAMON">بنك التضامن الإسلامي (1103)</option>
                        <option value="YKB">بنك اليمن والكويت (1104)</option>
                        <option value="AL_NAJM">شركة النجم للصرافة (1105)</option>
                        <option value="AL_AMQI">شركة العمقي للصرافة (1106)</option>
                        <option value="JAWALI">محفظة جوالي الإلكترونية (1107)</option>
                      </select>
                    </div>
                  )}

                  <div className="space-y-2">
                    <label className="label-field block text-right font-bold text-xs text-amber-500">المبلغ المدفوع (ر.ي)</label>
                    <input 
                      required 
                      type="number" 
                      className="input-field bg-navy-900 border border-white/10 p-3 rounded-xl text-white w-full text-center" 
                      value={paymentAmount} 
                      onChange={(e) => setPaymentAmount(Number(e.target.value))}
                      autoFocus
                    />
                  </div>
                </div>
                <button 
                  type="button" 
                  onClick={() => setIsConfirmPaymentOpen(true)}
                  className="btn-primary w-full py-4 text-sm font-black text-slate-950 bg-gradient-to-r from-amber-500 to-amber-600 rounded-xl mt-4"
                >
                  ✓ تأكيد استلام وترحيل المبلغ
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmModal
        isOpen={isConfirmPaymentOpen}
        onClose={() => setIsConfirmPaymentOpen(false)}
        onConfirm={() => handlePayment({ preventDefault: () => {} } as any)}
        title="تأكيد استلام دفعة"
        message={`هل أنت متأكد من استلام مبلغ ${paymentAmount} ر.ي من العميل ${selectedCustomerForPayment?.name}؟ سيتم خصم المبلغ من دينه.`}
        confirmText="تأكيد الاستلام"
      />

      <ConfirmModal
        isOpen={isBulkNotifyOpen}
        onClose={() => setIsBulkNotifyOpen(false)}
        onConfirm={handleBulkNotify}
        title="مراسلة كافة المدينين"
        message={`سيقوم النظام بإرسال رسائل SMS تذكيرية لكافة العملاء الذين عليهم ديون (عدد: ${customers.filter(c => c.debt > 0).length}). هل تريد الاستمرار بجهازك المتصل؟`}
        confirmText="بدء الإرسال الجماعي"
      />

      <ConfirmModal
        isOpen={isConfirmDeleteOpen}
        onClose={() => {
          setIsConfirmDeleteOpen(false);
          setCustomerToDelete(null);
        }}
        onConfirm={async () => {
          if (customerToDelete) {
            try {
              const res = await safeDeleteCustomer({
                customerId: customerToDelete.id,
                phone: customerToDelete.phone,
                uid: (customerToDelete as any).linkedUid || (customerToDelete as any).uid,
                storeId: profile?.ownerId
              });
              if (res.success) {
                setStatus({ type: 'success', message: 'تم حذف حساب ومستندات العميل بأمان تام دون ترك معلقات' });
              } else {
                setStatus({ type: 'error', message: res.message });
              }
            } catch (error: any) {
              setStatus({ type: 'error', message: 'حدث خطأ أثناء الحذف: ' + (error?.message || error) });
            }
          }
        }}
        title="حذف حساب العميل نهائياً وبأمان"
        message={`هل أنت متأكد من الحذف الآمن للعميل (${customerToDelete?.name})؟ سيتم مسح حسابه وكافة مستنداته وسجلاته من النظام بشكل قطعي دون ترك بيانات معلقة.`}
        confirmText="تأكيد الحذف الآمن"
        type="danger"
      />

      <AnimatePresence>
        {isHistoryModalOpen && selectedCustomerForHistory && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsHistoryModalOpen(false)} className="absolute inset-0 bg-navy-900/60 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} className="relative w-full max-w-2xl bg-white dark:bg-navy-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
              <div className="p-6 bg-navy-900 text-white flex items-center justify-between">
                <div>
                  <h3 className="text-xl font-bold">سجل مشتريات العميل</h3>
                  <p className="text-xs text-gray-400">{selectedCustomerForHistory.name}</p>
                </div>
                <button onClick={() => setIsHistoryModalOpen(false)} className="p-2 hover:bg-white/10 rounded-full transition-colors"><X size={24} /></button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {customerSales.length === 0 ? (
                  <div className="text-center py-12 text-gray-500">
                    <History size={48} className="mx-auto mb-4 opacity-20" />
                    <p>لا توجد عمليات شراء مسجلة لهذا العميل</p>
                  </div>
                ) : (
                  customerSales.map((sale) => (
                    <div key={sale.id} className="p-4 bg-gray-50 dark:bg-navy-900 rounded-2xl border border-gray-100 dark:border-navy-700 space-y-3">
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="text-xs text-gray-400">
                            {sale.createdAt ? format(new Date(sale.createdAt.seconds * 1000), 'yyyy/MM/dd hh:mm a', { locale: ar }) : 'تاريخ غير معروف'}
                          </p>
                          <p className="font-bold text-navy-700 dark:text-brand-primary">إجمالي: {sale.total.toFixed(0)} ر.ي</p>
                        </div>
                        <span className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                          sale.paymentMethod === 'debt' ? 'bg-danger/10 text-danger' : 'bg-success/10 text-success'
                        }`}>
                          {sale.paymentMethod === 'debt' ? 'آجل' : 'نقدي'}
                        </span>
                      </div>
                      
                      <div className="space-y-1">
                        {sale.items.map((item: any, idx: number) => (
                          <div key={idx} className="flex justify-between text-sm border-t border-gray-200 dark:border-navy-700 pt-1">
                            <span>{item.name} x{item.quantity}</span>
                            <span className="font-bold">{item.price * item.quantity} ر.ي</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[99999] flex items-center justify-center p-2 sm:p-4 md:p-6 bg-navy-950/80 backdrop-blur-md overflow-y-auto">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeModal} className="absolute inset-0 cursor-pointer" />
            <motion.div initial={{ opacity: 0, scale: 0.96, y: 15 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 15 }} className="relative w-full max-w-2xl bg-white dark:bg-navy-800 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[94vh] sm:max-h-[92vh] flex flex-col z-10 my-auto">
              <div className="p-4 sm:p-6 bg-navy-900 text-white flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2.5 sm:gap-3">
                  <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-brand-primary/20 text-brand-primary flex items-center justify-center">
                    <Building2 className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-xl font-bold">{editingCustomer ? 'تعديل بيانات عميل' : 'إضافة عميل جديد'}</h3>
                    <p className="text-[10px] sm:text-xs text-gray-400">إدارة بيانات النشاط التجاري وسقف الائتمان</p>
                  </div>
                </div>
                <button onClick={closeModal} className="p-1.5 sm:p-2 hover:bg-white/10 rounded-full transition-colors cursor-pointer"><X size={20} /></button>
              </div>

              <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-3.5 sm:space-y-4 overflow-y-auto flex-1 text-right overscroll-contain" dir="rtl">
                {/* رتبة النشاط التجاري — مخفية تماماً لتاجر التجزئة وموظفيه (مواطنين فقط) */}
                {!retailOnlyMerchant && (
                <div className="space-y-1.5">
                  <label className="text-xs font-black text-gray-700 dark:text-gray-300">رتبة ونوع النشاط (Business Tier)</label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 sm:gap-2">
                    {[
                      { id: 'retail', label: 'تجزئة 🏪', desc: 'محل قطاعي' },
                      { id: 'wholesale', label: 'جملة 📦', desc: 'تاجر جملة' },
                      { id: 'mega_wholesale', label: 'جملة الجملة 🏛️', desc: 'موزع رئيسي' },
                      { id: 'importer', label: 'مستورد 🚢', desc: 'وكيل استيراد' },
                      { id: 'individual', label: 'أفراد 👤', desc: 'زبون عادي' }
                    ].map((tier) => (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => setFormData({ ...formData, businessTier: tier.id as any })}
                        className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                          formData.businessTier === tier.id
                            ? 'bg-brand-primary text-white border-brand-primary font-black shadow-sm'
                            : 'bg-gray-50 dark:bg-navy-900 border-gray-200 dark:border-navy-700 text-gray-600 dark:text-gray-400 hover:border-gray-300'
                        }`}
                      >
                        <div className="text-xs font-black">{tier.label}</div>
                        <div className="text-[9px] opacity-80">{tier.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
                )}

                {/* اسم العميل واسم المحل (مشروط بالتصنيف) */}
                <div className={`grid grid-cols-1 ${formData.businessTier !== 'individual' ? 'sm:grid-cols-2' : ''} gap-3`}>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-gray-700 dark:text-gray-300">اسم العميل / المسؤول *</label>
                      <ImportFromContactsButton
                        compact
                        onImport={(contact) => {
                          setFormData((prev) => ({
                            ...prev,
                            name: contact.name || prev.name,
                            phone: contact.phone || prev.phone
                          }));
                        }}
                      />
                    </div>
                    <input 
                      required 
                      type="text" 
                      placeholder="مثال: أحمد محمد الشامي"
                      className="input-field w-full text-xs font-bold" 
                      value={formData.name} 
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) => setFormData({...formData, name: e.target.value})} 
                    />
                  </div>
                  {formData.businessTier !== 'individual' && (
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-700 dark:text-gray-300">اسم المحل / المنشأة التجارية</label>
                      <input 
                        type="text" 
                        placeholder="مثال: مركز النور التجاري"
                        className="input-field w-full text-xs font-bold" 
                        value={formData.shopName} 
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                          }
                        }}
                        onChange={(e) => setFormData({...formData, shopName: e.target.value})} 
                      />
                    </div>
                  )}
                </div>

                {/* رقم الهاتف والكود */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-700 dark:text-gray-300">رقم الهاتف (الواتساب) *</label>
                    <input 
                      required 
                      type="tel" 
                      placeholder="770000000"
                      className="input-field w-full text-xs font-mono font-bold" 
                      value={formData.phone} 
                      onChange={(e) => setFormData({...formData, phone: e.target.value})} 
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-700 dark:text-gray-300">كود / رمز العميل</label>
                    <input 
                      type="text" 
                      placeholder="CUST-1001"
                      className="input-field w-full text-xs font-mono font-bold uppercase" 
                      value={formData.code} 
                      onChange={(e) => setFormData({...formData, code: e.target.value})} 
                    />
                  </div>
                </div>

                {/* العنوان / الموقع */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300">
                    {formData.businessTier !== 'individual' ? 'العنوان / موقع المحل' : 'العنوان / السكن (اختياري)'}
                  </label>
                  <input 
                    type="text" 
                    placeholder={formData.businessTier !== 'individual' ? "مثال: صنعاء - شارع تعز - بجوار جولة 45" : "مثال: صنعاء - حدة"}
                    className="input-field w-full text-xs" 
                    value={formData.address} 
                    onChange={(e) => setFormData({...formData, address: e.target.value})} 
                  />
                </div>

                {/* خيار فتح حساب آجل وسقف المديونية */}
                <div className="p-4 bg-gray-50 dark:bg-navy-900 rounded-2xl border border-gray-200 dark:border-navy-700 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-black text-navy-900 dark:text-white flex items-center gap-1.5">
                        <CreditCard size={14} className="text-brand-primary" />
                        <span>فتح حساب آجل وائتمان تجاري</span>
                      </div>
                      <p className="text-[11px] text-gray-500">تمكين العميل من الشراء بالآجل وفق سقف مالي محدد</p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formData.allowCredit}
                        onChange={(e) => setFormData({ ...formData, allowCredit: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer dark:bg-navy-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-gray-600 peer-checked:bg-emerald-500"></div>
                    </label>
                  </div>

                  {formData.allowCredit && (
                    <div className="space-y-1.5 pt-2 border-t border-gray-200 dark:border-navy-800 animate-fadeIn">
                      <label className="text-xs font-bold text-emerald-600 dark:text-emerald-400">سقف المديونية الأقصى (Credit Limit) ر.ي</label>
                      <input
                        type="number"
                        placeholder="مثال: 500000"
                        value={formData.creditLimit || ''}
                        onChange={(e) => setFormData({ ...formData, creditLimit: Number(e.target.value) })}
                        className="input-field w-full text-xs font-mono font-black"
                      />
                    </div>
                  )}
                </div>

                {/* الرصيد الافتتاحي للديون */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-rose-500">الرصيد الافتتاحي الحالي (دين) ر.ي</label>
                  <input 
                    type="number" 
                    step="1" 
                    className="input-field w-full text-xs font-mono" 
                    value={formData.debt} 
                    onChange={(e) => setFormData({...formData, debt: Number(e.target.value)})} 
                  />
                </div>

                <div className="pt-2">
                  <button 
                    type="submit" 
                    disabled={isSubmitting}
                    className="btn-primary w-full py-4 text-base font-black disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmitting ? 'جاري الحفظ...' : (editingCustomer ? 'تحديث بيانات العميل' : 'حفظ وتسجيل العميل')}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* B2B Onboarding Invitation Modal */}
      <B2BInvitationModal
        isOpen={Boolean(b2bInviteCustomer)}
        onClose={() => setB2bInviteCustomer(null)}
        customer={b2bInviteCustomer}
        profile={profile}
      />

      {/* Royal VIP License & Connection Verification Modal */}
      <AnimatePresence>
        {isVipLicenseAlertOpen && (
          <div className="fixed inset-0 z-[10010] flex items-center justify-center p-4" dir="rtl">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsVipLicenseAlertOpen(false)}
              className="absolute inset-0 bg-slate-950/80 backdrop-blur-md"
            />
            <motion.div
              initial={{ scale: 0.9, y: 20, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, y: 20, opacity: 0 }}
              className="relative w-full max-w-lg bg-gradient-to-b from-slate-900 via-navy-900 to-slate-950 border border-royal-gold/30 rounded-[2.5rem] p-8 shadow-2xl z-10 overflow-hidden text-center"
            >
              {/* Background Glow */}
              <div className="absolute -top-16 -right-16 w-48 h-48 bg-royal-gold/10 rounded-full blur-3xl pointer-events-none" />
              <div className="absolute -bottom-16 -left-16 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

              {vipAlertReason === 'offline' ? (
                <div className="space-y-5">
                  <div className="w-20 h-20 bg-rose-500/10 border border-rose-500/30 text-rose-400 rounded-3xl flex items-center justify-center mx-auto shadow-lg shadow-rose-500/10">
                    <WifiOff size={40} className="animate-pulse" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-2xl font-black text-white">الاتصال بالإنترنت مطلوب</h3>
                    <p className="text-sm text-gray-300 leading-relaxed">
                      عذراً، يتطلب فتح بوابة زبائن VIP وتوليد بطاقات التفعيل ومزامنة الحسابات اتصالاً نشطاً بالإنترنت للتحقق الآمن ومزامنة السحابة فورياً.
                    </p>
                  </div>
                  <div className="p-4 bg-navy-950/60 rounded-2xl border border-white/5 text-xs text-amber-300 font-bold flex items-center justify-center gap-2">
                    <Sparkles size={16} className="text-royal-gold shrink-0" />
                    <span>تأكد من الاتصال بشبكة الواي فاي أو بيانات الهاتف وأعد المحاولة.</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <button
                      onClick={() => {
                        if (navigator.onLine) {
                          setIsVipLicenseAlertOpen(false);
                          checkVipAccessAndExecute(() => setIsVipModalOpen(true));
                        } else {
                          alert('لا يزال جهازك غير متصل بالإنترنت حالياً.');
                        }
                      }}
                      className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 rounded-2xl font-black text-sm shadow-lg shadow-amber-500/20 hover:brightness-110 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RefreshCw size={16} />
                      <span>إعادة الفحص الآن</span>
                    </button>
                    <button
                      onClick={() => setIsVipLicenseAlertOpen(false)}
                      className="w-full py-3.5 bg-white/10 hover:bg-white/15 text-white rounded-2xl font-bold text-sm transition-all cursor-pointer"
                    >
                      إغلاق
                    </button>
                  </div>
                </div>
              ) : vipAlertReason === 'expired' ? (
                <div className="space-y-5">
                  <div className="w-20 h-20 bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded-3xl flex items-center justify-center mx-auto shadow-lg shadow-amber-500/10">
                    <Crown size={40} className="text-[#d4af37] animate-bounce" />
                  </div>
                  <div className="space-y-2">
                    <span className="px-3 py-1 bg-rose-500/15 border border-rose-500/30 text-rose-400 rounded-full text-xs font-black inline-block">
                      انتهت فترة الاشتراك
                    </span>
                    <h3 className="text-2xl font-black text-white">انتهت باقة تطبيق الزبائن VIP</h3>
                    <p className="text-sm text-gray-300 leading-relaxed">
                      لقد انتهت فترة ترخيص وباقة تطبيق الزبائن الخاصة بمتجرك ({profile?.shopName || 'متجرك'}). يرجى تجديد الاشتراك مع إدارة النظام لإعادة تفعيل البوابة ومزامنة الزبائن فوراً.
                    </p>
                  </div>
                  <div className="p-4 bg-navy-950/60 rounded-2xl border border-white/5 text-xs text-gray-300 space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">معرف المتجر:</span>
                      <span className="font-mono text-royal-gold font-bold">{profile?.ownerId || 'store-id'}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">اسم المحل:</span>
                      <span className="font-bold text-white">{profile?.shopName || 'المحل'}</span>
                    </div>
                  </div>
                    <div className="grid grid-cols-2 gap-3 pt-2">
                    <a
                      href={`https://wa.me/967772315106?text=${encodeURIComponent(`👑 مرحباً إدارة النظام (SuperAdmin)، أود تجديد باقة واشتراك تطبيق الزبائن VIP لمتجري:\nاسم المحل: ${profile?.shopName || 'المحل'}\nمعرف المحل: ${profile?.ownerId || 'store-id'}\nرقم الهاتف: ${profile?.phone || ''}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-3.5 bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-500 text-slate-950 rounded-2xl font-black text-sm shadow-lg shadow-amber-500/20 hover:brightness-110 transition-all flex items-center justify-center gap-2 text-decoration-none"
                    >
                      <Crown size={16} className="text-slate-950" />
                      <span>تجديد الاشتراك فوراً</span>
                    </a>
                    <button
                      onClick={() => setIsVipLicenseAlertOpen(false)}
                      className="w-full py-3.5 bg-white/10 hover:bg-white/15 text-white rounded-2xl font-bold text-sm transition-all cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="w-20 h-20 bg-royal-gold/10 border border-royal-gold/30 text-royal-gold rounded-3xl flex items-center justify-center mx-auto shadow-lg shadow-amber-500/10">
                    <Crown size={40} className="text-[#d4af37] animate-pulse" />
                  </div>
                  <div className="space-y-2">
                    <span className="px-3 py-1 bg-royal-gold/15 border border-royal-gold/30 text-royal-gold rounded-full text-xs font-black inline-block">
                      ميزة ملكية VIP 🌟
                    </span>
                    <h3 className="text-2xl font-black text-white">تفعيل باقة تطبيق الزبائن مطلوب</h3>
                    <p className="text-sm text-gray-300 leading-relaxed">
                      بوابة وتطبيق الزبائن الملكية (VIP Customer Portal & Mobile App) غير مفعلة لهذا المتجر حالياً. يرجى التواصل مع إدارة النظام (SuperAdmin) لتفعيل باقة الزبائن وفتح البوابة وتوليد بطاقات الدخول التلقائية.
                    </p>
                  </div>
                  <div className="p-4 bg-navy-950/60 rounded-2xl border border-white/5 text-xs text-gray-300 space-y-1.5">
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">معرف المتجر:</span>
                      <span className="font-mono text-royal-gold font-bold">{profile?.ownerId || 'store-id'}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-gray-400">اسم المحل:</span>
                      <span className="font-bold text-white">{profile?.shopName || 'المحل'}</span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 pt-2">
                    <a
                      href={`https://wa.me/967772315106?text=${encodeURIComponent(`👑 مرحباً إدارة النظام (SuperAdmin)، أود تفعيل باقة واشتراك تطبيق الزبائن VIP لمتجري:\nاسم المحل: ${profile?.shopName || 'المحل'}\nمعرف المحل: ${profile?.ownerId || 'store-id'}\nرقم الهاتف: ${profile?.phone || ''}`)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-3.5 bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-500 text-slate-950 rounded-2xl font-black text-sm shadow-lg shadow-amber-500/20 hover:brightness-110 transition-all flex items-center justify-center gap-2 text-decoration-none"
                    >
                      <Crown size={16} className="text-slate-950" />
                      <span>طلب التفعيل من السوبر أدمن</span>
                    </a>
                    <button
                      onClick={() => setIsVipLicenseAlertOpen(false)}
                      className="w-full py-3.5 bg-white/10 hover:bg-white/15 text-white rounded-2xl font-bold text-sm transition-all cursor-pointer"
                    >
                      إغلاق
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal: رفع أو خفض سقف الدين للعميل */}
      {isCreditLimitModalOpen && selectedCustomerForCreditLimit && (
        <div className="fixed inset-0 z-[10020] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
          <div className="relative w-full max-w-md bg-white dark:bg-navy-900 border border-amber-500/30 rounded-3xl shadow-2xl p-6 space-y-4 my-auto animate-in fade-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-navy-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center font-bold">
                  <TrendingUp size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-navy-900 dark:text-white">
                    ضبط سقف الدين للعميل
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    رفع السقف الائتماني أو خفضه للعميل
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreditLimitModalOpen(false)}
                className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-white rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* بيانات العميل الحالية */}
            <div className="p-3.5 bg-gray-50 dark:bg-navy-800 rounded-2xl space-y-1.5 text-xs">
              <div className="flex justify-between font-bold">
                <span className="text-gray-400">اسم العميل:</span>
                <span className="text-navy-900 dark:text-white">{selectedCustomerForCreditLimit.name}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-gray-400">الدين الحالي:</span>
                <span className="text-danger font-black">{selectedCustomerForCreditLimit.debt.toLocaleString()} ر.ي</span>
              </div>
              <div className="flex justify-between font-bold">
                <span className="text-gray-400">السقف الحالي:</span>
                <span className="text-emerald-500 font-black">{(selectedCustomerForCreditLimit.creditLimit || 100000).toLocaleString()} ر.ي</span>
              </div>
            </div>

            {/* حقل الإدخال */}
            <div className="space-y-1.5">
              <label className="block text-xs font-black text-gray-700 dark:text-gray-300">
                السقف الائتماني الجديد (ر.ي)
              </label>
              <input
                type="number"
                step="5000"
                value={creditLimitInput}
                onChange={(e) => setCreditLimitInput(Number(e.target.value) || 0)}
                className="w-full p-3 rounded-xl border-2 border-amber-500/40 bg-white dark:bg-navy-950 text-navy-900 dark:text-white font-black text-lg text-right focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* أزرار سريعة للرفع والخفض */}
            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-gray-400 block">إجراءات سريعة لرفع وخفض السقف:</span>
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => setCreditLimitInput(prev => Math.max(0, prev - 100000))}
                  className="py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[10px] font-black transition cursor-pointer"
                >
                  -100 ألف
                </button>
                <button
                  type="button"
                  onClick={() => setCreditLimitInput(prev => Math.max(0, prev - 50000))}
                  className="py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-[10px] font-black transition cursor-pointer"
                >
                  -50 ألف
                </button>
                <button
                  type="button"
                  onClick={() => setCreditLimitInput(prev => prev + 50000)}
                  className="py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-black transition cursor-pointer"
                >
                  +50 ألف
                </button>
                <button
                  type="button"
                  onClick={() => setCreditLimitInput(prev => prev + 100000)}
                  className="py-1.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-[10px] font-black transition cursor-pointer"
                >
                  +100 ألف
                </button>
              </div>
            </div>

            {/* أزرار الحفظ والإلغاء */}
            <div className="pt-3 border-t border-gray-100 dark:border-navy-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsCreditLimitModalOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-navy-800 text-gray-500 text-xs font-bold"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isUpdatingCreditLimit}
                onClick={() => handleSaveCreditLimit(creditLimitInput)}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black text-xs shadow-md transition disabled:opacity-50 cursor-pointer"
              >
                {isUpdatingCreditLimit ? 'جاري الحفظ...' : 'حفظ السقف الجديد'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: كشف حساب تفصيلي للعميل */}
      {isStatementModalOpen && selectedCustomerForStatement && (
        <div className="fixed inset-0 z-[10020] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
          <div className="relative w-full max-w-2xl bg-white dark:bg-navy-900 border border-blue-500/30 rounded-3xl shadow-2xl p-5 sm:p-6 space-y-4 my-auto animate-in fade-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-gray-100 dark:border-navy-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center font-bold">
                  <FileText size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-navy-900 dark:text-white">
                    كشف حساب تفصيلي: {selectedCustomerForStatement.name}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    تقرير الحساب والديون والفواتير السابقة له وعليه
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

            {/* ملخص كشف الحساب */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-3 bg-gray-50 dark:bg-navy-800 rounded-2xl">
                <span className="text-gray-400 block text-[10px]">رقم الهاتف:</span>
                <span className="font-bold text-navy-900 dark:text-white font-mono">{selectedCustomerForStatement.phone}</span>
              </div>
              <div className="p-3 bg-gray-50 dark:bg-navy-800 rounded-2xl">
                <span className="text-gray-400 block text-[10px]">سقف الدين:</span>
                <span className="font-bold text-emerald-500 font-mono">{(selectedCustomerForStatement.creditLimit || 100000).toLocaleString()} ر.ي</span>
              </div>
              <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-2xl">
                <span className="text-red-500 block text-[10px] font-bold">إجمالي الدين الحالي:</span>
                <span className="font-black text-red-600 dark:text-red-400 text-sm font-mono">{selectedCustomerForStatement.debt.toLocaleString()} ر.ي</span>
              </div>
              <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-2xl">
                <span className="text-blue-500 block text-[10px] font-bold">عدد الفواتير المسجلة:</span>
                <span className="font-black text-blue-600 dark:text-blue-400 text-sm font-mono">{statementInvoices.length} فاتورة</span>
              </div>
            </div>

            {/* جدول الفواتير السابقة */}
            <div className="flex-1 overflow-y-auto border border-gray-100 dark:border-navy-800 rounded-2xl">
              <table className="w-full text-right text-xs">
                <thead className="bg-gray-50 dark:bg-navy-800/80 text-gray-400 font-bold border-b border-gray-100 dark:border-navy-800 sticky top-0">
                  <tr>
                    <th className="p-2.5">رقم الفاتورة والتاريخ</th>
                    <th className="p-2.5">طريقة الدفع</th>
                    <th className="p-2.5">قيمة الفاتورة</th>
                    <th className="p-2.5">الأصناف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-navy-800">
                  {loadingStatement ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-gray-400">
                        جاري تحميل كشف الحساب...
                      </td>
                    </tr>
                  ) : statementInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="p-6 text-center text-gray-400">
                        لا توجد فواتير مبيعات مسجلة لهذا العميل حتى الآن.
                      </td>
                    </tr>
                  ) : (
                    statementInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-gray-50 dark:hover:bg-navy-800/40">
                        <td className="p-2.5">
                          <div className="font-mono font-bold text-navy-900 dark:text-white">
                            #{inv.id.slice(-6)}
                          </div>
                          <div className="text-[10px] text-gray-400">
                            {inv.createdAt?.toDate ? format(inv.createdAt.toDate(), 'yyyy-MM-dd') : 'مسجل'}
                          </div>
                        </td>
                        <td className="p-2.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            inv.paymentMethod === 'debt' ? 'bg-red-500/10 text-red-500' : 'bg-emerald-500/10 text-emerald-500'
                          }`}>
                            {inv.paymentMethod === 'debt' ? 'آجل (دين)' : 'نقدي'}
                          </span>
                        </td>
                        <td className="p-2.5 font-bold text-navy-900 dark:text-white">
                          {(inv.total || 0).toLocaleString()} ر.ي
                        </td>
                        <td className="p-2.5 text-gray-500 dark:text-gray-400 max-w-xs truncate">
                          {inv.items?.map((it: any) => it.name).join(', ') || '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* أزرار طباعة ومشاركة واتساب */}
            <div className="pt-3 border-t border-gray-100 dark:border-navy-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => printReceipt('customer_debt', selectedCustomerForStatement, shopSettings)}
                className="px-4 py-2 rounded-xl bg-navy-900 dark:bg-white text-white dark:text-navy-900 font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Printer size={14} />
                <span>طباعة كشف الحساب</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const msg = `*كشف حساب العميل: ${selectedCustomerForStatement.name}*\n` +
                      `إجمالي الديون الحالية: ${selectedCustomerForStatement.debt.toLocaleString()} ر.ي\n` +
                      `سقف الائتمان: ${(selectedCustomerForStatement.creditLimit || 100000).toLocaleString()} ر.ي\n` +
                      `عدد الفواتير: ${statementInvoices.length}\n` +
                      `صادر من: ${profile?.shopName || 'Jam System Pro'}`;
                    const url = `https://wa.me/${selectedCustomerForStatement.phone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(msg)}`;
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

      <MessageModal 
        isOpen={messageModal.isOpen}
        onClose={() => setMessageModal(prev => ({ ...prev, isOpen: false }))}
        phone={messageModal.phone}
        initialMessage={messageModal.message}
        title={messageModal.title}
      />
      <VipActivationModal 
        isOpen={isVipModalOpen} 
        onClose={() => setIsVipModalOpen(false)} 
        profile={profile} 
      />

      {/* كشف الجوالات والأجهزة والديون المدمج للعميل */}
      <CustomerDeviceLedgerModal
        isOpen={!!selectedCustomerForDeviceLedger}
        onClose={() => setSelectedCustomerForDeviceLedger(null)}
        customer={selectedCustomerForDeviceLedger}
        profile={profile}
        onCustomerUpdated={(updated) => {
          setCustomers(prev => prev.map(c => c.id === updated.id ? { ...c, ...updated } : c));
          setSelectedCustomerForDeviceLedger(updated);
        }}
      />
    </div>
  );
}

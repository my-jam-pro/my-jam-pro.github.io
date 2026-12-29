import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Store, 
  User, 
  Phone, 
  Lock, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Layers,
  Copy,
  Check,
  Printer,
  Share2,
  ExternalLink,
  Crown,
  FileCheck,
  Building2,
  Key,
  Smartphone,
  Trash2,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { db } from '../firebase';
import { 
  doc, 
  setDoc, 
  serverTimestamp, 
  getDoc, 
  collection, 
  query, 
  where, 
  onSnapshot, 
  deleteDoc, 
  updateDoc, 
  getDocs 
} from 'firebase/firestore';
import { QRCodeSVG } from 'qrcode.react';
import confetti from 'canvas-confetti';
import { unifiedOfflineStoreEngine } from '../services/UnifiedOfflineStoreEngine';
import { Customer } from '../types';
import { ImportFromContactsButton } from './ImportFromContactsButton';
import { hashSecretPin } from '../utils/passwordHashUtil';
import { tierKeyToLevel } from '../utils/commercialTierHierarchy';
import { createResilientUser, ensureActiveClientAuth, withFastFirestoreCommit } from '../services/resilientAuthService';
import { AccountPrefixService } from '../services/accountPrefixService';
import { useAppLinks, OFFICIAL_PROJECT_LINKS } from '../services/appLinksService';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { isRetailOnlyProfile } from '../utils/merchantTierPolicy';

export interface SmartDualAccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  registeringMerchantProfile?: any;
  onSuccess?: (accountData: any) => void;
}

export type AccountCategory = 'citizen' | 'merchant';
export type BusinessTier = 'importer' | 'mega_wholesale' | 'wholesale' | 'retailer';
export type AllowedOrderType = 'credit' | 'cash' | 'deposit' | 'all';

export const SmartDualAccountModal: React.FC<SmartDualAccountModalProps> = ({
  isOpen,
  onClose,
  registeringMerchantProfile,
  onSuccess
}) => {
  // Default to 'merchant' as shown in the approved registration form
  const [accountCategory, setAccountCategory] = useState<AccountCategory>('merchant');
  
  // Common Form States
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  
  // Merchant Specific States
  const [selectedTier, setSelectedTier] = useState<BusinessTier>('retailer');
  const [shopName, setShopName] = useState('');
  const [shopNumber, setShopNumber] = useState('');
  const [allowedOrderType, setAllowedOrderType] = useState<AllowedOrderType>('all');
  const [creditLimit, setCreditLimit] = useState<string>('500000');
  const [showAdvancedMerchantFields, setShowAdvancedMerchantFields] = useState(false);
  
  // Status states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<any | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Previous Activations Drawer inside Voucher
  const [showPreviousAccounts, setShowPreviousAccounts] = useState(false);
  const [previousAccounts, setPreviousAccounts] = useState<any[]>([]);
  const [resetState, setResetState] = useState<Record<string, string>>({});

  // Voucher Number
  const voucherNumber = useMemo(() => {
    return `VIP-${Math.floor(100000 + Math.random() * 900000)}`;
  }, [createdResult, isOpen]);

  const resolvedActiveMerchantProfile = useMemo(() => {
    if (registeringMerchantProfile && (registeringMerchantProfile.shopId || registeringMerchantProfile.ownerId || registeringMerchantProfile.uid)) {
      return registeringMerchantProfile;
    }
    try {
      const cachedProfileStr = localStorage.getItem('jam_user_profile') || localStorage.getItem('jam_active_user');
      if (cachedProfileStr) {
        return JSON.parse(cachedProfileStr);
      }
    } catch {}
    return registeringMerchantProfile;
  }, [registeringMerchantProfile, isOpen]);

  const isRetailOnlyUser = useMemo(
    () => isRetailOnlyProfile(resolvedActiveMerchantProfile),
    [resolvedActiveMerchantProfile]
  );

  useEffect(() => {
    if (isRetailOnlyUser && accountCategory !== 'citizen') {
      setAccountCategory('citizen');
    }
  }, [isRetailOnlyUser, isOpen]);

  const registeringShopId =
    resolvedActiveMerchantProfile?.shopId ||
    resolvedActiveMerchantProfile?.ownerId ||
    resolvedActiveMerchantProfile?.uid ||
    'main_hub_store';
  const registeringShopName =
    resolvedActiveMerchantProfile?.shopName ||
    resolvedActiveMerchantProfile?.name ||
    'Jam system pro';

  // Load previously registered & saved customer accounts strictly isolated for THIS store (including multi-store linked customers)
  useEffect(() => {
    if (!isOpen || !registeringShopId) return;

    const targetStoreId = String(registeringShopId).trim();

    const isRecordLinkedToCurrentStore = (rec: any): boolean => {
      if (!rec) return false;
      const storeLinks = [
        rec.storeId,
        rec.ownerId,
        rec.shopId,
        rec.primaryStoreId,
        rec.createdByMerchantId,
        ...(Array.isArray(rec.associatedStores) ? rec.associatedStores : []),
        ...(Array.isArray(rec.linkedStores) ? rec.linkedStores : [])
      ]
        .filter(Boolean)
        .map((v: any) => String(v).trim());
      return storeLinks.includes(targetStoreId);
    };

    let clientsByStore: any[] = [];
    let storeSubCustomers: any[] = [];
    let multiStoreCustomers: any[] = [];

    const mergeAndPublish = () => {
      const merged = new Map<string, any>();
      const addItem = (item: any) => {
        if (!item || !isRecordLinkedToCurrentStore(item)) return;
        if (item.status === 'deleted' || item.isDeleted === true) return;
        const cleanPhone = String(item.phone || item.username || item.id || '').replace(/[\s\-\(\)]/g, '').trim();
        const key = cleanPhone || item.id;
        if (!key) return;
        const assoc = Array.isArray(item.associatedStores)
          ? item.associatedStores
          : Array.isArray(item.linkedStores)
          ? item.linkedStores
          : [];
        const isMultiStore = assoc.length > 1;
        const existing = merged.get(key);
        merged.set(key, {
          ...(existing || {}),
          ...item,
          id: existing?.id || item.id || key,
          clientName: item.clientName || item.name || existing?.clientName || existing?.name || 'عميل مسجل',
          phone: item.phone || existing?.phone || cleanPhone,
          username: item.username || existing?.username || item.phone || cleanPhone,
          password: item.password || item.portalPassword || item.vipCode || existing?.password || '123456',
          isMultiStoreCustomer: isMultiStore || existing?.isMultiStoreCustomer || false,
          linkedStoresCount: Math.max(assoc.length, existing?.linkedStoresCount || 1)
        });
      };

      clientsByStore.forEach(addItem);
      storeSubCustomers.forEach(addItem);
      multiStoreCustomers.forEach(addItem);

      setPreviousAccounts(Array.from(merged.values()));
    };

    const qClients = query(
      collection(db, 'clients'),
      where('storeId', '==', targetStoreId)
    );
    const unsubClients = onSnapshot(qClients, (snap) => {
      clientsByStore = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      mergeAndPublish();
    }, () => {});

    const qStoreSub = collection(db, 'stores', targetStoreId, 'customers');
    const unsubStoreSub = onSnapshot(qStoreSub, (snap) => {
      storeSubCustomers = snap.docs.map((d) => ({ id: d.id, storeId: targetStoreId, ...d.data() }));
      mergeAndPublish();
    }, () => {});

    const qMultiCust = query(
      collection(db, 'customers'),
      where('associatedStores', 'array-contains', targetStoreId)
    );
    const unsubMultiCust = onSnapshot(qMultiCust, (snap) => {
      multiStoreCustomers = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      mergeAndPublish();
    }, () => {});

    return () => {
      unsubClients();
      unsubStoreSub();
      unsubMultiCust();
    };
  }, [isOpen, registeringShopId]);

  // Determine unified single-letter prefix based on selected merchant tier
  const tierPrefix = useMemo(() => {
    return AccountPrefixService.getPrefix(selectedTier, 'owner');
  }, [selectedTier]);

  const tierLabel = useMemo(() => {
    switch (selectedTier) {
      case 'importer': return 'مستورد كبار';
      case 'mega_wholesale': return 'جملة الجملة';
      case 'wholesale': return 'تاجر جملة';
      case 'retailer': return 'تاجر تجزئة';
      default: return 'تاجر تجزئة';
    }
  }, [selectedTier]);

  const cleanPhone = useMemo(() => {
    return phone.replace(/[\s\-\(\)]/g, '').replace(/^[a-zA-Z_]+/, '').trim();
  }, [phone]);

  const previewPrefixedUsername = useMemo(() => {
    if (!cleanPhone) return `${tierPrefix}...`;
    return `${tierPrefix}${cleanPhone}`;
  }, [tierPrefix, cleanPhone]);

  const fallbackCopyText = (text: string) => {
    try {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.top = '-9999px';
      textArea.style.left = '-9999px';
      textArea.setAttribute('readonly', '');
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
    } catch {}
  };

  const handleCopy = (text: string, fieldKey: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && document.hasFocus()) {
        navigator.clipboard.writeText(text).catch(() => {
          fallbackCopyText(text);
        });
      } else {
        fallbackCopyText(text);
      }
    } catch {
      fallbackCopyText(text);
    }
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleReset = () => {
    setPhone('');
    setPassword('');
    setFullName('');
    setShopName('');
    setShopNumber('');
    setCreditLimit('500000');
    setAllowedOrderType('all');
    setShowAdvancedMerchantFields(false);
    setError(null);
    setCreatedResult(null);
  };

  const handleResetCustomerFingerprint = async (acc: any) => {
    const targetPhone = (acc.phone || '').replace(/[\s\-\(\)]/g, '').trim();
    if (!targetPhone) return;
    setResetState(prev => ({ ...prev, [acc.id]: 'loading' }));
    try {
      const usersRef = collection(db, 'users');
      const qUsers = query(usersRef, where('phone', '==', targetPhone));
      const snap = await getDocs(qUsers);
      for (const d of snap.docs) {
        await updateDoc(doc(db, 'users', d.id), {
          registered_mobiles: [],
          registered_pcs: [],
          hwid: null,
          updatedAt: serverTimestamp()
        });
      }
      setResetState(prev => ({ ...prev, [acc.id]: 'success' }));
      setTimeout(() => {
        setResetState(prev => {
          const next = { ...prev };
          delete next[acc.id];
          return next;
        });
      }, 3000);
    } catch (e) {
      setResetState(prev => ({ ...prev, [acc.id]: 'error' }));
    }
  };

  const handleDeleteAccountRecord = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'clients', id));
    } catch (e) {}
  };

  const { links: officialLinks } = useAppLinks();

  const buildVoucherShareMessage = (data: any) => {
    const isMerchant = data.category === 'merchant' || data.role === 'merchant_client';
    const customerApkUrl = officialLinks.customerApkDownloadUrl || OFFICIAL_PROJECT_LINKS.customerApkDirectUrl;
    const merchantApkUrl = officialLinks.apkDownloadUrl || OFFICIAL_PROJECT_LINKS.merchantApkDirectUrl;
    const desktopExeUrl = officialLinks.exeDownloadUrl || OFFICIAL_PROJECT_LINKS.desktopExeDirectUrl;
    const facebookUrl = officialLinks.facebookPageUrl || OFFICIAL_PROJECT_LINKS.facebook;
    const websiteUrl = officialLinks.officialWebsiteUrl || officialLinks.webAppUrl || OFFICIAL_PROJECT_LINKS.websiteUrl;
    const storeRegistrar = data.supplierLinked || data.storeLinked || registeringShopName;
    const activeVoucherNum = data.voucherNumber || voucherNumber;

    if (isMerchant) {
      const partnerName = data.shopName || data.ownerName || data.name || 'شريكنا المعتمد';
      const accountType = data.tierLabel || tierLabel || 'تاجر تجزئة';
      return (
`🤝 *أهلاً وسهلاً بشريك النجاح (${partnerName})* 🤝
تم تفعيل حسابكم التجاري وربطه بنجاح للعمل المشترك مع *(${storeRegistrar})*.

✅ *سند اعتماد وتفعيل حساب تجاري (B2B)*
• *رقم السند:* ${activeVoucherNum}
• *اسم المستخدم:* ${data.username || data.phone}
• *كلمة المرور الجديدة:* ${data.password || '123456'}
• *نوع الحساب:* ${accountType}

🔗 *إشعار ربط الحساب وتحديث كلمة السر:*
تم ربط حسابك بمتجر *(${storeRegistrar})* وتحديث كلمة السر السابقة بكلمة المرور الجديدة الموضحة أعلاه. يمكنك الدخول باسم المستخدم وكلمة السر الجديدة لمتابعة عروض وحسابات أي محل مرتبط بك عبر اختيار المتجر من داخل التطبيق.

🚀 *ابدأ العمل الآن:*
يمكنكم عبر منظومة **JAM System Pro** إدارة مبيعاتكم ومخزونكم بالكامل، واستلام فواتيرنا ومطابقة كشوفات الحساب تلقائياً بضغطة زر ومن أي جهاز:

📱 *تحميل نسخة الجوال (Android APK):*
${merchantApkUrl}

💻 *تحميل نسخة الكمبيوتر (Windows EXE):*
${desktopExeUrl}

━━━━━━━━━━━━━━━
🏢 *منظومة JAM System Pro (نمبر ون)*
تطوير: شركة العصر الحديث للأنظمة المحاسبية والتقنية
• 💬 *تواصل مع مالك المشروع (للاستفسار والشكاوى):* https://wa.me/967777652705
• 📘 *فيسبوك:* ${facebookUrl}
• 🌐 *الموقع الرسمي:* ${websiteUrl}`
      );
    }

    const clientName = data.name || data.clientName || 'عميلنا الكريم';
    return (
`✨ *أهلاً ومرحباً بك أخي الكريم (${clientName})* ✨
يسعدنا انضمامك إلى قائمة عملائنا المميزين لدى *(${storeRegistrar})*.

✅ *سند اعتماد وتفعيل حساب عميل*
• *رقم السند:* ${activeVoucherNum}
• *اسم المستخدم:* ${data.username || data.phone}
• *كلمة المرور الجديدة:* ${data.password || '123456'}
• *تصنيف الحساب:* عميل VIP

🔗 *إشعار ربط الحساب وتحديث كلمة السر:*
تم ربط حسابك بمتجر *(${storeRegistrar})* وتحديث كلمة السر السابقة بكلمة المرور الجديدة الموضحة أعلاه. يمكنك الدخول باسم المستخدم وكلمة السر الجديدة لمتابعة عروض وحسابات أي محل مرتبط بك عبر اختيار المتجر من داخل التطبيق.

🎁 *مزايا حسابك:*
يمكنك الآن متابعة أحدث العروض الحصرية، وتصفح منتجاتنا، والاطلاع على كشف حسابك وفواتيرك أولاً بأول عبر تطبيق **(JAM - بوابة العملاء)**.

📲 *رابط تحميل تطبيق العملاء (أندرويد):*
${customerApkUrl}

━━━━━━━━━━━━━━━
🏢 *منظومة JAM للأنظمة المحاسبية والتجارية*
تطوير: شركة العصر الحديث للأنظمة المحاسبية والتقنية
• 💬 *للدعم الفني والشكاوى (الإدارة):* https://wa.me/967777652705
• 📘 *صفحتنا على فيسبوك:* ${facebookUrl}
• 🌐 *الموقع الرسمي ومركز التحميل:* ${websiteUrl}`
    );
  };

  const handleShareWhatsApp = (targetData?: any) => {
    const data = targetData || createdResult;
    if (!data) return;
    const message = buildVoucherShareMessage(data);

    let targetPhone = (data.phone || '').replace(/\D/g, '');
    if (targetPhone.length === 9 && !targetPhone.startsWith('967')) {
      targetPhone = '967' + targetPhone;
    }
    const whatsappUrl = `https://wa.me/${targetPhone}?text=${encodeURIComponent(message)}`;
    const a = document.createElement('a');
    a.href = whatsappUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleGenericShareVoucher = async (targetData?: any) => {
    const data = targetData || createdResult;
    if (!data) return;
    const shareText = buildVoucherShareMessage(data);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `سند اعتماد حساب - ${data.shopName || data.name}`,
          text: shareText
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    handleCopy(shareText, 'full_share');
  };

  const handleSaveVoucherPdf = async (targetData?: any) => {
    const data = targetData || createdResult;
    if (!data) return;
    try {
      const targetEl = document.getElementById('smart-dual-voucher-card');
      if (targetEl) {
        const canvas = await html2canvas(targetEl, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#0b0f17'
        });
        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a4'
        });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const margin = 12;
        const maxW = pageWidth - margin * 2;
        const imgH = (canvas.height * maxW) / canvas.width;
        pdf.addImage(imgData, 'PNG', margin, margin, maxW, imgH);
        const safeName = (data.shopName || data.name || data.username || 'account').replace(/\s+/g, '_');
        pdf.save(`سند_اعتماد_${safeName}.pdf`);
        return;
      }
    } catch {}
    handlePrintVoucher(data);
  };

  const handlePrintVoucher = (targetData?: any) => {
    const data = targetData || createdResult;
    if (!data) return;
    const isMerchant = data.category === 'merchant' || data.role === 'merchant_client';
    const directLoginUrl = isMerchant
      ? `${window.location.origin}/#/dashboard`
      : `${window.location.origin}/#/portal?store=${registeringShopId}`;

    const existingFrame = document.getElementById('jam-dual-voucher-print-iframe');
    if (existingFrame) existingFrame.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'jam-dual-voucher-print-iframe';
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const printDoc = iframe.contentWindow?.document;
    if (!printDoc) {
      window.print();
      return;
    }

    printDoc.open();
    printDoc.write(`
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
        <head>
          <meta charset="utf-8">
          <title>سند اعتماد حساب - ${data.shopName || data.name}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap');
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body { 
              font-family: 'Cairo', sans-serif; 
              background: #ffffff; 
              color: #0f172a; 
              padding: 20px;
              direction: rtl;
            }
            .voucher-card {
              border: 3px double #d4af37;
              border-radius: 16px;
              padding: 24px;
              max-width: 680px;
              margin: 0 auto;
              background: #ffffff;
            }
            .header {
              text-align: center;
              border-bottom: 2px dashed #cbd5e1;
              padding-bottom: 14px;
              margin-bottom: 16px;
            }
            .title {
              font-size: 20px;
              font-weight: 900;
              color: #0f172a;
            }
            .subtitle {
              font-size: 12px;
              font-weight: 700;
              color: #b45309;
              margin-top: 2px;
            }
            .meta-row {
              display: flex;
              justify-content: space-between;
              font-size: 11px;
              color: #475569;
              font-weight: 700;
              margin-top: 10px;
              background: #f8fafc;
              padding: 6px 12px;
              border-radius: 8px;
            }
            .grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 10px;
              margin: 16px 0;
            }
            .box {
              background: #f8fafc;
              border: 1px solid #e2e8f0;
              border-radius: 10px;
              padding: 10px 12px;
            }
            .label {
              font-size: 11px;
              color: #64748b;
              font-weight: 700;
            }
            .val {
              font-size: 14px;
              font-weight: 900;
              color: #0f172a;
              margin-top: 2px;
            }
            .creds {
              background: #0f172a;
              color: #ffffff;
              border: 2px solid #d4af37;
              border-radius: 12px;
              padding: 14px 18px;
              margin: 16px 0;
              display: flex;
              justify-content: space-between;
              align-items: center;
            }
            .cred-lbl {
              font-size: 11px;
              color: #fbbf24;
              font-weight: 700;
            }
            .cred-val {
              font-size: 16px;
              font-weight: 900;
              font-family: monospace;
            }
            .seals {
              display: flex;
              justify-content: space-between;
              align-items: center;
              margin-top: 22px;
              padding-top: 14px;
              border-top: 1px solid #e2e8f0;
              font-size: 11px;
              font-weight: 700;
              color: #475569;
            }
            .stamp {
              width: 68px;
              height: 68px;
              border: 2px dashed #d4af37;
              border-radius: 50%;
              display: flex;
              align-items: center;
              justify-content: center;
              text-align: center;
              font-size: 10px;
              font-weight: 900;
              color: #b45309;
            }
            @media print {
              body { padding: 0; }
              .voucher-card { border-color: #000; }
            }
          </style>
        </head>
        <body>
          <div class="voucher-card">
            <div class="header">
              <div class="title">سند اعتماد وتفعيل حساب رسمي</div>
              <div class="subtitle">منظومة JAM System Pro المحاسبية والتجارية</div>
              <div class="meta-row">
                <span>رقم السند: ${voucherNumber}</span>
                <span>التاريخ: ${new Date().toLocaleDateString('ar-EG')}</span>
                <span>المسجِّل المعتمد: ${registeringShopName}</span>
              </div>
            </div>
            <div class="grid">
              <div class="box">
                <div class="label">${isMerchant ? 'اسم المحل / المنشأة:' : 'اسم العميل المعتمد:'}</div>
                <div class="val">${data.shopName || data.name}</div>
              </div>
              <div class="box">
                <div class="label">${isMerchant ? 'اسم المالك:' : 'نوع الحساب:'}</div>
                <div class="val">${isMerchant ? (data.ownerName || data.name) : 'عميل تطبيق الزبائن VIP'}</div>
              </div>
              <div class="box">
                <div class="label">رقم الهاتف المسجل:</div>
                <div class="val" style="font-family: monospace; direction: ltr; text-align: right;">${data.phone}</div>
              </div>
              <div class="box">
                <div class="label">الوجهة والصلاحية:</div>
                <div class="val">${isMerchant ? `${data.tierLabel || 'تاجر معتمد'} (${data.tierPrefix || 't_'})` : 'تطبيق الزبائن المباشر'}</div>
              </div>
            </div>
            <div class="creds">
              <div>
                <div class="cred-lbl">اسم المستخدم للدخول:</div>
                <div class="cred-val">${data.username || data.phone}</div>
              </div>
              <div>
                <div class="cred-lbl">كلمة المرور السرية:</div>
                <div class="cred-val">${data.password || '123456'}</div>
              </div>
              <div>
                <div class="cred-lbl">الباقة الممنوحة:</div>
                <div class="cred-val" style="color: #34d399;">${isMerchant ? 'شهران مجاناً (ERP)' : 'مفعل دائماً VIP'}</div>
              </div>
            </div>
            <div style="font-size: 11px; color: #475569; text-align: center; font-family: monospace; margin: 8px 0;">
              رابط الدخول المباشر: ${directLoginUrl}
            </div>
            <div class="seals">
              <div>توقيع المستلم: ........................</div>
              <div class="stamp">JAM PRO<br/>سند معتمد ✓</div>
              <div>اعتماد المسجِّل: ${registeringShopName}</div>
            </div>
          </div>
        </body>
      </html>
    `);
    printDoc.close();
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.print();
      }
    }, 300);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (cleanPhone.length < 6) {
      setError('يرجى إدخال رقم هاتف صحيح.');
      return;
    }

    if (password.length < 4) {
      setError('يجب ألا تقل كلمة المرور عن 4 خانات.');
      return;
    }

    if (accountCategory === 'citizen' && !fullName.trim()) {
      setError('يرجى إدخال اسم العميل بالكامل.');
      return;
    }

    if (accountCategory === 'merchant') {
      if (!shopName.trim()) {
        setError('يرجى إدخال اسم المحل التجاري.');
        return;
      }
      if (!fullName.trim()) {
        setError('يرجى إدخال اسم مالك المحل.');
        return;
      }
    }

    setLoading(true);

    try {
      await ensureActiveClientAuth(registeringMerchantProfile);

      if (accountCategory === 'citizen') {
        // =========================================================================
        // 1. تسجيل حساب: عميل مواطن (فرد) - تطبيق الزبائن فقط
        // =========================================================================
        const citizenPhone = cleanPhone;
        const userRef = doc(db, 'users', citizenPhone);
        const storeSet = new Set<string>([registeringShopId]);
        const existingUserDocIds = new Set<string>();
        try {
          const [existingSnap, phoneQuerySnap] = await Promise.all([
            getDoc(userRef),
            getDocs(query(collection(db, 'users'), where('phone', '==', citizenPhone)))
          ]);
          if (existingSnap.exists()) {
            existingUserDocIds.add(existingSnap.id);
            const oldData = existingSnap.data();
            if (Array.isArray(oldData.associatedStores)) oldData.associatedStores.forEach((s: string) => s && storeSet.add(s));
            if (Array.isArray(oldData.linkedStores)) oldData.linkedStores.forEach((s: string) => s && storeSet.add(s));
            if (oldData.ownerId) storeSet.add(oldData.ownerId);
            if (oldData.primaryStoreId) storeSet.add(oldData.primaryStoreId);
          }
          phoneQuerySnap.docs.forEach(d => {
            existingUserDocIds.add(d.id);
            const oldData = d.data();
            if (Array.isArray(oldData.associatedStores)) oldData.associatedStores.forEach((s: string) => s && storeSet.add(s));
            if (Array.isArray(oldData.linkedStores)) oldData.linkedStores.forEach((s: string) => s && storeSet.add(s));
            if (oldData.ownerId) storeSet.add(oldData.ownerId);
            if (oldData.primaryStoreId) storeSet.add(oldData.primaryStoreId);
          });
        } catch (_) {}
        const associatedStores: string[] = Array.from(storeSet);

        const citizenEmail = `${citizenPhone}@jam-pro.net`;
        const authProvision = await createResilientUser(citizenEmail, password, {
          name: fullName.trim(),
          role: 'customer',
          phone: citizenPhone,
          prefixedUsername: citizenPhone
        });
        const authUid = (authProvision?.uid || '').trim() || citizenPhone;
        const actualAuthEmail = authProvision?.email || citizenEmail;

        const hashedCitizenPassword = await hashSecretPin(password, citizenPhone);

        const citizenUserData: any = {
          uid: authUid,
          userId: citizenPhone,
          phone: citizenPhone,
          username: citizenPhone,
          prefixedUsername: citizenPhone,
          email: actualAuthEmail,
          loginEmail: citizenPhone,
          name: fullName.trim(),
          passwordHash: hashedCitizenPassword,
          role: 'customer',
          tierLevel: 5,
          isProgramUser: false,
          status: 'active',
          associatedStores,
          linkedStores: associatedStores,
          primaryStoreId: registeringShopId,
          ownerId: registeringShopId,
          storeId: registeringShopId,
          shopId: registeringShopId,
          createdBy: registeringShopId,
          createdByMerchantId: registeringShopId,
          createdByName: registeringShopName,
          accountType: 'citizen',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };

        const clientRef = doc(db, 'clients', `${registeringShopId}_${citizenPhone}`);
        const pendingDocRef = doc(db, 'pending_activations', `${registeringShopId}_${citizenPhone}`);
        const storeSubDocRef = doc(db, 'stores', registeringShopId, 'customers', `cust_${registeringShopId}_${citizenPhone}`);

        const customerData: Partial<Customer> & { passwordHash?: string; tierLevel?: number } = {
          id: `cust_${registeringShopId}_${citizenPhone}`,
          ownerId: registeringShopId,
          shopId: registeringShopId,
          name: fullName.trim(),
          phone: citizenPhone,
          passwordHash: hashedCitizenPassword,
          tierLevel: 5,
          status: 'active',
          tier: 'عميل VIP 👑',
          businessTier: 'individual',
          allowCredit: true,
          debt: 0,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        const idxPayload = {
          uid: authUid,
          ownerId: registeringShopId,
          storeId: registeringShopId,
          shopId: registeringShopId,
          email: actualAuthEmail,
          loginEmail: citizenPhone,
          username: citizenPhone,
          prefixedUsername: citizenPhone,
          phone: citizenPhone,
          name: fullName.trim(),
          role: 'customer',
          tierLevel: 5,
          status: 'active',
          associatedStores,
          linkedStores: associatedStores,
          passwordHash: hashedCitizenPassword,
          updatedAt: serverTimestamp()
        };

        const notifDocRef = doc(collection(db, 'notifications'));
        const promises: Promise<any>[] = [
          setDoc(userRef, citizenUserData, { merge: true }),
          setDoc(doc(db, 'user_index', authUid), idxPayload, { merge: true }),
          setDoc(notifDocRef, {
            id: notifDocRef.id,
            userId: citizenPhone,
            targetPhone: citizenPhone,
            ownerId: registeringShopId,
            storeId: registeringShopId,
            type: 'STORE_ACCOUNT_LINKED',
            title: `تم ربط حسابك بمتجر (${registeringShopName})`,
            message: `تم ربط حسابك بمتجر (${registeringShopName}) وتحديث كلمة السر السابقة بالجديدة. يمكنك الدخول باسم المستخدم (${citizenPhone}) وكلمة السر الجديدة لمتابعة عروض أي محل عبر اختيار المتجر.`,
            isRead: false,
            createdAt: serverTimestamp()
          }),
          setDoc(clientRef, {
            id: `${registeringShopId}_${citizenPhone}`,
            storeId: registeringShopId,
            ownerId: registeringShopId,
            phone: citizenPhone,
            username: citizenPhone,
            name: fullName.trim(),
            clientName: fullName.trim(),
            passwordHash: hashedCitizenPassword,
            role: 'customer',
            tierLevel: 5,
            isVip: true,
            status: 'active',
            createdAt: serverTimestamp()
          }, { merge: true }),
          setDoc(pendingDocRef, {
            id: `${registeringShopId}_${citizenPhone}`,
            code: Math.floor(10000000 + Math.random() * 90000000).toString(),
            customerName: fullName.trim(),
            customerPhone: citizenPhone,
            passwordHash: hashedCitizenPassword,
            storeId: registeringShopId,
            ownerId: registeringShopId,
            isUsed: false,
            createdAt: serverTimestamp()
          }, { merge: true }),
          setDoc(storeSubDocRef, {
            ...customerData,
            storeId: registeringShopId,
            ownerId: registeringShopId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }, { merge: true }),
          unifiedOfflineStoreEngine.saveCustomerLocal(customerData as Customer, true)
        ];

        // تحديث جميع الحسابات السابقة لنفس الرقم بالهاش المشفر والربط بالمتجر الجديد
        existingUserDocIds.forEach(docId => {
          if (docId !== citizenPhone && docId !== authUid) {
            promises.push(setDoc(doc(db, 'users', docId), {
              name: fullName.trim(),
              passwordHash: hashedCitizenPassword,
              tierLevel: 5,
              associatedStores,
              linkedStores: associatedStores,
              updatedAt: serverTimestamp()
            }, { merge: true }));
          }
        });

        if (authUid !== citizenPhone) {
          promises.push(setDoc(doc(db, 'users', authUid), citizenUserData, { merge: true }));
        }
        if (citizenPhone !== '777503191') {
          promises.push(setDoc(doc(db, 'user_index', citizenPhone), idxPayload, { merge: true }));
        }

        await withFastFirestoreCommit(Promise.allSettled(promises), 1800);

        const resultObj = {
          category: 'citizen',
          username: citizenPhone,
          phone: citizenPhone,
          password: password,
          name: fullName.trim(),
          destination: 'تطبيق الزبائن المعتمد',
          storeLinked: registeringShopName
        };

        try {
          confetti({ particleCount: 55, spread: 60, origin: { y: 0.6 } });
        } catch (e) {}

        setCreatedResult(resultObj);
        if (onSuccess) onSuccess(resultObj);

      } else {
        // =========================================================================
        // 2. تسجيل حساب: تاجر (عميل تجاري) - ERP + ربط فوري بسوق الموردين
        // =========================================================================
        const prefixedUsername = AccountPrefixService.formatPrefixedUsername(cleanPhone, selectedTier, 'owner');
        const firebaseEmail = AccountPrefixService.getUnifiedAuthEmail(prefixedUsername);

        // التحقق مما إذا كان التاجر مسجلاً مسبقاً بنفس رقم الهاتف لربطه وتحديث كلمة السر السابقة بالجديدة
        const existingMerchantStoreSet = new Set<string>([registeringShopId]);
        const existingMerchantDocIds = new Set<string>();
        let existingMerchantUid = '';
        try {
          const phoneQuerySnap = await getDocs(query(collection(db, 'users'), where('phone', '==', cleanPhone)));
          phoneQuerySnap.docs.forEach(d => {
            existingMerchantDocIds.add(d.id);
            const oldData = d.data();
            if (!existingMerchantUid && (oldData.role === 'owner' || oldData.isOwner === true || oldData.isProgramUser === true)) {
              existingMerchantUid = d.id;
            }
            if (Array.isArray(oldData.associatedStores)) oldData.associatedStores.forEach((s: string) => s && existingMerchantStoreSet.add(s));
            if (Array.isArray(oldData.linkedStores)) oldData.linkedStores.forEach((s: string) => s && existingMerchantStoreSet.add(s));
            if (oldData.createdBy) existingMerchantStoreSet.add(oldData.createdBy);
          });
        } catch (_) {}

        const authProvision = await createResilientUser(firebaseEmail, password, {
          name: fullName.trim() || shopName.trim(),
          role: 'owner',
          phone: cleanPhone,
          shopName: shopName.trim(),
          prefixedUsername
        });

        const newMerchantUid = existingMerchantUid || (authProvision?.uid || '').trim() || `merchant_${prefixedUsername}`;
        const actualAuthEmail = authProvision?.email || firebaseEmail;
        const merchantAssociatedStores = Array.from(existingMerchantStoreSet);

        const twoMonthsMs = 60 * 24 * 60 * 60 * 1000;
        const trialEndDate = new Date(Date.now() + twoMonthsMs).toISOString();
        const resolvedShopNumber = shopNumber.trim() || cleanPhone;

        const hashedMerchantPassword = await hashSecretPin(password, cleanPhone);
        const merchantTierLevel = tierKeyToLevel(selectedTier);

        const merchantUserData: any = {
          uid: newMerchantUid,
          shopId: newMerchantUid,
          ownerId: newMerchantUid,
          storeId: newMerchantUid,
          shopNumber: resolvedShopNumber,
          shopName: shopName.trim(),
          name: fullName.trim() || shopName.trim(),
          phone: cleanPhone,
          email: actualAuthEmail,
          loginEmail: prefixedUsername,
          username: prefixedUsername,
          prefixedUsername,
          accountPrefix: tierPrefix,
          passwordHash: hashedMerchantPassword,
          role: 'owner',
          tierLevel: merchantTierLevel,
          hierarchyLevel: merchantTierLevel,
          isOwner: true,
          isProgramUser: true,
          programUserStatus: 'active',
          status: 'active',
          associatedStores: merchantAssociatedStores,
          linkedStores: merchantAssociatedStores,
          businessType: selectedTier,
          businessLevel: selectedTier,
          businessTier: selectedTier,
          pricingTier: selectedTier,
          subscriptionType: 'trial',
          trialStartDate: new Date().toISOString(),
          trialEndDate,
          isActivated: true,
          allowedOrderTypes: allowedOrderType,
          creditLimit: Number(creditLimit) || 0,
          createdBy: registeringShopId,
          createdByMerchantId: registeringShopId,
          createdByName: registeringShopName,
          registeredByDistributor: true,
          maxDevices: 99,
          max_allowed_mobiles: 99,
          max_allowed_pcs: 99,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };

        const idxPayload = {
          uid: newMerchantUid,
          ownerId: newMerchantUid,
          storeId: newMerchantUid,
          shopId: newMerchantUid,
          email: actualAuthEmail,
          loginEmail: prefixedUsername,
          username: prefixedUsername,
          prefixedUsername,
          accountPrefix: tierPrefix,
          phone: cleanPhone,
          name: fullName.trim() || shopName.trim(),
          shopName: shopName.trim(),
          role: 'owner',
          tierLevel: merchantTierLevel,
          businessType: selectedTier,
          status: 'active',
          associatedStores: merchantAssociatedStores,
          linkedStores: merchantAssociatedStores,
          passwordHash: hashedMerchantPassword,
          updatedAt: serverTimestamp()
        };

        const linkDocId = `${registeringShopId}_${newMerchantUid}`;
        const clientRef = doc(db, 'clients', `${registeringShopId}_${newMerchantUid}`);
        const merchantNotifRef = doc(collection(db, 'notifications'));

        const merchantPromises: Promise<any>[] = [
          setDoc(doc(db, 'users', newMerchantUid), merchantUserData, { merge: true }),
          setDoc(doc(db, 'user_index', newMerchantUid), idxPayload, { merge: true }),
          setDoc(doc(db, 'user_index', prefixedUsername.toLowerCase()), idxPayload, { merge: true }),
          setDoc(doc(db, 'user_index', `${tierPrefix}_${cleanPhone}`), idxPayload, { merge: true }),
          setDoc(merchantNotifRef, {
            id: merchantNotifRef.id,
            userId: newMerchantUid,
            targetPhone: cleanPhone,
            ownerId: newMerchantUid,
            storeId: registeringShopId,
            type: 'STORE_ACCOUNT_LINKED',
            title: `تم ربط حسابك بمتجر (${registeringShopName})`,
            message: `تم ربط حسابك التجاري بمتجر (${registeringShopName}) وتحديث كلمة السر السابقة بالجديدة. يمكنك الدخول باسم المستخدم (${prefixedUsername}) وكلمة السر الجديدة لمتابعة عروض وحسابات أي محل عبر اختيار المتجر.`,
            isRead: false,
            createdAt: serverTimestamp()
          }),
          setDoc(doc(db, 'shops', newMerchantUid), {
            id: newMerchantUid,
            uid: newMerchantUid,
            ownerId: newMerchantUid,
            storeId: newMerchantUid,
            shopName: shopName.trim(),
            name: shopName.trim(),
            ownerName: fullName.trim() || shopName.trim(),
            phone: cleanPhone,
            email: actualAuthEmail,
            loginEmail: prefixedUsername,
            username: prefixedUsername,
            prefixedUsername,
            accountPrefix: tierPrefix,
            passwordHash: hashedMerchantPassword,
            tierLevel: merchantTierLevel,
            businessType: selectedTier,
            status: 'active',
            createdBy: registeringShopId,
            createdAt: serverTimestamp()
          }, { merge: true }),
          setDoc(doc(db, 'stores', newMerchantUid), {
            id: newMerchantUid,
            ownerId: newMerchantUid,
            storeId: newMerchantUid,
            name: shopName.trim(),
            shopName: shopName.trim(),
            ownerName: fullName.trim() || shopName.trim(),
            phone: cleanPhone,
            email: actualAuthEmail,
            username: prefixedUsername,
            prefixedUsername,
            tierLevel: merchantTierLevel,
            businessType: selectedTier,
            status: 'active',
            createdAt: serverTimestamp()
          }, { merge: true }),
          setDoc(doc(db, 'settings', newMerchantUid), {
            ownerId: newMerchantUid,
            storeId: newMerchantUid,
            shopName: shopName.trim(),
            shopPhone: cleanPhone,
            businessType: selectedTier,
            currency: 'ر.ي',
            taxRate: 0,
            updatedAt: serverTimestamp()
          }, { merge: true }),
          setDoc(doc(db, 'store_links', linkDocId), {
            id: linkDocId,
            sourceStore: registeringShopId,
            targetEntity: newMerchantUid,
            ownerId: registeringShopId,
            storeId: registeringShopId,
            supplierId: registeringShopId,
            supplierName: registeringShopName,
            buyerId: newMerchantUid,
            buyerName: shopName.trim(),
            buyerPhone: cleanPhone,
            buyerUsername: prefixedUsername,
            status: 'active',
            approvedTier: selectedTier,
            allowedOrderTypes: allowedOrderType,
            creditLimit: Number(creditLimit) || 0,
            autoCreatedBySupplier: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }, { merge: true }),
          setDoc(clientRef, {
            id: `${registeringShopId}_${newMerchantUid}`,
            storeId: registeringShopId,
            ownerId: registeringShopId,
            name: shopName.trim(),
            clientName: shopName.trim(),
            ownerName: fullName.trim() || shopName.trim(),
            phone: cleanPhone,
            username: prefixedUsername,
            passwordHash: hashedMerchantPassword,
            role: 'merchant_client',
            tier: selectedTier,
            tierLabel,
            tierPrefix,
            creditLimit: Number(creditLimit) || 0,
            allowedOrderTypes: allowedOrderType,
            status: 'active',
            isB2BLinked: true,
            createdAt: serverTimestamp()
          }, { merge: true })
        ];

        // تحديث أي سجلات أخرى لنفس رقم الهاتف بكلمة السر الجديدة والربط الجديد
        existingMerchantDocIds.forEach(docId => {
          if (docId !== newMerchantUid) {
            merchantPromises.push(setDoc(doc(db, 'users', docId), {
              passwordHash: hashedMerchantPassword,
              associatedStores: merchantAssociatedStores,
              linkedStores: merchantAssociatedStores,
              updatedAt: serverTimestamp()
            }, { merge: true }));
          }
        });

        if (cleanPhone !== '777503191') {
          merchantPromises.push(setDoc(doc(db, 'user_index', cleanPhone), idxPayload, { merge: true }));
        }

        await withFastFirestoreCommit(Promise.allSettled(merchantPromises), 1800);

        const resultObj = {
          category: 'merchant',
          username: prefixedUsername,
          phone: cleanPhone,
          password: password,
          shopName: shopName.trim(),
          ownerName: fullName.trim() || shopName.trim(),
          shopNumber: resolvedShopNumber,
          tier: selectedTier,
          tierLabel,
          tierPrefix,
          trialDuration: 'شهران مجاناً (60 يوماً)',
          trialEndDate,
          destination: 'النظام المحاسبي (ERP) + سوق الموردين',
          supplierLinked: registeringShopName
        };

        try {
          confetti({ particleCount: 65, spread: 70, origin: { y: 0.6 } });
        } catch (e) {}

        setCreatedResult(resultObj);
        if (onSuccess) onSuccess(resultObj);
      }
    } catch (err: any) {
      console.error('Account creation error:', err);
      setError(err.message || 'حدث خطأ أثناء اعتماد السند.');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[10005] flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
      dir="rtl"
    >
      {/* خلفية شفافة خفيفة لا تحجب الشاشة الخلفية وتبقي لوحة التحكم مرئية */}
      <div 
        onClick={onClose}
        className="fixed inset-0 bg-black/25 transition-opacity"
      />

      {/* بطاقة السند المعتمدة (تظهر كالسند بحجم ملموم ولا تملأ الشاشة) */}
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 12 }}
        transition={{ duration: 0.18 }}
        className="relative z-10 w-full max-w-[490px] bg-[#0b0f17] border-2 border-[#d4af37] rounded-2xl shadow-[0_18px_50px_rgba(0,0,0,0.75)] p-1.5 text-right max-h-[88vh] flex flex-col"
      >
        {/* الإطار الداخلي المتقطع للسند */}
        <div className="border border-dashed border-[#d4af37]/45 rounded-xl p-3.5 sm:p-4 overflow-y-auto custom-scrollbar space-y-3.5">
          
          {/* ترويسة السند الرسمية */}
          <div className="flex items-center justify-between border-b border-[#d4af37]/25 pb-2.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#d4af37] to-amber-500 text-slate-950 flex items-center justify-center shadow-md shrink-0">
                <FileCheck size={19} className="stroke-[2.5]" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h2 className="text-sm sm:text-base font-black text-white">
                    سند اعتماد وتسجيل الحسابات
                  </h2>
                  <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-[#d4af37]/15 text-[#d4af37] border border-[#d4af37]/30">
                    #{voucherNumber}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] text-slate-400 font-bold mt-0.5">
                  <span>المسجِّل: <strong className="text-amber-300">{registeringShopName}</strong></span>
                  <span>•</span>
                  <span>{new Date().toLocaleDateString('ar-EG')}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              title="إغلاق السند"
            >
              <X size={16} />
            </button>
          </div>

          {/* محتوى السند: إما شاشة الاعتماد النهائي أو نموذج تحرير السند الفوري */}
          {createdResult ? (
            <div id="smart-dual-voucher-card" className="space-y-3.5 py-1">
              {/* ختم نجاح اعتماد السند */}
              <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30 shrink-0">
                  <CheckCircle2 size={22} />
                </div>
                <div className="text-right">
                  <h4 className="text-xs sm:text-sm font-black text-white">
                    {createdResult.category === 'merchant'
                      ? 'تم إنشاء الحساب وتحرير سند التاجر بالـ ERP بنجاح ✓'
                      : 'تم إنشاء الحساب وتحرير سند العميل بتطبيق الزبائن ✓'}
                  </h4>
                  <p className="text-[10px] text-emerald-300 font-bold mt-0.5">
                    {createdResult.category === 'merchant'
                      ? 'صلاحية تجريبية مجانية شهران (60 يوماً) + ربط فوري بسوق الموردين'
                      : `مرتبط مباشرة بمتجر (${createdResult.storeLinked})`}
                  </p>
                </div>
              </div>

              {/* جدول بيانات السند المعتمد */}
              <div className="p-3.5 rounded-xl bg-slate-900/90 border border-[#d4af37]/35 space-y-2 text-xs">
                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span className="text-slate-400 font-bold">
                    {createdResult.category === 'merchant' ? 'المنشأة / المحل:' : 'اسم العميل:'}
                  </span>
                  <span className="font-black text-white">
                    {createdResult.shopName || createdResult.name}
                  </span>
                </div>

                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span className="text-slate-400 font-bold">اسم المستخدم للدخول:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-sm font-black text-[#d4af37]">
                      {createdResult.username}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(createdResult.username, 'user')}
                      className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                    >
                      {copiedField === 'user' ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-center py-1 border-b border-white/5">
                  <span className="text-slate-400 font-bold">كلمة المرور السرية:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-sm font-black text-white">
                      {createdResult.password}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(createdResult.password, 'pass')}
                      className="p-1 rounded bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                    >
                      {copiedField === 'pass' ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                    </button>
                  </div>
                </div>

                <div className="flex justify-between items-center pt-1">
                  <span className="text-slate-400 font-bold">الوجهة المعتمدة:</span>
                  <span className="font-black text-emerald-400 text-[11px]">
                    {createdResult.destination}
                  </span>
                </div>
              </div>

              {/* أزرار طباعة وحفظ PDF ومشاركة السند الفورية */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintVoucher()}
                  className="py-2.5 px-3 bg-gradient-to-r from-[#d4af37] to-amber-400 hover:from-amber-400 hover:to-yellow-300 text-slate-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Printer size={15} />
                  <span>طباعة السند 🖨️</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSaveVoucherPdf()}
                  className="py-2.5 px-3 bg-rose-600 hover:bg-rose-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <FileCheck size={15} />
                  <span>حفظ كملف PDF 📄</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleGenericShareVoucher()}
                  className="py-2.5 px-3 bg-sky-600 hover:bg-sky-500 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Share2 size={15} />
                  <span>{copiedField === 'full_share' ? 'تم نسخ السند ✓' : 'مشاركة السند 📤'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleShareWhatsApp()}
                  className="py-2.5 px-3 bg-[#25D366] hover:bg-[#20ba5a] text-slate-950 font-black text-xs rounded-xl shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Share2 size={15} />
                  <span>إرسال واتساب 💬</span>
                </button>
              </div>

              {createdResult.category === 'merchant' && (
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.setItem('jam_active_user', JSON.stringify({
                        uid: createdResult.username,
                        username: createdResult.username,
                        name: createdResult.shopName || createdResult.ownerName,
                        shopName: createdResult.shopName,
                        role: 'owner',
                        isProgramUser: true
                      }));
                    } catch (e) {}
                    window.location.hash = '/dashboard';
                    window.location.reload();
                  }}
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 border border-[#d4af37]/40 text-amber-300 font-black text-xs rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink size={14} />
                  <span>فتح النظام المحاسبي (ERP) بحساب التاجر الآن</span>
                </button>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleReset}
                  className="flex-1 py-2.5 bg-white/10 hover:bg-white/15 text-white font-black text-xs rounded-xl transition-all cursor-pointer"
                >
                  + تحرير سند حساب جديد
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white font-bold text-xs rounded-xl transition-all cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              {error && (
                <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px] font-bold flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* اختيار نوع السند: تاجر (ERP) أو مواطن (فرد) — محصور بالمواطنين فقط لتاجر التجزئة وموظفيه */}
              {isRetailOnlyUser ? (
                <div className="p-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-[#d4af37] text-slate-950 font-black flex items-center justify-center shrink-0">
                      <User size={15} />
                    </div>
                    <div className="truncate">
                      <span className="font-black text-xs text-white block truncate">عميل مواطن (فرد) — متجر تجزئة</span>
                      <span className="text-[9px] text-amber-300 font-bold block truncate">تسجيل حسابات المواطنين في تطبيق Store pro</span>
                    </div>
                  </div>
                </div>
              ) : (
              <div className="grid grid-cols-2 gap-2">
                {/* 1. خيار حساب تاجر */}
                <button
                  type="button"
                  onClick={() => setAccountCategory('merchant')}
                  className={`p-2.5 rounded-xl border-2 text-right transition-all cursor-pointer flex items-center justify-between ${
                    accountCategory === 'merchant'
                      ? 'bg-amber-500/15 border-[#d4af37] text-white shadow-sm'
                      : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      accountCategory === 'merchant' ? 'bg-[#d4af37] text-slate-950 font-black' : 'bg-slate-800 text-slate-400'
                    }`}>
                      <Store size={15} />
                    </div>
                    <div className="truncate">
                      <span className="font-black text-xs text-white block truncate">حساب تاجر (تجاري)</span>
                      <span className="text-[9px] text-amber-400 font-bold block truncate">نظام ERP + سوق الموردين</span>
                    </div>
                  </div>
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    accountCategory === 'merchant' ? 'border-[#d4af37] bg-[#d4af37]' : 'border-slate-600'
                  }`}>
                    {accountCategory === 'merchant' && <div className="w-1.5 h-1.5 rounded-full bg-slate-950" />}
                  </div>
                </button>

                {/* 2. خيار عميل مواطن */}
                <button
                  type="button"
                  onClick={() => setAccountCategory('citizen')}
                  className={`p-2.5 rounded-xl border-2 text-right transition-all cursor-pointer flex items-center justify-between ${
                    accountCategory === 'citizen'
                      ? 'bg-amber-500/15 border-[#d4af37] text-white shadow-sm'
                      : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                      accountCategory === 'citizen' ? 'bg-[#d4af37] text-slate-950 font-black' : 'bg-slate-800 text-slate-400'
                    }`}>
                      <User size={15} />
                    </div>
                    <div className="truncate">
                      <span className="font-black text-xs text-white block truncate">عميل مواطن (فرد)</span>
                      <span className="text-[9px] text-slate-400 font-bold block truncate">تطبيق الزبائن فقط</span>
                    </div>
                  </div>
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    accountCategory === 'citizen' ? 'border-[#d4af37] bg-[#d4af37]' : 'border-slate-600'
                  }`}>
                    {accountCategory === 'citizen' && <div className="w-1.5 h-1.5 rounded-full bg-slate-950" />}
                  </div>
                </button>
              </div>
              )}

              {/* حقول السند إذا كان الحساب: عميل مواطن (فرد) */}
              {accountCategory === 'citizen' && (
                <div className="space-y-2.5 p-3 rounded-xl bg-slate-900/60 border border-slate-800/90">
                  <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/5">
                    <span className="text-[11px] font-black text-amber-300">بيانات العميل / المواطن:</span>
                    <ImportFromContactsButton
                      compact
                      onImport={(contact) => {
                        if (contact.name) setFullName(contact.name);
                        if (contact.phone) setPhone(contact.phone);
                      }}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-300 block mb-1">
                      اسم العميل / المواطن بالكامل *:
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="مثال: يحيى أحمد الحاشدي"
                      value={fullName}
                      onChange={e => setFullName(e.target.value)}
                      className="w-full py-2 px-3 rounded-lg bg-black/50 border border-slate-700 text-white font-bold text-xs outline-none focus:border-[#d4af37]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        رقم الهاتف الصافي (بدون حروف) *:
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="777000000"
                        value={phone}
                        onChange={e => setPhone(e.target.value)}
                        className="w-full py-2 px-3 rounded-lg bg-black/50 border border-slate-700 text-white font-mono font-bold text-xs outline-none focus:border-[#d4af37] text-left"
                        dir="ltr"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        كلمة المرور السرية *:
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="مثال: 123456"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        className="w-full py-2 px-3 rounded-lg bg-black/50 border border-slate-700 text-white font-mono font-bold text-xs outline-none focus:border-[#d4af37] text-left"
                        dir="ltr"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* حقول السند إذا كان الحساب: تاجر (عميل تجاري) */}
              {accountCategory === 'merchant' && (
                <div className="space-y-2.5 p-3 rounded-xl bg-slate-900/60 border border-slate-800/90">
                  {/* شريط استيراد جهة الاتصال + فئة التاجر والبادئة */}
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/5">
                    <span className="text-[11px] font-black text-amber-300">بيانات التاجر والمنشأة:</span>
                    <ImportFromContactsButton
                      compact
                      onImport={(contact) => {
                        if (contact.name) setFullName(contact.name);
                        if (contact.phone) setPhone(contact.phone);
                      }}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black text-amber-400 block mb-1.5">
                      فئة التاجر والبادئة التلقائية المعتمدة:
                    </label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        { id: 'retailer', label: 'تاجر تجزئة', prefix: 't_' },
                        { id: 'wholesale', label: 'تاجر جملة', prefix: 'g_' },
                        { id: 'mega_wholesale', label: 'جملة الجملة', prefix: 'j_' },
                        { id: 'importer', label: 'مستورد كبار', prefix: 'm_' },
                      ].map(t => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedTier(t.id as BusinessTier)}
                          className={`py-1.5 px-1 rounded-lg text-center border transition-all cursor-pointer ${
                            selectedTier === t.id
                              ? 'bg-[#d4af37] text-slate-950 border-[#d4af37] font-black shadow-sm'
                              : 'bg-black/40 border-slate-800 text-slate-300 hover:border-slate-700 font-bold'
                          }`}
                        >
                          <span className="block text-[10px] font-mono font-black leading-tight" dir="ltr">{t.prefix}</span>
                          <span className="text-[10px] block truncate">{t.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* صف اسم المحل + اسم المالك */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        اسم المحل أو المنشأة التجارية *:
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="مثال: مركز النور للإلكترونيات"
                        value={shopName}
                        onChange={e => setShopName(e.target.value)}
                        className="w-full py-2 px-3 rounded-lg bg-black/50 border border-slate-700 text-white font-bold text-xs outline-none focus:border-[#d4af37]"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        اسم مالك المحل / التاجر *:
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="مثال: أحمد محمد"
                        value={fullName}
                        onChange={e => setFullName(e.target.value)}
                        className="w-full py-2 px-3 rounded-lg bg-black/50 border border-slate-700 text-white font-bold text-xs outline-none focus:border-[#d4af37]"
                      />
                    </div>
                  </div>

                  {/* صف رقم الهاتف بالبادئة + كلمة المرور */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        رقم هاتف التاجر (بالبادئة) *:
                      </label>
                      <div className="relative">
                        <input
                          type="tel"
                          required
                          placeholder="777000000"
                          value={phone}
                          onChange={e => setPhone(e.target.value)}
                          className="w-full py-2 pl-3 pr-10 rounded-lg bg-black/50 border border-slate-700 text-white font-mono font-bold text-xs outline-none focus:border-[#d4af37] text-left"
                          dir="ltr"
                        />
                        <span
                          dir="ltr"
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-mono font-black text-[#d4af37] bg-[#d4af37]/15 px-1.5 py-0.5 rounded border border-[#d4af37]/30"
                        >
                          {tierPrefix}
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        كلمة المرور للنظام المحاسبي *:
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="مثال: 123456"
                        value={password}
                        onChange={e => setPassword(e.target.value)}
                        className="w-full py-2 px-3 rounded-lg bg-black/50 border border-slate-700 text-white font-mono font-bold text-xs outline-none focus:border-[#d4af37] text-left"
                        dir="ltr"
                      />
                    </div>
                  </div>

                  {cleanPhone && (
                    <div className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#d4af37]/10 border border-[#d4af37]/25 text-[11px]">
                      <span className="text-slate-300 font-bold">معرف دخول التاجر المعتمد:</span>
                      <span className="font-mono font-black text-[#d4af37]" dir="ltr">{previewPrefixedUsername}</span>
                    </div>
                  )}

                  {/* خيارات السند المتقدمة (سقف الدين، نوع الطلب، رقم المحل) */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowAdvancedMerchantFields(!showAdvancedMerchantFields)}
                      className="w-full py-1.5 px-2.5 rounded-lg bg-black/40 border border-slate-800 text-[11px] font-bold text-amber-400 hover:border-[#d4af37]/40 flex items-center justify-between transition-all cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Layers size={13} />
                        <span>خيارات تجارية متقدمة (سقف الدين، نوع الطلب، رقم المحل)</span>
                      </span>
                      <span>{showAdvancedMerchantFields ? '▲' : '▼'}</span>
                    </button>

                    {showAdvancedMerchantFields && (
                      <div className="mt-2 p-2.5 bg-black/40 rounded-lg border border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <div>
                          <label className="text-[10px] font-bold text-slate-400 block mb-1">سقف الدين (ر.ي):</label>
                          <input
                            type="number"
                            min="0"
                            step="50000"
                            value={creditLimit}
                            onChange={e => setCreditLimit(e.target.value)}
                            className="w-full py-1.5 px-2 rounded bg-slate-900 border border-slate-700 text-white font-mono font-bold text-xs outline-none"
                            dir="ltr"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-slate-400 block mb-1">نوع الطلبات:</label>
                          <select
                            value={allowedOrderType}
                            onChange={e => setAllowedOrderType(e.target.value as AllowedOrderType)}
                            className="w-full py-1.5 px-2 rounded bg-slate-900 border border-slate-700 text-white font-bold text-[11px] outline-none"
                          >
                            <option value="all">الجميع (دين/نقد/إيداع)</option>
                            <option value="credit">دين فقط</option>
                            <option value="cash">نقد فقط</option>
                            <option value="deposit">إيداع فقط</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-bold text-slate-400 block mb-1">رقم المحل:</label>
                          <input
                            type="text"
                            placeholder={cleanPhone || 'تلقائي'}
                            value={shopNumber}
                            onChange={e => setShopNumber(e.target.value)}
                            className="w-full py-1.5 px-2 rounded bg-slate-900 border border-slate-700 text-white font-mono font-bold text-xs outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* زر اعتماد السند الفوري */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 bg-gradient-to-r from-[#d4af37] via-amber-400 to-[#d4af37] hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="animate-spin" size={17} />
                    <span>جاري اعتماد السند وتفعيل الحساب...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={17} />
                    <span>
                      {accountCategory === 'merchant'
                        ? 'اعتماد وتفعيل سند التاجر بالـ ERP فوراً'
                        : 'اعتماد وتفعيل سند العميل بتطبيق الزبائن فوراً'}
                    </span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* قسم مصغر قابل للطي لعرض الزبائن المسجلين المحفوظين والسندات الخاصة بهذا المحل فقط */}
          <div className="pt-2 border-t border-slate-800/80">
            <button
              type="button"
              onClick={() => setShowPreviousAccounts(!showPreviousAccounts)}
              className="w-full flex items-center justify-between text-[11px] font-bold text-slate-300 hover:text-amber-300 py-1.5 px-2 rounded-lg bg-slate-900/70 border border-slate-800 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <Key size={13} className="text-[#d4af37]" />
                <span>عرض الزبائن المسجلين المحفوظين لهذا المحل ({previousAccounts.length})</span>
              </span>
              {showPreviousAccounts ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            </button>

            {showPreviousAccounts && (
              <div className="mt-2 space-y-1.5 max-h-44 overflow-y-auto pr-1 custom-scrollbar">
                {previousAccounts.length === 0 ? (
                  <div className="text-center py-3 text-[11px] text-slate-500 font-bold">
                    لا يوجد زبائن مسجلون محفوظون لهذا المحل حالياً.
                  </div>
                ) : (
                  previousAccounts.map((acc) => (
                    <div
                      key={acc.id}
                      className="p-2 rounded-lg bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-black text-white truncate flex items-center gap-1.5 flex-wrap">
                          <span>{acc.clientName || acc.name}</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 font-mono">
                            {acc.username || acc.phone}
                          </span>
                          {acc.isMultiStoreCustomer && (
                            <span className="text-[8.5px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                              مرتبط بأكثر من محل ({acc.linkedStoresCount})
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          هاتف: {acc.phone} • مرور: {acc.password || '123456'}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleResetCustomerFingerprint(acc)}
                          title="إعادة تعيين بصمة الجوال"
                          className="px-1.5 py-1 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 text-[9px] font-bold cursor-pointer"
                        >
                          {resetState[acc.id] === 'success' ? 'تم ✓' : 'تصفير بصمة'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleShareWhatsApp(acc)}
                          title="مشاركة السند عبر واتساب"
                          className="p-1.5 rounded bg-[#25D366]/15 hover:bg-[#25D366]/30 text-[#25D366] cursor-pointer"
                        >
                          <Share2 size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrintVoucher(acc)}
                          title="طباعة السند"
                          className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-amber-200 cursor-pointer"
                        >
                          <Printer size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAccountRecord(acc.id)}
                          title="حذف"
                          className="p-1.5 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

        </div>
      </motion.div>
    </div>
  );
};

export default SmartDualAccountModal;

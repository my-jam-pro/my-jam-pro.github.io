import React, { useState, useEffect, useMemo } from 'react';
import {
  ShoppingBag,
  Plus,
  Trash2,
  Save,
  Printer,
  Send,
  User,
  Phone,
  Barcode,
  Camera,
  Package,
  Wallet,
  CheckCircle2,
  AlertCircle,
  X,
  Smartphone,
  Layers,
  Sparkles,
  FileText,
  Building2,
  Loader2,
  Calculator,
  Search,
  UserPlus,
  ChevronDown,
  Check
} from 'lucide-react';
import {
  collection,
  doc,
  setDoc,
  getDocs,
  getDoc,
  query,
  where,
  writeBatch,
  serverTimestamp,
  increment,
  limit,
  onSnapshot
} from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile, Supplier, InventoryItem, ShopSettings } from '../types';
import { postPurchaseToGL } from '../services/accountingService';
import { registerPhoneInLifecycleRegistry } from '../services/phoneSecurityRegistryService';
import { printVoucherReceipt, shareVoucherReceipt, VoucherPrintSharePayload } from '../utils/voucherPrintShare';
import BarcodeScanner from './BarcodeScanner';
import { ImportFromContactsButton } from './ImportFromContactsButton';

export interface DirectPurchaseLineItem {
  lineId: string;
  existingItemId?: string;
  name: string;
  category: string;
  unit: string;
  barcode: string;
  deviceColor?: string;
  isPhoneWithSerial?: boolean;
  quantity: number;
  purchaseCost: number;
  retailPrice: number;
  wholesalePrice: number;
}

interface DirectMerchantPurchaseVoucherModalProps {
  isOpen?: boolean;
  onClose?: () => void;
  profile: UserProfile | null;
  preselectedSupplier?: Supplier | null;
  inlineMode?: boolean;
  onSuccess?: () => void;
}

const QUICK_CATEGORIES = [
  'أجهزة محمولة',
  'شواحن واكسسوارات',
  'قطع غيار شاشات',
  'طاقة وبطاريات',
  'سماعات وصوتيات',
  'عام'
];

const QUICK_UNITS = ['حبة', 'كرتون', 'درزن', 'طقم', 'باكت'];

const QUICK_ITEM_PRESETS = [
  { label: '📱 جوال ذكي (برقم تسلسلي IMEI)', category: 'أجهزة محمولة', unit: 'حبة', isPhone: true },
  { label: '🔌 شاحن / كابل سريع', category: 'شواحن واكسسوارات', unit: 'حبة', isPhone: false },
  { label: '🔋 بطارية / باور بانك', category: 'طاقة وبطاريات', unit: 'حبة', isPhone: false },
  { label: '🎧 سماعة بلوتوث / سلكية', category: 'سماعات وصوتيات', unit: 'حبة', isPhone: false },
  { label: '🛠️ شاشة / قطعة غيار صيانة', category: 'قطع غيار شاشات', unit: 'حبة', isPhone: false },
  { label: '📦 بضاعة جملة (بالكرتون)', category: 'عام', unit: 'كرتون', isPhone: false }
];

export default function DirectMerchantPurchaseVoucherModal({
  isOpen = true,
  onClose,
  profile,
  preselectedSupplier,
  inlineMode = false,
  onSuccess
}: DirectMerchantPurchaseVoucherModalProps) {
  const effectiveOwnerId = profile?.ownerId || profile?.uid || '';
  const effectiveStoreId = (profile as any)?.shopId || profile?.storeId || effectiveOwnerId;

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [vaults, setVaults] = useState<any[]>([]);
  const [shopSettings, setShopSettings] = useState<ShopSettings | null>(null);

  // بيانات التاجر / المورد والفاتورة
  const [selectedSupplierId, setSelectedSupplierId] = useState<string>(preselectedSupplier?.id || '');
  const [merchantName, setMerchantName] = useState<string>(preselectedSupplier?.name || '');
  const [merchantPhone, setMerchantPhone] = useState<string>(preselectedSupplier?.phone || '');
  const [merchantShopOrAddress, setMerchantShopOrAddress] = useState<string>(preselectedSupplier?.address || '');
  const [invoiceNumber, setInvoiceNumber] = useState<string>(
    () => `PUR-${new Date().getFullYear().toString().slice(-2)}${Math.floor(10000 + Math.random() * 90000)}`
  );

  // إعدادات الدفع والعملة
  const [currency, setCurrency] = useState<'YER' | 'SAR' | 'USD'>('YER');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'debt' | 'transfer' | 'partial'>('cash');
  const [paidAmountInput, setPaidAmountInput] = useState<string>('');
  const [transferRef, setTransferRef] = useState<string>('');
  const [selectedVaultId, setSelectedVaultId] = useState<string>('');
  const [warehouseName, setWarehouseName] = useState<string>('المستودع الرئيسي للصالات');
  const [notes, setNotes] = useState<string>('');
  const [discountInput, setDiscountInput] = useState<string>('0');

  // سطور الأصناف المتعددة في نفس الفاتورة
  const createEmptyLine = (overrides?: Partial<DirectPurchaseLineItem>): DirectPurchaseLineItem => ({
    lineId: `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: '',
    category: 'أجهزة محمولة',
    unit: 'حبة',
    barcode: '',
    deviceColor: '',
    isPhoneWithSerial: false,
    quantity: 1,
    purchaseCost: 0,
    retailPrice: 0,
    wholesalePrice: 0,
    ...overrides
  });

  const [lines, setLines] = useState<DirectPurchaseLineItem[]>([createEmptyLine()]);
  const [activeScannerLineId, setActiveScannerLineId] = useState<string | null>(null);
  const [activeSearchLineId, setActiveSearchLineId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

  // حالات البحث وإظهار الموردين وإضافة مورد جديد مباشرة من الفاتورة
  const [showSupplierPicker, setShowSupplierPicker] = useState<boolean>(false);
  const [supplierSearchQuery, setSupplierSearchQuery] = useState<string>('');
  const [showQuickAddSupplier, setShowQuickAddSupplier] = useState<boolean>(false);
  const [isSavingNewSupplier, setIsSavingNewSupplier] = useState<boolean>(false);
  const [newSupplierDraft, setNewSupplierDraft] = useState({
    name: '',
    phone: '',
    address: '',
    initialDebt: ''
  });

  useEffect(() => {
    if (preselectedSupplier) {
      setSelectedSupplierId(preselectedSupplier.id);
      setMerchantName(preselectedSupplier.name || '');
      setMerchantPhone(preselectedSupplier.phone || '');
      setMerchantShopOrAddress(preselectedSupplier.address || '');
    }
  }, [preselectedSupplier]);

  useEffect(() => {
    if (!effectiveOwnerId || !isOpen) return;

    // تحميل الموردين
    const qSup = query(collection(db, 'suppliers'), where('ownerId', '==', effectiveOwnerId));
    const unsubSup = onSnapshot(qSup, (snap) => {
      setSuppliers(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Supplier)));
    });

    // تحميل أصناف المخزون للاقتراح التلقائي
    const qInv = query(collection(db, 'inventory'), where('ownerId', '==', effectiveOwnerId), limit(600));
    const unsubInv = onSnapshot(qInv, (snap) => {
      setInventoryItems(snap.docs.map((d) => ({ id: d.id, ...d.data() } as InventoryItem)));
    });

    // تحميل الخزائن
    const qVaults = query(collection(db, 'stores', effectiveStoreId, 'vaults'));
    const unsubVaults = onSnapshot(qVaults, (snap) => {
      if (!snap.empty) {
        setVaults(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } else {
        getDocs(query(collection(db, 'vaults'), where('ownerId', '==', effectiveOwnerId))).then((rSnap) => {
          setVaults(rSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
        });
      }
    });

    // تحميل إعدادات المتجر
    getDoc(doc(db, 'settings', effectiveStoreId)).then((snap) => {
      if (snap.exists()) setShopSettings(snap.data() as ShopSettings);
    });

    return () => {
      unsubSup();
      unsubInv();
      unsubVaults();
    };
  }, [effectiveOwnerId, effectiveStoreId, isOpen]);

  const showNotice = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setFeedback({ type, message });
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleSelectSupplier = (supplierId: string) => {
    setSelectedSupplierId(supplierId);
    const found = suppliers.find((s) => s.id === supplierId);
    if (found) {
      setMerchantName(found.name || '');
      setMerchantPhone(found.phone || '');
      setMerchantShopOrAddress(found.address || '');
    }
  };

  const filteredSuppliersList = useMemo(() => {
    const q = (supplierSearchQuery || '').trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter((s) => {
      const sName = (s.name || '').toLowerCase();
      const sPhone = (s.phone || '').toLowerCase();
      const sAddr = (s.address || '').toLowerCase();
      return sName.includes(q) || sPhone.includes(q) || sAddr.includes(q);
    });
  }, [suppliers, supplierSearchQuery]);

  const handleQuickAddSupplierSubmit = async () => {
    const cleanName = newSupplierDraft.name.trim();
    const cleanPhone = newSupplierDraft.phone.trim();
    const cleanAddress = newSupplierDraft.address.trim();
    const openingDebt = Math.max(0, Number(newSupplierDraft.initialDebt) || 0);

    if (!cleanName) {
      showNotice('يرجى إدخال اسم المورد أو الشركة أولاً', 'error');
      return;
    }
    if (!effectiveOwnerId) return;

    setIsSavingNewSupplier(true);
    try {
      const supRef = doc(collection(db, 'suppliers'));
      const newSup: Supplier = {
        id: supRef.id,
        ownerId: effectiveOwnerId,
        name: cleanName,
        phone: cleanPhone,
        address: cleanAddress,
        debt: openingDebt
      };
      await setDoc(supRef, {
        ...newSup,
        storeId: effectiveStoreId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      setSuppliers((prev) => [newSup, ...prev.filter((s) => s.id !== newSup.id)]);
      setSelectedSupplierId(newSup.id);
      setMerchantName(cleanName);
      setMerchantPhone(cleanPhone);
      setMerchantShopOrAddress(cleanAddress);
      setNewSupplierDraft({ name: '', phone: '', address: '', initialDebt: '' });
      setShowQuickAddSupplier(false);
      setShowSupplierPicker(false);
      showNotice(`✅ تمت إضافة المورد "${cleanName}" واعتماده في الفاتورة بنجاح!`, 'success');
    } catch (err: any) {
      console.error('Quick add supplier error:', err);
      showNotice('حدث خطأ أثناء إضافة المورد: ' + (err?.message || ''), 'error');
    } finally {
      setIsSavingNewSupplier(false);
    }
  };

  const handleUpdateLine = (lineId: string, patch: Partial<DirectPurchaseLineItem>) => {
    setLines((prev) =>
      prev.map((line) => {
        if (line.lineId !== lineId) return line;
        const updated = { ...line, ...patch };
        // إذا أدخل المستخدم سعر التكلفة ولم يدخل سعر البيع بعد، نقترح هامش ربح تلقائي 15% للتجزئة و10% للجملة
        if (
          patch.purchaseCost !== undefined &&
          patch.purchaseCost > 0 &&
          (line.retailPrice === 0 || line.retailPrice === Math.round(line.purchaseCost * 1.15))
        ) {
          updated.retailPrice = Math.round(patch.purchaseCost * 1.15);
          updated.wholesalePrice = Math.round(patch.purchaseCost * 1.08);
        }
        return updated;
      })
    );
  };

  const handleSelectExistingItemForLine = (lineId: string, item: InventoryItem) => {
    const cost = Number(item.cost) || 0;
    const retail = Number(item.price) || Math.round(cost * 1.15);
    const wholesale = Number((item as any).wholesalePrice) || retail;
    handleUpdateLine(lineId, {
      existingItemId: item.id,
      name: item.name || '',
      category: item.category || 'عام',
      unit: (item as any).unit || 'حبة',
      barcode: item.barcode || '',
      deviceColor: (item as any).deviceColor || '',
      purchaseCost: cost,
      retailPrice: retail,
      wholesalePrice: wholesale
    });
    setActiveSearchLineId(null);
  };

  const handleAddPresetLine = (preset: typeof QUICK_ITEM_PRESETS[0]) => {
    // إذا كان السطر الأول فارغاً، نعبئه، وإلا نضيف سطراً جديداً
    if (lines.length === 1 && !lines[0].name.trim() && lines[0].purchaseCost === 0) {
      handleUpdateLine(lines[0].lineId, {
        category: preset.category,
        unit: preset.unit,
        isPhoneWithSerial: preset.isPhone,
        quantity: 1
      });
    } else {
      setLines((prev) => [
        ...prev,
        createEmptyLine({
          category: preset.category,
          unit: preset.unit,
          isPhoneWithSerial: preset.isPhone,
          quantity: 1
        })
      ]);
    }
  };

  const handleAddNewLine = () => {
    const lastLine = lines[lines.length - 1];
    setLines((prev) => [
      ...prev,
      createEmptyLine({
        category: lastLine?.category || 'أجهزة محمولة',
        unit: lastLine?.unit || 'حبة'
      })
    ]);
  };

  const handleDuplicateLine = (line: DirectPurchaseLineItem) => {
    setLines((prev) => [
      ...prev,
      createEmptyLine({
        ...line,
        lineId: `line-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        barcode: line.isPhoneWithSerial ? '' : line.barcode
      })
    ]);
  };

  const handleRemoveLine = (lineId: string) => {
    if (lines.length <= 1) {
      setLines([createEmptyLine()]);
      return;
    }
    setLines((prev) => prev.filter((l) => l.lineId !== lineId));
  };

  // الحسابات المالية الدقيقة للفاتورة
  const validLines = useMemo(
    () => lines.filter((l) => l.name.trim().length > 0 && Number(l.quantity) > 0),
    [lines]
  );

  const subtotalAmount = useMemo(
    () =>
      lines.reduce(
        (sum, l) => sum + (Math.max(0, Number(l.quantity) || 0) * Math.max(0, Number(l.purchaseCost) || 0)),
        0
      ),
    [lines]
  );

  const totalItemsQuantity = useMemo(
    () => lines.reduce((sum, l) => sum + (Math.max(0, Number(l.quantity) || 0)), 0),
    [lines]
  );

  const discountAmount = Math.max(0, Number(discountInput) || 0);
  const netTotalAmount = Math.max(0, subtotalAmount - discountAmount);

  const effectivePaidAmount = useMemo(() => {
    if (paymentMethod === 'cash' || paymentMethod === 'transfer') return netTotalAmount;
    if (paymentMethod === 'debt') return 0;
    const parsed = Math.max(0, Number(paidAmountInput) || 0);
    return Math.min(netTotalAmount, parsed);
  }, [paymentMethod, netTotalAmount, paidAmountInput]);

  const remainingDebtOnInvoice = Math.max(0, netTotalAmount - effectivePaidAmount);

  const currentExchangeRate = useMemo(() => {
    if (!shopSettings?.currencyRates) return 1;
    const rateObj = (shopSettings.currencyRates as any)[currency];
    return rateObj?.sell || rateObj?.buy || 1;
  }, [shopSettings, currency]);

  const buildVoucherPrintPayload = (): VoucherPrintSharePayload => ({
    voucherNo: invoiceNumber,
    title: 'فاتورة مشتريات وتوريد مباشرة من تاجر',
    statusBadge:
      paymentMethod === 'cash'
        ? 'مدفوعة نقداً'
        : paymentMethod === 'transfer'
        ? 'مدفوعة بحوالة'
        : paymentMethod === 'partial'
        ? 'دفع جزئي / ذمة'
        : 'آجل (ذمة للمورد)',
    storeName: shopSettings?.shopName || profile?.shopName || 'JAM System Pro',
    storePhone: shopSettings?.shopPhone || profile?.phone,
    storeAddress: shopSettings?.shopAddress,
    partyLabel: 'التاجر المورد',
    partyName: merchantName.trim() || 'تاجر / مورد عام',
    partyPhone: merchantPhone.trim(),
    items: validLines.map((l) => ({
      name: `${l.name}${l.deviceColor ? ` (${l.deviceColor})` : ''}${l.barcode ? ` [${l.barcode}]` : ''}`,
      quantity: Number(l.quantity) || 1,
      unitPrice: Number(l.purchaseCost) || 0,
      total: (Number(l.quantity) || 1) * (Number(l.purchaseCost) || 0)
    })),
    subtotal: subtotalAmount,
    discount: discountAmount,
    totalAmount: netTotalAmount,
    paidAmount: effectivePaidAmount,
    remainingAmount: remainingDebtOnInvoice,
    currency,
    paymentMethod:
      paymentMethod === 'cash'
        ? 'نقدي (Cash)'
        : paymentMethod === 'transfer'
        ? `حوالة بنكية (${transferRef || 'بدون مرجع'})`
        : paymentMethod === 'partial'
        ? `دفع جزئي (مدفوع: ${effectivePaidAmount.toLocaleString()} / متبقي: ${remainingDebtOnInvoice.toLocaleString()})`
        : 'آجل (على حساب التاجر المورد)',
    notes
  });

  const handleSaveDirectPurchase = async (shouldPrintAfter = false) => {
    if (!effectiveOwnerId) {
      showNotice('لم يتم التعرف على معرف المتجر. يرجى التحقق من الجلسة.', 'error');
      return;
    }
    if (validLines.length === 0) {
      showNotice('يرجى إدخال اسم الصنف والكمية لصنف واحد على الأقل في الفاتورة.', 'error');
      return;
    }
    if ((paymentMethod === 'debt' || paymentMethod === 'partial') && !merchantName.trim()) {
      showNotice('يرجى كتابة أو اختيار اسم التاجر/المورد عند الشراء الآجل أو الجزئي لتوثيق الذمة المالية.', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const batch = writeBatch(db);
      const cleanMerchantName = merchantName.trim() || 'تاجر مورد نقدي';
      const cleanMerchantPhone = merchantPhone.trim();

      // 1. مطابقة أو إنشاء حساب التاجر/المورد في جدول suppliers
      let finalSupplierId = selectedSupplierId;
      const existingSupplier = suppliers.find(
        (s) =>
          s.id === selectedSupplierId ||
          (cleanMerchantName !== 'تاجر مورد نقدي' && s.name.trim().toLowerCase() === cleanMerchantName.toLowerCase()) ||
          (cleanMerchantPhone && s.phone === cleanMerchantPhone)
      );

      if (existingSupplier) {
        finalSupplierId = existingSupplier.id;
        if (remainingDebtOnInvoice > 0) {
          batch.update(doc(db, 'suppliers', existingSupplier.id), {
            debt: increment(remainingDebtOnInvoice),
            phone: cleanMerchantPhone || existingSupplier.phone || '',
            updatedAt: serverTimestamp()
          });
        }
      } else if (cleanMerchantName !== 'تاجر مورد نقدي' || remainingDebtOnInvoice > 0) {
        const newSupRef = doc(collection(db, 'suppliers'));
        finalSupplierId = newSupRef.id;
        batch.set(newSupRef, {
          name: cleanMerchantName,
          phone: cleanMerchantPhone,
          address: merchantShopOrAddress.trim() || '',
          debt: remainingDebtOnInvoice,
          ownerId: effectiveOwnerId,
          storeId: effectiveStoreId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      }

      // 2. تحديث أو إضافة كل صنف في المخزون + إنشاء سجل المشتريات
      const processedItemsForPurchaseDoc: any[] = [];
      const phonesToRegister: {
        serialNumber: string;
        itemName: string;
        deviceColor: string;
        purchasePrice: number;
      }[] = [];

      for (const line of validLines) {
        const qty = Math.max(0.01, Number(line.quantity) || 1);
        const cost = Math.max(0, Number(line.purchaseCost) || 0);
        const retail = Math.max(cost, Number(line.retailPrice) || Math.round(cost * 1.15));
        const wholesale = Math.max(cost, Number(line.wholesalePrice) || retail);
        const cleanBarcode =
          line.barcode.trim() || Math.floor(10000000 + Math.random() * 90000000).toString();

        // البحث عن الصنف في المخزون الحالي (إلا إذا كان جوالاً برقم تسلسلي مستقل)
        const matchedInv = line.isPhoneWithSerial
          ? inventoryItems.find((it) => it.barcode === cleanBarcode)
          : inventoryItems.find(
              (it) =>
                (line.existingItemId && it.id === line.existingItemId) ||
                (line.barcode.trim() && it.barcode === line.barcode.trim()) ||
                it.name.trim().toLowerCase() === line.name.trim().toLowerCase()
            );

        let targetInventoryId = matchedInv?.id || '';

        if (matchedInv) {
          batch.update(doc(db, 'inventory', matchedInv.id), {
            stock: increment(qty),
            cost,
            lastBuyPrice: cost,
            price: retail,
            wholesalePrice: wholesale,
            supplier: cleanMerchantName,
            supplierName: cleanMerchantName,
            invoiceNumber,
            updatedAt: serverTimestamp()
          });
        } else {
          const newInvRef = doc(collection(db, 'inventory'));
          targetInventoryId = newInvRef.id;
          batch.set(newInvRef, {
            ownerId: effectiveOwnerId,
            storeId: effectiveStoreId,
            name: line.name.trim(),
            barcode: cleanBarcode,
            serialNumber: cleanBarcode,
            category: line.category || 'عام',
            unit: line.unit || 'حبة',
            deviceColor: line.deviceColor?.trim() || '',
            stock: qty,
            minStock: 2,
            cost,
            lastBuyPrice: cost,
            price: retail,
            wholesalePrice: wholesale,
            warehouseName: warehouseName || 'المستودع الرئيسي للصالات',
            supplier: cleanMerchantName,
            supplierName: cleanMerchantName,
            entryType: 'purchase',
            invoiceNumber,
            operated_by_employee_name: profile?.name || 'المدير',
            employee_uid: profile?.uid || '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
        }

        processedItemsForPurchaseDoc.push({
          id: targetInventoryId,
          itemId: targetInventoryId,
          name: line.name.trim(),
          category: line.category,
          unit: line.unit,
          barcode: cleanBarcode,
          deviceColor: line.deviceColor?.trim() || '',
          quantity: qty,
          cost,
          price: retail,
          wholesalePrice: wholesale,
          total: qty * cost
        });

        // إنشاء سجل مفرد في purchases لتوافق كشف حساب الموردين والمرتجعات
        const singlePurchaseRef = doc(collection(db, 'purchases'));
        batch.set(singlePurchaseRef, {
          ownerId: effectiveOwnerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          invoiceNumber,
          supplierId: finalSupplierId || null,
          supplierName: cleanMerchantName,
          supplierPhone: cleanMerchantPhone,
          itemId: targetInventoryId,
          itemName: line.name.trim(),
          barcode: cleanBarcode,
          category: line.category,
          unit: line.unit,
          deviceColor: line.deviceColor?.trim() || '',
          quantity: qty,
          cost,
          price: retail,
          wholesalePrice: wholesale,
          total: qty * cost,
          paymentMethod,
          currency,
          exchangeRate: currentExchangeRate,
          paidAmount: effectivePaidAmount,
          remainingDebt: remainingDebtOnInvoice,
          notes: notes.trim(),
          createdBy: profile?.uid || '',
          createdByName: profile?.name || '',
          createdAt: serverTimestamp()
        });

        const isMobileCategory =
          line.isPhoneWithSerial ||
          line.category.includes('أجهزة') ||
          line.category.includes('جوال') ||
          line.category.includes('هواتف');

        if (isMobileCategory && cleanBarcode.length >= 4) {
          phonesToRegister.push({
            serialNumber: cleanBarcode,
            itemName: line.name.trim(),
            deviceColor: line.deviceColor?.trim() || '',
            purchasePrice: cost
          });
        }
      }

      // 3. تحديث الخزينة وتسجيل حركة الصرف (إذا كان هناك مبلغ مدفوع نقداً أو حوالة أو جزئي)
      const currencyKey = currency.toUpperCase();
      const balanceField =
        currencyKey === 'USD' ? 'balanceUSD' : currencyKey === 'SAR' ? 'balanceSAR' : 'balance';
      const isBank = paymentMethod === 'transfer';
      const targetVaultId = selectedVaultId || (isBank ? 'v2' : 'v1');
      const targetVaultName = isBank
        ? 'البنك والمحافظ الإلكترونية'
        : 'صندوق النقد الرئيسي (الكاش)';

      if (effectivePaidAmount > 0) {
        const transRef = doc(collection(db, 'transactions'));
        batch.set(transRef, {
          ownerId: effectiveOwnerId,
          storeId: effectiveStoreId,
          shopId: effectiveStoreId,
          type: 'expense',
          amount: effectivePaidAmount,
          currency: currencyKey,
          exchangeRate: currentExchangeRate,
          boxId: targetVaultId,
          supplierId: finalSupplierId || null,
          supplierName: cleanMerchantName,
          invoiceNumber,
          category: 'inventory_purchase',
          description: `فاتورة مشتريات مباشرة من تاجر (${cleanMerchantName}) رقم ${invoiceNumber} (${validLines.length} أصناف): ${validLines
            .map((l) => `${l.name} ×${l.quantity}`)
            .join(' + ')}`,
          createdAt: serverTimestamp()
        });

        batch.set(
          doc(db, 'stores', effectiveStoreId, 'vaults', targetVaultId),
          {
            id: targetVaultId,
            name: targetVaultName,
            type: isBank ? 'bank' : 'cash',
            [balanceField]: increment(-effectivePaidAmount),
            ownerId: effectiveOwnerId,
            storeId: effectiveStoreId,
            updatedAt: serverTimestamp()
          },
          { merge: true }
        );

        batch.set(
          doc(db, 'vaults', `${effectiveOwnerId}-${targetVaultId}`),
          {
            id: targetVaultId,
            name: targetVaultName,
            type: isBank ? 'bank' : 'cash',
            [balanceField]: increment(-effectivePaidAmount),
            ownerId: effectiveOwnerId,
            storeId: effectiveStoreId,
            updatedAt: serverTimestamp()
          },
          { merge: true }
        );
      }

      await batch.commit();

      // 4. ترحيل القيد المحاسبي المزدوج إلى دفتر الأستاذ العام (GL)
      try {
        await postPurchaseToGL(
          effectiveOwnerId,
          {
            id: invoiceNumber,
            total: netTotalAmount,
            paymentMethod: paymentMethod === 'partial' ? 'debt' : (paymentMethod as any),
            currency,
            exchangeRate: currentExchangeRate,
            supplierName: cleanMerchantName,
            description: `فاتورة مشتريات مباشرة من التاجر ${cleanMerchantName} رقم ${invoiceNumber} (${validLines.length} أصناف)`
          },
          { storeId: effectiveStoreId, skipVaultSync: true }
        );
      } catch (glErr) {
        console.warn('Direct purchase GL posting notice:', glErr);
      }

      // 5. تسجيل الجوالات ذات الأرقام التسلسلية في سجل حماية وفحص الجوالات
      for (const phoneItem of phonesToRegister) {
        try {
          await registerPhoneInLifecycleRegistry({
            serialNumber: phoneItem.serialNumber,
            itemName: phoneItem.itemName,
            deviceColor: phoneItem.deviceColor,
            ownerId: effectiveOwnerId,
            storeId: effectiveStoreId,
            shopName: shopSettings?.shopName || profile?.shopName || 'المحل الرئيسي',
            supplierName: cleanMerchantName,
            invoiceNumber,
            purchasePrice: phoneItem.purchasePrice,
            actorName: profile?.name || 'المدير'
          });
        } catch (regErr) {
          console.warn('Phone registry notice:', regErr);
        }
      }

      if (shouldPrintAfter) {
        printVoucherReceipt(buildVoucherPrintPayload());
      }

      showNotice(
        `✅ تم اعتماد فاتورة المشتريات المباشرة (${invoiceNumber}) بعدد (${validLines.length}) أصناف وتحديث المخزون وحساب التاجر بنجاح!`
      );

      // إعادة تهيئة السطور لفاتورة جديدة
      setLines([createEmptyLine()]);
      setInvoiceNumber(
        `PUR-${new Date().getFullYear().toString().slice(-2)}${Math.floor(10000 + Math.random() * 90000)}`
      );
      setDiscountInput('0');
      setPaidAmountInput('');
      setNotes('');

      if (onSuccess) onSuccess();
    } catch (error: any) {
      console.error('Error saving direct merchant purchase voucher:', error);
      showNotice('حدث خطأ أثناء حفظ فاتورة المشتريات: ' + (error?.message || ''), 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const content = (
    <div
      className={`w-full text-right select-none ${
        inlineMode
          ? 'bg-[#0b0f17] border border-[#d4af37]/40 rounded-2xl p-3 sm:p-4 space-y-4'
          : 'bg-[#0b0f17] border-2 border-[#d4af37]/50 rounded-3xl p-4 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto shadow-2xl'
      }`}
      dir="rtl"
    >
      {/* الترويسة */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-amber-500 to-yellow-600 text-slate-950 flex items-center justify-center shadow-lg shrink-0">
            <ShoppingBag size={20} />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
              <span>سند / فاتورة مشتريات مباشرة من تاجر (متعددة الأصناف)</span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold">
                توريد فوري للمخزن
              </span>
            </h3>
            <p className="text-[11px] text-slate-400 font-bold">
              أدخل صنفاً أو عدة أصناف وكميات مختلفة في نفس الفاتورة مع تحديث المخزون وحساب التاجر والقيود المحاسبية تلقائياً
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* اختيار العملة السريع */}
          <div className="flex items-center bg-slate-900 p-1 rounded-xl border border-slate-700">
            {(['YER', 'SAR', 'USD'] as const).map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => setCurrency(curr)}
                className={`px-2.5 py-1 rounded-lg font-black text-[11px] transition-colors cursor-pointer ${
                  currency === curr
                    ? 'bg-[#d4af37] text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {curr === 'YER' ? 'ر.ي' : curr === 'SAR' ? 'ر.س' : 'USD'}
              </button>
            ))}
          </div>

          {!inlineMode && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 transition-colors cursor-pointer"
              title="إغلاق"
            >
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* رسالة التنبيه */}
      {feedback && (
        <div
          className={`p-3 rounded-xl border font-black text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'error'
              ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
              : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs opacity-75 hover:opacity-100 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* القسم الأول: بيانات التاجر / المورد ورقم الفاتورة */}
      <div className="p-3.5 rounded-2xl bg-[#131926] border border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black text-[#f5d77f] flex items-center gap-1.5">
            <Building2 size={15} />
            <span>1. بيانات التاجر المورد ورقم الفاتورة:</span>
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            {/* زر بحث وإظهار موردي المحل */}
            <button
              type="button"
              onClick={() => {
                setShowSupplierPicker((prev) => !prev);
                setShowQuickAddSupplier(false);
              }}
              className={`px-3 py-1.5 rounded-xl border text-[11px] font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                showSupplierPicker
                  ? 'bg-[#d4af37] text-slate-950 border-[#d4af37]'
                  : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-[#f5d77f]'
              }`}
            >
              <Search size={13} />
              <span>بحث / إظهار موردي المحل ({suppliers.length})</span>
              <ChevronDown size={13} className={`transition-transform ${showSupplierPicker ? 'rotate-180' : ''}`} />
            </button>

            {/* زر إضافة مورد جديد مباشرة */}
            <button
              type="button"
              onClick={() => {
                setShowQuickAddSupplier((prev) => !prev);
                setShowSupplierPicker(false);
              }}
              className={`px-3 py-1.5 rounded-xl border text-[11px] font-black flex items-center gap-1.5 transition-all cursor-pointer ${
                showQuickAddSupplier
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                  : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/40 text-emerald-300'
              }`}
            >
              <UserPlus size={13} />
              <span>+ إضافة مورد جديد</span>
            </button>

            <ImportFromContactsButton
              compact
              storeId={effectiveOwnerId}
              label="استيراد بيانات التاجر من جهات الاتصال"
              onImport={(contact) => {
                if (contact.name) setMerchantName(contact.name);
                if (contact.phone) setMerchantPhone(contact.phone);
              }}
            />
          </div>
        </div>

        {/* نموذج الإضافة السريعة لمورد جديد من داخل فاتورة المشتريات */}
        {showQuickAddSupplier && (
          <div className="p-3 rounded-xl bg-[#0b0f17] border-2 border-emerald-500/50 space-y-2.5 animate-fadeIn">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-emerald-300 flex items-center gap-1.5">
                <UserPlus size={14} />
                <span>إضافة مورد / تاجر جديد لدفتر موردي المحل واعتماده في الفاتورة:</span>
              </span>
              <button
                type="button"
                onClick={() => setShowQuickAddSupplier(false)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                إغلاق ✕
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <input
                type="text"
                placeholder="اسم المورد أو الشركة *"
                value={newSupplierDraft.name}
                onChange={(e) => setNewSupplierDraft({ ...newSupplierDraft, name: e.target.value })}
                className="w-full p-2.5 rounded-xl bg-[#131926] border border-slate-700 focus:border-emerald-400 text-white text-xs font-bold outline-none"
              />
              <input
                type="tel"
                placeholder="رقم الهاتف / الجوال (77xxxxxxx)"
                value={newSupplierDraft.phone}
                onChange={(e) => setNewSupplierDraft({ ...newSupplierDraft, phone: e.target.value })}
                className="w-full p-2.5 rounded-xl bg-[#131926] border border-slate-700 focus:border-emerald-400 text-white text-xs font-mono font-bold outline-none"
              />
              <input
                type="text"
                placeholder="العنوان أو اسم المؤسسة (اختياري)"
                value={newSupplierDraft.address}
                onChange={(e) => setNewSupplierDraft({ ...newSupplierDraft, address: e.target.value })}
                className="w-full p-2.5 rounded-xl bg-[#131926] border border-slate-700 focus:border-emerald-400 text-white text-xs font-bold outline-none"
              />
              <input
                type="number"
                placeholder="رصيد سابق للمورد إن وجد (0)"
                value={newSupplierDraft.initialDebt}
                onChange={(e) => setNewSupplierDraft({ ...newSupplierDraft, initialDebt: e.target.value })}
                className="w-full p-2.5 rounded-xl bg-[#131926] border border-slate-700 focus:border-emerald-400 text-white text-xs font-mono font-bold outline-none"
              />
            </div>

            <button
              type="button"
              disabled={isSavingNewSupplier}
              onClick={handleQuickAddSupplierSubmit}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow"
            >
              {isSavingNewSupplier ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
              <span>حفظ المورد الجديد واختياره في فاتورة المشتريات</span>
            </button>
          </div>
        )}

        {/* لوحة البحث وإظهار موردي المحل للاختيار المباشر */}
        {showSupplierPicker && (
          <div className="p-3 rounded-xl bg-[#0b0f17] border-2 border-[#d4af37] space-y-2 shadow-2xl animate-fadeIn">
            <div className="flex items-center justify-between gap-2">
              <div className="relative flex-1 flex items-center">
                <Search size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="ابحث في موردي المحل بالاسم أو رقم الجوال أو العنوان..."
                  value={supplierSearchQuery}
                  onChange={(e) => setSupplierSearchQuery(e.target.value)}
                  className="w-full pr-8 pl-7 py-2 rounded-lg bg-[#131926] border border-slate-700 focus:border-[#d4af37] text-white text-xs font-bold outline-none"
                />
                {supplierSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setSupplierSearchQuery('')}
                    className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowSupplierPicker(false)}
                className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer shrink-0"
              >
                إغلاق ✕
              </button>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-1.5 pr-0.5">
              {filteredSuppliersList.length === 0 ? (
                <div className="p-3 text-center space-y-2">
                  <p className="text-xs text-slate-400 font-bold">
                    لا يوجد مورد مطابق للبحث ({supplierSearchQuery || 'فارغ'})
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setNewSupplierDraft((prev) => ({
                        ...prev,
                        name: supplierSearchQuery || merchantName
                      }));
                      setShowSupplierPicker(false);
                      setShowQuickAddSupplier(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-black text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <UserPlus size={13} />
                    <span>+ إضافة "{supplierSearchQuery || 'مورد جديد'}" الآن</span>
                  </button>
                </div>
              ) : (
                filteredSuppliersList.map((sup) => (
                  <button
                    key={sup.id}
                    type="button"
                    onClick={() => {
                      handleSelectSupplier(sup.id);
                      setShowSupplierPicker(false);
                    }}
                    className={`w-full flex items-center justify-between p-2.5 rounded-xl border text-right transition-colors cursor-pointer ${
                      selectedSupplierId === sup.id
                        ? 'bg-[#d4af37]/20 border-[#d4af37] text-white'
                        : 'bg-[#131926] hover:bg-[#d4af37]/15 border-slate-800 text-white'
                    }`}
                  >
                    <div className="min-w-0 flex-1 pl-2">
                      <div className="font-black text-xs truncate">
                        {sup.name}
                        {sup.address && (
                          <span className="text-[10px] text-slate-400 font-bold mr-1">
                            ({sup.address})
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono flex items-center gap-2 mt-0.5">
                        {sup.phone && <span>📞 {sup.phone}</span>}
                        <span>
                          رصيد المورد: <strong className="text-amber-300">{Number(sup.debt || 0).toLocaleString()}</strong>
                        </span>
                      </div>
                    </div>
                    <span className="text-[11px] font-black text-[#f5d77f] shrink-0">اختيار ✓</span>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* اختيار تاجر مسجل مسبقاً أو إدخال جديد */}
          <div className="space-y-1">
            <label className="block text-[11px] font-black text-slate-300">
              اختيار من التجار/الموردين المسجلين:
            </label>
            <select
              value={selectedSupplierId}
              onChange={(e) => handleSelectSupplier(e.target.value)}
              className="w-full p-2.5 rounded-xl bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] text-white text-xs font-bold outline-none"
            >
              <option value="">-- تاجر جديد / كتابة يدوية --</option>
              {suppliers.map((sup) => (
                <option key={sup.id} value={sup.id}>
                  {sup.name} {sup.phone ? `(${sup.phone})` : ''} — عليه/له: {Number(sup.debt || 0).toLocaleString()}
                </option>
              ))}
            </select>
          </div>

          {/* اسم التاجر / المورد */}
          <div className="space-y-1">
            <label className="block text-[11px] font-black text-[#f5d77f]">
              اسم التاجر / المحل المورد *:
            </label>
            <div className="relative">
              <User size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="اكتب اسم التاجر أو الشركة..."
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                className="w-full pr-8 pl-3 py-2.5 rounded-xl bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] text-white text-xs font-black outline-none"
              />
            </div>
          </div>

          {/* رقم هاتف التاجر */}
          <div className="space-y-1">
            <label className="block text-[11px] font-black text-slate-300">
              رقم هاتف التاجر:
            </label>
            <div className="relative">
              <Phone size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="tel"
                placeholder="77xxxxxxx"
                value={merchantPhone}
                onChange={(e) => setMerchantPhone(e.target.value)}
                className="w-full pr-8 pl-3 py-2.5 rounded-xl bg-[#0b0f17] border border-slate-700 focus:border-[#d4af37] text-white text-xs font-mono font-bold outline-none"
              />
            </div>
          </div>

          {/* رقم فاتورة الشراء */}
          <div className="space-y-1">
            <label className="block text-[11px] font-black text-slate-300">
              رقم فاتورة المشتريات / السند:
            </label>
            <div className="relative">
              <FileText size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-amber-400" />
              <input
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                className="w-full pr-8 pl-3 py-2.5 rounded-xl bg-[#0b0f17] border border-amber-500/40 focus:border-[#d4af37] text-amber-300 text-xs font-mono font-black outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* القسم الثاني: أزرار الإدخال السريع للأصناف + جدول الأصناف المتعددة */}
      <div className="p-3.5 rounded-2xl bg-[#131926] border border-slate-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black text-[#f5d77f] flex items-center gap-1.5">
            <Layers size={15} />
            <span>2. أصناف الفاتورة ({lines.length} سطور) — أضف عدة أنواع وكميات في نفس الفاتورة:</span>
          </span>

          <button
            type="button"
            onClick={handleAddNewLine}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md cursor-pointer"
          >
            <Plus size={15} />
            <span>+ إضافة صنف آخر للفاتورة</span>
          </button>
        </div>

        {/* شريط الأزرار السريعة لإضافة نوع بضاعة بضغطة واحدة */}
        <div className="space-y-1">
          <span className="text-[10px] font-black text-slate-400 block">
            ⚡ أزرار إضافة سريعة حسب نوع البضاعة المشتراة من التاجر:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_ITEM_PRESETS.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleAddPresetLine(preset)}
                className="px-2.5 py-1.5 rounded-xl bg-[#0b0f17] hover:bg-amber-500/20 border border-slate-700 hover:border-[#d4af37] text-slate-200 hover:text-[#f5d77f] text-[11px] font-black transition-all cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* قائمة سطور الأصناف (متجاوبة كبطاقات مريحة على الجوال وصفوف منظمة على الديسكتوب) */}
        <div className="space-y-2.5">
          {lines.map((line, index) => {
            const lineSubtotal = (Number(line.quantity) || 0) * (Number(line.purchaseCost) || 0);
            const searchTerm = line.name.trim().toLowerCase();
            const matchingInv =
              activeSearchLineId === line.lineId && searchTerm.length >= 1
                ? inventoryItems
                    .filter(
                      (it) =>
                        it.name?.toLowerCase().includes(searchTerm) ||
                        it.barcode?.toLowerCase().includes(searchTerm)
                    )
                    .slice(0, 5)
                : [];

            return (
              <div
                key={line.lineId}
                className="p-3 rounded-2xl bg-[#0b0f17] border border-slate-800 hover:border-[#d4af37]/40 transition-all space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="w-6 h-6 rounded-lg bg-[#d4af37]/20 border border-[#d4af37]/40 text-[#f5d77f] font-mono text-xs font-black flex items-center justify-center">
                      {index + 1}
                    </span>
                    <span className="text-xs font-black text-white">
                      {line.name.trim() || `الصنف رقم #${index + 1}`}
                    </span>
                    {line.existingItemId && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                        مرتبط بصنف بالمخزن
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label className="flex items-center gap-1 text-[10px] font-black text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-1 rounded-lg cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(line.isPhoneWithSerial)}
                        onChange={(e) =>
                          handleUpdateLine(line.lineId, {
                            isPhoneWithSerial: e.target.checked,
                            category: e.target.checked ? 'أجهزة محمولة' : line.category
                          })
                        }
                        className="accent-[#d4af37]"
                      />
                      <Smartphone size={12} />
                      <span>جوال برقم تسلسلي (IMEI)</span>
                    </label>

                    <button
                      type="button"
                      onClick={() => handleDuplicateLine(line)}
                      className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[10px] font-bold cursor-pointer"
                      title="تكرار هذا السطر"
                    >
                      تكرار السطر
                    </button>

                    <button
                      type="button"
                      onClick={() => handleRemoveLine(line.lineId)}
                      className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-400 cursor-pointer"
                      title="حذف الصنف"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* حقول الصنف */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2 items-end">
                  {/* اسم الصنف مع البحث التلقائي */}
                  <div className="lg:col-span-3 relative space-y-1">
                    <label className="block text-[10px] font-black text-[#f5d77f]">
                      اسم الصنف / الموديل *:
                    </label>
                    <input
                      type="text"
                      placeholder="اكتب اسم الصنف أو ابحث بالمخزن..."
                      value={line.name}
                      onFocus={() => setActiveSearchLineId(line.lineId)}
                      onChange={(e) => {
                        setActiveSearchLineId(line.lineId);
                        handleUpdateLine(line.lineId, { name: e.target.value });
                      }}
                      className="w-full p-2 rounded-xl bg-[#131926] border border-slate-700 focus:border-[#d4af37] text-white text-xs font-black outline-none"
                    />
                    {matchingInv.length > 0 && (
                      <div className="absolute right-0 left-0 top-full mt-1 bg-[#0f141e] border-2 border-[#d4af37] rounded-xl p-1.5 shadow-2xl z-40 max-h-44 overflow-y-auto space-y-1">
                        <div className="flex items-center justify-between px-1">
                          <span className="text-[10px] font-black text-[#f5d77f]">
                            أصناف موجودة في المخزن (اضغط للتعبئة):
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveSearchLineId(null)}
                            className="text-[10px] text-slate-400 hover:text-white"
                          >
                            ✕
                          </button>
                        </div>
                        {matchingInv.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleSelectExistingItemForLine(line.lineId, item)}
                            className="w-full flex items-center justify-between text-right p-2 rounded-lg bg-[#131926] hover:bg-[#d4af37]/20 text-xs font-bold text-white cursor-pointer"
                          >
                            <span className="truncate">{item.name}</span>
                            <span className="text-[10px] font-mono text-amber-300 shrink-0">
                              مخزون: {item.stock} | تكلفة: {Number(item.cost || 0).toLocaleString()}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* الفئة والوحدة */}
                  <div className="lg:col-span-2 grid grid-cols-2 gap-1.5">
                    <div className="space-y-1">
                      <label className="block text-[10px] font-black text-slate-300">القسم:</label>
                      <select
                        value={line.category}
                        onChange={(e) => handleUpdateLine(line.lineId, { category: e.target.value })}
                        className="w-full p-2 rounded-xl bg-[#131926] border border-slate-700 text-white text-[11px] font-bold outline-none"
                      >
                        {QUICK_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[10px] font-black text-slate-300">الوحدة:</label>
                      <select
                        value={line.unit}
                        onChange={(e) => handleUpdateLine(line.lineId, { unit: e.target.value })}
                        className="w-full p-2 rounded-xl bg-[#131926] border border-slate-700 text-white text-[11px] font-bold outline-none"
                      >
                        {QUICK_UNITS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* الباركود / الرقم التسلسلي + الكاميرا */}
                  <div className="lg:col-span-2 space-y-1">
                    <label className="block text-[10px] font-black text-slate-300">
                      {line.isPhoneWithSerial ? 'الرقم التسلسلي (IMEI/SN) *:' : 'الباركود (أو تلقائي):'}
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        placeholder={line.isPhoneWithSerial ? 'امسح IMEI الجوال...' : 'باركود...'}
                        value={line.barcode}
                        onChange={(e) => handleUpdateLine(line.lineId, { barcode: e.target.value })}
                        className="w-full p-2 pl-9 rounded-xl bg-[#131926] border border-slate-700 focus:border-[#d4af37] text-white text-xs font-mono font-bold outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setActiveScannerLineId(line.lineId)}
                        className="absolute left-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg bg-[#d4af37] text-slate-950 hover:bg-amber-400 cursor-pointer"
                        title="مسح الباركود بالكاميرا"
                      >
                        <Camera size={12} />
                      </button>
                    </div>
                  </div>

                  {/* الكمية */}
                  <div className="lg:col-span-1 space-y-1">
                    <label className="block text-[10px] font-black text-slate-300">الكمية *:</label>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      value={line.quantity}
                      onChange={(e) =>
                        handleUpdateLine(line.lineId, { quantity: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-full p-2 rounded-xl bg-[#131926] border border-slate-700 focus:border-[#d4af37] text-white text-center font-mono font-black text-xs outline-none"
                    />
                  </div>

                  {/* سعر الشراء (التكلفة للوحدة) */}
                  <div className="lg:col-span-2 space-y-1">
                    <label className="block text-[10px] font-black text-[#f5d77f]">
                      سعر الشراء للوحدة *:
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      placeholder="0"
                      value={line.purchaseCost || ''}
                      onChange={(e) =>
                        handleUpdateLine(line.lineId, { purchaseCost: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-full p-2 rounded-xl bg-[#131926] border border-[#d4af37]/60 focus:border-[#d4af37] text-[#f5d77f] text-center font-mono font-black text-xs outline-none"
                    />
                  </div>

                  {/* سعر البيع المقترح + إجمالي السطر */}
                  <div className="lg:col-span-2 grid grid-cols-2 gap-1.5">
                    <div className="space-y-1">
                      <label className="block text-[10px] font-black text-emerald-300">سعر البيع:</label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="0"
                        value={line.retailPrice || ''}
                        onChange={(e) =>
                          handleUpdateLine(line.lineId, { retailPrice: Math.max(0, Number(e.target.value)) })
                        }
                        className="w-full p-2 rounded-xl bg-[#131926] border border-emerald-500/40 text-emerald-300 text-center font-mono font-black text-xs outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[10px] font-black text-slate-400">إجمالي السطر:</label>
                      <div className="w-full p-2 rounded-xl bg-slate-900 border border-slate-800 text-center font-mono font-black text-xs text-white truncate">
                        {lineSubtotal.toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>

                {/* حقل إضافي للون الجوال عند تحديد جوال برقم تسلسلي */}
                {line.isPhoneWithSerial && (
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black text-amber-300">
                      🎨 لون الجوال (يُحفظ في سجل ملكية وبلاغات الجوالات):
                    </span>
                    <input
                      type="text"
                      placeholder="مثال: أسود تيتانيوم / أزرق / ذهبي..."
                      value={line.deviceColor || ''}
                      onChange={(e) => handleUpdateLine(line.lineId, { deviceColor: e.target.value })}
                      className="px-3 py-1.5 rounded-lg bg-[#131926] border border-amber-500/40 text-white text-xs font-bold outline-none w-60"
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* زر سفلي واضح لإضافة سطر جديد */}
        <button
          type="button"
          onClick={handleAddNewLine}
          className="w-full py-2.5 rounded-xl border-2 border-dashed border-[#d4af37]/50 hover:border-[#d4af37] bg-[#d4af37]/10 hover:bg-[#d4af37]/20 text-[#f5d77f] font-black text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
        >
          <Plus size={16} />
          <span>+ إضافة صنف / نوع آخر في نفس فاتورة المشتريات</span>
        </button>
      </div>

      {/* القسم الثالث: طريقة السداد، الصندوق، والملخص المالي */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* إعدادات الدفع والخزينة */}
        <div className="lg:col-span-7 p-3.5 rounded-2xl bg-[#131926] border border-slate-800 space-y-3">
          <span className="text-xs font-black text-[#f5d77f] flex items-center gap-1.5">
            <Wallet size={15} />
            <span>3. طريقة السداد للتاجر المورد والخزينة:</span>
          </span>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'cash', label: 'نقداً (كاش)', icon: '💵' },
              { id: 'debt', label: 'آجل (ذمة للتاجر)', icon: '📒' },
              { id: 'partial', label: 'دفع جزئي', icon: '⚖️' },
              { id: 'transfer', label: 'حوالة / بنك', icon: '🏦' }
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setPaymentMethod(m.id as any)}
                className={`py-2.5 px-2 rounded-xl border font-black text-xs flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                  paymentMethod === m.id
                    ? 'bg-[#d4af37] text-slate-950 border-[#d4af37] shadow-md'
                    : 'bg-[#0b0f17] border-slate-700 text-slate-200 hover:border-[#d4af37]/50'
                }`}
              >
                <span className="text-base">{m.icon}</span>
                <span>{m.label}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {paymentMethod === 'partial' && (
              <div className="space-y-1">
                <label className="block text-[11px] font-black text-amber-300">
                  المبلغ المدفوع الآن للتاجر ({currency}) *:
                </label>
                <input
                  type="number"
                  min="0"
                  max={netTotalAmount}
                  placeholder="0"
                  value={paidAmountInput}
                  onChange={(e) => setPaidAmountInput(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#0b0f17] border border-amber-500/50 text-amber-300 font-mono font-black text-center text-sm outline-none"
                />
              </div>
            )}

            {paymentMethod === 'transfer' && (
              <div className="space-y-1">
                <label className="block text-[11px] font-black text-amber-300">
                  رقم الحوالة / المرجع البنكي:
                </label>
                <input
                  type="text"
                  placeholder="أدخل رقم الحوالة أو الإشعار..."
                  value={transferRef}
                  onChange={(e) => setTransferRef(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#0b0f17] border border-slate-700 text-white font-mono font-bold text-xs outline-none"
                />
              </div>
            )}

            {paymentMethod !== 'debt' && (
              <div className="space-y-1">
                <label className="block text-[11px] font-black text-slate-300">
                  الصندوق / الحساب المسحوب منه:
                </label>
                <select
                  value={selectedVaultId}
                  onChange={(e) => setSelectedVaultId(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#0b0f17] border border-slate-700 text-white text-xs font-bold outline-none"
                >
                  <option value="">
                    {paymentMethod === 'transfer'
                      ? '🏦 الحساب البنكي الرئيسي الافتراضي (v2)'
                      : '💵 صندوق النقد الرئيسي الافتراضي (v1)'}
                  </option>
                  {vaults.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name || v.id} ({Number(v.balance || 0).toLocaleString()})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-[11px] font-black text-slate-300">
                ملاحظات / بيان الفاتورة:
              </label>
              <input
                type="text"
                placeholder="ملاحظات إضافية على فاتورة الشراء..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-[#0b0f17] border border-slate-700 text-white text-xs font-bold outline-none"
              />
            </div>
          </div>
        </div>

        {/* الملخص المالي النهائي وأزرار الحفظ والطباعة */}
        <div className="lg:col-span-5 p-4 rounded-2xl bg-[#131926] border-2 border-[#d4af37]/50 flex flex-col justify-between space-y-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span>عدد الأصناف / إجمالي القطع:</span>
              <span className="font-mono font-black text-white">
                {validLines.length} أصناف ({totalItemsQuantity} وحدة)
              </span>
            </div>

            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span>إجمالي قيمة المشتريات:</span>
              <span className="font-mono font-black text-white">
                {subtotalAmount.toLocaleString()} {currency}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs font-bold text-rose-300">
              <span>خصم مكتسب من التاجر ({currency}):</span>
              <input
                type="number"
                min="0"
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                className="w-28 p-1.5 rounded-lg bg-[#0b0f17] border border-rose-500/40 text-rose-300 text-center font-mono font-black text-xs outline-none"
              />
            </div>

            <div className="border-t border-slate-800 pt-2 flex items-baseline justify-between">
              <span className="text-xs font-black text-[#f5d77f]">الصافي النهائي للفاتورة:</span>
              <div className="text-left">
                <span className="text-2xl font-black font-mono text-[#f5d77f]">
                  {netTotalAmount.toLocaleString()}
                </span>
                <span className="text-xs font-black text-amber-300 mr-1">{currency}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] font-black">
              <div className="p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 flex items-center justify-between">
                <span>المدفوع:</span>
                <span className="font-mono">{effectivePaidAmount.toLocaleString()}</span>
              </div>
              <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 flex items-center justify-between">
                <span>المتبقي (ذمة):</span>
                <span className="font-mono">{remainingDebtOnInvoice.toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (validLines.length === 0) {
                    showNotice('أضف صنفاً واحداً على الأقل لمعاينة الطباعة', 'error');
                    return;
                  }
                  printVoucherReceipt(buildVoucherPrintPayload());
                }}
                className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer size={14} className="text-[#f5d77f]" />
                <span>طباعة السند</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  if (validLines.length === 0) {
                    showNotice('أضف صنفاً واحداً على الأقل لمشاركة السند', 'error');
                    return;
                  }
                  const res = await shareVoucherReceipt(buildVoucherPrintPayload(), 'whatsapp');
                  showNotice(res.message, 'info');
                }}
                className="py-2 px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Send size={14} />
                <span>مشاركة واتساب</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSaveDirectPurchase(false)}
                className="py-3 px-4 rounded-xl bg-gradient-to-r from-[#d4af37] to-amber-500 hover:from-amber-400 hover:to-yellow-500 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                <span>اعتماد وحفظ فاتورة المشتريات</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSaveDirectPurchase(true)}
                className="py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-50"
              >
                <Printer size={16} />
                <span>حفظ وطباعة الفاتورة فوراً</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ماسح الباركود بالكاميرا للسطر المحدد */}
      {activeScannerLineId && (
        <BarcodeScanner
          onScan={(code) => {
            handleUpdateLine(activeScannerLineId, { barcode: code });
            setActiveScannerLineId(null);
          }}
          onClose={() => setActiveScannerLineId(null)}
        />
      )}
    </div>
  );

  if (inlineMode) {
    return content;
  }

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      dir="rtl"
    >
      <div className="w-full max-w-6xl my-auto">{content}</div>
    </div>
  );
}

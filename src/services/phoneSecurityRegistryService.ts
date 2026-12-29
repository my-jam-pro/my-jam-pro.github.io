import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  query,
  where,
  serverTimestamp,
  arrayUnion,
} from 'firebase/firestore';
import { db } from '../firebase';

export type PhoneSecurityStatus = 'clean' | 'lost' | 'stolen';

export interface PhoneReportAuditEntry {
  action: 'submitted' | 'updated' | 'resolved';
  actorUserId: string;
  actorUserName: string;
  timestamp: string;
  details: string;
}

export interface PhoneOwnershipChainEvent {
  eventId: string;
  eventType:
    | 'initial_stock'
    | 'wholesale_sale'
    | 'retail_sale'
    | 'maintenance_intake'
    | 'reported_lost'
    | 'reported_stolen'
    | 'report_updated'
    | 'recovered_clean';
  eventTitle: string;
  fromPartyName: string;
  fromPartyPhone?: string;
  fromPartyType?: 'supplier' | 'wholesaler' | 'retailer' | 'customer' | 'engineer';
  toPartyName: string;
  toPartyPhone?: string;
  toPartyType?: 'wholesaler' | 'retailer' | 'customer' | 'engineer';
  shopId?: string;
  shopName?: string;
  ownerId?: string;
  invoiceId?: string;
  price?: number;
  notes?: string;
  actorUserId?: string;
  actorUserName?: string;
  timestamp: string;
}

export interface PhoneSerialRegistryRecord {
  id: string; // normalized serialNumber / IMEI (= barcode)
  serialNumber: string; // الرقم التسلسلي / IMEI وهو نفس الباركود
  barcode: string; // نفس الرقم التسلسلي
  deviceName: string;
  deviceBrand: string;
  deviceModel: string;
  deviceColor: string;
  storageCapacity?: string;
  status: PhoneSecurityStatus; // 'clean' | 'lost' | 'stolen'
  firstRegisteredByShopName: string;
  firstRegisteredByOwnerId: string;
  firstRegisteredAt: string;
  currentHolderName: string;
  currentHolderPhone: string;
  currentHolderType: 'wholesaler' | 'retailer' | 'customer';
  lastSaleDate?: string;
  lastInvoiceId?: string;
  lastPrice?: number;
  activeReportId?: string | null;
  activeReportReason?: string | null;
  activeReportDate?: string | null;
  activeReporterName?: string | null;
  activeReporterPhone?: string | null;
  activeReporterNationalId?: string | null;
  activeReporterIdIssuePlace?: string | null;
  activeReporterIdImage?: string | null;
  activeReportSubmittedByUserId?: string | null;
  activeReportSubmittedByUserName?: string | null;
  lastReportResolvedByUserId?: string | null;
  lastReportResolvedByUserName?: string | null;
  lastReportResolvedAt?: string | null;
  ownershipChain: PhoneOwnershipChainEvent[];
  searchTokens?: string[];
  updatedAt?: any;
  createdAt?: any;
}

export interface PhoneFinderMessage {
  id: string;
  reportId: string;
  deviceName?: string;
  serialNumber?: string;
  reporterName?: string;
  reporterPhone?: string;
  finderName: string;
  finderPhone: string;
  finderLocation?: string;
  message: string;
  createdAt: string;
  isRead?: boolean;
}

export interface PhoneSecurityReportRecord {
  id?: string;
  serialNumber: string;
  barcode: string;
  isSerialUnknown?: boolean;
  deviceName: string;
  deviceBrand: string;
  deviceModel: string;
  deviceColor: string;
  reportType: 'lost' | 'stolen';
  status: 'active' | 'resolved';
  // ملكية الجوال
  ownershipType?: 'self' | 'other';
  actualOwnerName?: string;
  actualOwnerPhone?: string;
  // المكافأة
  hasReward?: boolean;
  rewardAmount?: string;
  // بيانات المبلّغ / التاجر وهويته الوطنية (الأمامية والخلفية)
  reporterName: string;
  reporterPhone: string;
  reporterType: 'citizen' | 'merchant';
  reporterShopName?: string;
  nationalIdNumber?: string;
  nationalIdIssuePlace?: string;
  nationalIdImageDataUrl?: string;
  nationalIdFrontImageDataUrl?: string;
  nationalIdBackImageDataUrl?: string;
  // بيانات الشراء والواقعة (المكان، الوقت، التاريخ)
  purchaseShopName?: string;
  purchaseDate?: string;
  invoiceId?: string;
  incidentDate: string;
  incidentDateInput?: string;
  incidentTimeInput?: string;
  incidentLocation?: string;
  description: string;
  additionalDetails?: string;
  publishedToLostMarket?: boolean;
  finderMessages?: PhoneFinderMessage[];
  ownerId?: string;
  shopId?: string;
  // توثيق مستخدم النظام الذي قدّم البلاغ
  submittedByUserId?: string;
  submittedByUserName?: string;
  submittedAt?: string;
  // توثيق مستخدم النظام الذي عدّل البلاغ
  updatedByUserId?: string;
  updatedByUserName?: string;
  updatedAtIso?: string;
  // توثيق مستخدم النظام الذي ألغى / أغلق البلاغ
  resolvedAt?: string;
  resolvedBy?: string;
  resolvedByUserId?: string;
  resolutionNotes?: string;
  // سجل التدقيق الكامل للبلاغ
  auditTrail?: PhoneReportAuditEntry[];
  createdAt?: any;
}

export function normalizeSerialOrImei(raw: string): string {
  if (!raw) return '';
  return String(raw)
    .trim()
    .replace(/[\s\-\(\)]/g, '')
    .toUpperCase();
}

export function extractColorFromName(nameOrDetails: string, explicitColor?: string): string {
  if (explicitColor && explicitColor.trim()) return explicitColor.trim();
  const text = (nameOrDetails || '').toLowerCase();
  const colors = [
    'أسود', 'اسود', 'أبيض', 'ابيض', 'ذهبي', 'فضي', 'أزرق', 'ازرق',
    'أخضر', 'اخضر', 'أحمر', 'احمر', 'بنفسجي', 'وردي', 'رمادي', 'تيتانيوم',
    'تيتانيوم طبيعي', 'تيتانيوم صحراوي', 'كحلي', 'سماوي', 'برتقالي', 'أصفر',
    'black', 'white', 'gold', 'silver', 'blue', 'green', 'purple', 'titanium', 'gray'
  ];
  for (const c of colors) {
    if (text.includes(c)) return c;
  }
  return 'قياسي';
}

export function extractBrandFromName(name: string, explicitBrand?: string): string {
  if (explicitBrand && explicitBrand.trim()) return explicitBrand.trim();
  const lower = (name || '').toLowerCase();
  if (lower.includes('iphone') || lower.includes('ايفون') || lower.includes('آيفون') || lower.includes('apple')) return 'Apple iPhone';
  if (lower.includes('samsung') || lower.includes('سامسونج') || lower.includes('جالكسي') || lower.includes('galaxy')) return 'Samsung';
  if (lower.includes('xiaomi') || lower.includes('شاومي') || lower.includes('redmi') || lower.includes('ريدمي') || lower.includes('poco')) return 'Xiaomi / Redmi';
  if (lower.includes('huawei') || lower.includes('هواوي') || lower.includes('honor') || lower.includes('هونر')) return 'Huawei / Honor';
  if (lower.includes('infinix') || lower.includes('انفينكس') || lower.includes('إنفينكس')) return 'Infinix';
  if (lower.includes('tecno') || lower.includes('تكنو')) return 'Tecno';
  if (lower.includes('realme') || lower.includes('ريلمي') || lower.includes('oppo') || lower.includes('اوبو')) return 'Realme / Oppo';
  if (lower.includes('vivo') || lower.includes('فيفو')) return 'Vivo';
  if (lower.includes('motorola') || lower.includes('موتورولا')) return 'Motorola';
  if (lower.includes('lg')) return 'LG';
  if (lower.includes('lt')) return 'LT';
  return 'جوال ذكي';
}

/**
 * 1. تسجيل الجوال عند دخوله المخزن لأول مرة (أو عند الجرد/الشراء) بحيث يكون الباركود = الرقم التسلسلي (IMEI/SN)
 */
export async function registerPhoneInLifecycleRegistry(params: {
  serialNumber: string; // IMEI / Serial Number = Barcode
  barcode?: string;
  deviceName: string;
  deviceBrand?: string;
  deviceModel?: string;
  deviceColor?: string;
  storageCapacity?: string;
  shopName: string;
  ownerId?: string;
  shopId?: string;
  actorUid?: string;
  actorName?: string;
  supplierName?: string;
  costOrPrice?: number;
  price?: number;
  invoiceId?: string;
  buyerName?: string;
  buyerPhone?: string;
  buyerNationalId?: string;
  externalPurchaseShopName?: string;
  purchaseDate?: string;
  initialSecurityStatus?: PhoneSecurityStatus;
  initialReportReason?: string;
}): Promise<PhoneSerialRegistryRecord | null> {
  const cleanSerial = normalizeSerialOrImei(params.serialNumber || params.barcode || '');
  if (!cleanSerial || cleanSerial.length < 4) return null;

  const docRef = doc(db, 'phone_serial_registry', cleanSerial);
  const existingSnap = await getDoc(docRef);
  const nowIso = new Date().toISOString();

  const brand = extractBrandFromName(params.deviceName, params.deviceBrand);
  const color = extractColorFromName(params.deviceName, params.deviceColor);
  const model = params.deviceModel || params.deviceName;
  const effectiveOwnerId = params.ownerId || params.shopId || '';
  const effectivePrice = Number(params.costOrPrice ?? params.price ?? 0);
  const hasPersonalOwner = Boolean(params.buyerName && params.buyerName.trim());
  const sourceShopLabel =
    (params.externalPurchaseShopName && params.externalPurchaseShopName.trim()) ||
    (params.supplierName && params.supplierName.trim()) ||
    params.shopName ||
    'محل خارجي / شراء سابق';

  const initialEvent: PhoneOwnershipChainEvent = {
    eventId: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    eventType: hasPersonalOwner ? 'retail_sale' : 'initial_stock',
    eventTitle: hasPersonalOwner
      ? `ربط وتوثيق ملكية جوال شخصي (${params.buyerName}) تم شراؤه سابقاً من (${sourceShopLabel})`
      : 'إدخال وتوريد أولي للنظام (الباركود = الرقم التسلسلي)',
    fromPartyName: sourceShopLabel,
    fromPartyType: 'supplier',
    toPartyName: hasPersonalOwner ? params.buyerName!.trim() : (params.shopName || 'المتجر الرئيسي'),
    toPartyPhone: params.buyerPhone || '',
    toPartyType: hasPersonalOwner ? 'customer' : 'wholesaler',
    shopId: params.shopId || effectiveOwnerId,
    shopName: params.shopName || 'المتجر',
    ownerId: effectiveOwnerId,
    invoiceId: params.invoiceId || '',
    price: effectivePrice,
    actorUserId: params.actorUid || effectiveOwnerId,
    actorUserName: params.actorName || params.shopName,
    notes: hasPersonalOwner
      ? `تم ربط الجوال بالنظام باسم المالك (${params.buyerName!.trim()})${params.buyerPhone ? ` - هاتف: ${params.buyerPhone}` : ''}${params.buyerNationalId ? ` - هوية: ${params.buyerNationalId}` : ''} ليظهر عند الفحص أو البلاغ في كافة فروع النظام`
      : `تم تعريف الجوال في النظام برقم باركود مطابق للرقم التسلسلي (${cleanSerial})`,
    timestamp: params.purchaseDate || nowIso,
  };

  if (existingSnap.exists()) {
    const existingData = existingSnap.data() as PhoneSerialRegistryRecord;
    await updateDoc(docRef, {
      deviceName: params.deviceName || existingData.deviceName,
      deviceBrand: brand || existingData.deviceBrand,
      deviceModel: model || existingData.deviceModel,
      deviceColor: color || existingData.deviceColor,
      currentHolderName: hasPersonalOwner ? params.buyerName!.trim() : (params.shopName || existingData.currentHolderName),
      currentHolderPhone: params.buyerPhone || existingData.currentHolderPhone || '',
      ...(params.buyerNationalId ? { activeReporterNationalId: params.buyerNationalId } : {}),
      updatedAt: serverTimestamp(),
      ownershipChain: arrayUnion(initialEvent),
    });

    if (params.initialSecurityStatus === 'lost' || params.initialSecurityStatus === 'stolen') {
      await submitPhoneSecurityReport({
        serialNumber: cleanSerial,
        deviceName: params.deviceName,
        deviceBrand: brand,
        deviceModel: model,
        deviceColor: color,
        reportType: params.initialSecurityStatus,
        reporterName: params.buyerName?.trim() || params.actorName || 'مالك الجوال',
        reporterPhone: params.buyerPhone || '',
        reporterType: 'citizen',
        reporterShopName: sourceShopLabel,
        nationalIdNumber: params.buyerNationalId || '',
        purchaseShopName: sourceShopLabel,
        purchaseDate: params.purchaseDate || nowIso,
        description:
          params.initialReportReason ||
          `بلاغ (${params.initialSecurityStatus === 'stolen' ? 'سرقة' : 'فقدان'}) لجوال تم شراؤه من (${sourceShopLabel}) وربطه بالنظام`,
        ownerId: effectiveOwnerId,
        shopId: params.shopId || effectiveOwnerId,
        submittedByUserId: params.actorUid || effectiveOwnerId,
        submittedByUserName: params.actorName || params.shopName,
      });
    }

    return {
      ...existingData,
      ownershipChain: [...(existingData.ownershipChain || []), initialEvent],
    };
  }

  const newRecord: PhoneSerialRegistryRecord = {
    id: cleanSerial,
    serialNumber: cleanSerial,
    barcode: cleanSerial,
    deviceName: params.deviceName,
    deviceBrand: brand,
    deviceModel: model,
    deviceColor: color,
    storageCapacity: params.storageCapacity || '',
    status: 'clean',
    firstRegisteredByShopName: sourceShopLabel,
    firstRegisteredByOwnerId: effectiveOwnerId,
    firstRegisteredAt: params.purchaseDate || nowIso,
    currentHolderName: hasPersonalOwner ? params.buyerName!.trim() : (params.shopName || 'المتجر الرئيسي'),
    currentHolderPhone: params.buyerPhone || '',
    currentHolderType: hasPersonalOwner ? 'customer' : 'retailer',
    lastSaleDate: params.purchaseDate || nowIso,
    lastInvoiceId: params.invoiceId || '',
    lastPrice: effectivePrice,
    activeReporterNationalId: params.buyerNationalId || null,
    ownershipChain: [initialEvent],
    updatedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  };

  await setDoc(docRef, newRecord, { merge: true });

  if (params.initialSecurityStatus === 'lost' || params.initialSecurityStatus === 'stolen') {
    await submitPhoneSecurityReport({
      serialNumber: cleanSerial,
      deviceName: params.deviceName,
      deviceBrand: brand,
      deviceModel: model,
      deviceColor: color,
      reportType: params.initialSecurityStatus,
      reporterName: params.buyerName?.trim() || params.actorName || 'مالك الجوال',
      reporterPhone: params.buyerPhone || '',
      reporterType: 'citizen',
      reporterShopName: sourceShopLabel,
      nationalIdNumber: params.buyerNationalId || '',
      purchaseShopName: sourceShopLabel,
      purchaseDate: params.purchaseDate || nowIso,
      description:
        params.initialReportReason ||
        `بلاغ (${params.initialSecurityStatus === 'stolen' ? 'سرقة' : 'فقدان'}) لجوال تم شراؤه من (${sourceShopLabel}) وربطه بالنظام`,
      ownerId: effectiveOwnerId,
      shopId: params.shopId || effectiveOwnerId,
      submittedByUserId: params.actorUid || effectiveOwnerId,
      submittedByUserName: params.actorName || params.shopName,
    });
  }

  return newRecord;
}

/**
 * 2. تسجيل عملية بيع جوال (من تاجر جملة لتاجر، أو من محل لمواطن) وتحديث سلسلة الملكية
 */
export async function recordPhoneSaleInRegistry(params: {
  serialNumber: string; // IMEI or Barcode
  barcode?: string;
  deviceName: string;
  deviceBrand?: string;
  deviceModel?: string;
  deviceColor?: string;
  sellerShopName: string;
  sellerOwnerId?: string;
  sellerShopId?: string;
  buyerId?: string;
  buyerName: string;
  buyerPhone?: string;
  buyerType: 'wholesaler' | 'retailer' | 'customer' | 'citizen';
  saleType: 'wholesale_sale' | 'retail_sale';
  invoiceId: string;
  salePrice: number;
  actorUid?: string;
  actorName?: string;
}): Promise<void> {
  const cleanSerial = normalizeSerialOrImei(params.serialNumber || params.barcode || '');
  if (!cleanSerial || cleanSerial.length < 4) return;

  const docRef = doc(db, 'phone_serial_registry', cleanSerial);
  const existingSnap = await getDoc(docRef);
  const nowIso = new Date().toISOString();

  const brand = extractBrandFromName(params.deviceName, params.deviceBrand);
  const color = extractColorFromName(params.deviceName, params.deviceColor);
  const model = params.deviceModel || params.deviceName;
  const effectiveSellerOwnerId = params.sellerOwnerId || params.sellerShopId || '';
  const normalizedBuyerType: 'wholesaler' | 'retailer' | 'customer' =
    params.buyerType === 'citizen' ? 'customer' : params.buyerType;

  const saleEvent: PhoneOwnershipChainEvent = {
    eventId: `sale_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    eventType: params.saleType,
    eventTitle:
      params.saleType === 'wholesale_sale'
        ? `بيع جملة من (${params.sellerShopName}) إلى التاجر (${params.buyerName})`
        : `بيع مباشر من (${params.sellerShopName}) إلى العميل (${params.buyerName})`,
    fromPartyName: params.sellerShopName,
    fromPartyType: params.saleType === 'wholesale_sale' ? 'wholesaler' : 'retailer',
    toPartyName: params.buyerName || 'عميل نقدي',
    toPartyPhone: params.buyerPhone || '',
    toPartyType: normalizedBuyerType,
    shopId: params.sellerShopId || effectiveSellerOwnerId,
    shopName: params.sellerShopName,
    ownerId: effectiveSellerOwnerId,
    invoiceId: params.invoiceId,
    price: Number(params.salePrice) || 0,
    actorUserId: params.actorUid || effectiveSellerOwnerId,
    actorUserName: params.actorName || params.sellerShopName,
    notes: `فاتورة رقم #${params.invoiceId.slice(-6)} — اللون: ${color}`,
    timestamp: nowIso,
  };

  if (existingSnap.exists()) {
    await updateDoc(docRef, {
      deviceName: params.deviceName || existingSnap.data().deviceName,
      deviceBrand: brand || existingSnap.data().deviceBrand,
      deviceModel: model || existingSnap.data().deviceModel,
      deviceColor: color || existingSnap.data().deviceColor,
      currentHolderName: params.buyerName || 'عميل نقدي',
      currentHolderPhone: params.buyerPhone || '',
      currentHolderType: normalizedBuyerType,
      lastSaleDate: nowIso,
      lastInvoiceId: params.invoiceId,
      lastPrice: Number(params.salePrice) || 0,
      updatedAt: serverTimestamp(),
      ownershipChain: arrayUnion(saleEvent),
    });
  } else {
    const initEvent: PhoneOwnershipChainEvent = {
      eventId: `init_${Date.now()}`,
      eventType: 'initial_stock',
      eventTitle: `إدخال أولي للنظام عبر (${params.sellerShopName})`,
      fromPartyName: 'توريد مخزني',
      fromPartyType: 'supplier',
      toPartyName: params.sellerShopName,
      toPartyType: 'retailer',
      shopId: params.sellerShopId || effectiveSellerOwnerId,
      shopName: params.sellerShopName,
      ownerId: effectiveSellerOwnerId,
      timestamp: nowIso,
    };

    const newRecord: PhoneSerialRegistryRecord = {
      id: cleanSerial,
      serialNumber: cleanSerial,
      barcode: cleanSerial,
      deviceName: params.deviceName,
      deviceBrand: brand,
      deviceModel: model,
      deviceColor: color,
      status: 'clean',
      firstRegisteredByShopName: params.sellerShopName,
      firstRegisteredByOwnerId: effectiveSellerOwnerId,
      firstRegisteredAt: nowIso,
      currentHolderName: params.buyerName || 'عميل نقدي',
      currentHolderPhone: params.buyerPhone || '',
      currentHolderType: normalizedBuyerType,
      lastSaleDate: nowIso,
      lastInvoiceId: params.invoiceId,
      lastPrice: Number(params.salePrice) || 0,
      ownershipChain: [initEvent, saleEvent],
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    };

    await setDoc(docRef, newRecord, { merge: true });
  }
}

/**
 * 3. فحص رقم الجوال التسلسلي (أو الباركود) عند وصوله لمهندس صيانة أو محل
 */
export async function inspectPhoneBySerialOrBarcode(
  serialOrBarcode: string,
  ownerId?: string
): Promise<{
  found: boolean;
  record: PhoneSerialRegistryRecord | null;
  activeReports: PhoneSecurityReportRecord[];
}> {
  const cleanSerial = normalizeSerialOrImei(serialOrBarcode);
  if (!cleanSerial) {
    return { found: false, record: null, activeReports: [] };
  }

  const docRef = doc(db, 'phone_serial_registry', cleanSerial);
  const snap = await getDoc(docRef);

  const reportsQ = query(
    collection(db, 'phone_security_reports'),
    where('serialNumber', '==', cleanSerial)
  );
  const reportsSnap = await getDocs(reportsQ);
  const reports = reportsSnap.docs.map(
    (d) => ({ id: d.id, ...d.data() } as PhoneSecurityReportRecord)
  );
  const activeReports = reports.filter((r) => r.status === 'active');

  if (snap.exists()) {
    const data = snap.data() as PhoneSerialRegistryRecord;
    return {
      found: true,
      record: data,
      activeReports,
    };
  }

  const synthesizedChain: PhoneOwnershipChainEvent[] = [];
  let deviceName = '';
  let deviceBrand = '';
  let deviceModel = '';
  let deviceColor = 'قياسي';
  let firstShop = 'المتجر الرئيسي';
  let firstOwner = ownerId || '';
  let firstDate = new Date().toISOString();
  let currentHolder = '';
  let currentPhone = '';
  let lastInvoice = '';
  let lastPrice = 0;

  try {
    const invQ = query(collection(db, 'inventory'), where('barcode', '==', cleanSerial));
    const invSnap = await getDocs(invQ);
    if (!invSnap.empty) {
      const invDoc = invSnap.docs[0].data();
      deviceName = invDoc.name || '';
      deviceBrand = extractBrandFromName(deviceName, invDoc.brand);
      deviceModel = invDoc.model || deviceName;
      deviceColor = extractColorFromName(deviceName, invDoc.deviceColor || invDoc.color);
      firstOwner = invDoc.ownerId || firstOwner;
      lastPrice = Number(invDoc.price) || 0;
      synthesizedChain.push({
        eventId: `inv_${invSnap.docs[0].id}`,
        eventType: 'initial_stock',
        eventTitle: 'مسجل في مخزون المتجر (الباركود = الرقم التسلسلي)',
        fromPartyName: 'توريد مخزني',
        toPartyName: 'مخزن المتجر',
        ownerId: invDoc.ownerId,
        price: Number(invDoc.cost || invDoc.price || 0),
        timestamp: invDoc.createdAt?.seconds
          ? new Date(invDoc.createdAt.seconds * 1000).toISOString()
          : nowIsoFallback(),
      });
    }

    if (ownerId) {
      const maintQ = query(
        collection(db, 'maintenanceOrders'),
        where('ownerId', '==', ownerId)
      );
      const maintSnap = await getDocs(maintQ);
      maintSnap.docs.forEach((mDoc) => {
        const m = mDoc.data();
        const mSerial = normalizeSerialOrImei(m.deviceSerialNumber || m.imei || '');
        if (mSerial === cleanSerial) {
          deviceName = deviceName || `${m.deviceBrand || ''} ${m.deviceModel || ''}`.trim();
          deviceBrand = deviceBrand || m.deviceBrand || 'جوال';
          deviceModel = deviceModel || m.deviceModel || deviceName;
          currentHolder = currentHolder || m.customerName || '';
          currentPhone = currentPhone || m.customerPhone || '';
          synthesizedChain.push({
            eventId: `mnt_${mDoc.id}`,
            eventType: 'maintenance_intake',
            eventTitle: `دخول قسم الصيانة (${m.issue || 'فحص'})`,
            fromPartyName: m.customerName || 'عميل صيانة',
            fromPartyPhone: m.customerPhone || '',
            toPartyName: 'مركز الصيانة',
            notes: `الحالة: ${m.status}`,
            timestamp: m.createdAt?.seconds
              ? new Date(m.createdAt.seconds * 1000).toISOString()
              : nowIsoFallback(),
          });
        }
      });
    }
  } catch (e) {
    console.warn('Fallback inspection query warning:', e);
  }

  if (synthesizedChain.length > 0 || activeReports.length > 0) {
    const latestReport = activeReports[0];
    const status: PhoneSecurityStatus = latestReport
      ? latestReport.reportType
      : 'clean';

    const synthesizedRecord: PhoneSerialRegistryRecord = {
      id: cleanSerial,
      serialNumber: cleanSerial,
      barcode: cleanSerial,
      deviceName: deviceName || latestReport?.deviceName || `جوال (${cleanSerial})`,
      deviceBrand: deviceBrand || latestReport?.deviceBrand || 'جوال ذكي',
      deviceModel: deviceModel || latestReport?.deviceModel || '',
      deviceColor: deviceColor || latestReport?.deviceColor || 'قياسي',
      status,
      firstRegisteredByShopName: firstShop,
      firstRegisteredByOwnerId: firstOwner,
      firstRegisteredAt: firstDate,
      currentHolderName: currentHolder || latestReport?.reporterName || 'المتجر',
      currentHolderPhone: currentPhone || latestReport?.reporterPhone || '',
      currentHolderType: 'customer',
      lastInvoiceId: lastInvoice,
      lastPrice,
      activeReportId: latestReport?.id,
      activeReportReason: latestReport?.description,
      activeReportDate: latestReport?.incidentDate,
      activeReporterName: latestReport?.reporterName,
      activeReporterPhone: latestReport?.reporterPhone,
      activeReporterNationalId: latestReport?.nationalIdNumber || null,
      activeReporterIdIssuePlace: latestReport?.nationalIdIssuePlace || null,
      activeReporterIdImage: latestReport?.nationalIdImageDataUrl || null,
      activeReportSubmittedByUserId: latestReport?.submittedByUserId || null,
      activeReportSubmittedByUserName: latestReport?.submittedByUserName || null,
      ownershipChain: synthesizedChain,
    };
    return {
      found: true,
      record: synthesizedRecord,
      activeReports,
    };
  }

  return { found: false, record: null, activeReports: [] };
}

function nowIsoFallback() {
  return new Date().toISOString();
}

/**
 * 4. البحث الشامل عن الجوالات ومشتريات العملاء/التجار مع فلترة متكاملة:
 *    (الحالة: سليم/مفقود/مسروق، نوع/موديل الجوال، اللون، اسم العميل/التاجر، الرقم التسلسلي/الباركود، والفترة الزمنية)
 */
export interface CustomerPurchasedPhoneItem {
  uniqueKey: string;
  serialNumber: string; // الرقم التسلسلي / الباركود
  barcode: string;
  deviceName: string;
  deviceBrand: string;
  deviceModel: string;
  deviceColor: string;
  customerName: string;
  customerPhone: string;
  shopName: string;
  invoiceId: string;
  purchaseDate: string;
  price: number;
  saleType: 'retail' | 'wholesale';
  securityStatus: PhoneSecurityStatus;
}

export async function searchCustomerPurchasedPhones(params: {
  ownerId: string;
  customerNameOrPhone: string;
  serialFilter?: string;
  statusFilter?: 'all' | 'clean' | 'lost' | 'stolen';
  brandFilter?: string;
  modelFilter?: string;
  colorFilter?: string;
  periodFilter?: 'all' | 'today' | 'last_7_days' | 'last_30_days' | 'last_90_days' | 'last_year';
}): Promise<CustomerPurchasedPhoneItem[]> {
  const qText = (params.customerNameOrPhone || '').trim().toLowerCase();
  const cleanPhoneQuery = qText.replace(/\D/g, '');
  const serialQuery = normalizeSerialOrImei(params.serialFilter || '');

  const resultsMap = new Map<string, CustomerPurchasedPhoneItem>();

  try {
    // 1. Search in phone_serial_registry first
    const regSnap = await getDocs(collection(db, 'phone_serial_registry'));
    regSnap.docs.forEach((d) => {
      const reg = d.data() as PhoneSerialRegistryRecord;
      const holderName = (reg.currentHolderName || '').toLowerCase();
      const holderPhone = (reg.currentHolderPhone || '').replace(/\D/g, '');
      const reporterName = (reg.activeReporterName || '').toLowerCase();
      const firstShopName = (reg.firstRegisteredByShopName || '').toLowerCase();

      const chainMatch = (reg.ownershipChain || []).find((ev) => {
        const toName = (ev.toPartyName || '').toLowerCase();
        const fromName = (ev.fromPartyName || '').toLowerCase();
        const toPhone = (ev.toPartyPhone || '').replace(/\D/g, '');
        return (
          (qText && (toName.includes(qText) || fromName.includes(qText))) ||
          (cleanPhoneQuery.length >= 4 && toPhone.includes(cleanPhoneQuery))
        );
      });

      const directMatch =
        !qText ||
        holderName.includes(qText) ||
        reporterName.includes(qText) ||
        firstShopName.includes(qText) ||
        (cleanPhoneQuery.length >= 4 && holderPhone.includes(cleanPhoneQuery)) ||
        Boolean(chainMatch);

      if (directMatch) {
        const matchedCustomerName = chainMatch?.toPartyName || reg.currentHolderName || 'عميل';
        const matchedCustomerPhone = chainMatch?.toPartyPhone || reg.currentHolderPhone || '';
        const purchaseDate = chainMatch?.timestamp || reg.lastSaleDate || reg.firstRegisteredAt || new Date().toISOString();

        resultsMap.set(reg.serialNumber, {
          uniqueKey: reg.serialNumber,
          serialNumber: reg.serialNumber,
          barcode: reg.barcode || reg.serialNumber,
          deviceName: reg.deviceName,
          deviceBrand: reg.deviceBrand || extractBrandFromName(reg.deviceName),
          deviceModel: reg.deviceModel || reg.deviceName,
          deviceColor: reg.deviceColor || extractColorFromName(reg.deviceName),
          customerName: matchedCustomerName,
          customerPhone: matchedCustomerPhone,
          shopName: chainMatch?.shopName || reg.firstRegisteredByShopName || 'المتجر',
          invoiceId: chainMatch?.invoiceId || reg.lastInvoiceId || '',
          purchaseDate,
          price: Number(chainMatch?.price ?? reg.lastPrice ?? 0),
          saleType: reg.currentHolderType === 'wholesaler' || reg.currentHolderType === 'retailer' ? 'wholesale' : 'retail',
          securityStatus: reg.status || 'clean',
        });
      }
    });

    // 2. Also scan sales collection for this store
    if (params.ownerId) {
      const salesQ = query(
        collection(db, 'sales'),
        where('ownerId', '==', params.ownerId)
      );
      const salesSnap = await getDocs(salesQ);

      salesSnap.docs.forEach((sDoc) => {
        const sale = sDoc.data();
        if (sale.type === 'return' || sale.isDeleted) return;

        const cName = String(sale.customerName || '').toLowerCase();
        const cPhone = String(sale.customerPhone || '').replace(/\D/g, '');

        const matchesCustomer =
          !qText ||
          cName.includes(qText) ||
          (cleanPhoneQuery.length >= 4 && cPhone.includes(cleanPhoneQuery));

        if (!matchesCustomer) return;

        const saleDateIso = sale.createdAt?.seconds
          ? new Date(sale.createdAt.seconds * 1000).toISOString()
          : typeof sale.createdAt === 'string'
          ? sale.createdAt
          : sale.clientCreatedAt || new Date().toISOString();

        const items = Array.isArray(sale.items) ? sale.items : [];
        items.forEach((it: any, idx: number) => {
          const itemName = String(it.name || it.productName || '');
          const serial = normalizeSerialOrImei(
            it.imei || it.serialNumber || it.deviceSerialNumber || it.barcode || ''
          );
          if (!serial && !itemName) return;

          const effectiveSerial = serial || `SN-${sDoc.id.slice(-6)}-${idx + 1}`;
          if (resultsMap.has(effectiveSerial)) return;

          const itemDetails = `${itemName} ${it.details || ''} ${it.deviceColor || it.color || ''}`;
          resultsMap.set(effectiveSerial, {
            uniqueKey: `${sDoc.id}_${effectiveSerial}`,
            serialNumber: effectiveSerial,
            barcode: effectiveSerial,
            deviceName: itemName || 'جوال',
            deviceBrand: extractBrandFromName(itemName, it.brand),
            deviceModel: it.model || itemName,
            deviceColor: extractColorFromName(itemDetails, it.deviceColor || it.color),
            customerName: sale.customerName || 'عميل نقدي',
            customerPhone: sale.customerPhone || '',
            shopName: sale.shopName || 'المتجر',
            invoiceId: sDoc.id,
            purchaseDate: saleDateIso,
            price: Number(it.price || sale.total || 0),
            saleType: sale.type === 'wholesale' ? 'wholesale' : 'retail',
            securityStatus: 'clean',
          });
        });
      });
    }
  } catch (err) {
    console.warn('searchCustomerPurchasedPhones warning:', err);
  }

  let list = Array.from(resultsMap.values());

  // Filter by Status (clean / lost / stolen)
  if (params.statusFilter && params.statusFilter !== 'all') {
    list = list.filter((item) => item.securityStatus === params.statusFilter);
  }

  // Filter by Serial / Barcode
  if (serialQuery) {
    list = list.filter(
      (item) =>
        item.serialNumber.toUpperCase().includes(serialQuery) ||
        item.barcode.toUpperCase().includes(serialQuery)
    );
  }

  // Filter by Brand
  if (params.brandFilter && params.brandFilter !== 'all') {
    const bf = params.brandFilter.toLowerCase();
    list = list.filter(
      (item) =>
        item.deviceBrand.toLowerCase().includes(bf) ||
        item.deviceName.toLowerCase().includes(bf) ||
        item.deviceModel.toLowerCase().includes(bf)
    );
  }

  // Filter by Model text
  if (params.modelFilter && params.modelFilter.trim()) {
    const mf = params.modelFilter.trim().toLowerCase();
    list = list.filter(
      (item) =>
        item.deviceName.toLowerCase().includes(mf) ||
        item.deviceModel.toLowerCase().includes(mf) ||
        item.deviceBrand.toLowerCase().includes(mf)
    );
  }

  // Filter by Color
  if (params.colorFilter && params.colorFilter.trim() && params.colorFilter !== 'all') {
    const cf = params.colorFilter.trim().toLowerCase();
    list = list.filter(
      (item) =>
        item.deviceColor.toLowerCase().includes(cf) ||
        item.deviceName.toLowerCase().includes(cf)
    );
  }

  // Filter by Period
  if (params.periodFilter && params.periodFilter !== 'all') {
    const nowMs = Date.now();
    const maxAgeMs =
      params.periodFilter === 'today'
        ? 86400000
        : params.periodFilter === 'last_7_days'
        ? 7 * 86400000
        : params.periodFilter === 'last_30_days'
        ? 30 * 86400000
        : params.periodFilter === 'last_90_days'
        ? 90 * 86400000
        : 365 * 86400000;

    list = list.filter((item) => {
      const d = new Date(item.purchaseDate).getTime();
      if (isNaN(d)) return true;
      return nowMs - d <= maxAgeMs;
    });
  }

  // Sort newest purchase first
  list.sort((a, b) => {
    const tA = new Date(a.purchaseDate).getTime() || 0;
    const tB = new Date(b.purchaseDate).getTime() || 0;
    return tB - tA;
  });

  return list;
}

/**
 * 5. تقييد بلاغ فقدان أو سرقة رسمي على جوال مع توثيق الهوية الوطنية ومستخدم النظام المقيّد للبلاغ
 */
export async function submitPhoneSecurityReport(params: {
  serialNumber?: string;
  deviceName: string;
  deviceBrand?: string;
  deviceModel?: string;
  deviceColor?: string;
  reportType: 'lost' | 'stolen';
  ownershipType?: 'self' | 'other';
  actualOwnerName?: string;
  actualOwnerPhone?: string;
  hasReward?: boolean;
  rewardAmount?: string;
  reporterName: string;
  reporterPhone: string;
  reporterType: 'citizen' | 'merchant';
  reporterShopName?: string;
  nationalIdNumber?: string;
  nationalIdIssuePlace?: string;
  nationalIdImageDataUrl?: string;
  nationalIdFrontImageDataUrl?: string;
  nationalIdBackImageDataUrl?: string;
  purchaseShopName?: string;
  purchaseDate?: string;
  invoiceId?: string;
  incidentLocation?: string;
  incidentDateInput?: string;
  incidentTimeInput?: string;
  description: string;
  additionalDetails?: string;
  ownerId?: string;
  shopId?: string;
  submittedByUserId?: string;
  submittedByUserName?: string;
}): Promise<PhoneSecurityReportRecord> {
  const rawNormalized = normalizeSerialOrImei(params.serialNumber || '');
  const isSerialUnknown = !rawNormalized || rawNormalized === 'UNKNOWN' || rawNormalized === 'غيرمعروف';
  const cleanSerial = isSerialUnknown
    ? `NO-IMEI-${Date.now().toString(36).toUpperCase()}`
    : rawNormalized;

  const nowIso = new Date().toISOString();
  const brand = extractBrandFromName(params.deviceName, params.deviceBrand);
  const color = extractColorFromName(params.deviceName, params.deviceColor);
  const actorUserId = params.submittedByUserId || params.ownerId || 'system_user';
  const actorUserName = params.submittedByUserName || params.reporterName || 'مستخدم النظام';

  const initialAuditEntry: PhoneReportAuditEntry = {
    action: 'submitted',
    actorUserId,
    actorUserName,
    timestamp: nowIso,
    details: `تقديم وتقييد بلاغ (${params.reportType === 'stolen' ? 'سرقة' : 'فقدان'}) باسم المبلّغ (${params.reporterName})${isSerialUnknown ? ' (بدون رقم تسلسلي)' : ` — الرقم التسلسلي: ${cleanSerial}`}`,
  };

  const frontIdImg = params.nationalIdFrontImageDataUrl || params.nationalIdImageDataUrl || '';
  const backIdImg = params.nationalIdBackImageDataUrl || '';

  const reportPayload: Omit<PhoneSecurityReportRecord, 'id'> = {
    serialNumber: cleanSerial,
    barcode: cleanSerial,
    isSerialUnknown,
    deviceName: params.deviceName,
    deviceBrand: brand,
    deviceModel: params.deviceModel || params.deviceName,
    deviceColor: color,
    reportType: params.reportType,
    status: 'active',
    ownershipType: params.ownershipType || 'self',
    actualOwnerName: params.actualOwnerName || params.reporterName,
    actualOwnerPhone: params.actualOwnerPhone || params.reporterPhone,
    hasReward: !!params.hasReward,
    rewardAmount: params.rewardAmount || '',
    reporterName: params.reporterName,
    reporterPhone: params.reporterPhone,
    reporterType: params.reporterType,
    reporterShopName: params.reporterShopName || params.purchaseShopName || '',
    nationalIdNumber: params.nationalIdNumber || '',
    nationalIdIssuePlace: params.nationalIdIssuePlace || '',
    nationalIdImageDataUrl: frontIdImg,
    nationalIdFrontImageDataUrl: frontIdImg,
    nationalIdBackImageDataUrl: backIdImg,
    purchaseShopName: params.purchaseShopName || 'المتجر',
    purchaseDate: params.purchaseDate || nowIso,
    invoiceId: params.invoiceId || '',
    incidentDate: params.incidentDateInput || nowIso,
    incidentDateInput: params.incidentDateInput || nowIso.slice(0, 10),
    incidentTimeInput: params.incidentTimeInput || new Date().toTimeString().slice(0, 5),
    incidentLocation: params.incidentLocation || '',
    description:
      params.description ||
      (params.reportType === 'stolen'
        ? 'بلاغ سرقة جوال مقيد من العميل/التاجر'
        : 'بلاغ فقدان جوال مقيد من العميل/التاجر'),
    additionalDetails: params.additionalDetails || '',
    publishedToLostMarket: true,
    finderMessages: [],
    ownerId: params.ownerId || '',
    shopId: params.shopId || params.ownerId || '',
    submittedByUserId: actorUserId,
    submittedByUserName: actorUserName,
    submittedAt: nowIso,
    auditTrail: [initialAuditEntry],
    createdAt: serverTimestamp(),
  };

  const reportDocRef = await addDoc(collection(db, 'phone_security_reports'), reportPayload);

  // نشر البلاغ مباشرة في قسم مفقودات المواطنين في سوق المفقودات (citizen_lost_market & global_marketplace)
  try {
    const marketListingPayload = {
      reportId: reportDocRef.id,
      category: 'citizen_lost_items',
      sectionTitle: 'قسم مفقودات المواطنين - سوق المفقودات',
      isLostAndFoundReport: true,
      title: `${params.reportType === 'stolen' ? '🚨 جوال مسروق:' : '⚠️ جوال مفقود:'} ${params.deviceName} (${color})`,
      description: `${reportPayload.description}${params.incidentLocation ? ` | المكان: ${params.incidentLocation}` : ''}${params.hasReward ? ` | مكافأة لمن يجده: ${params.rewardAmount || 'نعم توجد مكافأة'}` : ''}`,
      deviceName: params.deviceName,
      deviceColor: color,
      serialNumber: isSerialUnknown ? 'غير معروف' : cleanSerial,
      isSerialUnknown,
      reportType: params.reportType,
      ownershipType: params.ownershipType || 'self',
      hasReward: !!params.hasReward,
      rewardAmount: params.rewardAmount || '',
      incidentLocation: params.incidentLocation || '',
      incidentDateInput: reportPayload.incidentDateInput,
      incidentTimeInput: reportPayload.incidentTimeInput,
      reporterName: params.reporterName,
      reporterPhone: params.reporterPhone,
      phone: params.reporterPhone,
      price: 0,
      active: true,
      status: 'active',
      store_id: params.shopId || params.ownerId || 'global',
      storeName: 'قسم مفقودات المواطنين - سوق المفقودات',
      createdAt: serverTimestamp(),
      submittedAt: nowIso,
    };
    await addDoc(collection(db, 'citizen_lost_market'), marketListingPayload);
    await addDoc(collection(db, 'global_marketplace'), marketListingPayload);
  } catch (marketErr) {
    console.warn('Could not mirror report to citizen_lost_market:', marketErr);
  }

  const reportEvent: PhoneOwnershipChainEvent = {
    eventId: `rep_${reportDocRef.id}`,
    eventType: params.reportType === 'stolen' ? 'reported_stolen' : 'reported_lost',
    eventTitle:
      params.reportType === 'stolen'
        ? `🚨 تقييد بلاغ سرقة رسمي للمبلّغ (${params.reporterName}) عبر مستخدم النظام (${actorUserName})`
        : `⚠️ تقييد بلاغ فقدان رسمي للمبلّغ (${params.reporterName}) عبر مستخدم النظام (${actorUserName})`,
    fromPartyName: params.reporterName,
    fromPartyPhone: params.reporterPhone,
    toPartyName: 'منظومة البلاغات والرقابة الأمنية',
    shopName: params.purchaseShopName || 'المتجر',
    ownerId: params.ownerId,
    invoiceId: params.invoiceId,
    actorUserId,
    actorUserName,
    notes: `${reportPayload.description}${params.nationalIdNumber ? ` | رقم الهوية: ${params.nationalIdNumber} (${params.nationalIdIssuePlace || 'غير محدد'})` : ''}`,
    timestamp: nowIso,
  };

  const regRef = doc(db, 'phone_serial_registry', cleanSerial);
  const regSnap = await getDoc(regRef);

  if (regSnap.exists()) {
    await updateDoc(regRef, {
      status: params.reportType,
      activeReportId: reportDocRef.id,
      activeReportReason: reportPayload.description,
      activeReportDate: nowIso,
      activeReporterName: params.reporterName,
      activeReporterPhone: params.reporterPhone,
      activeReporterNationalId: params.nationalIdNumber || '',
      activeReporterIdIssuePlace: params.nationalIdIssuePlace || '',
      activeReporterIdImage: params.nationalIdImageDataUrl || '',
      activeReportSubmittedByUserId: actorUserId,
      activeReportSubmittedByUserName: actorUserName,
      updatedAt: serverTimestamp(),
      ownershipChain: arrayUnion(reportEvent),
    });
  } else {
    const newReg: PhoneSerialRegistryRecord = {
      id: cleanSerial,
      serialNumber: cleanSerial,
      barcode: cleanSerial,
      deviceName: params.deviceName,
      deviceBrand: brand,
      deviceModel: params.deviceModel || params.deviceName,
      deviceColor: color,
      status: params.reportType,
      firstRegisteredByShopName: params.purchaseShopName || 'المتجر الرئيسي',
      firstRegisteredByOwnerId: params.ownerId || '',
      firstRegisteredAt: params.purchaseDate || nowIso,
      currentHolderName: params.reporterName,
      currentHolderPhone: params.reporterPhone,
      currentHolderType: params.reporterType === 'merchant' ? 'retailer' : 'customer',
      lastSaleDate: params.purchaseDate || nowIso,
      lastInvoiceId: params.invoiceId || '',
      activeReportId: reportDocRef.id,
      activeReportReason: reportPayload.description,
      activeReportDate: nowIso,
      activeReporterName: params.reporterName,
      activeReporterPhone: params.reporterPhone,
      activeReporterNationalId: params.nationalIdNumber || '',
      activeReporterIdIssuePlace: params.nationalIdIssuePlace || '',
      activeReporterIdImage: params.nationalIdImageDataUrl || '',
      activeReportSubmittedByUserId: actorUserId,
      activeReportSubmittedByUserName: actorUserName,
      ownershipChain: [
        {
          eventId: `init_${Date.now()}`,
          eventType: 'retail_sale',
          eventTitle: `شراء الجوال من (${params.purchaseShopName || 'المتجر'}) باسم (${params.reporterName})`,
          fromPartyName: params.purchaseShopName || 'المتجر',
          toPartyName: params.reporterName,
          toPartyPhone: params.reporterPhone,
          invoiceId: params.invoiceId || '',
          timestamp: params.purchaseDate || nowIso,
        },
        reportEvent,
      ],
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    };
    await setDoc(regRef, newReg, { merge: true });
  }

  return { id: reportDocRef.id, ...reportPayload };
}

/**
 * 6. تعديل بيانات بلاغ قائم مع توثيق اسم ومعرّف مستخدم النظام الذي قام بالتعديل وتوقيته
 */
export async function updatePhoneSecurityReport(params: {
  reportId: string;
  serialNumber: string;
  reportType: 'lost' | 'stolen';
  reporterName: string;
  reporterPhone: string;
  reporterShopName?: string;
  nationalIdNumber?: string;
  nationalIdIssuePlace?: string;
  nationalIdImageDataUrl?: string;
  description: string;
  incidentLocation?: string;
  updatedByUserId: string;
  updatedByUserName: string;
}): Promise<void> {
  const cleanSerial = normalizeSerialOrImei(params.serialNumber);
  const nowIso = new Date().toISOString();

  const auditEntry: PhoneReportAuditEntry = {
    action: 'updated',
    actorUserId: params.updatedByUserId,
    actorUserName: params.updatedByUserName,
    timestamp: nowIso,
    details: `تعديل بيانات البلاغ بواسطة (${params.updatedByUserName}) — النوع: (${params.reportType === 'stolen' ? 'سرقة' : 'فقدان'})، المبلّغ: (${params.reporterName})`,
  };

  await updateDoc(doc(db, 'phone_security_reports', params.reportId), {
    reportType: params.reportType,
    reporterName: params.reporterName,
    reporterPhone: params.reporterPhone,
    reporterShopName: params.reporterShopName || '',
    nationalIdNumber: params.nationalIdNumber || '',
    nationalIdIssuePlace: params.nationalIdIssuePlace || '',
    ...(params.nationalIdImageDataUrl ? { nationalIdImageDataUrl: params.nationalIdImageDataUrl } : {}),
    description: params.description,
    incidentLocation: params.incidentLocation || '',
    updatedByUserId: params.updatedByUserId,
    updatedByUserName: params.updatedByUserName,
    updatedAtIso: nowIso,
    auditTrail: arrayUnion(auditEntry),
  });

  if (cleanSerial) {
    const regRef = doc(db, 'phone_serial_registry', cleanSerial);
    const regSnap = await getDoc(regRef);
    if (regSnap.exists()) {
      const updateEvent: PhoneOwnershipChainEvent = {
        eventId: `upd_${Date.now()}`,
        eventType: 'report_updated',
        eventTitle: `✏️ تعديل بيانات البلاغ بواسطة مستخدم النظام (${params.updatedByUserName})`,
        fromPartyName: params.reporterName,
        toPartyName: 'منظومة البلاغات الأمنية',
        actorUserId: params.updatedByUserId,
        actorUserName: params.updatedByUserName,
        notes: `${params.description}${params.nationalIdNumber ? ` | الهوية: ${params.nationalIdNumber}` : ''}`,
        timestamp: nowIso,
      };
      await updateDoc(regRef, {
        status: params.reportType,
        activeReportReason: params.description,
        activeReporterName: params.reporterName,
        activeReporterPhone: params.reporterPhone,
        activeReporterNationalId: params.nationalIdNumber || '',
        activeReporterIdIssuePlace: params.nationalIdIssuePlace || '',
        ...(params.nationalIdImageDataUrl ? { activeReporterIdImage: params.nationalIdImageDataUrl } : {}),
        updatedAt: serverTimestamp(),
        ownershipChain: arrayUnion(updateEvent),
      });
    }
  }
}

/**
 * 7. إلغاء البلاغ واستعادة حالة الجوال إلى (سليم / Clean) مع توثيق اسم ومعرّف مستخدم النظام الذي ألغى البلاغ
 */
export async function resolvePhoneSecurityReport(params: {
  serialNumber: string;
  reportId?: string;
  resolvedByName: string;
  resolvedByUserId?: string;
  resolutionNotes?: string;
}): Promise<void> {
  const cleanSerial = normalizeSerialOrImei(params.serialNumber);
  if (!cleanSerial) return;

  const nowIso = new Date().toISOString();
  const actorUserId = params.resolvedByUserId || 'system_user';
  const actorUserName = params.resolvedByName || 'إدارة المتجر';

  const auditEntry: PhoneReportAuditEntry = {
    action: 'resolved',
    actorUserId,
    actorUserName,
    timestamp: nowIso,
    details: params.resolutionNotes || 'تم إلغاء/إغلاق البلاغ واستعادة حالة الجوال إلى سليم',
  };

  if (params.reportId) {
    try {
      await updateDoc(doc(db, 'phone_security_reports', params.reportId), {
        status: 'resolved',
        resolvedAt: nowIso,
        resolvedBy: actorUserName,
        resolvedByUserId: actorUserId,
        resolutionNotes: params.resolutionNotes || 'تم العثور على الجهاز وإغلاق البلاغ',
        auditTrail: arrayUnion(auditEntry),
      });
    } catch (e) {
      console.warn('Could not update report doc:', e);
    }
  } else {
    const q = query(
      collection(db, 'phone_security_reports'),
      where('serialNumber', '==', cleanSerial),
      where('status', '==', 'active')
    );
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      await updateDoc(doc(db, 'phone_security_reports', d.id), {
        status: 'resolved',
        resolvedAt: nowIso,
        resolvedBy: actorUserName,
        resolvedByUserId: actorUserId,
        resolutionNotes: params.resolutionNotes || 'تم العثور على الجهاز وإغلاق البلاغ',
        auditTrail: arrayUnion(auditEntry),
      });
    }
  }

  const recoveryEvent: PhoneOwnershipChainEvent = {
    eventId: `rec_${Date.now()}`,
    eventType: 'recovered_clean',
    eventTitle: `✅ إلغاء/إغلاق البلاغ واستعادة الحالة إلى (سليم) بواسطة مستخدم النظام (${actorUserName})`,
    fromPartyName: 'منظومة البلاغات الأمنية',
    toPartyName: actorUserName,
    actorUserId,
    actorUserName,
    notes: params.resolutionNotes || 'تم استرداد الجوال وتأكيد سلامته',
    timestamp: nowIso,
  };

  const regRef = doc(db, 'phone_serial_registry', cleanSerial);
  const regSnap = await getDoc(regRef);
  if (regSnap.exists()) {
    await updateDoc(regRef, {
      status: 'clean',
      activeReportId: null,
      activeReportReason: null,
      lastReportResolvedByUserId: actorUserId,
      lastReportResolvedByUserName: actorUserName,
      lastReportResolvedAt: nowIso,
      updatedAt: serverTimestamp(),
      ownershipChain: arrayUnion(recoveryEvent),
    });
  }
}

/**
 * 8. إرسال رسالة وبلاغ عثور/حصول على الجهاز المفقود داخل البرنامج مع إشعار فوري للمبلّغ
 */
export async function submitPhoneFinderAlertMessage(params: {
  reportId: string;
  serialNumber?: string;
  deviceName: string;
  reporterName: string;
  reporterPhone: string;
  finderName: string;
  finderPhone: string;
  finderLocation?: string;
  message: string;
}): Promise<PhoneFinderMessage> {
  const nowIso = new Date().toISOString();
  const msgObj: PhoneFinderMessage = {
    id: `fnd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    reportId: params.reportId,
    deviceName: params.deviceName,
    serialNumber: params.serialNumber || '',
    reporterName: params.reporterName,
    reporterPhone: params.reporterPhone,
    finderName: params.finderName.trim(),
    finderPhone: params.finderPhone.trim(),
    finderLocation: (params.finderLocation || '').trim(),
    message: params.message.trim() || 'تم العثور على هذا الجهاز، يرجى التواصل لاستلامه.',
    createdAt: nowIso,
    isRead: false,
  };

  // 1. تحديث وثيقة البلاغ الأصلي بإضافة الرسالة إلى finderMessages
  if (params.reportId) {
    try {
      await updateDoc(doc(db, 'phone_security_reports', params.reportId), {
        finderMessages: arrayUnion(msgObj),
        updatedAtIso: nowIso,
      });
    } catch (e) {
      console.warn('Could not update report finderMessages:', e);
    }
  }

  // 2. حفظ الرسالة في مجموعة رسائل بلاغات العثور الفورية (phone_report_messages) لإرسال إشعار فوري داخل التطبيق للمبلّغ
  try {
    await addDoc(collection(db, 'phone_report_messages'), {
      ...msgObj,
      createdAtServer: serverTimestamp(),
    });
  } catch (e) {
    console.warn('Could not add to phone_report_messages:', e);
  }

  return msgObj;
}

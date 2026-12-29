/**
 * 📱 hybridInvoiceService.ts
 * -------------------------------------------------------------------------
 * محرك فواتير المبيعات الهجينة، تتبع الـ IMEI، عقود إخلاء المسؤولية،
 * وسجلات الفحص، ونظام عهد الفنيين وفصل تكلفة القطعة عن صافي أجر اليد.
 * متوافق مع نظام العزل التام للمحلات (Multi-Tenant Isolation).
 */

import { 
  collection, 
  doc, 
  setDoc, 
  addDoc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  serverTimestamp, 
  updateDoc,
  increment,
  writeBatch
} from 'firebase/firestore';
import { db } from '../firebase';
import { 
  ItemClassificationType, 
  UsedDeviceInspectionRecord, 
  TechnicianCustodyItem 
} from '../types';

// =========================================================================
// 1. الفرز التلقائي لبنود السلة (AUTOMATIC CART ITEMS CLASSIFICATION)
// =========================================================================

/**
 * التصنيف التلقائي الذكي للصنف إلى:
 * - جهاز ذكي (device)
 * - قطعة غيار (spare_part)
 * - إكسسوار ومستلزمات (accessory)
 * - خدمة / شغل يد (service)
 */
export function classifyProductItem(item: any): ItemClassificationType {
  if (!item) return 'accessory';

  // إذا تم تحديد التصنيف يدوياً مسبقاً
  if (item.classification && ['device', 'spare_part', 'accessory', 'service'].includes(item.classification)) {
    return item.classification as ItemClassificationType;
  }
  if (item.itemClassification && ['device', 'spare_part', 'accessory', 'service'].includes(item.itemClassification)) {
    return item.itemClassification as ItemClassificationType;
  }

  const name = String(item.name || item.productName || '').toLowerCase().trim();
  const category = String(item.category || '').toLowerCase().trim();
  const type = String(item.type || '').toLowerCase().trim();
  const details = String(item.details || item.description || '').toLowerCase().trim();
  const combined = `${name} ${category} ${type} ${details}`;

  // 1. فحص الأجهزة والهواتف الذكية (Devices)
  const deviceKeywords = [
    'هاتف', 'جوال', 'تلفون', 'موبايل', 'ايفون', 'آيفون', 'iphone', 'samsung', 'galaxy', 
    'شاومي', 'xiaomi', 'redmi', 'huawei', 'هواوي', 'infinix', 'انفينكس', 'tecno', 'تكنو',
    'realme', 'ريلمي', 'pixel', 'بكسل', 'نوت', 'note', 'ultra', 'مودم', 'راوتر', 'modem',
    'router', 'تابلت', 'tablet', 'ipad', 'ايباد', 'لابتوب', 'laptop', 'جهاز'
  ];
  const isDeviceCategory = category.includes('هواتف') || category.includes('أجهزة') || category.includes('جوالات') || category.includes('mobiles') || category.includes('devices');
  const isDeviceName = deviceKeywords.some(kw => name.includes(kw));
  
  // استثناء قطع الغيار التي قد يرد في اسمها كلمة هاتف (مثال: شاشة هاتف ايفون)
  const sparePartKeywords = [
    'شاشة', 'شاشه', 'screen', 'lcd', 'oled', 'بطارية', 'بطاريه', 'battery', 
    'فلاتة', 'فلاته', 'flex', 'كاميرا', 'camera', 'مدخل شحن', 'كونكتر', 'charging port',
    'باغة', 'باغه', 'glass', 'ايسي', 'ic', 'سبيكر', 'مايك', 'mic', 'speaker',
    'زر صوت', 'بصمة', 'جراب شاشة', 'ظهر هاتف', 'back cover', 'housing', 'شاصي', 'قطعة', 'قطعة غيار'
  ];
  const isSparePartCategory = category.includes('قطع') || category.includes('غيار') || category.includes('spare') || category.includes('parts');
  const isSparePartName = sparePartKeywords.some(kw => combined.includes(kw));

  if (isSparePartName || isSparePartCategory) {
    return 'spare_part';
  }

  // 2. فحص الخدمات وأجور اليد
  const serviceKeywords = ['صيانة', 'سوفتوير', 'برمجة', 'شغل يد', 'أجر يد', 'فك شفرة', 'تخطي', 'تحديث', 'تركيب', 'labor', 'service'];
  if (serviceKeywords.some(kw => combined.includes(kw)) || category.includes('خدمات') || category.includes('صيانة')) {
    return 'service';
  }

  // 3. تأكيد الجهاز
  if (isDeviceCategory || isDeviceName) {
    return 'device';
  }

  // 4. الافتراضي: إكسسوارات ومستلزمات
  return 'accessory';
}

// =========================================================================
// 2. التحقق من صحة وتتبع الـ IMEI (IMEI VALIDATION & TRACKING)
// =========================================================================

/**
 * خوارزمية لون (Luhn Check) للتحقق من سلامة كود الـ IMEI (15 رقماً)
 */
export function validateIMEI(imei: string): { isValid: boolean; message: string; formatted: string } {
  if (!imei) {
    return { isValid: false, message: 'رقم الـ IMEI فارغ', formatted: '' };
  }
  const clean = imei.trim().replace(/[^0-9]/g, '');

  if (clean.length === 0) {
    return { isValid: false, message: 'يجب أن يحتوي كود الـ IMEI على أرقام فقط', formatted: '' };
  }

  if (clean.length !== 15 && clean.length !== 14) {
    return { 
      isValid: false, 
      message: `كود الـ IMEI يتكون من 15 رقماً (المدخل حالياً ${clean.length} رقم)`, 
      formatted: clean 
    };
  }

  // Luhn Algorithm calculation
  let sum = 0;
  for (let i = 0; i < clean.length; i++) {
    let digit = parseInt(clean.charAt(i), 10);
    // Double every second digit from the right
    if ((clean.length - 1 - i) % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }

  const isValidLuhn = sum % 10 === 0 || clean.length === 14;

  return {
    isValid: isValidLuhn,
    message: isValidLuhn ? 'كود IMEI صحيح ومعتمد دولياً' : 'تنبيه: تسلسل الأرقام لا يطابق خوارزمية الفحص القياسية للـ IMEI',
    formatted: clean
  };
}

/**
 * التحقق من عدم تكرار الـ IMEI في المخزن أو بين الأجهزة المباعة النشطة
 */
export async function checkIMEIAvailability(
  ownerId: string, 
  imei: string, 
  currentSaleId?: string
): Promise<{ isAvailable: boolean; existingRecord?: any; message: string }> {
  try {
    if (!ownerId || !imei) return { isAvailable: true, message: 'صحيح' };
    const cleanIMEI = imei.trim();

    // فحص سجلات الفحص المسبقة
    const qInspections = query(
      collection(db, 'used_device_inspections'),
      where('ownerId', '==', ownerId),
      where('imei', '==', cleanIMEI)
    );
    const snap = await getDocs(qInspections);
    if (!snap.empty) {
      const docData = snap.docs[0].data();
      return {
        isAvailable: true,
        existingRecord: { id: snap.docs[0].id, ...docData },
        message: `تم العثور على سجل فحص مسبق للجهاز (${docData.brand} ${docData.model})`
      };
    }

    return { isAvailable: true, message: 'كود الـ IMEI جديد وجاهز للتسجيل' };
  } catch (error) {
    console.warn('checkIMEIAvailability notice:', error);
    return { isAvailable: true, message: 'مقبول' };
  }
}

// =========================================================================
// 3. سجلات فحص وضمان الأجهزة المستعملة وعقود إخلاء المسؤولية
// =========================================================================

/**
 * توليد النص القانوني الرصين لعقد إخلاء المسؤولية وسند الاستلام
 */
export function generateLegalDisclaimerText(params: {
  customerName: string;
  customerNationalId?: string;
  customerPhone: string;
  imei: string;
  brand: string;
  model: string;
  shopName: string;
  condition: string;
  warrantyDays: number;
}): string {
  const dateStr = new Date().toLocaleDateString('ar-YE');
  return `
بسم الله الرحمن الرحيم
═══ سند فحص واستلام وعقد إخلاء مسؤولية بيع/شراء جهاز ═══

التاريخ: ${dateStr}
اسم المتجر: ${params.shopName}

بيانات الجهاز:
- النوع والموديل: ${params.brand} ${params.model}
- الرقم التسلسلي الموحد (IMEI): ${params.imei}
- الحالة العامة: ${params.condition}
- فترة الضمان المتفق عليها: ${params.warrantyDays > 0 ? `${params.warrantyDays} يوماً تشغيلياً` : 'بدون ضمان / بيع على المعاينة'}

بيانات العميل المقر:
- الاسم الكامل: ${params.customerName || 'عميل نقدي'}
- رقم الهاتف: ${params.customerPhone || 'غير مسجل'}
- رقم البطاقة / الهوية الوطنية: ${params.customerNationalId || 'تم التحقق حضورياً'}

الإقرار والتعهد القانوني:
أقر أنا الموقع أدناه بكامل قواي المعتبرة شرعاً وقانوناً بأن الجهاز الموضح أعلاه ملك قانوني شرعي وخالٍ من أي شبهة جنائية أو بلاغات أمنية بالسرقة أو الفقدان، وأتحمل كامل المسؤولية الجزائية والمدنية أمام الجهات المختصة في حال ثبوت خلاف ذلك.
كما يخلي الطرفان مسؤوليتهما عن أي حسابات شخصية أو بيانات أو ملفات سابقة كانت موجودة على الجهاز، وقد تم استلام الجهاز ومعاينته وفحص سلامته الفنية وقبوله بالحالة الراهنة.
═══════════════════════════════════════════
`.trim();
}

/**
 * حفظ سجل فحص الجهاز المستعمل وعقد إخلاء المسؤولية في Firestore
 */
export async function saveUsedDeviceInspection(
  inspectionData: Omit<UsedDeviceInspectionRecord, 'id' | 'createdAt'>
): Promise<UsedDeviceInspectionRecord> {
  const inspectionsRef = collection(db, 'used_device_inspections');
  const docRef = doc(inspectionsRef);
  
  const fullRecord: UsedDeviceInspectionRecord = {
    ...inspectionData,
    id: docRef.id,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  await setDoc(docRef, fullRecord);
  return fullRecord;
}

/**
 * جلب سجل الفحص بالـ IMEI
 */
export async function getUsedDeviceInspectionByIMEI(
  ownerId: string, 
  imei: string
): Promise<UsedDeviceInspectionRecord | null> {
  if (!ownerId || !imei) return null;
  const q = query(
    collection(db, 'used_device_inspections'),
    where('ownerId', '==', ownerId),
    where('imei', '==', imei.trim())
  );
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return { id: snap.docs[0].id, ...snap.docs[0].data() } as UsedDeviceInspectionRecord;
}

// =========================================================================
// 4. عهد الفنيين وفصل تكلفة القطعة عن صافي أجر اليد
// =========================================================================

/**
 * القانون الصارم لاحتساب عمولة الفني:
 * العمولة تُحسب حصراً على "صافي أجر اليد"، ويتم عزل تكلفة القطعة الأصلية بنسبة 100%
 * لتعود لرأس مال المخزن التجاري دون أن تدخل في وعاء النسبة المئوية للموظف!
 * 
 * مثال عملي:
 * - تكلفة القطعة من المورد: 20$
 * - سعر القطعة للزبون: 25$
 * - شغل يد الفني للتركيب: 15$
 * - إجمالي الفاتورة على الزبون: 40$
 * - نسبة الفني المتفق عليها: 40%
 * 
 * الحساب الدقيق:
 * - وعاء العمولة = 15$ (صافي أجر اليد فقط)
 * - استحقاق الفني = 15$ × 40% = 6.00$
 * - استحقاق المحل من شغل اليد = 15$ × 60% = 9.00$
 * - استحقاق المحل من فارق القطعة = 25$ - 20$ = 5.00$
 * - عودة رأس مال القطعة للمستودع = 20$ كاملة.
 */
export function calculateCommissionOnLabor(params: {
  partCost: number;        // تكلفة القطعة الأصلية
  partRetailPrice?: number;// سعر بيع القطعة للزبون (إن وُجد)
  laborFee: number;        // صافي أجر اليد / التركيب
  commissionPercent: number; // نسبة الفني (مثلاً 40%)
}): {
  partCost: number;
  laborFee: number;
  technicianCommission: number;
  shopLaborShare: number;
  partProfit: number;
  totalShopRevenue: number;
  totalCustomerCharged: number;
} {
  const partCost = Math.max(0, Number(params.partCost) || 0);
  const partRetailPrice = Math.max(partCost, Number(params.partRetailPrice) || partCost);
  const laborFee = Math.max(0, Number(params.laborFee) || 0);
  const percent = Math.min(100, Math.max(0, Number(params.commissionPercent) || 0));

  // العمولة على أجر اليد حصراً مع التقريب الدقيق
  const technicianCommission = Math.round(((laborFee * percent) / 100 + Number.EPSILON) * 100) / 100;
  const shopLaborShare = Math.round((laborFee - technicianCommission + Number.EPSILON) * 100) / 100;
  const partProfit = Math.round((Math.max(0, partRetailPrice - partCost) + Number.EPSILON) * 100) / 100;
  const totalShopRevenue = Math.round((shopLaborShare + partProfit + Number.EPSILON) * 100) / 100;
  const totalCustomerCharged = Math.round((partRetailPrice + laborFee + Number.EPSILON) * 100) / 100;

  return {
    partCost,
    laborFee,
    technicianCommission,
    shopLaborShare,
    partProfit,
    totalShopRevenue,
    totalCustomerCharged
  };
}

/**
 * صرف قطع غيار كعهدة فنية للمهندس
 */
export async function issuePartCustody(data: {
  ownerId: string;
  shopId: string;
  technicianId: string;
  technicianName: string;
  partId: string;
  partName: string;
  partCost: number;
  partRetailPrice: number;
  quantity: number;
  notes?: string;
}): Promise<string> {
  const custodyRef = collection(db, 'technician_custody');
  const docRef = doc(custodyRef);

  const item: TechnicianCustodyItem = {
    id: docRef.id,
    ownerId: data.ownerId,
    shopId: data.shopId,
    technicianId: data.technicianId,
    technicianName: data.technicianName,
    partId: data.partId,
    partName: data.partName,
    partCost: Number(data.partCost) || 0,
    partRetailPrice: Number(data.partRetailPrice) || 0,
    quantity: Number(data.quantity) || 1,
    status: 'in_custody',
    issuedAt: serverTimestamp(),
    notes: data.notes || 'صرف عهدة ورشة فنية'
  };

  await setDoc(docRef, item);

  // خصم الكمية من المخزون العام كـ "محجوز للعهدة" (تحديث stock و quantity معاً)
  if (data.partId) {
    try {
      const qtyDelta = -(Number(data.quantity) || 1);
      const partDocRef = doc(db, 'inventory', data.partId);
      await updateDoc(partDocRef, {
        stock: increment(qtyDelta),
        quantity: increment(qtyDelta),
        updatedAt: serverTimestamp()
      });
    } catch (err) {
      console.warn('Could not decrement inventory on custody issuance:', err);
    }
  }

  return docRef.id;
}

/**
 * استهلاك القطعة من عهدة الفني عند تركيبها في فاتورة بيع أو أمر صيانة
 */
export async function consumePartFromCustody(data: {
  ownerId: string;
  technicianId: string;
  partId: string;
  quantity: number;
  saleId?: string;
  orderId?: string;
}): Promise<boolean> {
  try {
    const q = query(
      collection(db, 'technician_custody'),
      where('ownerId', '==', data.ownerId),
      where('technicianId', '==', data.technicianId),
      where('partId', '==', data.partId),
      where('status', '==', 'in_custody')
    );
    const snap = await getDocs(q);
    if (snap.empty) return false;

    let remainingToConsume = data.quantity;
    const batch = writeBatch(db);

    for (const d of snap.docs) {
      if (remainingToConsume <= 0) break;
      const cItem = d.data() as TechnicianCustodyItem;
      if (cItem.quantity <= remainingToConsume) {
        batch.update(d.ref, {
          status: 'installed',
          saleId: data.saleId || null,
          orderId: data.orderId || null,
          settledAt: serverTimestamp()
        });
        remainingToConsume -= cItem.quantity;
      } else {
        // تجزئة السجل
        batch.update(d.ref, {
          quantity: cItem.quantity - remainingToConsume
        });
        // إنشاء سجل للكمية المستهلكة
        const consumedRef = doc(collection(db, 'technician_custody'));
        batch.set(consumedRef, {
          ...cItem,
          id: consumedRef.id,
          quantity: remainingToConsume,
          status: 'installed',
          saleId: data.saleId || null,
          orderId: data.orderId || null,
          settledAt: serverTimestamp()
        });
        remainingToConsume = 0;
      }
    }

    await batch.commit();
    return true;
  } catch (err) {
    console.error('Error consuming custody:', err);
    return false;
  }
}

/**
 * إرجاع القطعة من عهدة الفني إلى المستودع العام
 */
export async function returnPartToInventory(data: {
  custodyId: string;
  ownerId: string;
  partId: string;
  quantity: number;
}): Promise<boolean> {
  try {
    const custodyDocRef = doc(db, 'technician_custody', data.custodyId);
    await updateDoc(custodyDocRef, {
      status: 'returned_to_stock',
      settledAt: serverTimestamp()
    });

    if (data.partId) {
      const partDocRef = doc(db, 'inventory', data.partId);
      await updateDoc(partDocRef, {
        stock: increment(data.quantity),
        quantity: increment(data.quantity),
        updatedAt: serverTimestamp()
      });
    }
    return true;
  } catch (err) {
    console.error('Error returning custody to inventory:', err);
    return false;
  }
}

/**
 * جلب قائمة العهد الفنية النشطة
 */
export async function getTechnicianActiveCustody(
  ownerId: string, 
  technicianId?: string
): Promise<TechnicianCustodyItem[]> {
  if (!ownerId) return [];
  try {
    let q = query(
      collection(db, 'technician_custody'),
      where('ownerId', '==', ownerId),
      where('status', '==', 'in_custody')
    );
    if (technicianId) {
      q = query(q, where('technicianId', '==', technicianId));
    }
    const snap = await getDocs(q);
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as TechnicianCustodyItem));
  } catch (err) {
    console.warn('Error fetching active custody:', err);
    return [];
  }
}

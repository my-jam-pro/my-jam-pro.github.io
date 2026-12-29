/**
 * 📦 consignmentOfficesService.ts
 * ----------------------------------------------------
 * منظومة مكاتب ومراكز الأمانات والتوصيل المتكاملة:
 * - إضافة المراكز الرسمية بواسطة المالك الأعلى (تنشر فوراً لجميع المحلات)
 * - إضافة/اقتراح مركز أمانات بواسطة أي محل (متاح فوراً للمحل + يُرفع لموافقة المالك الأعلى لنشره للجميع)
 * - ضبط رسوم الأمانات لكل محل (نسبة مئوية % أو مبلغ ثابت + على من: التاجر / الزبون / مناصفة)
 * - تسجيل الطرود المودعة في كل مكتب وتتبع كم عنده (at_office) وكم سلم (delivered)
 * - إرسال إشعارات حقيقية فورية لصاحب الطرد عند التسليم للمكتب وعند الاستلام النهائي
 */

import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  limit,
  serverTimestamp,
  or
} from 'firebase/firestore';
import { db } from '../firebase';
import { unifiedNotificationService } from './UnifiedNotificationService';

export type ConsignmentOfficeStatus = 'approved' | 'pending' | 'rejected';
export type ConsignmentFeeType = 'percentage' | 'fixed';
export type ConsignmentFeePayer = 'merchant' | 'customer' | 'split';
export type ConsignmentParcelStatus = 'at_office' | 'delivered';

export interface ConsignmentOffice {
  id: string;
  name: string;
  governorate: string;
  area: string;
  phone: string;
  address?: string;
  status: ConsignmentOfficeStatus;
  createdByShopId: string;
  createdByShopName: string;
  createdByRole: 'superadmin' | 'merchant';
  approvedBy?: string;
  approvedAt?: string;
  rejectionReason?: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface ShopConsignmentSettings {
  shopId: string;
  feeType: ConsignmentFeeType;
  feeValue: number;
  feePayer: ConsignmentFeePayer;
  currency: 'YER' | 'SAR' | 'USD';
  updatedAt?: any;
}

export interface ConsignmentParcel {
  id: string;
  shopId: string;
  shopName: string;
  officeId: string;
  officeName: string;
  customerName: string;
  customerPhone: string;
  customerUid?: string;
  parcelDescription: string;
  parcelValue: number;
  feeType: ConsignmentFeeType;
  feeValue: number;
  feeAmount: number;
  feePayer: ConsignmentFeePayer;
  currency: 'YER' | 'SAR' | 'USD';
  status: ConsignmentParcelStatus;
  trackingCode: string;
  notes?: string;
  depositedByName?: string;
  depositedAt: string;
  deliveredAt?: string;
  deliveredByName?: string;
  createdAt?: any;
  updatedAt?: any;
}

export const DEFAULT_CONSIGNMENT_SETTINGS = (shopId: string): ShopConsignmentSettings => ({
  shopId,
  feeType: 'fixed',
  feeValue: 1000,
  feePayer: 'customer',
  currency: 'YER'
});

export function calculateConsignmentFee(
  parcelValue: number,
  feeType: ConsignmentFeeType,
  feeValue: number
): number {
  const val = Math.max(0, Number(parcelValue) || 0);
  const fv = Math.max(0, Number(feeValue) || 0);
  if (feeType === 'percentage') {
    return Number(((val * fv) / 100).toFixed(2));
  }
  return Number(fv.toFixed(2));
}

export function getFeePayerLabel(payer: ConsignmentFeePayer): string {
  if (payer === 'merchant') return 'على التاجر (المحل)';
  if (payer === 'split') return 'مناصفة (50% التاجر / 50% الزبون)';
  return 'على الزبون (صاحب الطرد)';
}

/**
 * اشتراك لحظي في مكاتب الأمانات المتاحة للمحل:
 * يعرض كل المكاتب المعتمدة (approved) + أي مكتب أضافه هذا المحل ولو كان قيد المراجعة (pending).
 * بالنسبة للمالك الأعلى (isSuperAdmin) يعرض كافة المكاتب للتحكم والموافقة.
 */
export function subscribeToConsignmentOffices(
  shopId: string,
  isSuperAdmin: boolean,
  callback: (offices: ConsignmentOffice[]) => void
): () => void {
  const colRef = collection(db, 'consignment_offices');
  const q = isSuperAdmin
    ? query(colRef, limit(200))
    : query(
        colRef,
        or(where('status', '==', 'approved'), where('createdByShopId', '==', shopId)),
        limit(200)
      );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as ConsignmentOffice));
      list.sort((a, b) => {
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (b.status === 'pending' && a.status !== 'pending') return 1;
        return (a.name || '').localeCompare(b.name || '', 'ar');
      });
      callback(list);
    },
    (err) => {
      console.warn('[consignmentOfficesService] subscribeToConsignmentOffices warning:', err);
      callback([]);
    }
  );
}

/**
 * إضافة مكتب/مركز أمانات جديد:
 * - المالك الأعلى -> يُنشر مباشرةً بحالة approved للجميع
 * - التاجر -> يُحفظ بحالة pending (يظهر لمحله فوراً ويُرفع للمالك الأعلى للموافقة والنشر العام)
 */
export async function createConsignmentOffice(params: {
  name: string;
  governorate: string;
  area: string;
  phone: string;
  address?: string;
  createdByShopId: string;
  createdByShopName: string;
  isSuperAdmin: boolean;
}): Promise<{ success: boolean; id?: string; status?: ConsignmentOfficeStatus; error?: string }> {
  try {
    const cleanName = params.name.trim();
    if (!cleanName) return { success: false, error: 'يرجى إدخال اسم مكتب الأمانات' };

    const id = `COFF_${Date.now()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const status: ConsignmentOfficeStatus = params.isSuperAdmin ? 'approved' : 'pending';
    const nowIso = new Date().toISOString();

    const docData: ConsignmentOffice = {
      id,
      name: cleanName,
      governorate: params.governorate.trim() || 'صنعاء',
      area: params.area.trim() || '',
      phone: params.phone.trim() || '',
      address: (params.address || '').trim(),
      status,
      createdByShopId: params.createdByShopId,
      createdByShopName: params.createdByShopName || 'متجر',
      createdByRole: params.isSuperAdmin ? 'superadmin' : 'merchant',
      ...(params.isSuperAdmin ? { approvedBy: params.createdByShopName, approvedAt: nowIso } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    await setDoc(doc(db, 'consignment_offices', id), docData);
    return { success: true, id, status };
  } catch (err: any) {
    return { success: false, error: err?.message || 'فشل إضافة مكتب الأمانات' };
  }
}

/**
 * موافقة المالك الأعلى على مكتب أمانات مقترح لنشره لجميع المحلات
 */
export async function approveConsignmentOffice(
  officeId: string,
  approverName: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await updateDoc(doc(db, 'consignment_offices', officeId), {
      status: 'approved',
      approvedBy: approverName || 'المالك الأعلى',
      approvedAt: new Date().toISOString(),
      rejectionReason: '',
      updatedAt: serverTimestamp()
    });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'تعذر اعتماد المكتب' };
  }
}

/**
 * رفض مكتب أمانات مقترح بواسطة المالك الأعلى
 */
export async function rejectConsignmentOffice(
  officeId: string,
  reason: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await updateDoc(doc(db, 'consignment_offices', officeId), {
      status: 'rejected',
      rejectionReason: reason.trim() || 'مرفوض من الإدارة',
      updatedAt: serverTimestamp()
    });
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'تعذر رفض المكتب' };
  }
}

/**
 * حذف مكتب أمانات (للمالك الأعلى)
 */
export async function deleteConsignmentOffice(officeId: string): Promise<{ success: boolean; error?: string }> {
  try {
    await deleteDoc(doc(db, 'consignment_offices', officeId));
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'تعذر حذف المكتب' };
  }
}

/**
 * اشتراك وحفظ إعدادات رسوم الأمانات الخاصة بالمحل (نسبة / ثابت + على من)
 */
export function subscribeToShopConsignmentSettings(
  shopId: string,
  callback: (settings: ShopConsignmentSettings) => void
): () => void {
  if (!shopId) return () => {};
  const ref = doc(db, 'shop_consignment_settings', shopId);
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        callback({ ...DEFAULT_CONSIGNMENT_SETTINGS(shopId), ...(snap.data() as any) });
      } else {
        callback(DEFAULT_CONSIGNMENT_SETTINGS(shopId));
      }
    },
    () => callback(DEFAULT_CONSIGNMENT_SETTINGS(shopId))
  );
}

export async function saveShopConsignmentSettings(
  settings: ShopConsignmentSettings
): Promise<{ success: boolean; error?: string }> {
  try {
    await setDoc(
      doc(db, 'shop_consignment_settings', settings.shopId),
      {
        ...settings,
        feeValue: Math.max(0, Number(settings.feeValue) || 0),
        updatedAt: serverTimestamp()
      },
      { merge: true }
    );
    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'تعذر حفظ إعدادات رسوم الأمانات' };
  }
}

/**
 * اشتراك لحظي في طرود المحل المودعة بمكاتب الأمانات
 */
export function subscribeToConsignmentParcels(
  shopId: string,
  isSuperAdmin: boolean,
  callback: (parcels: ConsignmentParcel[]) => void
): () => void {
  const colRef = collection(db, 'consignment_parcels');
  const q = isSuperAdmin
    ? query(colRef, limit(250))
    : query(colRef, where('shopId', '==', shopId), limit(250));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) } as ConsignmentParcel));
      list.sort((a, b) => String(b.depositedAt || '').localeCompare(String(a.depositedAt || '')));
      callback(list);
    },
    (err) => {
      console.warn('[consignmentOfficesService] subscribeToConsignmentParcels warning:', err);
      callback([]);
    }
  );
}

/**
 * إيداع طرد جديد في مكتب أمانات + إرسال إشعار فوري لصاحب الطرد
 */
export async function depositConsignmentParcel(params: {
  shopId: string;
  shopName: string;
  office: ConsignmentOffice;
  customerName: string;
  customerPhone: string;
  customerUid?: string;
  parcelDescription: string;
  parcelValue: number;
  settings: ShopConsignmentSettings;
  notes?: string;
  depositedByName: string;
}): Promise<{ success: boolean; parcel?: ConsignmentParcel; error?: string }> {
  try {
    if (!params.customerName.trim() || !params.customerPhone.trim()) {
      return { success: false, error: 'يرجى إدخال اسم ورقم هاتف صاحب الطرد' };
    }

    const id = `CPRC_${Date.now()}_${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const trackingCode = `AMN-${Date.now().toString().slice(-6)}`;
    const feeAmount = calculateConsignmentFee(
      params.parcelValue,
      params.settings.feeType,
      params.settings.feeValue
    );
    const nowIso = new Date().toISOString();

    const parcel: ConsignmentParcel = {
      id,
      shopId: params.shopId,
      shopName: params.shopName || 'المتجر',
      officeId: params.office.id,
      officeName: params.office.name,
      customerName: params.customerName.trim(),
      customerPhone: params.customerPhone.trim(),
      customerUid: params.customerUid || '',
      parcelDescription: params.parcelDescription.trim() || 'طرد بضاعة',
      parcelValue: Math.max(0, Number(params.parcelValue) || 0),
      feeType: params.settings.feeType,
      feeValue: params.settings.feeValue,
      feeAmount,
      feePayer: params.settings.feePayer,
      currency: params.settings.currency || 'YER',
      status: 'at_office',
      trackingCode,
      notes: (params.notes || '').trim(),
      depositedByName: params.depositedByName || 'المتجر',
      depositedAt: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    await setDoc(doc(db, 'consignment_parcels', id), parcel);

    // 🔔 إرسال إشعار حقيقي فوري لصاحب الطرد في تطبيق الزبائن
    unifiedNotificationService
      .dispatchCustomerNotification({
        channelId: 'ch_customer_orders_delivery',
        shopOwnerId: params.shopId,
        customerUid: params.customerUid || undefined,
        customerPhone: params.customerPhone.trim(),
        title: `📦 تم تسليم طردك إلى ${params.office.name}`,
        message: `عزيزي ${params.customerName.trim()}، تم إيداع طردك (${parcel.parcelDescription}) من متجر (${params.shopName}) في مكتب أمانات (${params.office.name} - ${params.office.governorate}${params.office.area ? ' / ' + params.office.area : ''}). رقم التتبع: ${trackingCode}${params.office.phone ? ' | هاتف المكتب: ' + params.office.phone : ''}. أجرة الأمانة: ${feeAmount.toLocaleString()} ${parcel.currency} (${getFeePayerLabel(parcel.feePayer)}).`,
        severity: 'info',
        meta: {
          parcelId: id,
          trackingCode,
          officeId: params.office.id,
          officeName: params.office.name,
          status: 'at_office'
        }
      })
      .catch(() => {});

    return { success: true, parcel };
  } catch (err: any) {
    return { success: false, error: err?.message || 'تعذر تسجيل الطرد في مكتب الأمانات' };
  }
}

/**
 * تأكيد تسليم/استلام الطرد من مكتب الأمانات + إرسال إشعار فوري لصاحب الطرد
 */
export async function markConsignmentParcelDelivered(params: {
  parcel: ConsignmentParcel;
  deliveredByName: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const nowIso = new Date().toISOString();
    await updateDoc(doc(db, 'consignment_parcels', params.parcel.id), {
      status: 'delivered',
      deliveredAt: nowIso,
      deliveredByName: params.deliveredByName || 'المتجر',
      updatedAt: serverTimestamp()
    });

    // 🔔 إشعار فوري لصاحب الطرد بتأكيد الاستلام
    unifiedNotificationService
      .dispatchCustomerNotification({
        channelId: 'ch_customer_orders_delivery',
        shopOwnerId: params.parcel.shopId,
        customerUid: params.parcel.customerUid || undefined,
        customerPhone: params.parcel.customerPhone,
        title: `✅ تم تأكيد استلام طردك (#${params.parcel.trackingCode})`,
        message: `تم تأكيد استلام طردك (${params.parcel.parcelDescription}) من مكتب أمانات (${params.parcel.officeName}) التابع لمتجر (${params.parcel.shopName}) بنجاح. شكراً لتعاملكم معنا.`,
        severity: 'success',
        meta: {
          parcelId: params.parcel.id,
          trackingCode: params.parcel.trackingCode,
          officeId: params.parcel.officeId,
          officeName: params.parcel.officeName,
          status: 'delivered'
        }
      })
      .catch(() => {});

    return { success: true };
  } catch (err: any) {
    return { success: false, error: err?.message || 'تعذر تأكيد استلام الطرد' };
  }
}

/**
 * 🌐 linkageNetworkAlertsService.ts
 * -------------------------------------------------------------------------
 * محرك إشعارات وتنبيهات شبكة التجار المرتبطين (Linkage Network Alerts)
 * - إرسال وتلقي إشعارات فورية عند تعديل الأسعار، التخفيضات، والعروض الترويجية من الموردين
 * - مزامنة أسعار التكلفة للسلع المشتركة فورياً بضغطة زر
 */

import { 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  orderBy, 
  limit, 
  onSnapshot, 
  serverTimestamp, 
  updateDoc 
} from 'firebase/firestore';
import { db } from '../firebase';
import { LinkageNetworkAlert } from '../types';
import { audioService } from './audioService';

/**
 * الاشتراك اللحظي بتنبيهات الموردين وشبكة الارتباط للتاجر
 */
export function subscribeToLinkageAlerts(
  recipientOwnerId: string, 
  callback: (alerts: LinkageNetworkAlert[]) => void
): () => void {
  if (!recipientOwnerId) {
    callback([]);
    return () => {};
  }

  const q = query(
    collection(db, 'linkage_network_alerts'),
    where('recipientOwnerId', '==', recipientOwnerId),
    limit(30)
  );

  return onSnapshot(q, (snapshot) => {
    const list = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    } as LinkageNetworkAlert));

    // Sort by createdAt descending
    list.sort((a, b) => {
      const timeA = a.createdAt?.seconds || 0;
      const timeB = b.createdAt?.seconds || 0;
      return timeB - timeA;
    });

    callback(list);
  }, (err) => {
    console.warn('Linkage alerts subscription notice:', err);
    callback([]);
  });
}

/**
 * إرسال إشعار فوري من المورد إلى التجار المرتبطين به (تعديل سعر / تخفيض / عرض ترويجي)
 */
export async function sendSupplierPriceChangeAlert(params: {
  supplierId: string;
  supplierName: string;
  supplierPhone?: string;
  recipientOwnerIds: string[];
  productId: string;
  productName: string;
  category?: string;
  changeType: 'price_update' | 'price_drop' | 'promotion';
  oldPrice: number;
  newPrice: number;
  promotionDetails?: {
    title: string;
    description?: string;
    minQuantity?: number;
    validUntil?: string;
    offerBadge?: string;
  };
}): Promise<{ sentCount: number }> {
  const { 
    supplierId, 
    supplierName, 
    supplierPhone, 
    recipientOwnerIds, 
    productId, 
    productName, 
    category = 'عام', 
    changeType, 
    oldPrice, 
    newPrice, 
    promotionDetails 
  } = params;

  if (!recipientOwnerIds || recipientOwnerIds.length === 0) return { sentCount: 0 };

  const discountPercentage = oldPrice > newPrice && oldPrice > 0 
    ? Math.round(((oldPrice - newPrice) / oldPrice) * 100) 
    : undefined;

  let count = 0;

  for (const recipientId of recipientOwnerIds) {
    const alertDocRef = doc(collection(db, 'linkage_network_alerts'));
    const alertData: LinkageNetworkAlert = {
      id: alertDocRef.id,
      recipientOwnerId: recipientId,
      supplierId,
      supplierName,
      supplierPhone,
      productId,
      productName,
      category,
      changeType,
      oldPrice,
      newPrice,
      discountPercentage,
      promotionDetails,
      isRead: false,
      createdAt: serverTimestamp()
    };

    await setDoc(alertDocRef, alertData);

    // أيضاً ترحيل إشعار فوري في جدول notifications العام ليضيء جرس النظام والشريط العلوي
    const notifRef = doc(collection(db, 'notifications'));
    const title = changeType === 'price_drop' 
      ? `📉 تخفيض سعر من المورد (${supplierName})` 
      : changeType === 'promotion' 
        ? `🔥 عرض ترويجي خاص من المورد (${supplierName})` 
        : `🔄 تحديث سعر صنف من المورد (${supplierName})`;

    const message = changeType === 'price_drop'
      ? `قام المورد بتخفيض سعر المنتج (${productName}) بنسبة ${discountPercentage}% من ${oldPrice.toLocaleString()} إلى ${newPrice.toLocaleString()} ر.ي`
      : changeType === 'promotion'
        ? `أطلق المورد عرضاً على (${productName}): ${promotionDetails?.title || 'خصم كميات'} بسعر ${newPrice.toLocaleString()} ر.ي`
        : `تم تعديل سعر المنتج المشترك (${productName}) لدى المورد إلى ${newPrice.toLocaleString()} ر.ي`;

    await setDoc(notifRef, {
      id: notifRef.id,
      ownerId: recipientId,
      userId: recipientId,
      channelId: 'ch_merchant_supplier_prices',
      audience: 'merchant',
      targetApp: 'jam_store',
      title,
      message,
      type: 'b2b_linkage_alert',
      severity: changeType === 'price_drop' ? 'success' : 'warning',
      sourceId: alertDocRef.id,
      productId,
      oldPrice,
      newPrice,
      read: false,
      isRead: false,
      createdAt: serverTimestamp()
    });

    count++;
  }

  return { sentCount: count };
}

/**
 * مزامنة وتحديث سعر التكلفة للتاجر مباشرة بناءً على التخفيض أو التعديل من المورد
 */
export async function syncProductCostFromAlert(params: {
  merchantOwnerId: string;
  alertId: string;
  productId: string;
  newCost: number;
}): Promise<boolean> {
  const { merchantOwnerId, alertId, productId, newCost } = params;
  if (!merchantOwnerId || !productId || newCost <= 0) return false;

  try {
    // 1. تحديث المنتج في مخزن التاجر إذا كان موجوداً
    const prodRef = doc(db, 'inventory', productId);
    const prodSnap = await getDoc(prodRef);

    if (prodSnap.exists()) {
      await updateDoc(prodRef, {
        cost: newCost,
        lastBuyPrice: newCost,
        updatedAt: serverTimestamp()
      });
    }

    // 2. تحديث سجل التنبيه بأنه تمت المزامنة
    const alertRef = doc(db, 'linkage_network_alerts', alertId);
    await updateDoc(alertRef, {
      actionTaken: 'synced_cost',
      isRead: true,
      updatedAt: serverTimestamp()
    });

    return true;
  } catch (err) {
    console.error('Error syncing cost from linkage alert:', err);
    return false;
  }
}

/**
 * تحديد التنبيه كمقروء
 */
export async function markLinkageAlertAsRead(alertId: string): Promise<void> {
  if (!alertId) return;
  const alertRef = doc(db, 'linkage_network_alerts', alertId);
  await updateDoc(alertRef, {
    isRead: true,
    updatedAt: serverTimestamp()
  });
}

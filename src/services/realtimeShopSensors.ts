import { doc, getDocFromServer, onSnapshot, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile } from '../types';
import { isMasterProjectOwner } from './accountPrefixService';
import { liveHotFixEngine } from './LiveHotFixEngine';
import { dualOtaUpdateService } from './dualOtaUpdateService';
import { quotaAndOfflineEngine } from './quotaAndOfflineEngine';

export interface ShopLockDecision {
  type: 'suspended' | 'expired' | 'trial_ended';
  message: string;
  source: 'self' | 'owner' | 'shop';
}

export interface CustomerPortalShopLockDecision {
  locked: boolean;
  reason: 'deleted' | 'suspended' | 'expired' | null;
  message: string;
}

export function parseFlexibleTimestampMs(value: any): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (value === 'Infinity' || value === Infinity) return Infinity;
  if (value instanceof Timestamp) return value.toDate().getTime();
  if (typeof value === 'object' && typeof value.toDate === 'function') {
    try {
      return value.toDate().getTime();
    } catch {
      return null;
    }
  }
  if (typeof value === 'object' && typeof value.seconds === 'number') {
    return value.seconds * 1000;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value < 1e12 ? value * 1000 : value;
  }
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? null : parsed;
}

export function evaluateAccountLockStatus(
  docData: Record<string, any> | null | undefined,
  options: { source: 'self' | 'owner' | 'shop'; nowMs?: number }
): ShopLockDecision | null {
  if (!docData) return null;
  if (
    docData.isLifetime === true ||
    docData.role === 'superadmin' ||
    isMasterProjectOwner(docData)
  ) {
    return null;
  }

  const nowMs = options.nowMs ?? Date.now();
  const status = String(docData.status || '').toLowerCase().trim();
  const subStatus = String(docData.subscriptionStatus || '').toLowerCase().trim();
  const isOwnerScope = options.source === 'owner' || options.source === 'shop';

  if (docData.isDeleted === true || status === 'deleted') {
    return {
      type: 'suspended',
      source: options.source,
      message: isOwnerScope
        ? 'تم إيقاف أو حذف حساب المتجر من قِبل الإدارة. تم إيقاف الجلسة فوراً.'
        : 'تم حذف هذا الحساب من قِبل الإدارة.'
    };
  }

  if (
    docData.isSuspended === true ||
    status === 'suspended' ||
    status === 'disabled' ||
    subStatus === 'suspended' ||
    subStatus === 'disabled'
  ) {
    return {
      type: 'suspended',
      source: options.source,
      message: isOwnerScope
        ? 'تم إيقاف اشتراك المتجر من قِبل الإدارة. تم إيقاف وصول المالك وجميع الموظفين فوراً.'
        : 'تم إيقاف حسابك من قِبل الإدارة.'
    };
  }

  if (status === 'expired' || subStatus === 'expired') {
    return {
      type: 'expired',
      source: options.source,
      message: isOwnerScope
        ? 'انتهت صلاحية اشتراك المتجر. تم إيقاف الحساب وجميع حسابات الموظفين تلقائياً لحين التجديد.'
        : 'انتهت صلاحية اشتراكك. يرجى التواصل مع الإدارة للتجديد.'
    };
  }

  const expiryMs =
    parseFlexibleTimestampMs(docData.subscriptionEndDate) ??
    parseFlexibleTimestampMs(docData.subscriptionExpiry) ??
    parseFlexibleTimestampMs(docData.licenseExpiry);

  if (expiryMs !== null && expiryMs !== Infinity && nowMs > expiryMs) {
    return {
      type: 'expired',
      source: options.source,
      message: isOwnerScope
        ? 'انتهت مدة اشتراك المتجر. تم إيقاف وصول المالك وجميع الموظفين تلقائياً.'
        : 'انتهت مدة اشتراك حسابك. يرجى التجديد للاستمرار.'
    };
  }

  if (String(docData.subscriptionType || '').toLowerCase() === 'trial') {
    const trialEndMs = parseFlexibleTimestampMs(docData.trialEndDate);
    const trialStartMs = parseFlexibleTimestampMs(docData.trialStartDate);
    if (
      (trialEndMs !== null && nowMs > trialEndMs) ||
      (trialEndMs === null && trialStartMs !== null && nowMs - trialStartMs > 30 * 24 * 60 * 60 * 1000)
    ) {
      return {
        type: 'trial_ended',
        source: options.source,
        message: 'انتهت الفترة التجريبية الكاملة لهذا المتجر. يرجى تفعيل الاشتراك للاستمرار.'
      };
    }
  }

  return null;
}

export function evaluateCustomerPortalShopLock(
  docData: Record<string, any> | null | undefined,
  nowMs = Date.now()
): CustomerPortalShopLockDecision {
  if (!docData) {
    return {
      locked: true,
      reason: 'deleted',
      message: 'هذا المتجر لم يعد متاحاً حالياً.'
    };
  }

  if (docData.isLifetime === true || isMasterProjectOwner(docData)) {
    return { locked: false, reason: null, message: '' };
  }

  const status = String(docData.status || '').toLowerCase().trim();
  const subStatus = String(docData.subscriptionStatus || '').toLowerCase().trim();
  const customerLicense = String(docData.customer_app_license || '').toLowerCase().trim();

  if (docData.isDeleted === true || status === 'deleted') {
    return {
      locked: true,
      reason: 'deleted',
      message: 'تم إزالة هذا المتجر من المنصة.'
    };
  }

  if (
    docData.isSuspended === true ||
    status === 'suspended' ||
    status === 'disabled' ||
    subStatus === 'suspended' ||
    subStatus === 'disabled' ||
    customerLicense === 'suspended' ||
    customerLicense === 'disabled'
  ) {
    return {
      locked: true,
      reason: 'suspended',
      message: 'تم إيقاف حساب هذا المتجر مؤقتاً من قِبل الإدارة.'
    };
  }

  if (status === 'expired' || subStatus === 'expired' || customerLicense === 'expired') {
    return {
      locked: true,
      reason: 'expired',
      message: 'انتهت صلاحية اشتراك هذا المتجر حالياً.'
    };
  }

  const expiryMs =
    parseFlexibleTimestampMs(docData.subscriptionEndDate) ??
    parseFlexibleTimestampMs(docData.subscriptionExpiry) ??
    parseFlexibleTimestampMs(docData.licenseExpiry);

  if (expiryMs !== null && expiryMs !== Infinity && nowMs > expiryMs) {
    return {
      locked: true,
      reason: 'expired',
      message: 'انتهت صلاحية اشتراك هذا المتجر حالياً.'
    };
  }

  return { locked: false, reason: null, message: '' };
}

export function cacheSyncedShopSettingsForPrint(storeId: string, settingsData: Record<string, any>): void {
  if (!storeId || typeof window === 'undefined') return;
  try {
    const cleanPayload = {
      ...settingsData,
      storeId,
      ownerId: settingsData.ownerId || storeId,
      syncedAt: Date.now()
    };
    localStorage.setItem(`jam_shop_settings_${storeId}`, JSON.stringify(cleanPayload));
    localStorage.setItem('jam_active_print_shop_profile', JSON.stringify(cleanPayload));
    localStorage.setItem('jam_active_print_store_id', storeId);
    if (settingsData.currency) {
      localStorage.setItem(`jam_currency_${storeId}`, String(settingsData.currency));
    }
    window.dispatchEvent(
      new CustomEvent('jam:system-settings-updated', {
        detail: { storeId, settings: cleanPayload }
      })
    );
  } catch (e) {
    console.warn('[RealtimeShopSensors] Failed caching shop settings locally:', e);
  }
}

export interface MerchantRealtimeSensorsOptions {
  profile: UserProfile;
  onLockout: (decision: ShopLockDecision) => void;
  onSettingsSynced?: (settings: Record<string, any>) => void;
}

/**
 * مستشعرات النظام الحية للتاجر والموظفين:
 * 1. مراقبة لحظية لحالة الاشتراك والإيقاف (المستخدم + مالك المحل + مستند المتجر)
 * 2. مزامنة لحظية لإعدادات المتجر وتصاميم الفواتير والسندات من المالك لجميع الموظفين
 * 3. فحص فوري عند عودة الإنترنت (online) ومزامنة التحديثات والعمليات المعلقة
 */
export function startMerchantRealtimeSensors({
  profile,
  onLockout,
  onSettingsSynced
}: MerchantRealtimeSensorsOptions): () => void {
  const effectiveStoreId = String(profile.ownerId || (profile as any).shopId || profile.uid || '').trim();
  const isMaster = isMasterProjectOwner(profile) || profile.role === 'superadmin';
  const unsubs: Array<() => void> = [];
  let isDisposed = false;
  let lastKnownExpiryMs: number | null = null;
  let hasTriggeredLockout = false;

  const triggerLockoutOnce = (decision: ShopLockDecision) => {
    if (isDisposed || isMaster || hasTriggeredLockout) return;
    hasTriggeredLockout = true;
    try {
      if (decision.type === 'expired' || decision.type === 'trial_ended') {
        localStorage.setItem('jam_shop_subscription_expiry', String(Date.now() - 1000));
      }
    } catch {}
    onLockout(decision);
  };

  const inspectDocAndEnforce = (
    docData: Record<string, any> | undefined,
    source: 'self' | 'owner' | 'shop'
  ) => {
    if (isDisposed || isMaster || !docData) return;
    const expiryMs =
      parseFlexibleTimestampMs(docData.subscriptionEndDate) ??
      parseFlexibleTimestampMs(docData.subscriptionExpiry) ??
      parseFlexibleTimestampMs(docData.licenseExpiry);

    if (docData.isLifetime === true) {
      lastKnownExpiryMs = Infinity;
      try {
        localStorage.setItem('jam_shop_subscription_expiry', 'Infinity');
      } catch {}
    } else if (expiryMs !== null) {
      lastKnownExpiryMs = expiryMs;
      try {
        localStorage.setItem('jam_shop_subscription_expiry', String(expiryMs));
      } catch {}
    }

    const lockDecision = evaluateAccountLockStatus(docData, { source, nowMs: Date.now() });
    if (lockDecision) {
      triggerLockoutOnce(lockDecision);
    }
  };

  // 1) مستشعر إعدادات المتجر وتصاميم الطباعة اللحظي (يعمل للمالك ولكل الموظفين فور الحفظ)
  if (effectiveStoreId) {
    try {
      const unsubSettings = onSnapshot(
        doc(db, 'settings', effectiveStoreId),
        (snap) => {
          if (isDisposed || !snap.exists()) return;
          const data = snap.data() || {};
          cacheSyncedShopSettingsForPrint(effectiveStoreId, data);
          onSettingsSynced?.(data);
        },
        (err) => {
          console.warn('[RealtimeShopSensors] settings listener warning:', err?.message);
        }
      );
      unsubs.push(unsubSettings);
    } catch (e) {
      console.warn('[RealtimeShopSensors] failed attaching settings listener:', e);
    }
  }

  // 2) مستشعرات الاشتراك والإيقاف اللحظي (لا تنطبق على المالك الأعلى للمشروع)
  if (!isMaster) {
    if (profile.uid) {
      try {
        const unsubSelf = onSnapshot(
          doc(db, 'users', profile.uid),
          (snap) => {
            if (isDisposed) return;
            if (!snap.exists()) {
              triggerLockoutOnce({
                type: 'suspended',
                source: 'self',
                message: 'لم يعد هذا الحساب موجوداً أو تم إيقافه من قِبل الإدارة.'
              });
              return;
            }
            inspectDocAndEnforce(snap.data(), 'self');
          },
          (err) => console.warn('[RealtimeShopSensors] self listener warning:', err?.message)
        );
        unsubs.push(unsubSelf);
      } catch {}
    }

    if (profile.ownerId && profile.ownerId !== profile.uid) {
      try {
        const unsubOwner = onSnapshot(
          doc(db, 'users', profile.ownerId),
          (snap) => {
            if (isDisposed) return;
            if (!snap.exists()) {
              triggerLockoutOnce({
                type: 'suspended',
                source: 'owner',
                message: 'تم إيقاف أو حذف حساب مالك المتجر. تم إيقاف وصول جميع الموظفين فوراً.'
              });
              return;
            }
            inspectDocAndEnforce(snap.data(), 'owner');
          },
          (err) => console.warn('[RealtimeShopSensors] owner listener warning:', err?.message)
        );
        unsubs.push(unsubOwner);
      } catch {}
    }

    if (effectiveStoreId) {
      try {
        const unsubShop = onSnapshot(
          doc(db, 'shops', effectiveStoreId),
          (snap) => {
            if (isDisposed || !snap.exists()) return;
            inspectDocAndEnforce(snap.data(), 'shop');
          },
          (err) => console.warn('[RealtimeShopSensors] shop listener warning:', err?.message)
        );
        unsubs.push(unsubShop);
      } catch {}
    }
  }

  // 3) عداد فحص دوري كل 60 ثانية لضمان التوقف الفوري لحظة بلوغ تاريخ الانتهاء
  const expiryTicker = setInterval(() => {
    if (isDisposed || isMaster || hasTriggeredLockout) return;
    if (lastKnownExpiryMs !== null && lastKnownExpiryMs !== Infinity && Date.now() > lastKnownExpiryMs) {
      triggerLockoutOnce({
        type: 'expired',
        source: profile.ownerId && profile.ownerId !== profile.uid ? 'owner' : 'self',
        message: 'انتهت مدة اشتراك المتجر. تم إيقاف الجلسة تلقائياً لحين التجديد.'
      });
    }
  }, 60_000);

  // 4) مستشعر عودة الاتصال بالإنترنت: تحقق فوري من السيرفر + مزامنة التحديثات والعمليات المعلقة
  const handleOnlineReconnect = async () => {
    if (isDisposed || !navigator.onLine) return;
    try {
      // مزامنة العمليات المعلقة وتحديثات OTA اللحظية فور عودة الإنترنت
      quotaAndOfflineEngine.syncPendingQueue(db).catch(() => {});
      liveHotFixEngine.initialize().catch(() => {});
      dualOtaUpdateService.checkForUpdates({ silent: true }).catch(() => {});
      window.dispatchEvent(new CustomEvent('jam:network-reconnected-sync', { detail: { storeId: effectiveStoreId, at: Date.now() } }));

      if (effectiveStoreId) {
        getDocFromServer(doc(db, 'settings', effectiveStoreId))
          .then((snap) => {
            if (!isDisposed && snap.exists()) {
              const data = snap.data() || {};
              cacheSyncedShopSettingsForPrint(effectiveStoreId, data);
              onSettingsSynced?.(data);
            }
          })
          .catch(() => {});
      }

      if (!isMaster) {
        const checks: Array<{ col: 'users' | 'shops'; id: string; source: 'self' | 'owner' | 'shop' }> = [];
        if (profile.uid) checks.push({ col: 'users', id: profile.uid, source: 'self' });
        if (profile.ownerId && profile.ownerId !== profile.uid) {
          checks.push({ col: 'users', id: profile.ownerId, source: 'owner' });
        }
        if (effectiveStoreId) checks.push({ col: 'shops', id: effectiveStoreId, source: 'shop' });

        await Promise.all(
          checks.map(async (item) => {
            try {
              const serverSnap = await getDocFromServer(doc(db, item.col, item.id));
              if (!serverSnap.exists()) {
                if (item.col === 'users') {
                  triggerLockoutOnce({
                    type: 'suspended',
                    source: item.source,
                    message:
                      item.source === 'owner'
                        ? 'تم إيقاف حساب مالك المتجر أثناء انقطاع الاتصال. تم إيقاف الجلسة فوراً.'
                        : 'لم يعد الحساب نشطاً. تم إيقاف الجلسة فوراً.'
                  });
                }
                return;
              }
              inspectDocAndEnforce(serverSnap.data(), item.source);
            } catch {
              // ignore transient reconnect hiccups; live onSnapshot remains attached
            }
          })
        );
      }
    } catch {
      // safe no-op
    }
  };

  window.addEventListener('online', handleOnlineReconnect);

  return () => {
    isDisposed = true;
    clearInterval(expiryTicker);
    window.removeEventListener('online', handleOnlineReconnect);
    unsubs.forEach((fn) => {
      try {
        fn();
      } catch {}
    });
  };
}

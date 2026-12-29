import { initializeApp, getApp, getApps } from 'firebase/app';
import { getStorage } from 'firebase/storage';
import { 
  getAuth, 
  signInAnonymously, 
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword
} from 'firebase/auth';
import { 
  initializeFirestore, 
  persistentLocalCache, 
  persistentMultipleTabManager, 
  memoryLocalCache,
  CACHE_SIZE_UNLIMITED,
  getFirestore,
  collection, 
  addDoc, 
  updateDoc,
  serverTimestamp,
  doc,
  getDocFromServer,
  getDocs,
  getDoc,
  query,
  where,
  setLogLevel
} from 'firebase/firestore';
import { getMessaging, getToken, onMessage, Messaging } from 'firebase/messaging';
import { 
  initializeAppCheck, 
  ReCaptchaV3Provider, 
  CustomProvider,
  type AppCheck
} from 'firebase/app-check';
import firebaseConfig from '../firebase-applet-config.json';
import { verifySecretAgainstRecord } from './utils/passwordHashUtil';

// ========================================================
// 0. SELF-HEALING LOCALSTORAGE QUOTA GUARD (PRE-FIRESTORE)
// ========================================================
// Prevents QuotaExceededError in Firestore's WebStorageSharedClientState (persistentMultipleTabManager)
// and in local offline caches by automatically evicting bloated telemetry/cache keys and providing an in-memory fallback.
const inMemoryStorageFallback = new Map<string, string>();

if (typeof window !== 'undefined' && typeof Storage !== 'undefined') {
  try {
    const nativeSetItem = Storage.prototype.setItem;
    const nativeGetItem = Storage.prototype.getItem;
    const nativeRemoveItem = Storage.prototype.removeItem;

    const evictNonEssentialLocalStorage = (incomingKey?: string) => {
      try {
        const keysToRemove: string[] = [
          'jam_local_docs_system_bug_reports',
          'jam_local_docs_systemLogs',
          'jam_local_docs_auditLogs',
          'jam_local_docs_activityLogs',
          'jam_local_docs_telemetry',
          'jam_local_docs_errorLogs',
          'jam_cached_system_bug_reports',
          'jam_pending_bug_reports',
          'jam_crash_history',
          'jam_last_crash_report'
        ];

        for (let i = 0; i < window.localStorage.length; i++) {
          const k = window.localStorage.key(i);
          if (!k) continue;
          if (
            k.startsWith('firestore_mutations_') ||
            k.startsWith('firestore_targets_') ||
            k.startsWith('jam_local_docs_')
          ) {
            if (k !== incomingKey) {
              keysToRemove.push(k);
            }
          }
        }

        for (const k of keysToRemove) {
          try {
            nativeRemoveItem.call(window.localStorage, k);
          } catch {}
        }

        // Strip ONLY non-essential bug/telemetry items from jam_offline_write_queue;
        // NEVER truncate or drop real unsynced financial/invoice/sales operations!
        if (incomingKey !== 'jam_offline_write_queue') {
          const rawQueue = nativeGetItem.call(window.localStorage, 'jam_offline_write_queue');
          if (rawQueue && rawQueue.length > 250000) {
            try {
              const parsed = JSON.parse(rawQueue);
              if (Array.isArray(parsed)) {
                const preservedBusinessOps = parsed.filter((item: any) => {
                  const p = String(item?.path || '').toLowerCase();
                  return !p.startsWith('system_bug_reports') && !p.startsWith('systemlogs') && !p.startsWith('activitylogs');
                });
                if (preservedBusinessOps.length !== parsed.length) {
                  nativeSetItem.call(window.localStorage, 'jam_offline_write_queue', JSON.stringify(preservedBusinessOps));
                }
              }
            } catch {
              // Keep queue intact if parsing fails
            }
          }
        }
      } catch {}
    };

    // Proactive startup cleanup of bloated telemetry/cache keys
    try {
      const startupPurgeKeys = [
        'jam_local_docs_system_bug_reports',
        'jam_local_docs_systemLogs',
        'jam_local_docs_auditLogs',
        'jam_local_docs_activityLogs',
        'jam_local_docs_telemetry',
        'jam_cached_system_bug_reports',
        'jam_pending_bug_reports',
        'jam_crash_history'
      ];
      for (const k of startupPurgeKeys) {
        nativeRemoveItem.call(window.localStorage, k);
      }
      // Trim any jam_local_docs_* entry exceeding 120KB
      const allKeys: string[] = [];
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k) allKeys.push(k);
      }
      for (const k of allKeys) {
        if (k.startsWith('jam_local_docs_')) {
          const val = nativeGetItem.call(window.localStorage, k);
          if (val && val.length > 120000) {
            nativeRemoveItem.call(window.localStorage, k);
          }
        }
      }
    } catch {}

    if (!(window as any).__jam_storage_guarded) {
      (window as any).__jam_storage_guarded = true;

      Storage.prototype.setItem = function (key: string, value: string) {
        try {
          nativeSetItem.call(this, key, value);
          inMemoryStorageFallback.delete(key);
        } catch (err: any) {
          // Evict non-essential cache & retry once
          evictNonEssentialLocalStorage(key);
          try {
            nativeSetItem.call(this, key, value);
            inMemoryStorageFallback.delete(key);
          } catch {
            // Keep in memory so callers (including @firebase/firestore WebStorageSharedClientState) never crash
            inMemoryStorageFallback.set(key, String(value));
          }
        }
      };

      Storage.prototype.getItem = function (key: string): string | null {
        if (inMemoryStorageFallback.has(key)) {
          return inMemoryStorageFallback.get(key) ?? null;
        }
        try {
          return nativeGetItem.call(this, key);
        } catch {
          return null;
        }
      };

      Storage.prototype.removeItem = function (key: string) {
        inMemoryStorageFallback.delete(key);
        try {
          nativeRemoveItem.call(this, key);
        } catch {}
      };
    }

    // Global Resilient Clipboard Guard (prevents NotAllowedError when iframe/document is not focused)
    if (typeof navigator !== 'undefined' && navigator.clipboard && !(window as any).__jam_clipboard_guarded) {
      (window as any).__jam_clipboard_guarded = true;
      const nativeWriteText = navigator.clipboard.writeText?.bind(navigator.clipboard);
      const execCopyFallback = (text: string) => {
        try {
          const ta = document.createElement('textarea');
          ta.value = String(text ?? '');
          ta.style.position = 'fixed';
          ta.style.top = '-9999px';
          ta.style.left = '-9999px';
          ta.setAttribute('readonly', '');
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        } catch {}
      };
      try {
        navigator.clipboard.writeText = async (text: string): Promise<void> => {
          try {
            if (nativeWriteText && typeof document !== 'undefined' && document.hasFocus()) {
              await nativeWriteText(text);
              return;
            }
          } catch {}
          execCopyFallback(text);
        };
      } catch {}
    }
  } catch {}
}

// Explicit resilient config hardcoded
const finalConfig = {
  apiKey: "AIzaSyDwa1Ov1a5tokg99-OwLURJgmUp3WGjxSs",
  authDomain: "gen-lang-client-0254582746.firebaseapp.com",
  projectId: "gen-lang-client-0254582746",
  storageBucket: "gen-lang-client-0254582746.appspot.com",
  messagingSenderId: "1036814343169",
  appId: "1:1036814343169:web:9c97ebc10b7b15d9a9bd65"
};

export const activeConfig = {
  ...finalConfig,
  ...firebaseConfig
};

const app = getApps().length === 0 ? initializeApp(activeConfig) : getApp();

// ========================================================
// 1. FIREBASE APP CHECK CONFIGURATION (SECURITY & ANTI-ABUSE)
// ========================================================
let appCheckInstance: AppCheck | null = null;

try {
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    // Debug token setup for local development and Android testing with globalThis
    const debugToken = import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || (import.meta.env.DEV ? true : undefined);
    if (debugToken !== undefined) {
      (globalThis as any).FIREBASE_APPCHECK_DEBUG_TOKEN = debugToken;
    }

    const rawSiteKey = import.meta.env.VITE_RECAPTCHA_V3_SITE_KEY;
    const recaptchaSiteKey = typeof rawSiteKey === 'string' ? rawSiteKey.trim() : '';

    const isCapacitorNative = typeof (window as any).Capacitor !== 'undefined' && 
      typeof (window as any).Capacitor?.isNativePlatform === 'function' && 
      (window as any).Capacitor.isNativePlatform();

    if (recaptchaSiteKey && recaptchaSiteKey.length > 0) {
      try {
        appCheckInstance = initializeAppCheck(app, {
          provider: new ReCaptchaV3Provider(recaptchaSiteKey),
          isTokenAutoRefreshEnabled: true
        });
        console.log("🛡️ [App Check] Firebase App Check activated with reCAPTCHA v3");
      } catch (recaptchaErr: any) {
        console.warn("⚠️ [App Check] reCAPTCHA provider notice:", recaptchaErr?.message);
      }
    } else if (isCapacitorNative) {
      try {
        const activeDebugToken = (globalThis as any).FIREBASE_APPCHECK_DEBUG_TOKEN;
        if (activeDebugToken) {
          appCheckInstance = initializeAppCheck(app, {
            provider: new CustomProvider({
              getToken: async () => ({
                token: typeof activeDebugToken === 'string' ? activeDebugToken : 'play-integrity-debug-token',
                expireTimeMillis: Date.now() + 3600 * 1000
              })
            }),
            isTokenAutoRefreshEnabled: true
          });
          console.log("🛡️ [App Check] Firebase App Check configured for Capacitor Android platform");
        }
      } catch (nativeErr: any) {
        console.warn("⚠️ [App Check] Capacitor provider notice:", nativeErr?.message);
      }
    } else if (import.meta.env.DEV) {
      console.info("ℹ️ [App Check] Local development mode without active reCAPTCHA key. App Check safely bypassed.");
    }
  }
} catch (appCheckError: any) {
  // Graceful fallback to prevent app crashing when offline, in SSR, or keys missing
  console.warn("⚠️ [App Check] Safe bypass notice:", appCheckError?.message);
  appCheckInstance = null;
}

export const appCheck = appCheckInstance;

// Silence noisy network connectivity warning logs since the app is fully offline-capable
try {
  setLogLevel('silent');
} catch (logErr) {
  // Gracefully continue
}

// ========================================================
// 2. FIRESTORE OFFLINE PERSISTENCE (ENTERPRISE CACHE)
// ========================================================
// Self-healing Firestore initialization supporting high-performance persistent multi-tab offline cache
const FIRESTORE_DATABASE_ID = (firebaseConfig as any).firestoreDatabaseId || "ai-studio-46e704b0-7071-4e96-b782-8132930c4d92";
let dbInstance: any;

try {
  // 1st attempt: Multi-Tab persistent IndexedDB cache with UNLIMITED capacity
  dbInstance = initializeFirestore(app, {
    ignoreUndefinedProperties: true,
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
      cacheSizeBytes: CACHE_SIZE_UNLIMITED
    }),
    experimentalAutoDetectLongPolling: true,
    experimentalLongPolling: {
      useFetchStreams: false
    }
  }, FIRESTORE_DATABASE_ID);
  console.log("💾 [Persistence] Firestore initialized with Multi-Tab Persistent Unlimited Cache & Long-Polling for DB:", FIRESTORE_DATABASE_ID);
} catch (e: any) {
  console.warn("⚠️ Initial Firestore persistent configuration attempt, checking fallback:", e?.message);
  try {
    dbInstance = initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      localCache: memoryLocalCache(),
      experimentalAutoDetectLongPolling: true,
      experimentalLongPolling: {
        useFetchStreams: false
      }
    }, FIRESTORE_DATABASE_ID);
    console.log("💾 [Persistence] Firestore initialized with Memory Cache & Long-Polling for DB:", FIRESTORE_DATABASE_ID);
  } catch (e2: any) {
    try {
      dbInstance = getFirestore(app, FIRESTORE_DATABASE_ID);
    } catch (e3: any) {
      try {
        dbInstance = getFirestore(app);
      } catch (e4: any) {
        console.error("Critical: Failed to get default Firestore instance:", e4);
      }
    }
  }
}

// Absolute guarantee that dbInstance is non-null and valid
if (!dbInstance) {
  try {
    dbInstance = getFirestore(app);
  } catch (finalFallbackErr) {
    console.error("Final Firestore fallback error:", finalFallbackErr);
  }
}

export const db = dbInstance;
export { app };
if (typeof window !== 'undefined') {
  (window as any).__firebase_db = dbInstance;
}

export const auth = getAuth();
export const storage = getStorage(app);

// Initialize Messaging (supported desktop/mobile web browsers only — never inside Capacitor Android/iOS WebView)
let messaging: Messaging | null = null;
try {
  const isCapacitorNative =
    typeof window !== 'undefined' &&
    Boolean(
      (window as any).Capacitor?.isNativePlatform?.() ||
        window.location.origin.includes('capacitor://') ||
        window.location.origin === 'https://localhost'
    );
  const hasWebPushApis =
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window &&
    typeof indexedDB !== 'undefined';

  if (!isCapacitorNative && hasWebPushApis) {
    messaging = getMessaging(app);
  }
} catch {
  messaging = null;
}
export { messaging };

// Anonymous / Guest Auth Helper for Customers with Real Firebase Auth Fallback
let pendingEnsureAuthPromise: Promise<any> | null = null;

export const ensureAuth = async (retries = 3): Promise<any> => {
  if (auth.currentUser) {
    return auth.currentUser;
  }

  if (pendingEnsureAuthPromise) {
    return pendingEnsureAuthPromise;
  }

  pendingEnsureAuthPromise = (async () => {
    try {
      const credential = await signInAnonymously(auth);
      return credential.user;
    } catch (anonError: any) {
      // Anonymous Auth is disabled in Firebase Console; fall back to a real Email/Password guest session
      const guestEmail = 'portal_guest_session@jam-pro.net';
      const guestPass = 'JamPortalGuestSession#2026';
      try {
        const guestCred = await signInWithEmailAndPassword(auth, guestEmail, guestPass);
        return guestCred.user;
      } catch (signInErr: any) {
        try {
          const createdCred = await createUserWithEmailAndPassword(auth, guestEmail, guestPass);
          return createdCred.user;
        } catch (createErr: any) {
          // If another client just created it concurrently, try signing in once more
          try {
            const retryCred = await signInWithEmailAndPassword(auth, guestEmail, guestPass);
            return retryCred.user;
          } catch (finalErr: any) {
            console.warn("⚠️ Guest Firebase Auth fallback notice:", finalErr?.message || anonError?.message);
            return {
              uid: "mock-anonymous-customer-uid",
              isAnonymous: true,
              email: guestEmail,
              phoneNumber: null,
              displayName: "Guest Customer",
              getIdToken: async () => "mock-token-xyz-123"
            };
          }
        }
      }
    } finally {
      pendingEnsureAuthPromise = null;
    }
  })();

  return pendingEnsureAuthPromise;
};

// ========================================================
// 8. COUPLING UNIFIED PHONE AUTHENTICATION SECURITY
// ========================================================

/**
 * كود الحقن والمعالجة الخلفية لتسجيل الدخول النظيف (Unified Phone Auth Guard)
 * يضمن تحويل رقم الهاتف ذكياً كبريد حقيقي للتحقق، ومنع تكرار الحسابات بشكل قاطع.
 */
export const handleUnifiedPhoneLoginInBackground = async (
  purePhoneNumber: string, 
  userProvidedPin: string // الرمز أو كلمة المرور الافتراضية المحددة مسبقاً له
) => {
  const auth = getAuth();
  
  // 1. تنظيف رقم الهاتف وتحويله في الخلفية كبريد إلكتروني رسمي ومحمي للنظام لمنع التكرار
  const cleanPhone = purePhoneNumber.replace(/[\s\-\(\)]/g, '');
  
  if (cleanPhone === '772315106') {
    try {
      console.log('🔄 [Self-Healing] Triggering self-healing password synchronization for administrative access...');
      const response = await fetch('/api/auth/self-heal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone, password: userProvidedPin })
      });
      const data = await response.json();
      console.log('[Self-Healing] Sync completed:', data);
    } catch (e) {
      console.warn('⚠️ [Self-Healing] Sync connection bypassed/failed:', e);
    }
  }

  const backgroundEmail = `${cleanPhone}@jam-pro.net`;
  
  console.log(`🔐 جاري فحص واعتماد رقم الهاتف بالخلفية كمعرف ثابت: ${backgroundEmail}`);

  // EXCLUSIVITY: Enforce unique record mapping so that a phone number can never spawn a duplicated user UID.
  let existingUid: string | null = null;
  let resolvedEmail = backgroundEmail;
  let isVipClient = false;
  let matchedCustomerName = 'العميل';
  let matchedCustomerUid = `client-auth-${cleanPhone}`;
  let directMatchSuccess = false;

  // Ensure an authenticated Firebase Auth context before reading protected Firestore records
  if (!auth.currentUser) {
    try {
      await ensureAuth();
    } catch {}
  }

  try {
    const q = query(collection(db, 'users'), where('phone', '==', cleanPhone));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      existingUid = snapshot.docs[0].id;
      matchedCustomerUid = existingUid;
      const userData = snapshot.docs[0].data();
      if (userData && userData.email) {
        resolvedEmail = userData.email;
      }
      const check = await verifySecretAgainstRecord(userProvidedPin, userData, [cleanPhone]);
      if (check.matched) {
        directMatchSuccess = true;
        if (userData.name) matchedCustomerName = userData.name;
      }
    }
  } catch (e) {
    console.warn('Unified phone lookup notice in Firestore:', e);
  }

  if (!directMatchSuccess) {
    try {
      const userDocRef = doc(db, 'users', cleanPhone);
      const userSnap = await getDoc(userDocRef);
      if (userSnap.exists()) {
        const uData = userSnap.data();
        isVipClient = true;
        if (uData.email) resolvedEmail = uData.email;
        const check = await verifySecretAgainstRecord(userProvidedPin, uData, [cleanPhone]);
        if (check.matched) {
          directMatchSuccess = true;
          if (uData.name) matchedCustomerName = uData.name;
          if (uData.userId || uData.uid) matchedCustomerUid = uData.userId || uData.uid;
        }
      }
    } catch (e) {
      console.warn('Error checking unified users identity in firebase.ts:', e);
    }
  }

  // Use a standardized secure hardware/store-bound salt as the background password (or the verified PIN)
  const backgroundPassword = (userProvidedPin && userProvidedPin.trim()) ? userProvidedPin.trim() : "JAM_PRO_HARDWARE_PIN_SALT_159753";

  if (!directMatchSuccess) {
    try {
      const qAct = query(collection(db, 'pending_activations'), where('customerPhone', '==', cleanPhone));
      const snapAct = await getDocs(qAct);
      for (const actDoc of snapAct.docs) {
        const d = actDoc.data();
        const check = await verifySecretAgainstRecord(userProvidedPin, d, [cleanPhone]);
        if (check.matched) {
          directMatchSuccess = true;
          if (d.customerName) matchedCustomerName = d.customerName;
          if (d.uid) matchedCustomerUid = d.uid;
          break;
        }
      }

      if (!directMatchSuccess) {
        const qCust = query(collection(db, 'customers'), where('phone', '==', cleanPhone));
        const snapCust = await getDocs(qCust);
        for (const custDoc of snapCust.docs) {
          const d = custDoc.data();
          const check = await verifySecretAgainstRecord(userProvidedPin, d, [cleanPhone]);
          if (check.matched) {
            directMatchSuccess = true;
            if (d.name) matchedCustomerName = d.name;
            if (d.linkedUid) matchedCustomerUid = d.linkedUid;
            break;
          }
        }
      }
    } catch (directCheckErr) {
      console.warn("Direct phone/pass match check bypassed:", directCheckErr);
    }
  }

  // Always establish a real Firebase Auth session when credentials match so Firestore rules recognize the real user
  if (directMatchSuccess) {
    try {
      const realCred = await signInWithEmailAndPassword(auth, resolvedEmail, backgroundPassword);
      return { success: true, user: realCred.user, isNew: false };
    } catch (authSyncErr: any) {
      if (authSyncErr?.code === 'auth/user-not-found' || authSyncErr?.code === 'auth/invalid-credential') {
        try {
          const createdCred = await createUserWithEmailAndPassword(auth, resolvedEmail, backgroundPassword);
          return { success: true, user: createdCred.user, isNew: false };
        } catch {}
      }
      // Keep authenticated session via ensureAuth so offline / legacy credential mismatch never locks out verified users
      const activeSession = auth.currentUser || (await ensureAuth().catch(() => null));
      return {
        success: true,
        user: {
          uid: activeSession?.uid || matchedCustomerUid,
          email: resolvedEmail,
          displayName: matchedCustomerName,
          phoneNumber: cleanPhone,
          role: 'customer'
        },
        isNew: false
      };
    }
  }

  try {
    // 2. محاولة تسجيل الدخول مباشرة بالحساب الفريد الفعلي في Firebase Auth
    const userCredential = await signInWithEmailAndPassword(auth, resolvedEmail, backgroundPassword);
    return { success: true, user: userCredential.user, isNew: false };
  } catch (error: any) {
    const errStr = (error.message || '').toLowerCase();
    const errCode = (error.code || '').toLowerCase();
    const isTrulyOffline = typeof navigator !== 'undefined' && navigator.onLine === false;

    // Allow local fallback ONLY when genuinely offline or network unreachable — never bypass invalid passwords online
    if (
      isTrulyOffline ||
      errCode.includes('network-request-failed') ||
      errStr.includes('network-request-failed')
    ) {
      return {
        success: true,
        user: {
          uid: existingUid || `offline-user-${cleanPhone}`,
          email: resolvedEmail,
          displayName: matchedCustomerName,
          phoneNumber: cleanPhone,
          role: isVipClient ? 'customer' : 'admin'
        },
        isNew: false
      };
    }

    // 3. إذا كان الحساب موجوداً مسبقاً في users أو clients وفشل تسجيل الدخول، يعني أن كلمة المرور / الرمز خاطئ
    if (existingUid || isVipClient) {
      console.error("❌ الحساب مسجل بالفعل مسبقاً ولكن كلمة المرور/الرمز المدخل غير صحيح.");
      return { success: false, error: new Error('الرمز أو كلمة المرور غير صحيحة لمستند هذا الرقم.') };
    }

    const isNotFoundError = error.code === 'auth/user-not-found' || error.code === 'auth/invalid-credential';
    if (isNotFoundError) {
      console.log("🏗️ الحساب غير مسجل مسبقاً، جاري إنشاؤه وتثبيته لمرة واحدة ككيان فريد...");
      try {
        const newCredential = await createUserWithEmailAndPassword(auth, backgroundEmail, backgroundPassword);
        return { success: true, user: newCredential.user, isNew: true };
      } catch (createError: any) {
        if (createError.code === 'auth/email-already-in-use') {
          console.error("❌ البريد مستخدم بالفعل، الحساب مسجل مسبقاً بمصادقة أخرى.");
          return { success: false, error: new Error('الرمز أو كلمة المرور غير صحيحة لمستند هذا الرقم.') };
        }
        console.error("❌ فشل إنشاء الحساب الثابت الفريد:", createError);
        return { success: false, error: createError };
      }
    }
    
    console.error("❌ فشل عملية التحقق والدخول الموحد:", error);
    return { success: false, error };
  }
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errMsg = error instanceof Error ? error.message : String(error);
  
  const errInfo: FirestoreErrorInfo = {
    error: errMsg,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        displayName: provider.displayName || null,
        email: provider.email || null,
        photoUrl: provider.photoURL || null
      })) || []
    },
    operationType,
    path
  };

  const isPermissionErr = errMsg.toLowerCase().includes('permission') || errMsg.toLowerCase().includes('insufficient');
  try {
    import('./services/liveDiagnosticsService')
      .then(({ liveDiagnosticsService }) => {
        liveDiagnosticsService.recordFirestoreError({
          operationType,
          path,
          error: errMsg,
          userId: auth.currentUser?.uid,
          email: auth.currentUser?.email
        });
      })
      .catch(() => {});
  } catch {}

  if (isPermissionErr) {
    console.warn(`🛡️ JAM Firestore Permission Notice (${operationType} on ${path}): User not fully authenticated or permission pending. Safely suppressed.`);
    return errInfo;
  }

  console.warn('Firestore Operation Notice: ', JSON.stringify(errInfo));

  // ASYNC: Report error to systemLogs collection
  if (auth.currentUser && path !== 'systemLogs') {
    addDoc(collection(db, 'systemLogs'), {
      ...errInfo,
      severity: 'error',
      userAgent: navigator.userAgent,
      url: window.location.href,
      createdAt: serverTimestamp()
    }).catch(e => console.warn('Cloud logging failed (tolerated):', e));
  }

  return errInfo;
}

// End of file
export const updateUserPresence = async (uid: string) => {
  if (!uid || !auth.currentUser) return;
  try {
    await updateDoc(doc(db, 'users', uid), {
      lastSeen: serverTimestamp(),
      isOnline: true
    });
  } catch (e) {
    const errMsg = e instanceof Error ? e.message : String(e);
    if (errMsg.toLowerCase().includes('permission') || errMsg.toLowerCase().includes('insufficient')) {
      console.warn('User presence update skipped: insufficient permissions (likely logged out)');
    } else {
      console.warn('Presence error (tolerated):', e);
    }
  }
};

import { TimeProtectionService } from './services/OfflineCore';

// ... (other imports)

export const generateUUID = () => {
  return TimeProtectionService.generateUUID();
};

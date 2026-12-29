/**
 * 🔐 EncryptedContactsChatService.ts
 * =========================================================================
 * Store pro — Isolated End-to-End Encrypted Customer-to-Customer Messaging
 * =========================================================================
 * Security & Isolation Architecture:
 * 1. Privacy-preserving contact discovery:
 *    - Raw phone numbers from the user's phonebook are NEVER uploaded publicly.
 *    - Phones are normalized via `normalizePhoneNumber` and hashed locally with SHA-256.
 *    - Only registered Store pro users publish their public ECDH key under
 *      `storepro_contact_directory/{phoneHash}` (`allow get` only; `allow list: false`).
 * 2. Strict Per-User Contact Isolation:
 *    - Each user's matched contacts are stored exclusively under
 *      `users/{uid}/private_contacts/{contactPhoneHash}` (owner-only Firestore rules).
 * 3. Strict Per-Chat End-to-End Encryption (ECDH P-256 + AES-256-GCM):
 *    - Every user generates an ECDH P-256 keypair.
 *    - Private JWK is wrapped locally with AES-256-GCM (PBKDF2-SHA256) and backed up
 *      exclusively under `users/{uid}/private_keys/e2ee_v1` (owner-only).
 *    - Every 1-on-1 chat `storepro_private_chats/{chatId}` (strictly 2 participants)
 *      derives a UNIQUE AES-256-GCM key via ECDH(myPrivate, peerPublic) + SHA-256(shared || chatId).
 *    - Firestore ONLY ever stores `{ ciphertext, iv, alg, keyFingerprint }` — NEVER plaintext.
 * 4. Real-Time Online Presence + Delivered (✓✓) + Read (✓✓) Receipts:
 *    - Heartbeat updates `storepro_presence/{uid}` every 25 seconds & clears on unmount/offline.
 *    - Incoming messages auto-upgrade `'sent' -> 'delivered'` when recipient is online,
 *      and `'delivered' -> 'read'` when the recipient opens the isolated chat room.
 */

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';
import { normalizePhoneNumber } from '../utils/phoneNormalizer';
import { DevicePermissionsService } from './DevicePermissionsService';
import { unifiedNotificationService } from './UnifiedNotificationService';

export interface StoreProContactDirectoryEntry {
  uid: string;
  phoneHash: string;
  displayName: string;
  publicKeyJwk: JsonWebKey;
  keyFingerprint: string;
  isOnline?: boolean;
  lastSeenMs?: number;
  updatedAt?: any;
}

export interface PrivateMatchedContact {
  phoneHash: string;
  peerUid: string;
  localContactName: string;
  registeredDisplayName: string;
  maskedPhone: string;
  peerPublicKeyJwk: JsonWebKey;
  peerKeyFingerprint: string;
  chatId: string;
  syncedAt?: any;
}

export interface PeerPresenceState {
  uid: string;
  isOnline: boolean;
  lastSeenMs: number;
}

export interface IsolatedPrivateChatRoom {
  chatId: string;
  participants: [string, string];
  participantNames: Record<string, string>;
  participantPublicKeys: Record<string, JsonWebKey>;
  participantFingerprints?: Record<string, string>;
  lastMessageCiphertext?: string;
  lastMessageIv?: string;
  lastMessagePreviewDecrypted?: string;
  lastSenderUid?: string;
  lastMessageStatus?: 'sent' | 'delivered' | 'read';
  lastMessageAtMs: number;
  unreadCount: number;
}

export interface DecryptedChatMessage {
  id: string;
  chatId: string;
  senderUid: string;
  recipientUid: string;
  text: string;
  decryptionFailed?: boolean;
  status: 'sent' | 'delivered' | 'read';
  createdAtMs: number;
  deliveredAtMs?: number;
  readAtMs?: number;
  keyFingerprint?: string;
}

const LOCAL_KEYPAIR_PREFIX = 'storepro_e2ee_keypair_v1_';
const ONLINE_WINDOW_MS = 65_000;

function sanitizePublicJwk(jwk: JsonWebKey): JsonWebKey {
  return {
    kty: String(jwk?.kty || 'EC'),
    crv: String(jwk?.crv || 'P-256'),
    x: String(jwk?.x || ''),
    y: String(jwk?.y || ''),
  };
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function maskPhoneForDisplay(rawPhone: string): string {
  const norm = normalizePhoneNumber(rawPhone);
  if (norm.length <= 4) return '••••';
  return `${norm.slice(0, 2)}••••${norm.slice(-3)}`;
}

export async function hashNormalizedPhone(rawPhone: string): Promise<string> {
  const norm = normalizePhoneNumber(rawPhone);
  if (!norm) return '';
  const data = new TextEncoder().encode(`storepro_v1_phone:${norm}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export function buildIsolatedChatId(uidA: string, uidB: string): string {
  const sorted = [String(uidA || '').trim(), String(uidB || '').trim()].sort();
  return `spchat_${sorted[0]}__${sorted[1]}`;
}

export async function computePublicKeyFingerprint(jwk: JsonWebKey): Promise<string> {
  const clean = sanitizePublicJwk(jwk);
  const canonical = JSON.stringify({ crv: clean.crv, kty: clean.kty, x: clean.x, y: clean.y });
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  const hex = bytesToHex(new Uint8Array(digest)).toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
}

class EncryptedContactsChatServiceClass {
  private cachedKeyPairs = new Map<
    string,
    { privateKey: CryptoKey; publicKeyJwk: JsonWebKey; fingerprint: string }
  >();
  private derivedChatKeys = new Map<string, CryptoKey>();
  private presenceTimer: number | null = null;
  private activePresenceUid: string | null = null;
  private activePresencePhoneHash: string | null = null;
  private initializedDirectoryHashes = new Set<string>();

  private async deriveKeyWrapper(uid: string, normalizedPhone: string, saltBytes: Uint8Array): Promise<CryptoKey> {
    const secretMaterial = new TextEncoder().encode(`storepro_e2ee_wrap_v1:${uid}:${normalizedPhone}`);
    const baseKey = await crypto.subtle.importKey('raw', secretMaterial, 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: 100_000,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  /**
   * Ensures the current Store pro user has a persistent ECDH P-256 identity keypair,
   * backs up the encrypted private key strictly in `users/{uid}/private_keys/e2ee_v1`,
   * and registers their hashed phone + public key in `storepro_contact_directory/{phoneHash}`.
   */
  public async ensureIdentityAndDirectory(params: {
    uid: string;
    phone: string;
    displayName: string;
  }): Promise<{
    uid: string;
    phoneHash: string;
    publicKeyJwk: JsonWebKey;
    fingerprint: string;
  }> {
    const uid = String(params.uid || '').trim();
    const normPhone = normalizePhoneNumber(params.phone);
    if (!uid || !normPhone) {
      throw new Error('بيانات الحساب أو رقم الهاتف غير مكتملة لتفعيل التشفير.');
    }

    const phoneHash = await hashNormalizedPhone(normPhone);
    let identity = this.cachedKeyPairs.get(uid);

    if (!identity) {
      const localStorageKey = `${LOCAL_KEYPAIR_PREFIX}${uid}`;
      let privateJwk: JsonWebKey | null = null;
      let publicJwk: JsonWebKey | null = null;

      // 1. Try local device keypair cache first
      try {
        const rawLocal = localStorage.getItem(localStorageKey);
        if (rawLocal) {
          const parsed = JSON.parse(rawLocal);
          if (parsed?.privateJwk && parsed?.publicJwk) {
            privateJwk = parsed.privateJwk;
            publicJwk = sanitizePublicJwk(parsed.publicJwk);
          }
        }
      } catch {}

      // 2. Try owner-only wrapped key backup in Firestore `users/{uid}/private_keys/e2ee_v1`
      if (!privateJwk || !publicJwk) {
        try {
          const keySnap = await getDoc(doc(db, 'users', uid, 'private_keys', 'e2ee_v1'));
          if (keySnap.exists()) {
            const kData = keySnap.data() as any;
            if (kData?.wrappedPrivateKey && kData?.iv && kData?.salt && kData?.publicKeyJwk) {
              const saltBytes = base64ToBytes(kData.salt);
              const ivBytes = base64ToBytes(kData.iv);
              const cipherBytes = base64ToBytes(kData.wrappedPrivateKey);
              const wrapper = await this.deriveKeyWrapper(uid, normPhone, saltBytes);
              const plainBuf = await crypto.subtle.decrypt(
                { name: 'AES-GCM', iv: ivBytes },
                wrapper,
                cipherBytes
              );
              privateJwk = JSON.parse(new TextDecoder().decode(plainBuf));
              publicJwk = sanitizePublicJwk(kData.publicKeyJwk);
              try {
                localStorage.setItem(localStorageKey, JSON.stringify({ privateJwk, publicJwk }));
              } catch {}
            }
          }
        } catch (err) {
          console.warn('[E2EE] Wrapped key restore skipped, generating fresh keypair:', err);
        }
      }

      // 3. Generate brand-new ECDH P-256 keypair if none exists
      if (!privateJwk || !publicJwk) {
        const generated = await crypto.subtle.generateKey(
          { name: 'ECDH', namedCurve: 'P-256' },
          true,
          ['deriveBits']
        );
        privateJwk = await crypto.subtle.exportKey('jwk', generated.privateKey);
        publicJwk = sanitizePublicJwk(await crypto.subtle.exportKey('jwk', generated.publicKey));

        try {
          localStorage.setItem(localStorageKey, JSON.stringify({ privateJwk, publicJwk }));
        } catch {}

        // Encrypt private JWK before saving to owner-only Firestore vault
        const saltBytes = crypto.getRandomValues(new Uint8Array(16));
        const ivBytes = crypto.getRandomValues(new Uint8Array(12));
        const wrapper = await this.deriveKeyWrapper(uid, normPhone, saltBytes);
        const wrappedBuf = await crypto.subtle.encrypt(
          { name: 'AES-GCM', iv: ivBytes },
          wrapper,
          new TextEncoder().encode(JSON.stringify(privateJwk))
        );

        await setDoc(
          doc(db, 'users', uid, 'private_keys', 'e2ee_v1'),
          {
            alg: 'ECDH-P256-WRAPPED-AES-256-GCM',
            publicKeyJwk: publicJwk,
            wrappedPrivateKey: bytesToBase64(new Uint8Array(wrappedBuf)),
            iv: bytesToBase64(ivBytes),
            salt: bytesToBase64(saltBytes),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      }

      const privateKey = await crypto.subtle.importKey(
        'jwk',
        privateJwk,
        { name: 'ECDH', namedCurve: 'P-256' },
        false,
        ['deriveBits']
      );
      const fingerprint = await computePublicKeyFingerprint(publicJwk);
      identity = { privateKey, publicKeyJwk: sanitizePublicJwk(publicJwk), fingerprint };
      this.cachedKeyPairs.set(uid, identity);
    }

    // Publish complete public directory record keyed strictly by SHA-256 phoneHash (NO raw phone number!)
    await setDoc(
      doc(db, 'storepro_contact_directory', phoneHash),
      {
        uid,
        phoneHash,
        displayName: String(params.displayName || '').trim() || 'مستخدم Store pro',
        publicKeyJwk: sanitizePublicJwk(identity.publicKeyJwk),
        keyFingerprint: identity.fingerprint,
        isOnline: true,
        lastSeenMs: Date.now(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    this.initializedDirectoryHashes.add(phoneHash);

    return {
      uid,
      phoneHash,
      publicKeyJwk: identity.publicKeyJwk,
      fingerprint: identity.fingerprint,
    };
  }

  /**
   * Derives a unique AES-256-GCM session key strictly isolated to this chatId & peer key.
   */
  private async deriveChatAesKey(
    myUid: string,
    chatId: string,
    peerPublicKeyJwk: JsonWebKey
  ): Promise<CryptoKey> {
    const cleanPeer = sanitizePublicJwk(peerPublicKeyJwk);
    const cacheKey = `${myUid}:${chatId}:${cleanPeer.x || ''}:${cleanPeer.y || ''}`;
    const cached = this.derivedChatKeys.get(cacheKey);
    if (cached) return cached;

    const myIdentity = this.cachedKeyPairs.get(myUid);
    if (!myIdentity) {
      throw new Error('لم يتم تهيئة مفتاح التشفير الخاص بهذا الحساب.');
    }

    const peerPubKey = await crypto.subtle.importKey(
      'jwk',
      { kty: 'EC', crv: 'P-256', x: cleanPeer.x, y: cleanPeer.y, ext: true },
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      []
    );

    const sharedBits = await crypto.subtle.deriveBits(
      { name: 'ECDH', public: peerPubKey },
      myIdentity.privateKey,
      256
    );

    const sharedBytes = new Uint8Array(sharedBits);
    const contextBytes = new TextEncoder().encode(`|storepro_isolated_chat_v1|${chatId}`);
    const combined = new Uint8Array(sharedBytes.length + contextBytes.length);
    combined.set(sharedBytes, 0);
    combined.set(contextBytes, sharedBytes.length);

    const keyHash = await crypto.subtle.digest('SHA-256', combined);
    const aesKey = await crypto.subtle.importKey(
      'raw',
      keyHash,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );

    this.derivedChatKeys.set(cacheKey, aesKey);
    return aesKey;
  }

  public async encryptMessageText(
    myUid: string,
    chatId: string,
    peerPublicKeyJwk: JsonWebKey,
    plaintext: string
  ): Promise<{ ciphertext: string; iv: string; alg: string; keyFingerprint: string }> {
    const aesKey = await this.deriveChatAesKey(myUid, chatId, peerPublicKeyJwk);
    const ivBytes = crypto.getRandomValues(new Uint8Array(12));
    const plainBytes = new TextEncoder().encode(plaintext);
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: ivBytes }, aesKey, plainBytes);
    const fingerprint = await computePublicKeyFingerprint(peerPublicKeyJwk);
    return {
      ciphertext: bytesToBase64(new Uint8Array(cipherBuf)),
      iv: bytesToBase64(ivBytes),
      alg: 'ECDH-P256-AES-256-GCM',
      keyFingerprint: fingerprint,
    };
  }

  public async decryptMessageText(
    myUid: string,
    chatId: string,
    peerPublicKeyJwk: JsonWebKey | undefined,
    ciphertext: string,
    iv: string
  ): Promise<{ text: string; failed: boolean }> {
    if (!peerPublicKeyJwk || !ciphertext || !iv) {
      return { text: '🔒 رسالة مشفرة (مفتاح الفك غير متاح حالياً)', failed: true };
    }
    try {
      const aesKey = await this.deriveChatAesKey(myUid, chatId, peerPublicKeyJwk);
      const plainBuf = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: base64ToBytes(iv) },
        aesKey,
        base64ToBytes(ciphertext)
      );
      return { text: new TextDecoder().decode(plainBuf), failed: false };
    } catch {
      return { text: '🔒 تعذر فك تشفير الرسالة (تم تحديث مفتاح الأمان)', failed: true };
    }
  }

  // =========================================================================
  // 2. Real-Time Presence Heartbeat (Online / Last Seen)
  // =========================================================================
  public startPresenceHeartbeat(uid: string, phone: string): void {
    const cleanUid = String(uid || '').trim();
    if (!cleanUid) return;
    this.stopPresenceHeartbeat(false);
    this.activePresenceUid = cleanUid;

    const pushHeartbeat = async (online: boolean) => {
      try {
        const now = Date.now();
        await setDoc(
          doc(db, 'storepro_presence', cleanUid),
          {
            uid: cleanUid,
            isOnline: online,
            lastSeenMs: now,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );

        if (!this.activePresencePhoneHash && phone) {
          this.activePresencePhoneHash = await hashNormalizedPhone(phone);
        }
        // Only update presence fields on directory doc if full identity was already registered
        if (this.activePresencePhoneHash && this.initializedDirectoryHashes.has(this.activePresencePhoneHash)) {
          await setDoc(
            doc(db, 'storepro_contact_directory', this.activePresencePhoneHash),
            {
              isOnline: online,
              lastSeenMs: now,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          ).catch(() => {});
        }
      } catch {}
    };

    pushHeartbeat(true);
    this.presenceTimer = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        pushHeartbeat(true);
      }
    }, 30_000);

    const onVisChange = () => {
      pushHeartbeat(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisChange);
    (this as any)._visListener = onVisChange;
  }

  public stopPresenceHeartbeat(markOffline: boolean = true): void {
    if (this.presenceTimer !== null) {
      window.clearInterval(this.presenceTimer);
      this.presenceTimer = null;
    }
    if ((this as any)._visListener) {
      document.removeEventListener('visibilitychange', (this as any)._visListener);
      (this as any)._visListener = null;
    }
    const uid = this.activePresenceUid;
    const hash = this.activePresencePhoneHash;
    if (markOffline && uid) {
      const now = Date.now();
      setDoc(
        doc(db, 'storepro_presence', uid),
        { uid, isOnline: false, lastSeenMs: now, updatedAt: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
      if (hash && this.initializedDirectoryHashes.has(hash)) {
        setDoc(
          doc(db, 'storepro_contact_directory', hash),
          { isOnline: false, lastSeenMs: now, updatedAt: serverTimestamp() },
          { merge: true }
        ).catch(() => {});
      }
    }
    this.activePresenceUid = null;
    this.activePresencePhoneHash = null;
  }

  public subscribeToPeerPresence(
    peerUid: string,
    cb: (presence: PeerPresenceState) => void
  ): Unsubscribe {
    const cleanPeer = String(peerUid || '').trim();
    if (!cleanPeer) return () => {};
    try {
      return onSnapshot(
        doc(db, 'storepro_presence', cleanPeer),
        (snap) => {
          if (!snap.exists()) {
            cb({ uid: cleanPeer, isOnline: false, lastSeenMs: 0 });
            return;
          }
          const d = snap.data() as any;
          const lastSeenMs = Number(d.lastSeenMs || 0);
          const isOnline = Boolean(d.isOnline) && Date.now() - lastSeenMs < ONLINE_WINDOW_MS;
          cb({ uid: cleanPeer, isOnline, lastSeenMs });
        },
        () => cb({ uid: cleanPeer, isOnline: false, lastSeenMs: 0 })
      );
    } catch {
      return () => {};
    }
  }

  // =========================================================================
  // 3. Privacy-Preserving Contact Sync (Device Phonebook -> Isolated Vault)
  // =========================================================================
  public async syncContactsFromDevice(params: {
    myUid: string;
    myPhone: string;
  }): Promise<{
    permissionStatus: 'granted' | 'denied' | 'unsupported';
    scannedCount: number;
    matchedCount: number;
    message: string;
  }> {
    const readRes = await DevicePermissionsService.readDeviceContacts();
    if (readRes.status !== 'granted') {
      return {
        permissionStatus: readRes.status,
        scannedCount: 0,
        matchedCount: 0,
        message: readRes.message || 'لم يتم منح صلاحية قراءة جهات الاتصال.',
      };
    }

    const myNorm = normalizePhoneNumber(params.myPhone);
    const uniqueByNorm = new Map<string, { name: string; phone: string }>();
    for (const c of readRes.contacts) {
      const norm = normalizePhoneNumber(c.phone);
      if (norm && norm.length >= 7 && norm !== myNorm && !uniqueByNorm.has(norm)) {
        uniqueByNorm.set(norm, { name: c.name || norm, phone: norm });
      }
    }

    const entries = Array.from(uniqueByNorm.values());
    let matchedCount = 0;

    const CHUNK_SIZE = 15;
    for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
      const slice = entries.slice(i, i + CHUNK_SIZE);
      await Promise.all(
        slice.map(async (entry) => {
          try {
            const phoneHash = await hashNormalizedPhone(entry.phone);
            if (!phoneHash) return;
            const dirSnap = await getDoc(doc(db, 'storepro_contact_directory', phoneHash));
            if (!dirSnap.exists()) return;
            const dirData = dirSnap.data() as StoreProContactDirectoryEntry;
            if (!dirData.uid || dirData.uid === params.myUid || !dirData.publicKeyJwk?.x || !dirData.publicKeyJwk?.y) return;

            const chatId = buildIsolatedChatId(params.myUid, dirData.uid);
            await setDoc(
              doc(db, 'users', params.myUid, 'private_contacts', phoneHash),
              {
                phoneHash,
                peerUid: dirData.uid,
                localContactName: entry.name,
                registeredDisplayName: dirData.displayName || entry.name,
                maskedPhone: maskPhoneForDisplay(entry.phone),
                peerPublicKeyJwk: sanitizePublicJwk(dirData.publicKeyJwk),
                peerKeyFingerprint: dirData.keyFingerprint || '',
                chatId,
                syncedAt: serverTimestamp(),
              },
              { merge: true }
            );
            matchedCount++;
          } catch {}
        })
      );
    }

    return {
      permissionStatus: 'granted',
      scannedCount: entries.length,
      matchedCount,
      message:
        matchedCount > 0
          ? `تم فحص ${entries.length} جهة اتصال والعثور على ${matchedCount} شخص مسجل في تطبيق Store pro.`
          : `تم فحص ${entries.length} جهة اتصال ولم يُعثر بعد على أرقام مسجلة في Store pro — يمكنك أيضاً إضافة رقم مباشرة.`,
    };
  }

  /**
   * Manually look up and add a single contact by phone number (privacy-preserving SHA-256 lookup).
   */
  public async addContactByPhone(params: {
    myUid: string;
    myPhone: string;
    targetPhone: string;
    localNickname?: string;
  }): Promise<{ ok: boolean; contact?: PrivateMatchedContact; message: string }> {
    const cleanMyUid = String(params.myUid || '').trim();
    const normTarget = normalizePhoneNumber(params.targetPhone);
    const normMe = normalizePhoneNumber(params.myPhone);
    if (!cleanMyUid) {
      return { ok: false, message: 'يرجى تسجيل الدخول في تطبيق Store pro أولاً.' };
    }
    if (!normTarget || normTarget.length < 7) {
      return { ok: false, message: 'يرجى إدخال رقم هاتف صحيح.' };
    }
    if (normTarget === normMe) {
      return { ok: false, message: 'لا يمكنك مراسلة رقمك الشخصي.' };
    }

    const phoneHash = await hashNormalizedPhone(normTarget);
    const dirSnap = await getDoc(doc(db, 'storepro_contact_directory', phoneHash));
    if (!dirSnap.exists()) {
      // Check if user exists in `users/{normTarget}` so we can give an accurate message
      let hasRegisteredAccount = false;
      try {
        const userSnap = await getDoc(doc(db, 'users', normTarget));
        if (userSnap.exists()) hasRegisteredAccount = true;
      } catch {}
      return {
        ok: false,
        message: hasRegisteredAccount
          ? 'هذا الرقم لديه حساب لكنه لم يفتح تطبيق Store pro بعد ليتم توليد مفتاح التشفير الخاص به تلقائياً.'
          : 'هذا الرقم غير مسجل في تطبيق Store pro بعد.',
      };
    }

    const dirData = dirSnap.data() as StoreProContactDirectoryEntry;
    if (!dirData.uid || dirData.uid === cleanMyUid || !dirData.publicKeyJwk?.x || !dirData.publicKeyJwk?.y) {
      return {
        ok: false,
        message: 'لم يكتمل تفعيل مفتاح التشفير لهذا الرقم بعد — سيُفعّل تلقائياً فور فتح صاحبه لتطبيق Store pro.',
      };
    }

    const chatId = buildIsolatedChatId(cleanMyUid, dirData.uid);
    const contactRecord: PrivateMatchedContact = {
      phoneHash,
      peerUid: dirData.uid,
      localContactName: params.localNickname?.trim() || dirData.displayName || maskPhoneForDisplay(normTarget),
      registeredDisplayName: dirData.displayName || 'مستخدم Store pro',
      maskedPhone: maskPhoneForDisplay(normTarget),
      peerPublicKeyJwk: sanitizePublicJwk(dirData.publicKeyJwk),
      peerKeyFingerprint: dirData.keyFingerprint || '',
      chatId,
    };

    await setDoc(
      doc(db, 'users', cleanMyUid, 'private_contacts', phoneHash),
      { ...contactRecord, syncedAt: serverTimestamp() },
      { merge: true }
    );

    return {
      ok: true,
      contact: contactRecord,
      message: `تمت إضافة «${contactRecord.localContactName}» إلى جهات اتصالك المعزولة بنجاح.`,
    };
  }

  public async removePrivateContact(myUid: string, phoneHash: string): Promise<void> {
    const cleanUid = String(myUid || '').trim();
    if (!cleanUid || !phoneHash) return;
    await deleteDoc(doc(db, 'users', cleanUid, 'private_contacts', phoneHash));
  }

  public subscribeToMyPrivateContacts(
    myUid: string,
    cb: (contacts: PrivateMatchedContact[]) => void
  ): Unsubscribe {
    const cleanUid = String(myUid || '').trim();
    if (!cleanUid) return () => {};
    try {
      return onSnapshot(
        collection(db, 'users', cleanUid, 'private_contacts'),
        (snap) => {
          const list: PrivateMatchedContact[] = snap.docs
            .map((d) => d.data() as PrivateMatchedContact)
            .filter((c) => Boolean(c && c.peerUid && c.phoneHash));
          list.sort((a, b) => String(a.localContactName || '').localeCompare(String(b.localContactName || ''), 'ar'));
          cb(list);
        },
        () => cb([])
      );
    } catch {
      return () => {};
    }
  }

  // =========================================================================
  // 4. Isolated 1-on-1 Encrypted Chat Rooms & Real-Time Delivery/Read Receipts
  // =========================================================================
  public async openOrCreateIsolatedChat(params: {
    myUid: string;
    myDisplayName: string;
    myPublicKeyJwk: JsonWebKey;
    myFingerprint: string;
    peerUid: string;
    peerDisplayName: string;
    peerPublicKeyJwk: JsonWebKey;
    peerFingerprint: string;
  }): Promise<string> {
    const myUid = String(params.myUid || '').trim();
    const peerUid = String(params.peerUid || '').trim();
    if (!myUid || !peerUid) throw new Error('معرفات أطراف المحادثة غير مكتملة.');

    const chatId = buildIsolatedChatId(myUid, peerUid);
    const participants = [myUid, peerUid].sort() as [string, string];
    const chatRef = doc(db, 'storepro_private_chats', chatId);
    const existing = await getDoc(chatRef);

    const myCleanJwk = sanitizePublicJwk(params.myPublicKeyJwk);
    const peerCleanJwk = sanitizePublicJwk(params.peerPublicKeyJwk);

    if (!existing.exists()) {
      await setDoc(chatRef, {
        chatId,
        participants,
        participantNames: {
          [myUid]: params.myDisplayName || 'مستخدم Store pro',
          [peerUid]: params.peerDisplayName || 'مستخدم Store pro',
        },
        participantPublicKeys: {
          [myUid]: myCleanJwk,
          [peerUid]: peerCleanJwk,
        },
        participantFingerprints: {
          [myUid]: params.myFingerprint || '',
          [peerUid]: params.peerFingerprint || '',
        },
        unreadCounts: {
          [myUid]: 0,
          [peerUid]: 0,
        },
        createdAt: serverTimestamp(),
        lastMessageAt: serverTimestamp(),
        lastMessageAtMs: Date.now(),
      });
    } else {
      await updateDoc(chatRef, {
        [`participantNames.${myUid}`]: params.myDisplayName || 'مستخدم Store pro',
        [`participantPublicKeys.${myUid}`]: myCleanJwk,
        [`participantFingerprints.${myUid}`]: params.myFingerprint || '',
      }).catch(() => {});
    }

    return chatId;
  }

  /**
   * SINGLE UNIFIED listener for both Chat Rooms list AND Incoming Delivery Receipts.
   * Eliminates duplicate concurrent `array-contains` listeners on `storepro_private_chats`
   * which previously triggered Firestore Web SDK 12.11.0 `INTERNAL ASSERTION FAILED (ID: b815)`.
   */
  public subscribeToMyPrivateChatsAndReceipts(
    myUid: string,
    activeOpenChatIdRef: { current: string | null },
    cb: (rooms: IsolatedPrivateChatRoom[]) => void
  ): Unsubscribe {
    const cleanUid = String(myUid || '').trim();
    if (!cleanUid) {
      cb([]);
      return () => {};
    }

    const seenRoomTimestamps = new Map<string, number>();
    let initialized = false;
    let disposed = false;

    const processDocs = async (docs: any[]) => {
      if (disposed) return;
      const rooms: IsolatedPrivateChatRoom[] = [];
      const pendingDeliveries: Array<{ chatId: string; lastMessageId?: string }> = [];

      for (const d of docs) {
        const data = d.data() as any;
        if (!data || !Array.isArray(data.participants) || data.participants.length !== 2) continue;
        const peerUid = data.participants.find((u: string) => u && u !== cleanUid) || '';
        if (!peerUid) continue;
        const peerPubKey = data.participantPublicKeys?.[peerUid] as JsonWebKey | undefined;

        let lastPreview = '';
        if (data.lastMessageCiphertext && data.lastMessageIv && peerPubKey) {
          const dec = await this.decryptMessageText(
            cleanUid,
            d.id,
            peerPubKey,
            String(data.lastMessageCiphertext),
            String(data.lastMessageIv)
          );
          lastPreview = dec.text;
        }

        const tsMs =
          typeof data.lastMessageAtMs === 'number'
            ? data.lastMessageAtMs
            : data.lastMessageAt instanceof Timestamp
            ? data.lastMessageAt.toMillis()
            : 0;

        // Track incoming delivery receipts & notification outside the Firestore sync loop
        const prevMs = seenRoomTimestamps.get(d.id) || 0;
        seenRoomTimestamps.set(d.id, tsMs);
        const isFromPeer = Boolean(data.lastSenderUid && data.lastSenderUid !== cleanUid);
        const isOpenNow = activeOpenChatIdRef.current === d.id;

        if (isFromPeer && data.lastMessageStatus === 'sent' && !isOpenNow) {
          pendingDeliveries.push({
            chatId: d.id,
            lastMessageId: data.lastMessageId ? String(data.lastMessageId) : undefined,
          });
        }

        if (initialized && isFromPeer && tsMs > prevMs && !isOpenNow) {
          const senderName = data.participantNames?.[data.lastSenderUid] || 'جهة اتصال في Store pro';
          unifiedNotificationService
            .deliverLocalNotification({
              id: `spchat_${d.id}_${tsMs}`,
              channelId: 'ch_customer_private_chat',
              title: `رسالة مشفرة جديدة من ${senderName} 🔐`,
              message: 'لديك رسالة خاصة محمية بتشفير طرف لطرف — اضغط لفتح الدردشة المعزولة.',
              targetApp: 'store_pro',
              explicitCurrentApp: 'store_pro',
            })
            .catch(() => {});
        }

        rooms.push({
          chatId: d.id,
          participants: data.participants,
          participantNames: data.participantNames || {},
          participantPublicKeys: data.participantPublicKeys || {},
          participantFingerprints: data.participantFingerprints || {},
          lastMessageCiphertext: data.lastMessageCiphertext,
          lastMessageIv: data.lastMessageIv,
          lastMessagePreviewDecrypted: lastPreview,
          lastSenderUid: data.lastSenderUid,
          lastMessageStatus: data.lastMessageStatus,
          lastMessageAtMs: tsMs,
          unreadCount: Number(data.unreadCounts?.[cleanUid] || 0),
        });
      }

      initialized = true;
      rooms.sort((a, b) => b.lastMessageAtMs - a.lastMessageAtMs);
      if (!disposed) cb(rooms);

      // Defer receipt updates outside the onSnapshot tick to keep Firestore state machine clean
      if (pendingDeliveries.length > 0 && !disposed) {
        window.setTimeout(() => {
          if (disposed) return;
          for (const item of pendingDeliveries) {
            updateDoc(doc(db, 'storepro_private_chats', item.chatId), {
              lastMessageStatus: 'delivered',
            }).catch(() => {});
            if (item.lastMessageId) {
              updateDoc(
                doc(db, 'storepro_private_chats', item.chatId, 'messages', item.lastMessageId),
                { status: 'delivered', deliveredAtMs: Date.now() }
              ).catch(() => {});
            }
          }
        }, 180);
      }
    };

    const q = query(
      collection(db, 'storepro_private_chats'),
      where('participants', 'array-contains', cleanUid),
      limit(50)
    );

    let unsub: Unsubscribe = () => {};
    try {
      unsub = onSnapshot(
        q,
        (snap) => {
          processDocs(snap.docs).catch(() => {});
        },
        async () => {
          // Graceful fallback to one-time query if real-time listener hits cache contention
          try {
            const fallbackSnap = await getDocs(q);
            await processDocs(fallbackSnap.docs);
          } catch {
            if (!disposed) cb([]);
          }
        }
      );
    } catch {
      getDocs(q)
        .then((snap) => processDocs(snap.docs))
        .catch(() => {
          if (!disposed) cb([]);
        });
    }

    return () => {
      disposed = true;
      try {
        unsub();
      } catch {}
    };
  }

  public subscribeToMyPrivateChats(
    myUid: string,
    cb: (rooms: IsolatedPrivateChatRoom[]) => void
  ): Unsubscribe {
    return this.subscribeToMyPrivateChatsAndReceipts(myUid, { current: null }, cb);
  }

  public subscribeToIsolatedChatMessages(params: {
    chatId: string;
    myUid: string;
    peerPublicKeyJwk: JsonWebKey;
    onMessages: (messages: DecryptedChatMessage[]) => void;
  }): Unsubscribe {
    const cleanChatId = String(params.chatId || '').trim();
    const cleanMyUid = String(params.myUid || '').trim();
    if (!cleanChatId || !cleanMyUid) {
      params.onMessages([]);
      return () => {};
    }

    let disposed = false;
    const q = query(
      collection(db, 'storepro_private_chats', cleanChatId, 'messages'),
      orderBy('createdAtMs', 'asc'),
      limit(150)
    );

    const handleSnap = async (docs: any[]) => {
      if (disposed) return;
      const decryptedList: DecryptedChatMessage[] = [];
      const pendingReadIds: string[] = [];

      for (const d of docs) {
        const data = d.data() as any;
        if (!data) continue;
        const dec = await this.decryptMessageText(
          cleanMyUid,
          cleanChatId,
          params.peerPublicKeyJwk,
          String(data.ciphertext || ''),
          String(data.iv || '')
        );

        const status: 'sent' | 'delivered' | 'read' =
          data.status === 'read'
            ? 'read'
            : data.status === 'delivered'
            ? 'delivered'
            : 'sent';

        if (data.senderUid !== cleanMyUid && status !== 'read') {
          pendingReadIds.push(d.id);
        }

        decryptedList.push({
          id: d.id,
          chatId: cleanChatId,
          senderUid: String(data.senderUid || ''),
          recipientUid: String(data.recipientUid || ''),
          text: dec.text,
          decryptionFailed: dec.failed,
          status,
          createdAtMs: Number(data.createdAtMs || Date.now()),
          deliveredAtMs: typeof data.deliveredAtMs === 'number' ? data.deliveredAtMs : undefined,
          readAtMs: typeof data.readAtMs === 'number' ? data.readAtMs : undefined,
          keyFingerprint: data.keyFingerprint,
        });
      }

      if (!disposed) params.onMessages(decryptedList);

      if (pendingReadIds.length > 0 && !disposed) {
        window.setTimeout(() => {
          if (disposed) return;
          const now = Date.now();
          pendingReadIds.forEach((msgId) => {
            updateDoc(doc(db, 'storepro_private_chats', cleanChatId, 'messages', msgId), {
              status: 'read',
              deliveredAtMs: now,
              readAtMs: now,
            }).catch(() => {});
          });
          updateDoc(doc(db, 'storepro_private_chats', cleanChatId), {
            [`unreadCounts.${cleanMyUid}`]: 0,
            lastMessageStatus: 'read',
          }).catch(() => {});
        }, 180);
      }
    };

    let unsub: Unsubscribe = () => {};
    try {
      unsub = onSnapshot(
        q,
        (snap) => {
          handleSnap(snap.docs).catch(() => {});
        },
        async () => {
          try {
            const fallbackSnap = await getDocs(q);
            await handleSnap(fallbackSnap.docs);
          } catch {
            if (!disposed) params.onMessages([]);
          }
        }
      );
    } catch {
      getDocs(q)
        .then((snap) => handleSnap(snap.docs))
        .catch(() => {
          if (!disposed) params.onMessages([]);
        });
    }

    return () => {
      disposed = true;
      try {
        unsub();
      } catch {}
    };
  }

  public async sendEncryptedMessage(params: {
    chatId: string;
    myUid: string;
    myDisplayName: string;
    peerUid: string;
    peerPublicKeyJwk: JsonWebKey;
    plaintext: string;
  }): Promise<void> {
    const clean = params.plaintext.trim();
    if (!clean) return;

    const encrypted = await this.encryptMessageText(
      params.myUid,
      params.chatId,
      params.peerPublicKeyJwk,
      clean
    );
    const now = Date.now();

    const msgRef = await addDoc(
      collection(db, 'storepro_private_chats', params.chatId, 'messages'),
      {
        chatId: params.chatId,
        senderUid: params.myUid,
        recipientUid: params.peerUid,
        ciphertext: encrypted.ciphertext,
        iv: encrypted.iv,
        alg: encrypted.alg,
        keyFingerprint: encrypted.keyFingerprint,
        status: 'sent',
        createdAt: serverTimestamp(),
        createdAtMs: now,
      }
    );

    await updateDoc(doc(db, 'storepro_private_chats', params.chatId), {
      lastMessageId: msgRef.id,
      lastMessageCiphertext: encrypted.ciphertext,
      lastMessageIv: encrypted.iv,
      lastSenderUid: params.myUid,
      lastMessageStatus: 'sent',
      lastMessageAt: serverTimestamp(),
      lastMessageAtMs: now,
      [`unreadCounts.${params.peerUid}`]: increment(1),
    });
  }
}

export const encryptedContactsChatService = new EncryptedContactsChatServiceClass();

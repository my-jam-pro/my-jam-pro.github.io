/**
 * 🛡️ attendanceCryptoService.ts
 * =========================================================================
 * JAM System Pro - Offline Cryptographic Rolling OTP Attendance Verification
 * =========================================================================
 * 
 * 1. TOTP-like Dynamic Rolling QR Code generated every 30 seconds on Host PC.
 * 2. 100% Offline Cryptographic Verification using HMAC-SHA256 (Web Crypto API).
 * 3. Strict 45-Second Time Validity Window to prevent screen photography theft.
 * 4. Anti-Replay Nonce Protection & Local Persistence in IndexedDB / LocalStorage.
 * 5. Automatic Synchronization to Firestore when network is available.
 */

import { collection, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { persistentStorageEngine } from './PersistentStorageEngine';
import { quotaGuardSyncService } from './quotaGuardSyncService';

const ATTENDANCE_MASTER_SALT = 'JAM_OFFLINE_ATTENDANCE_MASTER_SECRET_2026_ADEN_YEMEN';
const NONCE_CACHE_KEY_PREFIX = 'jam_used_attendance_nonces_';
const ATTENDANCE_RECORDS_KEY = 'jam_offline_attendance_records_v1';

export interface RollingPresenceToken {
  shopId: string;
  shopName: string;
  windowIndex: number; // Math.floor(Date.now() / 30000)
  timestamp: number;    // Epoch ms
  dateStr: string;      // YYYY-MM-DD
  nonce: string;        // Random 8-char hex
  signature: string;    // HMAC-SHA256 hex
  protocol: 'JAM_ROLLING_ATTENDANCE_V1';
}

export interface AttendanceVerificationResult {
  valid: boolean;
  reason?: string;
  token?: RollingPresenceToken;
  verifiedAt: string;
  latencySeconds?: number;
}

export interface OfflineAttendanceRecord {
  id: string;
  uid: string;
  userName: string;
  userRole?: string;
  shopId: string;
  shopName: string;
  date: string;
  checkInTime: string;
  checkInEpoch: number;
  status: 'present' | 'late';
  method: 'ROLLING_OTP_QR_OFFLINE';
  selfieSnapshot?: string;
  tokenSignature: string;
  tokenNonce: string;
  tokenTimestamp: number;
  synced: boolean;
  syncedAt?: string | null;
  clientCreatedAt: string;
}

class AttendanceCryptoService {
  /**
   * Derives or retrieves the shared secret key for the store
   * Computes a deterministic 256-bit key from shopId + master salt
   */
  public async getShopSecretKey(shopId: string): Promise<string> {
    const cleanShopId = (shopId || 'default_store').trim().toLowerCase();
    const customKey = localStorage.getItem(`jam_shop_attendance_secret_${cleanShopId}`);
    if (customKey) return customKey;

    // Derive deterministic HMAC-SHA256 key from cleanShopId and system salt
    const enc = new TextEncoder();
    const keyMaterial = enc.encode(`${cleanShopId}::${ATTENDANCE_MASTER_SALT}`);
    const hashBuffer = await crypto.subtle.digest('SHA-256', keyMaterial);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Generates a dynamic Rolling OTP Token for the Host PC (Host Mode)
   * Refreshes every 30 seconds
   */
  public async generateRollingPresenceToken(
    shopId: string,
    shopName: string = 'JAM System Store'
  ): Promise<RollingPresenceToken> {
    const cleanShopId = (shopId || 'default_store').trim().toLowerCase();
    const now = Date.now();
    const windowIndex = Math.floor(now / 30000); // 30-second epoch window
    const dateStr = new Date(now).toISOString().split('T')[0];
    
    // Generate random nonce
    const randomBytes = crypto.getRandomValues(new Uint8Array(4));
    const nonce = Array.from(randomBytes).map(b => b.toString(16).padStart(2, '0')).join('');

    // Shared Secret
    const secretKeyHex = await this.getShopSecretKey(cleanShopId);

    // Payload to sign: shopId + windowIndex + dateStr + nonce
    const payloadToSign = `${cleanShopId}::${windowIndex}::${dateStr}::${nonce}`;
    const signature = await this.computeHMAC(payloadToSign, secretKeyHex);

    return {
      shopId: cleanShopId,
      shopName,
      windowIndex,
      timestamp: now,
      dateStr,
      nonce,
      signature,
      protocol: 'JAM_ROLLING_ATTENDANCE_V1'
    };
  }

  /**
   * Encodes token to string for QR Code rendering
   */
  public serializeTokenForQR(token: RollingPresenceToken): string {
    return JSON.stringify(token);
  }

  /**
   * Verifies the scanned Rolling OTP QR Code on worker's device (Worker Mode)
   * Completely offline cryptographic validation
   */
  public async verifyRollingOTP(
    scannedText: string,
    expectedShopId: string
  ): Promise<AttendanceVerificationResult> {
    const verifiedAt = new Date().toISOString();
    const now = Date.now();
    const todayDateStr = new Date(now).toISOString().split('T')[0];
    const cleanExpectedShopId = (expectedShopId || 'default_store').trim().toLowerCase();

    let token: RollingPresenceToken;

    // 1. JSON Parse
    try {
      token = JSON.parse(scannedText);
    } catch {
      return {
        valid: false,
        reason: 'صيغة الباركود غير صالحة. تأكد من مسح باركود الحضور المباشر المعروض على شاشة المحل.',
        verifiedAt
      };
    }

    // 2. Protocol Validation
    if (token.protocol !== 'JAM_ROLLING_ATTENDANCE_V1') {
      return {
        valid: false,
        reason: 'الباركود الممسوح لا يتبع بروتوكول الحضور اللحظي المعتمد لـ JAM System Pro.',
        verifiedAt
      };
    }

    // 3. Shop ID Matching (Must belong to this exact store)
    const tokenShopId = (token.shopId || '').trim().toLowerCase();
    if (tokenShopId !== cleanExpectedShopId && cleanExpectedShopId !== 'master') {
      return {
        valid: false,
        reason: `هذا الباركود صادر لمتجر آخر [${token.shopName || tokenShopId}] ولا يطابق متجرك الحالي.`,
        verifiedAt
      };
    }

    // 4. Date Matching (Must be generated today)
    if (token.dateStr !== todayDateStr) {
      return {
        valid: false,
        reason: `تاريخ الباركود (${token.dateStr}) لا يطابق تاريخ اليوم (${todayDateStr}). الرمز منتهي.`,
        verifiedAt
      };
    }

    // 5. Strict Time Latency Validation (<= 45 Seconds Max)
    const latencyMs = Math.abs(now - token.timestamp);
    const latencySeconds = latencyMs / 1000;

    if (latencySeconds > 45) {
      return {
        valid: false,
        reason: `انتهت صلاحية الرمز! فارق الوقت بين التوليد والمسح هو ${Math.round(latencySeconds)} ثانية (الحد الأقصى المسموح به 45 ثانية لمنع تصوير الشاشة وإرسالها).`,
        latencySeconds,
        verifiedAt
      };
    }

    // 6. Anti-Replay Nonce Verification
    const isReplay = this.isNonceConsumed(token.shopId, token.nonce);
    if (isReplay) {
      return {
        valid: false,
        reason: 'تم استخدام هذا الرمز من قبل! الرمز اللحظي يتغير تلقائياً ولا يقبل التكرار (Anti-Replay).',
        latencySeconds,
        verifiedAt
      };
    }

    // 7. HMAC-SHA256 Cryptographic Verification
    const secretKeyHex = await this.getShopSecretKey(token.shopId);
    const payloadToSign = `${token.shopId}::${token.windowIndex}::${token.dateStr}::${token.nonce}`;
    const expectedSignature = await this.computeHMAC(payloadToSign, secretKeyHex);

    if (!this.constantTimeEqual(token.signature, expectedSignature)) {
      return {
        valid: false,
        reason: 'فشل التحقق الرقمي! التوقيع المشفر غير مطابق لمفتاح المحل السري. الباركود مزور أو غير معتمد.',
        latencySeconds,
        verifiedAt
      };
    }

    // 8. Mark Nonce as Consumed
    this.markNonceAsConsumed(token.shopId, token.nonce);

    return {
      valid: true,
      token,
      latencySeconds,
      verifiedAt
    };
  }

  /**
   * Computes HMAC-SHA256 hex string using Web Crypto API
   */
  private async computeHMAC(dataString: string, keyHex: string): Promise<string> {
    const enc = new TextEncoder();
    
    // Convert keyHex to Uint8Array
    const keyBytes = new Uint8Array(
      keyHex.match(/.{1,2}/g)?.map(byte => parseInt(byte, 16)) || []
    );

    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyBytes,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );

    const dataBuffer = enc.encode(dataString);
    const signatureBuffer = await crypto.subtle.sign('HMAC', cryptoKey, dataBuffer);
    const hashArray = Array.from(new Uint8Array(signatureBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Constant-time string comparison to prevent timing attacks
   */
  private constantTimeEqual(a: string, b: string): boolean {
    if (!a || !b || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) {
      diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
  }

  /**
   * Checks if a nonce has already been consumed today
   */
  private isNonceConsumed(shopId: string, nonce: string): boolean {
    try {
      const key = `${NONCE_CACHE_KEY_PREFIX}${shopId}`;
      const cached = JSON.parse(localStorage.getItem(key) || '[]');
      return cached.includes(nonce);
    } catch {
      return false;
    }
  }

  /**
   * Marks a nonce as consumed in localStorage cache
   */
  private markNonceAsConsumed(shopId: string, nonce: string): void {
    try {
      const key = `${NONCE_CACHE_KEY_PREFIX}${shopId}`;
      const cached: string[] = JSON.parse(localStorage.getItem(key) || '[]');
      cached.push(nonce);
      // Keep only last 100 nonces
      const trimmed = cached.slice(-100);
      localStorage.setItem(key, JSON.stringify(trimmed));
    } catch (e) {
      console.warn('Could not record nonce:', e);
    }
  }

  // =========================================================================
  // PERSISTENCE & CLOUD RECONCILIATION
  // =========================================================================

  /**
   * Saves attendance record locally and triggers cloud sync if online
   */
  public async recordOfflineAttendance(
    employee: { uid: string; name: string; role?: string },
    shop: { id: string; name?: string },
    token: RollingPresenceToken,
    selfieBase64?: string
  ): Promise<OfflineAttendanceRecord> {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0];
    const checkInEpoch = now.getTime();
    const attendanceId = `${employee.uid}_${dateStr}`;

    // Determine status (check if after 09:30 AM for example, otherwise 'present')
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const isLate = hours > 9 || (hours === 9 && minutes > 30);
    const status: 'present' | 'late' = isLate ? 'late' : 'present';

    const record: OfflineAttendanceRecord = {
      id: attendanceId,
      uid: employee.uid,
      userName: employee.name || 'موظف النظام',
      userRole: employee.role || 'employee',
      shopId: shop.id,
      shopName: shop.name || 'المحل التجاري',
      date: dateStr,
      checkInTime: now.toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      checkInEpoch,
      status,
      method: 'ROLLING_OTP_QR_OFFLINE',
      selfieSnapshot: selfieBase64,
      tokenSignature: token.signature,
      tokenNonce: token.nonce,
      tokenTimestamp: token.timestamp,
      synced: false,
      syncedAt: null,
      clientCreatedAt: now.toISOString()
    };

    // 1. Save in LocalStorage and PersistentStorageEngine
    try {
      const existing: OfflineAttendanceRecord[] = await this.getStoredAttendanceRecords(shop.id);
      const filtered = existing.filter(r => r.id !== attendanceId);
      filtered.unshift(record);
      const serialized = JSON.stringify(filtered.slice(0, 100));
      localStorage.setItem(`${ATTENDANCE_RECORDS_KEY}_${shop.id}`, serialized);
      await persistentStorageEngine.setItem(`${ATTENDANCE_RECORDS_KEY}_${shop.id}`, serialized, shop.id, 'attendance');

      // Set active shift flag for cashier
      localStorage.setItem(`jam_active_shift_status_${shop.id}`, 'active');
      localStorage.setItem(`jam_attendance_checked_in_${employee.uid}_${dateStr}`, 'true');
    } catch (storeErr) {
      console.warn('⚠️ Local attendance store warning:', storeErr);
    }

    // 2. Dispatch UI Event for immediate refresh across components
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('jam-attendance-verified', { detail: record }));
    }

    // 3. Cloud Sync (Push to Firestore if online, otherwise enqueue in quotaGuard)
    if (navigator.onLine) {
      try {
        const firestorePayload = {
          uid: record.uid,
          userName: record.userName,
          userRole: record.userRole,
          ownerId: record.shopId,
          storeId: record.shopId,
          shopName: record.shopName,
          date: record.date,
          checkInTime: record.checkInTime,
          checkInEpoch: record.checkInEpoch,
          status: record.status,
          method: record.method,
          selfieSnapshot: record.selfieSnapshot || null,
          tokenSignature: record.tokenSignature,
          tokenNonce: record.tokenNonce,
          tokenTimestamp: record.tokenTimestamp,
          createdAt: serverTimestamp(),
          clientCreatedAt: record.clientCreatedAt,
          syncedAt: serverTimestamp()
        };

        await setDoc(doc(db, 'attendance', attendanceId), firestorePayload, { merge: true });
        record.synced = true;
        record.syncedAt = new Date().toISOString();
        console.log(`☁️ [AttendanceService] Record synced to Firestore: ${attendanceId}`);
      } catch (err: any) {
        console.warn('⚠️ [AttendanceService] Cloud sync failed, enqueuing locally:', err?.message);
        // Enqueue to quota guard for silent background push
        await quotaGuardSyncService.enqueueOperation({
          id: `attendance_${attendanceId}`,
          storeId: record.shopId,
          storeName: record.shopName,
          cashierId: record.uid,
          cashierName: record.userName,
          collectionName: 'attendance',
          action: 'create',
          payload: {
            ...record,
            id: attendanceId
          }
        });
      }
    } else {
      // Offline: Enqueue in QuotaGuard
      await quotaGuardSyncService.enqueueOperation({
        id: `attendance_${attendanceId}`,
        storeId: record.shopId,
        storeName: record.shopName,
        cashierId: record.uid,
        cashierName: record.userName,
        collectionName: 'attendance',
        action: 'create',
        payload: {
          ...record,
          id: attendanceId
        }
      });
    }

    return record;
  }

  /**
   * Reads stored attendance records for a shop
   */
  public async getStoredAttendanceRecords(shopId: string): Promise<OfflineAttendanceRecord[]> {
    try {
      const key = `${ATTENDANCE_RECORDS_KEY}_${shopId}`;
      let raw = localStorage.getItem(key);
      if (!raw) {
        raw = await persistentStorageEngine.getItem(key);
      }
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  /**
   * Checks if an employee has already checked in today
   */
  public isCheckedInToday(employeeUid: string, shopId: string): boolean {
    const today = new Date().toISOString().split('T')[0];
    const fastKey = `jam_attendance_checked_in_${employeeUid}_${today}`;
    if (localStorage.getItem(fastKey) === 'true') return true;

    try {
      const key = `${ATTENDANCE_RECORDS_KEY}_${shopId}`;
      const raw = localStorage.getItem(key);
      if (raw) {
        const records: OfflineAttendanceRecord[] = JSON.parse(raw);
        return records.some(r => r.uid === employeeUid && r.date === today);
      }
    } catch {}
    return false;
  }
}

export const attendanceCryptoService = new AttendanceCryptoService();

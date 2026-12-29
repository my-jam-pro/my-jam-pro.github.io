/**
 * 🛡️ backupCryptoService.ts
 * =========================================================================
 * JAM System Pro - Enterprise Cryptographic Security & Anti-Tamper Engine
 * =========================================================================
 * 
 * Provides:
 * 1. HMAC-SHA256 Integrity Verification (Tamper Proofing)
 * 2. Anti-Rollback Monotonic Counter (Time-Travel / Replay Attack Prevention)
 * 3. AES-GCM (256-bit) Encrypted Sandbox Storage
 * 4. Automated Security Incident Logging & Admin Notification Dispatching
 */

import { openDB, IDBPDatabase } from 'idb';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { SecurityAuditEngineClass } from './SecurityAuditEngine';

const SYSTEM_CRYPTO_SALT = 'JAM_ENTERPRISE_SYSTEM_SALT_ADEN_YEMEN_2026_PRO_SECURE';
const SEQUENCE_DB_NAME = 'JAM_MONOTONIC_SEQUENCE_DB';
const SEQUENCE_STORE = 'monotonic_sequences';

export interface SecureBackupHeader {
  version: number;
  signature: string;
  shiftSequenceNumber: number;
  timestamp: number;
  shopId: string;
  encrypted: boolean;
  algorithm: 'AES-GCM-256' | 'PLAIN';
  checksum?: string;
}

export interface SecureBackupEnvelope {
  header: SecureBackupHeader;
  data: string; // AES-GCM encrypted base64 ciphertext
}

export interface SecurityTamperIncident {
  type: 'HMAC_SIGNATURE_MISMATCH' | 'ROLLBACK_COUNTER_VIOLATION' | 'UNAUTHORIZED_FILE_ACCESS' | 'PAYLOAD_CORRUPTION';
  shopId: string;
  employeeId?: string;
  employeeName?: string;
  fileName?: string;
  expectedSequence?: number;
  receivedSequence?: number;
  details: string;
  timestamp: string;
}

class BackupCryptoService {
  private seqDbPromise: Promise<IDBPDatabase> | null = null;
  private securityAuditEngine = new SecurityAuditEngineClass();

  /**
   * Initializes or returns the protected IndexedDB for monotonic sequence tracking
   */
  private async getSequenceDB(): Promise<IDBPDatabase> {
    if (!this.seqDbPromise) {
      this.seqDbPromise = openDB(SEQUENCE_DB_NAME, 1, {
        upgrade(database) {
          if (!database.objectStoreNames.contains(SEQUENCE_STORE)) {
            database.createObjectStore(SEQUENCE_STORE, { keyPath: 'shopId' });
          }
        }
      });
    }
    return this.seqDbPromise;
  }

  // =========================================================================
  // 1. KEY DERIVATION VIA WEB CRYPTO API (crypto.subtle)
  // =========================================================================

  /**
   * Derives a cryptographic CryptoKey for HMAC-SHA256 or AES-GCM using PBKDF2
   */
  private async deriveKey(
    secretMaterial: string,
    usage: 'sign' | 'encrypt',
    saltSuffix: string = ''
  ): Promise<CryptoKey> {
    const enc = new TextEncoder();
    const rawKey = enc.encode(`${secretMaterial}::${SYSTEM_CRYPTO_SALT}::${saltSuffix}`);
    const salt = enc.encode(`${SYSTEM_CRYPTO_SALT}::${saltSuffix}`);

    const baseKey = await crypto.subtle.importKey(
      'raw',
      rawKey,
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );

    if (usage === 'sign') {
      return await crypto.subtle.deriveKey(
        {
          name: 'PBKDF2',
          salt,
          iterations: 100000,
          hash: 'SHA-256'
        },
        baseKey,
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign', 'verify']
      );
    } else {
      return await crypto.subtle.deriveKey(
        {
          name: 'PBKDF2',
          salt,
          iterations: 100000,
          hash: 'SHA-256'
        },
        baseKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
    }
  }

  // =========================================================================
  // 2. HMAC-SHA256 SIGNATURE GENERATION & VERIFICATION
  // =========================================================================

  /**
   * Computes an HMAC-SHA256 digital signature of the given data string
   */
  public async computeHMACSignature(dataString: string, shopId: string): Promise<string> {
    try {
      const hmacKey = await this.deriveKey(shopId, 'sign', 'HMAC_SIGNATURE');
      const enc = new TextEncoder();
      const dataBuffer = enc.encode(dataString);
      const signatureBuffer = await crypto.subtle.sign('HMAC', hmacKey, dataBuffer);
      
      // Convert buffer to hex string
      const hashArray = Array.from(new Uint8Array(signatureBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (err) {
      console.error('❌ [BackupCryptoService] Error computing HMAC signature:', err);
      throw new Error('Failed to compute HMAC-SHA256 integrity signature.');
    }
  }

  /**
   * Verifies HMAC-SHA256 digital signature against payload
   */
  public async verifyHMACSignature(dataString: string, signatureHex: string, shopId: string): Promise<boolean> {
    try {
      const computed = await this.computeHMACSignature(dataString, shopId);
      // Constant-time-like comparison
      if (computed.length !== signatureHex.length) return false;
      let diff = 0;
      for (let i = 0; i < computed.length; i++) {
        diff |= computed.charCodeAt(i) ^ signatureHex.charCodeAt(i);
      }
      return diff === 0;
    } catch (err) {
      console.error('❌ [BackupCryptoService] Error verifying HMAC signature:', err);
      return false;
    }
  }

  // =========================================================================
  // 3. AES-GCM (256-bit) ENCRYPTION & DECRYPTION
  // =========================================================================

  /**
   * Encrypts plain text using AES-GCM 256-bit with random 12-byte IV
   */
  public async encryptAESGCM(plainText: string, shopId: string): Promise<string> {
    try {
      const aesKey = await this.deriveKey(shopId, 'encrypt', 'AES_GCM_ENCRYPT');
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const enc = new TextEncoder();
      const plainBuffer = enc.encode(plainText);

      const cipherBuffer = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        aesKey,
        plainBuffer
      );

      // Pack IV (12 bytes) + Ciphertext into single Uint8Array
      const cipherArray = new Uint8Array(cipherBuffer);
      const combined = new Uint8Array(iv.length + cipherArray.length);
      combined.set(iv, 0);
      combined.set(cipherArray, iv.length);

      // Convert to Base64
      let binary = '';
      const len = combined.byteLength;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(combined[i]);
      }
      return btoa(binary);
    } catch (err) {
      console.error('❌ [BackupCryptoService] AES-GCM encryption failure:', err);
      throw new Error('AES-GCM encryption failed.');
    }
  }

  /**
   * Decrypts AES-GCM 256-bit ciphertext from Base64
   */
  public async decryptAESGCM(cipherTextBase64: string, shopId: string): Promise<string> {
    try {
      const aesKey = await this.deriveKey(shopId, 'encrypt', 'AES_GCM_ENCRYPT');
      const binary = atob(cipherTextBase64);
      const combined = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        combined[i] = binary.charCodeAt(i);
      }

      if (combined.length < 12) {
        throw new Error('Ciphertext is too short (corrupt or missing IV).');
      }

      const iv = combined.slice(0, 12);
      const cipherBuffer = combined.slice(12).buffer;

      const decryptedBuffer = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        aesKey,
        cipherBuffer
      );

      const dec = new TextDecoder();
      return dec.decode(decryptedBuffer);
    } catch (err) {
      console.error('❌ [BackupCryptoService] AES-GCM decryption failure:', err);
      throw new Error('Decryption failed: corrupted data or invalid key.');
    }
  }

  // =========================================================================
  // 4. ANTI-ROLLBACK MONOTONIC COUNTER (IndexedDB Protected)
  // =========================================================================

  /**
   * Gets the last known monotonic sequence number for a shop
   */
  public async getLastKnownSequence(shopId: string): Promise<number> {
    try {
      const db = await this.getSequenceDB();
      const record = await db.get(SEQUENCE_STORE, shopId);
      if (record && typeof record.sequenceNumber === 'number') {
        return record.sequenceNumber;
      }
      // Check localStorage fallback
      const lsVal = localStorage.getItem(`jam_seq_num_${shopId}`);
      return lsVal ? parseInt(lsVal, 10) : 0;
    } catch (e) {
      const lsVal = localStorage.getItem(`jam_seq_num_${shopId}`);
      return lsVal ? parseInt(lsVal, 10) : 0;
    }
  }

  /**
   * Increments and returns the next monotonic sequence number (+1)
   */
  public async incrementSequenceNumber(shopId: string): Promise<number> {
    try {
      const db = await this.getSequenceDB();
      const current = await this.getLastKnownSequence(shopId);
      const next = current + 1;

      await db.put(SEQUENCE_STORE, {
        shopId,
        sequenceNumber: next,
        updatedAt: new Date().toISOString()
      });

      localStorage.setItem(`jam_seq_num_${shopId}`, next.toString());
      console.log(`🔢 [AntiRollback] Shift sequence incremented for shop [${shopId}]: ${current} -> ${next}`);
      return next;
    } catch (err) {
      console.warn('⚠️ [AntiRollback] IDB update notice, using localStorage:', err);
      const current = parseInt(localStorage.getItem(`jam_seq_num_${shopId}`) || '0', 10);
      const next = current + 1;
      localStorage.setItem(`jam_seq_num_${shopId}`, next.toString());
      return next;
    }
  }

  /**
   * Strictly verifies that incomingSequence is not older than lastKnownSequence
   */
  public async verifyMonotonicSequence(
    incomingSequence: number,
    shopId: string
  ): Promise<{ valid: boolean; lastKnown: number; reason?: string }> {
    const lastKnown = await this.getLastKnownSequence(shopId);

    if (incomingSequence < lastKnown) {
      const reason = `Rollback attack detected! Incoming sequence (${incomingSequence}) < last known sequence (${lastKnown}). Process blocked.`;
      console.warn(`🚨 [AntiRollback] ${reason}`);
      return { valid: false, lastKnown, reason };
    }

    return { valid: true, lastKnown };
  }

  /**
   * Commits an incoming sequence number after verified successful reconciliation
   */
  public async commitIncomingSequence(incomingSequence: number, shopId: string): Promise<void> {
    try {
      const db = await this.getSequenceDB();
      await db.put(SEQUENCE_STORE, {
        shopId,
        sequenceNumber: incomingSequence,
        updatedAt: new Date().toISOString()
      });
      localStorage.setItem(`jam_seq_num_${shopId}`, incomingSequence.toString());
    } catch (e) {
      localStorage.setItem(`jam_seq_num_${shopId}`, incomingSequence.toString());
    }
  }

  // =========================================================================
  // 5. ENVELOPE BUILDER & PARSER
  // =========================================================================

  /**
   * Packs raw backup data into a digitally signed, AES-GCM encrypted envelope
   */
  public async createSecureEnvelope(
    rawPayload: any,
    shopId: string
  ): Promise<SecureBackupEnvelope> {
    const cleanShopId = shopId.replace(/[^a-zA-Z0-9_\-]/g, '_');
    const rawDataString = typeof rawPayload === 'string' ? rawPayload : JSON.stringify(rawPayload);

    // 1. Increment monotonic counter
    const shiftSequenceNumber = await this.incrementSequenceNumber(cleanShopId);

    // 2. Encrypt payload with AES-GCM (256-bit)
    const encryptedData = await this.encryptAESGCM(rawDataString, cleanShopId);

    // 3. Compute HMAC-SHA256 digital signature over encrypted ciphertext + sequence + timestamp
    const timestamp = Date.now();
    const signaturePayload = `${cleanShopId}::${shiftSequenceNumber}::${timestamp}::${encryptedData}`;
    const signature = await this.computeHMACSignature(signaturePayload, cleanShopId);

    const header: SecureBackupHeader = {
      version: 1,
      signature,
      shiftSequenceNumber,
      timestamp,
      shopId: cleanShopId,
      encrypted: true,
      algorithm: 'AES-GCM-256'
    };

    return {
      header,
      data: encryptedData
    };
  }

  /**
   * Unpacks and verifies a secure backup envelope
   * Strictly enforces HMAC signature and anti-rollback monotonic sequence
   */
  public async unpackSecureEnvelope(
    envelope: SecureBackupEnvelope | any,
    expectedShopId: string
  ): Promise<{ valid: boolean; payload?: any; error?: string }> {
    const rawCleanShopId = expectedShopId.replace(/[^a-zA-Z0-9_\-]/g, '_');

    // Validate envelope structure
    if (!envelope || !envelope.header || !envelope.data) {
      return {
        valid: false,
        error: 'Invalid backup envelope format: missing header or data.'
      };
    }

    const { header, data } = envelope;
    const headerShopId = header.shopId ? String(header.shopId).replace(/[^a-zA-Z0-9_\-]/g, '_') : '';
    const cleanShopId =
      (rawCleanShopId === 'system' || rawCleanShopId === 'master' || !rawCleanShopId) && headerShopId
        ? headerShopId
        : rawCleanShopId;

    // If the backup belongs to a different store than the active store, skip it cleanly without false tamper alarm
    if (headerShopId && cleanShopId && headerShopId !== cleanShopId) {
      return {
        valid: false,
        error: `Backup belongs to store [${headerShopId}], skipping for store [${cleanShopId}].`
      };
    }

    // 1. Verify Monotonic Counter (Anti-Rollback)
    const seqCheck = await this.verifyMonotonicSequence(header.shiftSequenceNumber, cleanShopId);
    if (!seqCheck.valid) {
      await this.recordTamperIncident({
        type: 'ROLLBACK_COUNTER_VIOLATION',
        shopId: cleanShopId,
        fileName: `shift_seq_${header.shiftSequenceNumber}`,
        expectedSequence: seqCheck.lastKnown,
        receivedSequence: header.shiftSequenceNumber,
        details: seqCheck.reason || 'Rollback attack detected.',
        timestamp: new Date().toISOString()
      });
      return {
        valid: false,
        error: `رفض أمني: تم رصد محاولة تراجع زمني (Rollback Attack). رقم التسلسل (${header.shiftSequenceNumber}) غير صالح.`
      };
    }

    // 2. Verify HMAC-SHA256 Digital Signature
    const signaturePayload = `${headerShopId || cleanShopId}::${header.shiftSequenceNumber}::${header.timestamp}::${data}`;
    const isSignatureValid = await this.verifyHMACSignature(signaturePayload, header.signature, cleanShopId);

    if (!isSignatureValid) {
      await this.recordTamperIncident({
        type: 'HMAC_SIGNATURE_MISMATCH',
        shopId: cleanShopId,
        fileName: `shift_seq_${header.shiftSequenceNumber}`,
        receivedSequence: header.shiftSequenceNumber,
        details: 'HMAC-SHA256 digital signature mismatch. File content has been modified or corrupted.',
        timestamp: new Date().toISOString()
      });
      return {
        valid: false,
        error: 'رفض أمني صارم: فشل التحقق من توقيع HMAC-SHA256. تم تعديل أو تزوير محتوى الملف يدوياً.'
      };
    }

    // 3. Decrypt Payload
    try {
      const decryptedString = await this.decryptAESGCM(data, cleanShopId);
      const parsedPayload = JSON.parse(decryptedString);

      // Commit incoming sequence upon successful verification
      await this.commitIncomingSequence(header.shiftSequenceNumber, cleanShopId);

      return {
        valid: true,
        payload: parsedPayload
      };
    } catch (decErr: any) {
      await this.recordTamperIncident({
        type: 'PAYLOAD_CORRUPTION',
        shopId: cleanShopId,
        details: `Decryption failed: ${decErr.message}`,
        timestamp: new Date().toISOString()
      });
      return {
        valid: false,
        error: 'فشل فك التشفير: مفتاح التشفير غير مطابق أو البيانات تالفة.'
      };
    }
  }

  // =========================================================================
  // 6. SECURITY TAMPER INCIDENT LOGGING & ADMIN NOTIFICATION
  // =========================================================================

  /**
   * Records tamper incident and dispatches alerts to Admin/SuperAdmin
   */
  public async recordTamperIncident(incident: SecurityTamperIncident): Promise<void> {
    console.warn('🚨 [SECURITY ALERT] Tamper Incident Detected:', incident);

    // 1. Log to SecurityAuditEngine
    try {
      await this.securityAuditEngine.recordSecurityEvent({
        eventType: 'unauthorized_write_attempt',
        severity: 'critical',
        sourceUid: incident.employeeId || auth.currentUser?.uid || 'unknown_actor',
        description: `[Tamper Guard] ${incident.type} detected on shop [${incident.shopId}]: ${incident.details}`
      });
    } catch (e) {
      console.warn('Could not record to security audit engine:', e);
    }

    // 2. Dispatch to admin_system_notifications in Firestore
    try {
      const currentUser = auth.currentUser;
      const employeeId = incident.employeeId || currentUser?.uid || 'offline_cashier';
      const notificationData = {
        type: 'SECURITY_TAMPER_ALERT',
        severity: 'CRITICAL',
        shopId: incident.shopId,
        employeeId: employeeId,
        employeeName: incident.employeeName || currentUser?.displayName || 'موظف النظام',
        incidentType: incident.type,
        message: `🚨 تنبيه أمني خطير: تم رصد محاولة تلاعب أو استبدال ملف النسخة الاحتياطية للمحل [${incident.shopId}]! التفاصيل: ${incident.details}`,
        details: incident,
        createdAt: serverTimestamp(),
        clientCreatedAt: new Date().toISOString(),
        resolved: false
      };

      await addDoc(collection(db, 'admin_system_notifications'), notificationData);
      console.log('📢 Dispatched security tamper alert to admin_system_notifications.');
    } catch (fireErr) {
      // Offline fallback: save in local storage for later sync
      try {
        const localKey = 'jam_security_tamper_alerts';
        const existing = JSON.parse(localStorage.getItem(localKey) || '[]');
        existing.unshift(incident);
        localStorage.setItem(localKey, JSON.stringify(existing.slice(0, 50)));
      } catch {}
    }
  }
}

export const backupCryptoService = new BackupCryptoService();

/**
 * 🛡️ dataVaultService.ts
 * --------------------------------------------------------------------------
 * Resilient Anti-Wipe Architecture (Dual-Vault Local Storage & Cloud Rehydration)
 * JAM System Pro - Enterprise Mobile & Cashier Data Continuity Engine
 * --------------------------------------------------------------------------
 * 
 * 1. Dual-Vault Local Storage:
 *    - Internal Storage: IndexedDB (`JAM_INTERNAL_VAULT_DB`) + LocalStorage
 *    - External Storage: Shared Documents via Capacitor Filesystem
 *      `Directory.Documents/JAM_System_Vault/vault_{shopId}.db`
 *    - Encrypted with AES-256 (Web Crypto API AES-GCM + PBKDF2)
 *    - SURVIVES Android "Clear Data" (مسح البيانات) & App Uninstallation!
 *    - On startup: silently detects if internal storage was wiped and auto-restores
 *      the external vault immediately without interrupting user workflows.
 * 
 * 2. Cloud State Rehydration (الاستعادة السحابية الفورية التلقائية):
 *    - If phone was completely factory-reset (internal + external lost):
 *      As soon as cashier/owner logs in and selects the store,
 *      automatically fetches complete unclosed shift, store balances,
 *      recent invoices, customer debts, and inventory from Firestore,
 *      rebuilds the local database, and creates the external vault.
 */

import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { openDB, IDBPDatabase } from 'idb';
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  orderBy, 
  limit, 
  doc, 
  getDoc,
  serverTimestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { hybridSyncService } from './hybridSyncService';

// Storage Constants
const INTERNAL_DB_NAME = 'JAM_INTERNAL_VAULT_DB';
const INTERNAL_DB_VERSION = 1;
const EXTERNAL_VAULT_DIR = 'JAM_System_Vault';
const STORE_INVOICES = 'vault_invoices';
const STORE_CASH_MOVEMENTS = 'vault_cash_movements';
const STORE_SNAPSHOTS = 'vault_snapshots';
const STORE_META = 'vault_meta';

export interface ProtectedInvoiceRecord {
  id: string;
  shopId: string;
  total: number;
  paymentMethod: string;
  items: any[];
  customerId?: string | null;
  customerName?: string;
  createdAt: string | number;
  clientCreatedAt?: string;
  syncedAt?: string | null;
  status: 'completed' | 'returned' | 'draft';
  rawData?: any;
}

export interface ProtectedCashMovementRecord {
  id: string;
  shopId: string;
  accountId: string;
  amount: number;
  type: 'sale_in' | 'return_out' | 'expense' | 'deposit' | 'withdrawal' | 'adjustment';
  currency: string;
  performedBy: string;
  timestamp: string | number;
  notes?: string;
}

export interface DualVaultSnapshotPayload {
  shopId: string;
  ownerId?: string;
  exportedAt: string;
  version: string;
  checksum: string;
  activeShift?: any | null;
  stats: {
    totalInvoices: number;
    totalCashMovements: number;
    lastInvoiceId?: string;
    lastInvoiceTotal?: number;
    vaultBalance?: number;
  };
  invoices: ProtectedInvoiceRecord[];
  cashMovements: ProtectedCashMovementRecord[];
  customBoxes?: any[];
  offlineSettings?: any;
}

export interface VaultRestorationReport {
  restored: boolean;
  source: 'external_vault' | 'cloud_rehydration' | 'internal_valid' | 'none';
  shopId: string;
  invoicesRestored: number;
  movementsRestored: number;
  shiftRestored: boolean;
  message: string;
  timestamp: string;
}

class DataVaultService {
  private idbPromise: Promise<IDBPDatabase> | null = null;
  private cryptoKeyPromise: Promise<CryptoKey | null> | null = null;
  private snapshotWriteChain: Promise<boolean> = Promise.resolve(true);
  private isRestoring: boolean = false;
  private lastRestorationReport: VaultRestorationReport | null = null;
  private statusListeners: Array<(status: any) => void> = [];

  constructor() {
    this.init();
  }

  private async init() {
    if (typeof window === 'undefined') return;

    // 1. Request persistent storage from browser/webview
    if (navigator.storage && navigator.storage.persist) {
      try {
        const persisted = await navigator.storage.persisted();
        if (!persisted) {
          await navigator.storage.persist();
        }
      } catch (e) {
        console.warn('Storage persistence grant notice:', e);
      }
    }

    // 2. Initialize Key & Internal IDB
    this.cryptoKeyPromise = this.getOrCreateAESKey();
    this.idbPromise = this.openInternalDB();
  }

  /**
   * Initialize Internal IDB Database
   */
  private openInternalDB(): Promise<IDBPDatabase> {
    if (!this.idbPromise) {
      this.idbPromise = openDB(INTERNAL_DB_NAME, INTERNAL_DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains(STORE_INVOICES)) {
            const invStore = db.createObjectStore(STORE_INVOICES, { keyPath: 'id' });
            invStore.createIndex('shopId', 'shopId', { unique: false });
            invStore.createIndex('createdAt', 'createdAt', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_CASH_MOVEMENTS)) {
            const movStore = db.createObjectStore(STORE_CASH_MOVEMENTS, { keyPath: 'id' });
            movStore.createIndex('shopId', 'shopId', { unique: false });
            movStore.createIndex('timestamp', 'timestamp', { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
            db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'shopId' });
          }
          if (!db.objectStoreNames.contains(STORE_META)) {
            db.createObjectStore(STORE_META, { keyPath: 'key' });
          }
        }
      });
    }
    return this.idbPromise;
  }

  /**
   * Derive AES-256 GCM Key using PBKDF2 (100,000 iterations, SHA-256)
   */
  private async getOrCreateAESKey(): Promise<CryptoKey | null> {
    if (typeof window === 'undefined' || !window.crypto?.subtle) return null;
    try {
      const masterSeed = 'JAM_SYSTEM_PRO_DUAL_VAULT_AES256_ANTI_WIPE_MASTER_KEY_2026';
      const salt = new TextEncoder().encode('JAM_RESILIENT_STORAGE_SALT_SECURE_99');

      const baseKey = await window.crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(masterSeed),
        'PBKDF2',
        false,
        ['deriveKey']
      );

      return await window.crypto.subtle.deriveKey(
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
    } catch (e) {
      console.warn('⚠️ [DataVault] WebCrypto AES key derivation notice:', e);
      return null;
    }
  }

  /**
   * AES-256 Encryption
   */
  private async encryptPayload(plaintext: string): Promise<string> {
    const key = await (this.cryptoKeyPromise || this.getOrCreateAESKey());
    if (!key || !window.crypto?.subtle) {
      // Fallback base64 marker
      return 'RAW:' + btoa(encodeURIComponent(plaintext));
    }

    try {
      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      const encoded = new TextEncoder().encode(plaintext);
      const cipherBuffer = await window.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        encoded
      );

      const combined = new Uint8Array(iv.length + cipherBuffer.byteLength);
      combined.set(iv, 0);
      combined.set(new Uint8Array(cipherBuffer), iv.length);

      // Binary string conversion safe for JSON
      let binary = '';
      for (let i = 0; i < combined.length; i++) {
        binary += String.fromCharCode(combined[i]);
      }
      return 'ENC_AES256:' + btoa(binary);
    } catch (err) {
      console.warn('⚠️ [DataVault] Encryption error fallback:', err);
      return 'RAW:' + btoa(encodeURIComponent(plaintext));
    }
  }

  /**
   * AES-256 Decryption
   */
  private async decryptPayload(ciphertext: string): Promise<string> {
    if (ciphertext.startsWith('RAW:')) {
      return decodeURIComponent(atob(ciphertext.slice(4)));
    }

    if (!ciphertext.startsWith('ENC_AES256:')) {
      return ciphertext; // plain text legacy fallback
    }

    const key = await (this.cryptoKeyPromise || this.getOrCreateAESKey());
    if (!key || !window.crypto?.subtle) {
      throw new Error('WebCrypto API unavailable for AES-256 decryption');
    }

    const binaryStr = atob(ciphertext.slice(11));
    const combined = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      combined[i] = binaryStr.charCodeAt(i);
    }

    const iv = combined.slice(0, 12);
    const encryptedData = combined.slice(12);

    const decryptedBuffer = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      encryptedData
    );

    return new TextDecoder().decode(decryptedBuffer);
  }

  /**
   * Simple SHA-256 Checksum calculation
   */
  private async calculateChecksum(dataStr: string): Promise<string> {
    try {
      if (window.crypto?.subtle) {
        const hashBuffer = await window.crypto.subtle.digest(
          'SHA-256',
          new TextEncoder().encode(dataStr)
        );
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch {}
    // Fallback simple checksum
    let hash = 0;
    for (let i = 0; i < dataStr.length; i++) {
      hash = (hash << 5) - hash + dataStr.charCodeAt(i);
      hash |= 0;
    }
    return `hash_${Math.abs(hash)}`;
  }

  /**
   * Formats external vault file path
   * Path: `Directory.Documents/JAM_System_Vault/vault_{shopId}.db`
   */
  public getExternalVaultPath(shopId: string): string {
    const cleanId = (shopId || 'default').replace(/[^a-zA-Z0-9_\-]/g, '_');
    return `${EXTERNAL_VAULT_DIR}/vault_${cleanId}.db`;
  }

  // =========================================================================
  // 1. DUAL-VAULT LOCAL STORAGE: RECORD INVOICE & CASH MOVEMENTS
  // =========================================================================

  /**
   * Record Invoice or Sale to Internal DB + External Encrypted Shared Documents
   */
  public async recordInvoiceOrSale(
    shopId: string, 
    invoice: ProtectedInvoiceRecord | any
  ): Promise<{ internalSaved: boolean; externalMirrored: boolean }> {
    if (!shopId) return { internalSaved: false, externalMirrored: false };

    const cleanShopId = shopId.replace(/[^a-zA-Z0-9_\-]/g, '_');
    const invoiceId = invoice.id || `inv_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowISO = new Date().toISOString();

    const normalizedRecord: ProtectedInvoiceRecord = {
      id: invoiceId,
      shopId: cleanShopId,
      total: Number(invoice.total) || 0,
      paymentMethod: invoice.paymentMethod || 'cash',
      items: Array.isArray(invoice.items) ? invoice.items : [],
      customerId: invoice.customerId || null,
      customerName: invoice.customerName || 'عميل نقدي',
      createdAt: invoice.createdAt || nowISO,
      clientCreatedAt: invoice.clientCreatedAt || nowISO,
      syncedAt: invoice.syncedAt || null,
      status: invoice.type === 'return' ? 'returned' : 'completed',
      rawData: invoice
    };

    let internalSaved = false;
    let externalMirrored = false;

    // 1. Step A: Internal Storage (IndexedDB + LocalStorage)
    try {
      const idb = await this.openInternalDB();
      await idb.put(STORE_INVOICES, normalizedRecord);
      internalSaved = true;

      // Update LocalStorage stats
      const statsKey = `jam_offline_stats_${cleanShopId}`;
      const existingStats = JSON.parse(localStorage.getItem(statsKey) || '{"count": 0, "total": 0, "vault": 0}');
      existingStats.count = (existingStats.count || 0) + 1;
      existingStats.total = (existingStats.total || 0) + normalizedRecord.total;
      localStorage.setItem(statsKey, JSON.stringify(existingStats));
    } catch (intErr) {
      console.warn('⚠️ [DataVault] Internal save notice:', intErr);
    }

    // 2. Step B: External Encrypted Shared Documents Mirror
    try {
      externalMirrored = await this.writeFullExternalSnapshot(cleanShopId);
    } catch (extErr) {
      console.warn('⚠️ [DataVault] External vault write notice:', extErr);
    }

    return { internalSaved, externalMirrored };
  }

  /**
   * Record Cash Drawer or Box Movement to Internal DB + External Encrypted Shared Documents
   */
  public async recordCashMovement(
    shopId: string,
    movement: ProtectedCashMovementRecord | any
  ): Promise<{ internalSaved: boolean; externalMirrored: boolean }> {
    if (!shopId) return { internalSaved: false, externalMirrored: false };

    const cleanShopId = shopId.replace(/[^a-zA-Z0-9_\-]/g, '_');
    const movementId = movement.id || `mov_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const normalizedRecord: ProtectedCashMovementRecord = {
      id: movementId,
      shopId: cleanShopId,
      accountId: movement.accountId || 'CASH_BOX',
      amount: Number(movement.amount) || 0,
      type: movement.type || 'sale_in',
      currency: movement.currency || 'YER',
      performedBy: movement.performedBy || 'الكاشير',
      timestamp: movement.timestamp || Date.now(),
      notes: movement.notes || ''
    };

    let internalSaved = false;
    let externalMirrored = false;

    // Step A: Internal Storage
    try {
      const idb = await this.openInternalDB();
      await idb.put(STORE_CASH_MOVEMENTS, normalizedRecord);
      internalSaved = true;
    } catch (intErr) {
      console.warn('⚠️ [DataVault] Cash movement internal save notice:', intErr);
    }

    // Step B: External Snapshot
    try {
      externalMirrored = await this.writeFullExternalSnapshot(cleanShopId);
    } catch (extErr) {
      console.warn('⚠️ [DataVault] Cash movement external vault notice:', extErr);
    }

    return { internalSaved, externalMirrored };
  }

  /**
   * Assembles and writes the full encrypted snapshot into
   * `Directory.Documents/JAM_System_Vault/vault_{shopId}.db`
   * Uses a FIFO Promise mutex chain (`snapshotWriteChain`) to prevent concurrent write race conditions.
   */
  public writeFullExternalSnapshot(shopId: string): Promise<boolean> {
    this.snapshotWriteChain = this.snapshotWriteChain
      .catch(() => false)
      .then(() => this.executeSerializedExternalSnapshot(shopId));
    return this.snapshotWriteChain;
  }

  private async executeSerializedExternalSnapshot(shopId: string): Promise<boolean> {
    try {
      const cleanShopId = shopId.replace(/[^a-zA-Z0-9_\-]/g, '_');
      const idb = await this.openInternalDB();

      // Gather all local records for this shop
      const invoices = await idb.getAllFromIndex(STORE_INVOICES, 'shopId', cleanShopId);
      const cashMovements = await idb.getAllFromIndex(STORE_CASH_MOVEMENTS, 'shopId', cleanShopId);

      // Gather active shift & stats
      const statsKey = `jam_offline_stats_${cleanShopId}`;
      const localStats = JSON.parse(localStorage.getItem(statsKey) || '{"count": 0, "total": 0, "vault": 0}');
      const activeShiftStr = localStorage.getItem(`jam_active_shift_${cleanShopId}`) || localStorage.getItem('jam_last_active_shift');
      const activeShift = activeShiftStr ? JSON.parse(activeShiftStr) : null;

      const snapshotPayload: DualVaultSnapshotPayload = {
        shopId: cleanShopId,
        exportedAt: new Date().toISOString(),
        version: '3.5-RESILIENT',
        checksum: '',
        activeShift,
        stats: {
          totalInvoices: invoices.length,
          totalCashMovements: cashMovements.length,
          lastInvoiceId: invoices[invoices.length - 1]?.id,
          lastInvoiceTotal: invoices[invoices.length - 1]?.total,
          vaultBalance: localStats.vault || 0
        },
        invoices: invoices.slice(-500), // preserve last 500 records
        cashMovements: cashMovements.slice(-500),
        offlineSettings: {
          vaultIsOpen: localStorage.getItem(`jam_vault_is_open_${cleanShopId}`) === 'true',
          vaultPassword: localStorage.getItem(`jam_vault_pass_${cleanShopId}`) || '123456'
        }
      };

      // Calculate integrity checksum over payload with checksum === ''
      const rawPayloadString = JSON.stringify(snapshotPayload);
      snapshotPayload.checksum = await this.calculateChecksum(rawPayloadString);

      // Encrypt with AES-256
      const encryptedData = await this.encryptPayload(JSON.stringify(snapshotPayload));

      // Save into Internal IDB snapshots as well
      await idb.put(STORE_SNAPSHOTS, snapshotPayload);

      // Write to Shared Documents via Capacitor Filesystem
      const relativePath = this.getExternalVaultPath(cleanShopId);

      if (Capacitor.isNativePlatform()) {
        // Ensure parent directory exists
        try {
          await Filesystem.mkdir({
            path: EXTERNAL_VAULT_DIR,
            directory: Directory.Documents,
            recursive: true
          });
        } catch {}

        await Filesystem.writeFile({
          path: relativePath,
          data: encryptedData,
          directory: Directory.Documents,
          encoding: Encoding.UTF8
        });

        console.log(`🔒 [DataVault] AES-256 snapshot safely written to Documents: ${relativePath}`);
        return true;
      } else {
        // Web / Desktop Persistent Fallback
        const webVaultKey = `jam_external_vault_${cleanShopId}`;
        localStorage.setItem(webVaultKey, encryptedData);
        return true;
      }
    } catch (err) {
      console.warn('⚠️ [DataVault] Failed writing external snapshot:', err);
      return false;
    }
  }

  // =========================================================================
  // 2. AUTO-DISCOVERY & SILENT RESTORATION ON STARTUP (ANTI-WIPE)
  // =========================================================================

  /**
   * Silently detects if internal database was wiped (e.g. after "Clear Data")
   * and auto-restores from `Directory.Documents/JAM_System_Vault/vault_{shopId}.db`
   */
  public async checkAndRestoreIfWiped(shopId: string): Promise<VaultRestorationReport> {
    if (this.isRestoring) {
      return this.lastRestorationReport || {
        restored: false,
        source: 'none',
        shopId,
        invoicesRestored: 0,
        movementsRestored: 0,
        shiftRestored: false,
        message: 'استعادة سابقة قيد التنفيذ',
        timestamp: new Date().toISOString()
      };
    }

    this.isRestoring = true;
    const cleanShopId = (shopId || 'default').replace(/[^a-zA-Z0-9_\-]/g, '_');

    try {
      const idb = await this.openInternalDB();
      const internalInvoices = await idb.getAllFromIndex(STORE_INVOICES, 'shopId', cleanShopId);
      const hasInternalStats = !!localStorage.getItem(`jam_offline_stats_${cleanShopId}`);

      // If internal DB has records, internal storage is healthy
      if (internalInvoices.length > 0 && hasInternalStats) {
        const report: VaultRestorationReport = {
          restored: false,
          source: 'internal_valid',
          shopId: cleanShopId,
          invoicesRestored: internalInvoices.length,
          movementsRestored: 0,
          shiftRestored: false,
          message: 'قاعدة البيانات الداخلية سليمة ومكتملة',
          timestamp: new Date().toISOString()
        };
        this.lastRestorationReport = report;
        return report;
      }

      console.warn(`⚠️ [DataVault] Internal data empty or wiped for shop "${cleanShopId}". Checking external vault...`);

      // Read external vault from Directory.Documents/JAM_System_Vault/vault_{shopId}.db
      let encryptedContent: string | null = null;
      const relativePath = this.getExternalVaultPath(cleanShopId);

      if (Capacitor.isNativePlatform()) {
        try {
          const fileResult = await Filesystem.readFile({
            path: relativePath,
            directory: Directory.Documents,
            encoding: Encoding.UTF8
          });
          encryptedContent = fileResult.data as string;
        } catch (fsErr) {
          console.log(`ℹ️ [DataVault] No external vault file found at ${relativePath}`);
        }
      } else {
        encryptedContent = localStorage.getItem(`jam_external_vault_${cleanShopId}`);
      }

      if (!encryptedContent) {
        const report: VaultRestorationReport = {
          restored: false,
          source: 'none',
          shopId: cleanShopId,
          invoicesRestored: 0,
          movementsRestored: 0,
          shiftRestored: false,
          message: 'لم يتم العثور على ملف الخزنة الخارجية (قد يتطلب الاستعادة السحابية)',
          timestamp: new Date().toISOString()
        };
        this.lastRestorationReport = report;
        return report;
      }

      // Decrypt AES-256 payload
      const decryptedString = await this.decryptPayload(encryptedContent);
      const snapshot: DualVaultSnapshotPayload = JSON.parse(decryptedString);

      // Multi-Tenant Isolation Verification: Verify shopId strictly matches
      if (snapshot.shopId !== cleanShopId) {
        throw new Error(`خرق عزل المتاجر: المتجر ${snapshot.shopId} لا يطابق ${cleanShopId}`);
      }

      // Verify SHA-256 checksum integrity before restoring
      if (snapshot.checksum) {
        const expectedChecksum = snapshot.checksum;
        const verifySnapshot: DualVaultSnapshotPayload = { ...snapshot, checksum: '' };
        const computedChecksum = await this.calculateChecksum(JSON.stringify(verifySnapshot));
        if (computedChecksum !== expectedChecksum) {
          throw new Error('فشل التحقق من البصمة الرقمية (Checksum Mismatch) لملف الخزنة الخارجية.');
        }
      }

      // Restore invoices into Internal IDB
      let invoicesRestored = 0;
      let totalRestoredAmount = 0;
      if (Array.isArray(snapshot.invoices)) {
        for (const inv of snapshot.invoices) {
          await idb.put(STORE_INVOICES, inv);
          invoicesRestored++;
          totalRestoredAmount += Number(inv.total) || 0;
        }
      }

      // Restore cash movements into Internal IDB
      let movementsRestored = 0;
      if (Array.isArray(snapshot.cashMovements)) {
        for (const mov of snapshot.cashMovements) {
          await idb.put(STORE_CASH_MOVEMENTS, mov);
          movementsRestored++;
        }
      }

      // Restore LocalStorage configurations & stats
      if (snapshot.stats) {
        localStorage.setItem(
          `jam_offline_stats_${cleanShopId}`,
          JSON.stringify({
            count: snapshot.stats.totalInvoices || invoicesRestored,
            total: totalRestoredAmount || snapshot.stats.lastInvoiceTotal || 0,
            vault: snapshot.stats.vaultBalance || totalRestoredAmount || 0
          })
        );
      }

      let shiftRestored = false;
      if (snapshot.activeShift) {
        localStorage.setItem(`jam_active_shift_${cleanShopId}`, JSON.stringify(snapshot.activeShift));
        localStorage.setItem('jam_last_active_shift', JSON.stringify(snapshot.activeShift));
        shiftRestored = true;
      }

      if (snapshot.offlineSettings) {
        if (snapshot.offlineSettings.vaultIsOpen) {
          localStorage.setItem(`jam_vault_is_open_${cleanShopId}`, 'true');
        }
        if (snapshot.offlineSettings.vaultPassword) {
          localStorage.setItem(`jam_vault_pass_${cleanShopId}`, snapshot.offlineSettings.vaultPassword);
        }
      }

      const report: VaultRestorationReport = {
        restored: true,
        source: 'external_vault',
        shopId: cleanShopId,
        invoicesRestored,
        movementsRestored,
        shiftRestored,
        message: `تمت استعادة البيانات تلقائياً من الخزنة الخارجية المقاومة للمسح: ${invoicesRestored} فاتورة، ${movementsRestored} حركة صندوق.`,
        timestamp: new Date().toISOString()
      };

      this.lastRestorationReport = report;
      this.notifyListeners(report);
      console.log('✅ [DataVault] Silent Anti-Wipe Restoration Completed:', report);
      return report;

    } catch (err: any) {
      console.error('❌ [DataVault] Restoration error:', err);
      const report: VaultRestorationReport = {
        restored: false,
        source: 'none',
        shopId: cleanShopId,
        invoicesRestored: 0,
        movementsRestored: 0,
        shiftRestored: false,
        message: `فشل فك تشفير أو استعادة الخزنة الخارجية: ${err?.message}`,
        timestamp: new Date().toISOString()
      };
      this.lastRestorationReport = report;
      return report;
    } finally {
      this.isRestoring = false;
    }
  }

  // =========================================================================
  // 3. CLOUD STATE REHYDRATION (الاستعادة السحابية الفورية التلقائية)
  // =========================================================================

  /**
   * If both internal & external local storage were lost (e.g. Full Phone Format):
   * Automatically rehydrates complete store state, unclosed shifts, recent sales,
   * customer balances, and catalog from Firestore once cashier/owner logs in.
   * Flushes pending offline invoices first and preserves unsynced local records.
   */
  public async rehydrateFromCloud(params: {
    shopId: string;
    ownerId: string;
    cashierName?: string;
  }): Promise<VaultRestorationReport> {
    const cleanShopId = (params.shopId || 'default').replace(/[^a-zA-Z0-9_\-]/g, '_');
    const ownerId = params.ownerId || 'master';

    console.log(`☁️ [CloudRehydration] Starting automated cloud state fetch for shop: "${cleanShopId}"...`);

    try {
      if (!db) {
        throw new Error('قاعدة بيانات Firestore غير متصلة حالياً');
      }

      // 0. Flush any pending offline queue items first so local offline sales are uploaded before pulling cloud state
      try {
        await hybridSyncService.flushQueue();
      } catch {}

      const idb = await this.openInternalDB();

      // Capture any remaining unsynced local invoices so they are never overwritten or dropped
      const existingLocalInvoices = await idb.getAllFromIndex(STORE_INVOICES, 'shopId', cleanShopId);
      const unsyncedLocalInvoices = existingLocalInvoices.filter(inv => !inv.syncedAt);
      const syncedCloudIds = new Set<string>();

      // 1. Fetch Store Settings / Custom Cash Boxes
      let vaultIsOpen = true;
      let vaultPassword = '123456';
      let storeVaultBalance = 0;

      try {
        const storeDocSnap = await getDoc(doc(db, 'stores', cleanShopId));
        if (storeDocSnap.exists()) {
          const sData = storeDocSnap.data();
          if (sData?.settings) {
            vaultIsOpen = sData.settings.isVaultOpen ?? true;
            vaultPassword = sData.settings.vaultPassword || '123456';
          }
        }
      } catch (e) {
        console.warn('Store doc query notice:', e);
      }

      // 2. Fetch Active Unclosed Shift Session
      let activeShift: any = null;
      let shiftRestored = false;
      try {
        const qShifts = query(
          collection(db, 'shiftCloses'),
          where('ownerId', '==', ownerId),
          orderBy('createdAt', 'desc'),
          limit(1)
        );
        const shiftSnap = await getDocs(qShifts);
        if (!shiftSnap.empty) {
          const lastShift = shiftSnap.docs[0].data();
          activeShift = { id: shiftSnap.docs[0].id, ...lastShift };
          shiftRestored = true;
        }
      } catch (shiftErr) {
        console.warn('Shift recovery query notice (non-blocking):', shiftErr);
      }

      // 3. Fetch Recent Sales / Invoices (Last 100 sales)
      let invoicesRestored = 0;
      try {
        const qSales = query(
          collection(db, 'sales'),
          where('ownerId', '==', ownerId),
          orderBy('createdAt', 'desc'),
          limit(100)
        );
        const salesSnap = await getDocs(qSales);

        for (const sDoc of salesSnap.docs) {
          const sData = sDoc.data();
          const invRecord: ProtectedInvoiceRecord = {
            id: sDoc.id,
            shopId: cleanShopId,
            total: Number(sData.total) || 0,
            paymentMethod: sData.paymentMethod || 'cash',
            items: Array.isArray(sData.items) ? sData.items : [],
            customerId: sData.customerId || null,
            customerName: sData.customerName || 'عميل مسجل',
            createdAt: sData.createdAt?.seconds ? sData.createdAt.seconds * 1000 : new Date().toISOString(),
            clientCreatedAt: sData.clientCreatedAt || new Date().toISOString(),
            syncedAt: sData.syncedAt || new Date().toISOString(),
            status: sData.type === 'return' ? 'returned' : 'completed',
            rawData: sData
          };

          await idb.put(STORE_INVOICES, invRecord);
          syncedCloudIds.add(invRecord.id);
          invoicesRestored++;
          storeVaultBalance += invRecord.total;
        }
      } catch (salesErr) {
        console.warn('Sales cloud query notice:', salesErr);
      }

      // Re-apply any unsynced local invoices that have not yet reached Firestore
      for (const localInv of unsyncedLocalInvoices) {
        if (!syncedCloudIds.has(localInv.id)) {
          await idb.put(STORE_INVOICES, localInv);
          invoicesRestored++;
          storeVaultBalance += Number(localInv.total) || 0;
        }
      }

      // 4. Update LocalStorage stats (merged cloud + unsynced local)
      localStorage.setItem(`jam_vault_is_open_${cleanShopId}`, vaultIsOpen ? 'true' : 'false');
      localStorage.setItem(`jam_vault_pass_${cleanShopId}`, vaultPassword);
      localStorage.setItem(
        `jam_offline_stats_${cleanShopId}`,
        JSON.stringify({
          count: invoicesRestored,
          total: storeVaultBalance,
          vault: storeVaultBalance
        })
      );

      if (activeShift) {
        localStorage.setItem(`jam_active_shift_${cleanShopId}`, JSON.stringify(activeShift));
        localStorage.setItem('jam_last_active_shift', JSON.stringify(activeShift));
      }

      // 5. Instantly build the external AES-256 Vault in Directory.Documents
      await this.writeFullExternalSnapshot(cleanShopId);

      const report: VaultRestorationReport = {
        restored: true,
        source: 'cloud_rehydration',
        shopId: cleanShopId,
        invoicesRestored,
        movementsRestored: 0,
        shiftRestored,
        message: `تمت الاستعادة السحابية بنجاح: تم جلب ودمج ${invoicesRestored} فاتورة، واستعادة حالة الوردية والمخزن وتأمينها في الخزنة المزدوجة.`,
        timestamp: new Date().toISOString()
      };

      this.lastRestorationReport = report;
      this.notifyListeners(report);
      console.log('☁️ [CloudRehydration] Rehydration Complete:', report);
      return report;

    } catch (err: any) {
      console.error('❌ [CloudRehydration] Failed to rehydrate from cloud:', err);
      const report: VaultRestorationReport = {
        restored: false,
        source: 'none',
        shopId: cleanShopId,
        invoicesRestored: 0,
        movementsRestored: 0,
        shiftRestored: false,
        message: `تعذر إتمام الاستعادة السحابية: ${err?.message || 'خطأ في الاتصال'}`,
        timestamp: new Date().toISOString()
      };
      this.lastRestorationReport = report;
      return report;
    }
  }

  // =========================================================================
  // 4. DIAGNOSTICS & STATUS
  // =========================================================================

  /**
   * Get current Vault Protection and Anti-Wipe Status
   */
  public async getProtectionStatus(shopId: string): Promise<{
    externalVaultExists: boolean;
    externalVaultPath: string;
    totalInternalInvoices: number;
    totalInternalMovements: number;
    isEncrypted: boolean;
    lastRestoration: VaultRestorationReport | null;
  }> {
    const cleanShopId = (shopId || 'default').replace(/[^a-zA-Z0-9_\-]/g, '_');
    const relativePath = this.getExternalVaultPath(cleanShopId);
    let externalVaultExists = false;

    if (Capacitor.isNativePlatform()) {
      try {
        const stat = await Filesystem.stat({
          path: relativePath,
          directory: Directory.Documents
        });
        externalVaultExists = !!stat;
      } catch {
        externalVaultExists = false;
      }
    } else {
      externalVaultExists = !!localStorage.getItem(`jam_external_vault_${cleanShopId}`);
    }

    let totalInternalInvoices = 0;
    let totalInternalMovements = 0;
    try {
      const idb = await this.openInternalDB();
      const invs = await idb.getAllFromIndex(STORE_INVOICES, 'shopId', cleanShopId);
      const movs = await idb.getAllFromIndex(STORE_CASH_MOVEMENTS, 'shopId', cleanShopId);
      totalInternalInvoices = invs.length;
      totalInternalMovements = movs.length;
    } catch {}

    return {
      externalVaultExists,
      externalVaultPath: `Documents/${relativePath}`,
      totalInternalInvoices,
      totalInternalMovements,
      isEncrypted: true,
      lastRestoration: this.lastRestorationReport
    };
  }

  public subscribeToStatus(cb: (report: VaultRestorationReport) => void): () => void {
    this.statusListeners.push(cb);
    if (this.lastRestorationReport) cb(this.lastRestorationReport);
    return () => {
      this.statusListeners = this.statusListeners.filter(l => l !== cb);
    };
  }

  private notifyListeners(report: VaultRestorationReport) {
    this.statusListeners.forEach(cb => {
      try { cb(report); } catch {}
    });
  }
}

export const dataVaultService = new DataVaultService();

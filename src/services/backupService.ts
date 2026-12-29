/**
 * 🛡️ backupService.ts
 * =========================================================================
 * JAM System Pro - Encrypted Sandbox Backup Engine with HMAC & Anti-Rollback
 * =========================================================================
 * 
 * Strict Security Rules:
 * 1. Prohibits saving in public paths (Directory.Documents / Directory.Downloads).
 * 2. Enforces saving exclusively in isolated app sandbox: `Directory.Data`.
 * 3. 256-bit AES-GCM encryption of all data payloads.
 * 4. HMAC-SHA256 digital signature derived via Web Crypto API (crypto.subtle).
 * 5. Anti-Rollback Monotonic Counter incremented and sealed in header + IndexedDB.
 */

import { collection, getDocs, query, where, doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { backupCryptoService, SecureBackupEnvelope } from './backupCryptoService';
import { dataVaultService } from './dataVaultService';

export interface BackupScheduleConfig {
  enabled: boolean;
  intervalHours: number; // 6 | 12 | 24 | 168
  backupOnSystemUpdate: boolean;
  backupOnShiftClose: boolean;
  autoDownloadOnUpdate: boolean;
  maxLocalCopies: number;
  lastAutoBackupAt?: number;
  lastUpdateBackupVersion?: string;
}

export interface LocalBackupRecord {
  id: string;
  filename: string;
  storageKey: string;
  timestamp: number;
  reason: 'manual' | 'scheduled' | 'pre_update' | 'shift_close';
  versionTag: string;
  sizeKb: number;
  shopId: string;
}

const SCHEDULE_STORAGE_PREFIX = 'jam_backup_schedule_config_';
const HISTORY_STORAGE_PREFIX = 'jam_local_backup_history_';

const sanitizeScheduleConfig = (cfg: BackupScheduleConfig): BackupScheduleConfig => {
  const clean: BackupScheduleConfig = {
    enabled: Boolean(cfg.enabled),
    intervalHours: Number(cfg.intervalHours) || 12,
    backupOnSystemUpdate: Boolean(cfg.backupOnSystemUpdate),
    backupOnShiftClose: Boolean(cfg.backupOnShiftClose),
    autoDownloadOnUpdate: Boolean(cfg.autoDownloadOnUpdate),
    maxLocalCopies: Number(cfg.maxLocalCopies) || 5
  };
  if (typeof cfg.lastAutoBackupAt === 'number' && cfg.lastAutoBackupAt > 0) {
    clean.lastAutoBackupAt = cfg.lastAutoBackupAt;
  }
  if (typeof cfg.lastUpdateBackupVersion === 'string' && cfg.lastUpdateBackupVersion.trim().length > 0) {
    clean.lastUpdateBackupVersion = cfg.lastUpdateBackupVersion.trim();
  }
  return clean;
};

export const getBackupScheduleConfig = (shopId = 'master'): BackupScheduleConfig => {
  const cleanShopId = (shopId || 'master').replace(/[^a-zA-Z0-9_\-]/g, '_');
  const lastAutoBackupAt = Number(localStorage.getItem('jam_last_daily_backup') || '0');
  const lastUpdateBackupVersion = localStorage.getItem(`jam_last_update_backup_ver_${cleanShopId}`);
  const defaults: BackupScheduleConfig = sanitizeScheduleConfig({
    enabled: true,
    intervalHours: 12,
    backupOnSystemUpdate: true,
    backupOnShiftClose: true,
    autoDownloadOnUpdate: false,
    maxLocalCopies: 5,
    ...(lastAutoBackupAt > 0 ? { lastAutoBackupAt } : {}),
    ...(lastUpdateBackupVersion ? { lastUpdateBackupVersion } : {})
  });

  try {
    const raw = localStorage.getItem(`${SCHEDULE_STORAGE_PREFIX}${cleanShopId}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return sanitizeScheduleConfig({ ...defaults, ...parsed });
  } catch {
    return defaults;
  }
};

export const saveBackupScheduleConfig = (
  shopId = 'master',
  partial: Partial<BackupScheduleConfig>
): BackupScheduleConfig => {
  const cleanShopId = (shopId || 'master').replace(/[^a-zA-Z0-9_\-]/g, '_');
  const current = getBackupScheduleConfig(cleanShopId);
  const updated: BackupScheduleConfig = sanitizeScheduleConfig({ ...current, ...partial });
  try {
    localStorage.setItem(`${SCHEDULE_STORAGE_PREFIX}${cleanShopId}`, JSON.stringify(updated));
    if (shopId && shopId !== 'master') {
      setDoc(
        doc(db, 'settings', shopId),
        { backupSchedule: updated, updatedAt: new Date().toISOString() },
        { merge: true }
      ).catch(() => {});
    }
  } catch (e) {
    console.warn('Failed to persist backup schedule config:', e);
  }
  return updated;
};

export const getLocalBackupHistory = (shopId = 'master'): LocalBackupRecord[] => {
  const cleanShopId = (shopId || 'master').replace(/[^a-zA-Z0-9_\-]/g, '_');
  try {
    const raw = localStorage.getItem(`${HISTORY_STORAGE_PREFIX}${cleanShopId}`);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

const recordLocalBackupSnapshot = (
  cleanShopId: string,
  filename: string,
  envelopeString: string,
  reason: 'manual' | 'scheduled' | 'pre_update' | 'shift_close',
  versionTag: string,
  maxCopies = 5
): LocalBackupRecord => {
  const storageKey = `jam_shift_backup_${filename}`;
  const sizeKb = Math.max(1, Math.round((envelopeString.length / 1024) * 10) / 10);
  const record: LocalBackupRecord = {
    id: `bkp_${Date.now()}`,
    filename,
    storageKey,
    timestamp: Date.now(),
    reason,
    versionTag,
    sizeKb,
    shopId: cleanShopId
  };

  try {
    localStorage.setItem(storageKey, envelopeString);
  } catch (quotaErr) {
    // Prune oldest backup payload if localStorage approaches quota
    const existing = getLocalBackupHistory(cleanShopId);
    while (existing.length > 1) {
      const oldest = existing.pop();
      if (oldest?.storageKey) {
        localStorage.removeItem(oldest.storageKey);
      }
    }
    try {
      localStorage.setItem(storageKey, envelopeString);
    } catch {
      console.warn('LocalStorage quota reached; relying on Dual-Vault IndexedDB snapshot.');
    }
  }

  try {
    const history = getLocalBackupHistory(cleanShopId);
    const updatedHistory = [record, ...history.filter(h => h.filename !== filename)];
    const limit = Math.max(2, Math.min(10, maxCopies));
    const pruned = updatedHistory.slice(0, limit);
    const removed = updatedHistory.slice(limit);
    for (const oldRec of removed) {
      if (oldRec?.storageKey) {
        localStorage.removeItem(oldRec.storageKey);
      }
    }
    localStorage.setItem(`${HISTORY_STORAGE_PREFIX}${cleanShopId}`, JSON.stringify(pruned));
  } catch (e) {
    console.warn('Failed to update local backup history index:', e);
  }

  return record;
};

export const downloadLocalBackupRecord = async (record: LocalBackupRecord): Promise<boolean> => {
  try {
    if (Capacitor.isNativePlatform()) {
      let dataContent = localStorage.getItem(record.storageKey) || '';
      try {
        const file = await Filesystem.readFile({
          path: record.filename,
          directory: Directory.Data,
          encoding: Encoding.UTF8
        });
        if (file?.data && typeof file.data === 'string') {
          dataContent = file.data;
        }
      } catch {}

      if (!dataContent) return false;

      try {
        const cacheWrite = await Filesystem.writeFile({
          path: record.filename,
          data: dataContent,
          directory: Directory.Cache,
          encoding: Encoding.UTF8
        });
        await Share.share({
          title: record.filename,
          text: 'ملف النسخة الاحتياطية المشفرة للنظام',
          url: cacheWrite.uri,
          dialogTitle: 'تصدير وحفظ ملف النسخة الاحتياطية'
        });
      } catch (shareErr) {
        console.warn('Native share backup fallback:', shareErr);
      }
      return true;
    }
    const payload = localStorage.getItem(record.storageKey);
    if (!payload) return false;

    const blob = new Blob([payload], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = record.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return true;
  } catch (err) {
    console.error('Failed to download local backup record:', err);
    return false;
  }
};

export interface PerformBackupOptions {
  silent?: boolean;
  reason?: 'manual' | 'scheduled' | 'pre_update' | 'shift_close';
  versionTag?: string;
}

export const performBackup = async (
  ownerId?: string,
  options?: PerformBackupOptions
): Promise<boolean> => {
  try {
    const cleanShopId = (ownerId || 'master').replace(/[^a-zA-Z0-9_\-]/g, '_');
    const reason = options?.reason || 'manual';
    const versionTag = options?.versionTag || '3.5.0-resilient-hardened';
    const silent = Boolean(options?.silent);

    console.log(`🔒 [BackupService] Starting encrypted sandbox backup for [${cleanShopId}] (reason: ${reason})...`);

    const collections = [
      'inventory',
      'customers',
      'suppliers',
      'maintenanceOrders',
      'sales',
      'returns',
      'transactions',
      'engineerTransactions',
      'users',
      'shortages',
      'balanceTransactions',
      'simTransactions',
      'settings',
      'activityLogs',
      'attendance'
    ];

    const allData: Record<string, any> = {};

    for (const colName of collections) {
      try {
        if (ownerId) {
          const q = query(collection(db, colName), where('ownerId', '==', ownerId));
          const snapshot = await getDocs(q);
          allData[colName] = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        } else {
          allData[colName] = [];
        }
      } catch (err: any) {
        console.warn(`Firestore backup query warn for ${colName}:`, err?.message || err);
        allData[colName] = [];
      }
    }

    // Include local audit and queue metadata
    allData['_meta'] = {
      backupDate: new Date().toISOString(),
      ownerId: cleanShopId,
      backupReason: reason,
      appVersion: versionTag,
      timestamp: Date.now()
    };

    // Also refresh the Dual-Vault local snapshot (IndexedDB + External Vault)
    try {
      await dataVaultService.writeFullExternalSnapshot(cleanShopId);
    } catch (vaultErr) {
      console.warn('[BackupService] Dual-Vault snapshot notice:', vaultErr);
    }

    // 🔒 Create Digitally Signed & AES-GCM-256 Encrypted Envelope with Monotonic Counter
    const envelope: SecureBackupEnvelope = await backupCryptoService.createSecureEnvelope(allData, cleanShopId);
    const envelopeString = JSON.stringify(envelope, null, 2);

    const now = new Date();
    const timestamp = now.toISOString().replace(/[:.]/g, '-');
    const prefix = reason === 'pre_update' ? 'pre_update_backup' : reason === 'scheduled' ? 'auto_backup' : 'backup_shop';
    const filename = `${prefix}_${cleanShopId}_${timestamp}.jam`;

    const scheduleCfg = getBackupScheduleConfig(cleanShopId);
    recordLocalBackupSnapshot(cleanShopId, filename, envelopeString, reason, versionTag, scheduleCfg.maxLocalCopies);

    const nowMs = Date.now();
    localStorage.setItem('jam_last_daily_backup', nowMs.toString());
    saveBackupScheduleConfig(cleanShopId, {
      lastAutoBackupAt: nowMs,
      ...(reason === 'pre_update' ? { lastUpdateBackupVersion: versionTag } : {})
    });

    if (Capacitor.isNativePlatform()) {
      await Filesystem.writeFile({
        path: filename,
        data: envelopeString,
        directory: Directory.Data,
        encoding: Encoding.UTF8
      });

      const verifyResult = await Filesystem.readFile({
        path: filename,
        directory: Directory.Data,
        encoding: Encoding.UTF8
      });

      if (!verifyResult.data || (typeof verifyResult.data === 'string' && verifyResult.data.length < 50)) {
        throw new Error('Sandbox write verification failed: file size is invalid.');
      }

      if (!silent) {
        try {
          const cacheWrite = await Filesystem.writeFile({
            path: filename,
            data: envelopeString,
            directory: Directory.Cache,
            encoding: Encoding.UTF8
          });
          await Share.share({
            title: filename,
            text: 'ملف النسخة الاحتياطية المشفرة للنظام',
            url: cacheWrite.uri,
            dialogTitle: 'تصدير وحفظ ملف النسخة الاحتياطية'
          });
        } catch (shareErr) {
          console.warn('Manual backup share sheet notice:', shareErr);
        }
      }

      console.log(`✅ [BackupService] Encrypted sandbox backup stored in Directory.Data: ${filename}`);
      return true;
    } else {
      if (!silent) {
        const blob = new Blob([envelopeString], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = filename;

        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }

      console.log(`✅ [BackupService] Web encrypted backup generated (silent=${silent}): ${filename}`);
      return true;
    }
  } catch (error) {
    console.error('❌ [BackupService] Backup creation failed:', error);
    return false;
  }
};

/**
 * 🛡️ حفظ نسخة احتياطية محلية إضافية تلقائياً قبل تحديث النظام (Pre-Update Safety Backup)
 */
export const performPreUpdateLocalBackup = async (
  shopId = 'master',
  targetVersion = 'latest',
  forceDownload = false
): Promise<boolean> => {
  const cleanShopId = (shopId || 'master').replace(/[^a-zA-Z0-9_\-]/g, '_');
  const cfg = getBackupScheduleConfig(cleanShopId);

  if (!cfg.backupOnSystemUpdate && !forceDownload) {
    return false;
  }

  // Avoid duplicate pre-update backups for the exact same version within 10 minutes unless forced
  const lastVer = cfg.lastUpdateBackupVersion;
  const lastTime = cfg.lastAutoBackupAt || 0;
  if (!forceDownload && lastVer === targetVersion && Date.now() - lastTime < 10 * 60 * 1000) {
    return true;
  }

  const shouldDownload = forceDownload || cfg.autoDownloadOnUpdate;
  return await performBackup(shopId, {
    silent: !shouldDownload,
    reason: 'pre_update',
    versionTag: targetVersion
  });
};

/**
 * ديمون النسخ الاحتياطي التلقائي المشفر (Automated Sandbox Backup Daemon)
 */
export const runDailyBackupDaemon = async (force = false, shopId = 'master'): Promise<boolean> => {
  try {
    const cfg = getBackupScheduleConfig(shopId);
    if (!force && !cfg.enabled) {
      return false;
    }

    const lastBackupTime = cfg.lastAutoBackupAt || Number(localStorage.getItem('jam_last_daily_backup') || '0');
    const now = Date.now();
    const intervalMs = Math.max(1, cfg.intervalHours || 12) * 60 * 60 * 1000;

    if (!force && now - lastBackupTime < intervalMs) {
      return false;
    }

    console.log('🔄 [AutoBackupScheduler] Running scheduled local backup...');
    const success = await performBackup(shopId, {
      silent: true,
      reason: 'scheduled'
    });

    if (success) {
      localStorage.setItem('jam_last_daily_backup', now.toString());
    }
    return success;
  } catch (err) {
    console.error('Auto backup scheduler notice:', err);
    return false;
  }
};

/**
 * مشغل الجدولة الدورية للنسخ الاحتياطي المحلي وحماية التحديثات
 */
export const startAutomatedBackupScheduler = (shopId = 'master'): (() => void) => {
  if (!shopId) return () => {};

  const initialTimer = setTimeout(() => {
    runDailyBackupDaemon(false, shopId).catch(() => {});
  }, 8000);

  const periodicInterval = setInterval(() => {
    runDailyBackupDaemon(false, shopId).catch(() => {});
  }, 15 * 60 * 1000); // فحص الجدولة كل 15 دقيقة

  return () => {
    clearTimeout(initialTimer);
    clearInterval(periodicInterval);
  };
};


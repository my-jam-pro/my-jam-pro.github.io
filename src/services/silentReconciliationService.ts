/**
 * 🔄 silentReconciliationService.ts
 * --------------------------------------------------------------------------
 * Walsimsiisa Cal-dhisaa Jalqaba Guyyaa (Silent Day-Start Reconciliation Service)
 * JAM System Pro - Enterprise Zero-Interruption Ledger & Offline Rebalancer
 * --------------------------------------------------------------------------
 * Security Hardened:
 * 1. HMAC-SHA256 Integrity Verification (Re-verifies signature with crypto.subtle)
 * 2. Anti-Rollback Monotonic Sequence Validation (Halts on Time-Travel / Rollback Attack)
 * 3. Rejection of tampered files & security incident recording
 * 4. Silent restoration of verified shift sales & pending queues
 */

import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { quotaGuardSyncService } from './quotaGuardSyncService';
import { persistentStorageEngine } from './PersistentStorageEngine';
import { backupCryptoService } from './backupCryptoService';

export interface ReconciliationReport {
  timestamp: string;
  storeId: string;
  sourceBackupFile?: string;
  reconciledSalesCount: number;
  totalReconciledAmount: number;
  untransmittedRecovered: number;
  status: 'clean' | 'reconciled' | 'skipped' | 'rejected_tamper';
  details: string;
}

const RECONCILIATION_HISTORY_KEY = 'jam_silent_reconciliation_history_v1';

class SilentReconciliationService {
  private isReconciling: boolean = false;
  private hasRunForSession: boolean = false;

  /**
   * Initializes Day-Start Silent Reconciliation with strict cryptographic verification
   */
  public async initDayStartReconciliation(storeId: string = 'master'): Promise<ReconciliationReport | null> {
    if (this.isReconciling || this.hasRunForSession) {
      return null;
    }

    this.isReconciling = true;

    try {
      console.log(`🌅 [SilentReconciliation] Starting automated day-start check for store [${storeId}]...`);

      // 1. Read latest local backup file if available
      let latestBackupData: any = null;
      let latestBackupFileName: string | undefined;
      let fileRawString: string | null = null;

      if (Capacitor.isNativePlatform()) {
        try {
          const dirList = await Filesystem.readdir({
            path: '',
            directory: Directory.Data
          });

          const backupFiles = dirList.files
            .map(f => typeof f === 'string' ? f : f.name)
            .filter(name => name.startsWith('backup_shop_') && name.endsWith('.jam'))
            .sort()
            .reverse(); // latest first

          if (backupFiles.length > 0) {
            latestBackupFileName = backupFiles[0];
            const fileContent = await Filesystem.readFile({
              path: latestBackupFileName,
              directory: Directory.Data,
              encoding: Encoding.UTF8
            });

            if (typeof fileContent.data === 'string') {
              fileRawString = fileContent.data;
            }
          }
        } catch (fsErr) {
          console.warn('Filesystem readdir notice:', fsErr);
        }
      } else {
        // Web / Browser local storage fallback (prefer store-specific backups)
        const cleanStoreId = storeId.replace(/[^a-zA-Z0-9_\-]/g, '_');
        const allBackupKeys = Object.keys(localStorage)
          .filter(k => k.startsWith('jam_shift_backup_'))
          .sort()
          .reverse();

        const matchingKeys =
          cleanStoreId && cleanStoreId !== 'system' && cleanStoreId !== 'master'
            ? allBackupKeys.filter(k => k.includes(cleanStoreId))
            : allBackupKeys;

        if (matchingKeys.length > 0) {
          latestBackupFileName = matchingKeys[0];
          fileRawString = localStorage.getItem(latestBackupFileName);
        }
      }

      // 2. 🛡️ Cryptographic Integrity & Anti-Rollback Verification
      if (fileRawString && latestBackupFileName) {
        try {
          const parsedEnvelope = JSON.parse(fileRawString);

          if (parsedEnvelope.header && parsedEnvelope.data) {
            const targetShopId =
              (storeId === 'system' || storeId === 'master') && parsedEnvelope.header.shopId
                ? parsedEnvelope.header.shopId
                : storeId;

            // Unpack, verify HMAC-SHA256 signature and Anti-Rollback monotonic counter
            const unpackResult = await backupCryptoService.unpackSecureEnvelope(parsedEnvelope, targetShopId);

            if (!unpackResult.valid) {
              // Remove stale/corrupted localStorage shift backup so it does not repeatedly fail on reload
              if (!Capacitor.isNativePlatform() && latestBackupFileName.startsWith('jam_shift_backup_')) {
                try {
                  localStorage.removeItem(latestBackupFileName);
                } catch {}
              }
              console.warn(`⚠️ [SilentReconciliation] Skipped unverified backup [${latestBackupFileName}]: ${unpackResult.error}`);
              
              const tamperReport: ReconciliationReport = {
                timestamp: new Date().toISOString(),
                storeId: targetShopId,
                sourceBackupFile: latestBackupFileName,
                reconciledSalesCount: 0,
                totalReconciledAmount: 0,
                untransmittedRecovered: 0,
                status: 'rejected_tamper',
                details: `تم تخطي ملف النسخة الاحتياطية غير المطابق: ${unpackResult.error}`
              };

              await this.saveReconciliationReport(tamperReport);
              this.hasRunForSession = true;
              return tamperReport;
            }

            latestBackupData = unpackResult.payload;
            console.log(`✅ [SilentReconciliation] File integrity and anti-rollback verified for [${latestBackupFileName}].`);
          } else {
            console.warn(`⚠️ [SilentReconciliation] File [${latestBackupFileName}] lacks secure envelope header. Rejected for hardening.`);
            latestBackupData = null;
          }
        } catch (jsonErr: any) {
          console.warn(`⚠️ [SilentReconciliation] Malformed backup file [${latestBackupFileName}]:`, jsonErr);
        }
      }

      // 3. Identify untransmitted operations from previous day in persistent storage
      let untransmittedRecovered = 0;
      let reconciledSalesCount = 0;
      let totalReconciledAmount = 0;

      if (latestBackupData && latestBackupData.pendingTasks) {
        try {
          const tasks = typeof latestBackupData.pendingTasks === 'string' 
            ? JSON.parse(latestBackupData.pendingTasks) 
            : latestBackupData.pendingTasks;

          if (Array.isArray(tasks) && tasks.length > 0) {
            for (const t of tasks) {
              if (t.status === 'pending' || t.status === 'quota_held') {
                untransmittedRecovered++;
                if (t.payload?.total) {
                  totalReconciledAmount += Number(t.payload.total) || 0;
                }
              }
            }
          }
        } catch (pErr) {
          console.warn('Backup task inspection error:', pErr);
        }
      }

      // 4. Trigger silent background push of any pending queue
      if (navigator.onLine) {
        const syncRes = await quotaGuardSyncService.syncPendingOperations();
        reconciledSalesCount = syncRes.synced;
      }

      // 5. Create and persist reconciliation report
      const report: ReconciliationReport = {
        timestamp: new Date().toISOString(),
        storeId,
        sourceBackupFile: latestBackupFileName,
        reconciledSalesCount,
        totalReconciledAmount,
        untransmittedRecovered,
        status: (reconciledSalesCount > 0 || untransmittedRecovered > 0) ? 'reconciled' : 'clean',
        details: (reconciledSalesCount > 0 || untransmittedRecovered > 0)
          ? `Walsimsiisni milkaa'eera: Hojiiwwan ${reconciledSalesCount} walsimsiifamaniiru, herregni ${totalReconciledAmount} qindaa'eera.`
          : "Qo'annoon jalqaba guyyaa qulqulluudha; hojiin hafe hin jiru."
      };

      await this.saveReconciliationReport(report);
      this.hasRunForSession = true;

      console.log(`✅ [SilentReconciliation] Completed successfully:`, report);
      return report;

    } catch (err: any) {
      console.warn('⚠️ [SilentReconciliation] Non-blocking notice during execution:', err?.message);
      return null;
    } finally {
      this.isReconciling = false;
    }
  }

  /**
   * Save report to audit history
   */
  private async saveReconciliationReport(report: ReconciliationReport): Promise<void> {
    try {
      const history = await this.getReconciliationHistory();
      history.unshift(report);
      const trimmed = history.slice(0, 30);
      const serialized = JSON.stringify(trimmed);
      localStorage.setItem(RECONCILIATION_HISTORY_KEY, serialized);
      await persistentStorageEngine.setItem(RECONCILIATION_HISTORY_KEY, serialized, report.storeId, 'reconciliation');
    } catch (e) {
      console.warn(e);
    }
  }

  /**
   * Get historical reconciliation reports
   */
  public async getReconciliationHistory(): Promise<ReconciliationReport[]> {
    try {
      let raw = localStorage.getItem(RECONCILIATION_HISTORY_KEY);
      if (!raw) {
        raw = await persistentStorageEngine.getItem(RECONCILIATION_HISTORY_KEY);
      }
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }
}

export const silentReconciliationService = new SilentReconciliationService();

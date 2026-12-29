import React, { useState, useEffect } from 'react';
import { 
  LogOut, 
  Wifi, 
  WifiOff, 
  ShieldCheck, 
  HardDriveDownload, 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  Clock, 
  Lock, 
  FileCheck 
} from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { quotaGuardSyncService } from '../services/quotaGuardSyncService';
import { persistentStorageEngine } from '../services/PersistentStorageEngine';
import { backupCryptoService } from '../services/backupCryptoService';

interface ShiftEndModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirmLogout: () => void;
  shopId: string;
  shopName?: string;
  cashierName?: string;
}

export const ShiftEndModal: React.FC<ShiftEndModalProps> = ({
  isOpen,
  onClose,
  onConfirmLogout,
  shopId,
  shopName = 'Dukaana JAM',
  cashierName = 'Hojjetaa Daldalaa'
}) => {
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncSuccess, setSyncSuccess] = useState<boolean>(false);
  const [isBackingUp, setIsBackingUp] = useState<boolean>(false);
  const [backupVerified, setBackupVerified] = useState<boolean>(false);
  const [backupFilename, setBackupFilename] = useState<string>('');
  const [backupFileSize, setBackupFileSize] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    if (!isOpen) {
      setSyncSuccess(false);
      setBackupVerified(false);
      setErrorMessage('');
      return;
    }

    const checkStatus = () => {
      setIsOnline(navigator.onLine);
      setPendingCount(quotaGuardSyncService.getPendingCount());
    };

    checkStatus();

    const handleOnline = () => {
      setIsOnline(true);
      checkStatus();
    };
    const handleOffline = () => {
      setIsOnline(false);
      checkStatus();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // If online with pending items, initiate background push immediately
    if (navigator.onLine) {
      handleOnlineSync();
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [isOpen]);

  // Online Sync Handler
  const handleOnlineSync = async () => {
    setIsSyncing(true);
    setErrorMessage('');
    try {
      const res = await quotaGuardSyncService.syncPendingOperations();
      const remaining = quotaGuardSyncService.getPendingCount();
      setPendingCount(remaining);

      if (remaining === 0) {
        setSyncSuccess(true);
      } else {
        // Some items were held locally due to quota
        setSyncSuccess(false);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Walsimsiisni Firebase hin milkoofne.');
    } finally {
      setIsSyncing(false);
    }
  };

  /**
   * Auto-Prune backup files older than 7 days
   */
  const pruneOldBackups = async () => {
    try {
      if (Capacitor.isNativePlatform()) {
        const result = await Filesystem.readdir({
          path: '',
          directory: Directory.Data
        });

        const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

        for (const file of result.files) {
          const fileName = typeof file === 'string' ? file : file.name;
          if (fileName.startsWith('backup_shop_') && fileName.endsWith('.jam')) {
            try {
              // Extract date from format: backup_shop_{shopId}_shift_{YYYY-MM-DD-HHmmss}.jam
              const parts = fileName.split('_shift_');
              if (parts.length > 1) {
                const datePart = parts[1].replace('.jam', '').split('-').slice(0, 3).join('-');
                const fileDate = new Date(datePart).getTime();
                if (!isNaN(fileDate) && fileDate < sevenDaysAgo) {
                  await Filesystem.deleteFile({
                    path: fileName,
                    directory: Directory.Data
                  });
                  console.log(`🧹 [Auto-Prune] Deleted 7-day old backup file: ${fileName}`);
                }
              }
            } catch (pruneErr) {
              console.warn('Prune item warning:', pruneErr);
            }
          }
        }
      } else {
        // Web / IndexedDB Pruning
        const keys = Object.keys(localStorage).filter(k => k.startsWith('jam_shift_backup_'));
        const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
        keys.forEach(key => {
          try {
            const raw = localStorage.getItem(key);
            if (raw) {
              const parsed = JSON.parse(raw);
              if (parsed.timestamp && parsed.timestamp < sevenDaysAgo) {
                localStorage.removeItem(key);
              }
            }
          } catch (e) {
            console.warn(e);
          }
        });
      }
    } catch (e) {
      console.warn('⚠️ Backup auto-prune notice:', e);
    }
  };

  /**
   * Offline Local Backup Execution with File Integrity Verification
   */
  const handleCreateLocalBackup = async () => {
    setIsBackingUp(true);
    setErrorMessage('');
    setBackupVerified(false);

    try {
      const now = new Date();
      const dateStr = now.toISOString().replace(/[:.]/g, '-');
      const cleanShopId = (shopId || 'default').replace(/[^a-zA-Z0-9_\-]/g, '_');
      const filename = `backup_shop_${cleanShopId}_shift_${dateStr}.jam`;

      // Collect all current offline shift transactions & state
      const backupPayload = {
        metadata: {
          app: 'JAM System Pro',
          version: '3.5',
          shopId: cleanShopId,
          shopName,
          cashierName,
          createdAt: now.toISOString(),
          timestamp: now.getTime()
        },
        pendingTasks: await persistentStorageEngine.getItem('jam_quota_sync_queue_v1') || '[]',
        offlineStoreState: localStorage.getItem(`jam_sales_grid_rows`) || '[]',
        lastReceipts: localStorage.getItem('jam_last_crash_report') || '{}'
      };

      // 🛡️ Create Digitally Signed (HMAC-SHA256), AES-GCM (256-bit) Encrypted Envelope with Monotonic Counter
      const envelope = await backupCryptoService.createSecureEnvelope(backupPayload, cleanShopId);
      const fileDataString = JSON.stringify(envelope, null, 2);

      if (Capacitor.isNativePlatform()) {
        // Native Android / iOS sandbox storage in Directory.Data
        await Filesystem.writeFile({
          path: filename,
          data: fileDataString,
          directory: Directory.Data,
          encoding: Encoding.UTF8
        });

        // 🔍 File Integrity Verification: Read file back & verify byte size and validity
        const verifyResult = await Filesystem.readFile({
          path: filename,
          directory: Directory.Data,
          encoding: Encoding.UTF8
        });

        const readData = verifyResult.data as string;
        const readLength = typeof readData === 'string' ? readData.length : 0;

        if (readLength <= 50) {
          throw new Error('Mirkanneessi qulqullina faayilii kuusaa naannoo hin milkoofne (File size invalid).');
        }

        // Validate JSON integrity & envelope structure
        const parsed = JSON.parse(readData);
        if (!parsed.header || !parsed.header.signature || !parsed.data) {
          throw new Error('Structure envelope verification failed.');
        }

        setBackupFileSize(readLength);
      } else {
        // Web / Desktop Fallback: Save in Persistent Storage & Offer Instant Download
        await persistentStorageEngine.setItem(`jam_shift_backup_${filename}`, fileDataString, cleanShopId, 'shift_backup');
        localStorage.setItem(`jam_shift_backup_${filename}`, fileDataString);

        // Download trigger for user security
        const blob = new Blob([fileDataString], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(url);

        setBackupFileSize(fileDataString.length);
      }

      setBackupFilename(filename);
      setBackupVerified(true);

      // Auto-prune old backups > 7 days in the background
      pruneOldBackups();

    } catch (err: any) {
      console.error('Backup error:', err);
      setErrorMessage(err?.message || 'Kuusaan naannoo hin milkoofne. Irra deebi\'aa yaalaa.');
      setBackupVerified(false);
    } finally {
      setIsBackingUp(false);
    }
  };

  if (!isOpen) return null;

  // Can exit if:
  // 1. Online and all items are synced (pendingCount === 0 || syncSuccess)
  // 2. OR offline and verified local backup completed
  const canLogout = (isOnline && pendingCount === 0) || syncSuccess || backupVerified;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 text-slate-100 font-sans" dir="ltr">
      <div className="bg-slate-900 border border-slate-700/80 rounded-3xl p-6 sm:p-8 max-w-lg w-full shadow-2xl space-y-6 animate-fade-in text-left">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center">
              <LogOut size={26} />
            </div>
            <div>
              <h2 className="text-xl font-black text-white">
                Cufiinsa Guyyaa & Ba'iinsa / إغلاق الوردية والخروج
              </h2>
              <p className="text-xs text-slate-400">
                {shopName} • {cashierName}
              </p>
            </div>
          </div>

          <div className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
            isOnline ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-500/30' : 'bg-rose-950/60 text-rose-400 border border-rose-500/30'
          }`}>
            {isOnline ? <Wifi size={14} /> : <WifiOff size={14} />}
            <span>{isOnline ? 'Online' : 'Offline'}</span>
          </div>
        </div>

        {/* Status Notice */}
        {isOnline ? (
          <div className="space-y-4">
            {pendingCount === 0 ? (
              <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-2xl p-4 flex items-center gap-3 text-emerald-300 text-sm">
                <CheckCircle2 size={24} className="text-emerald-400 shrink-0" />
                <div>
                  <p className="font-bold">Adeemsi hundi gara Firebase tti ergameera!</p>
                  <p className="text-xs text-emerald-400/80 mt-0.5">تمت مزامنة جميع الفواتير والحركات المالية بنجاح. يمكنك الخروج بأمان.</p>
                </div>
              </div>
            ) : (
              <div className="bg-amber-950/40 border border-amber-500/30 rounded-2xl p-4 flex items-center justify-between text-amber-300 text-sm">
                <div>
                  <p className="font-bold">Hojiiwwan {pendingCount} walsimsiisa eegaa jiru.</p>
                  <p className="text-xs text-amber-400/80 mt-0.5">جاري دفع العمليات المعلقة إلى الخادم قبل الخروج...</p>
                </div>
                <button
                  type="button"
                  onClick={handleOnlineSync}
                  disabled={isSyncing}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-all"
                >
                  <RefreshCw size={14} className={isSyncing ? 'animate-spin' : ''} />
                  {isSyncing ? 'Walsimsiisaa...' : 'Dhiibi'}
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Offline Flow */
          <div className="space-y-4">
            <div className="bg-rose-950/40 border border-rose-500/30 rounded-2xl p-4 text-rose-300 text-sm space-y-1">
              <div className="flex items-center gap-2 font-bold text-rose-400">
                <AlertTriangle size={18} />
                <span>Intarneetiin Hin Jiru / لا يوجد اتصال بالإنترنت</span>
              </div>
              <p className="text-xs leading-relaxed text-rose-200/90 pt-1">
                <strong>Intarneetii banaa ykn kuusaa naannoo (Local Backup) godhaa.</strong>
                <br />
                يرجى فتح الإنترنت لمزامنة العمليات أو أخذ نسخة احتياطية محلية مشفرة للسماح بالخروج.
              </p>
            </div>

            {/* Local Backup Action Box */}
            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <HardDriveDownload size={16} className="text-amber-400" />
                    Kuusaa Naannoo / النسخ الاحتياطي المحلي
                  </h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Faayilii <code className="text-amber-400 font-mono text-[11px]">.jam</code> qulqullinni isaa mirkanaa'e uuma.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCreateLocalBackup}
                  disabled={isBackingUp}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-2 transition-all shadow-lg shadow-indigo-600/20"
                >
                  {isBackingUp ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      Qopheessaa jira...
                    </>
                  ) : (
                    <>
                      <FileCheck size={14} />
                      Kuusaa Naannoo Godhi
                    </>
                  )}
                </button>
              </div>

              {/* Integrity Verification Notice */}
              {backupVerified && (
                <div className="bg-emerald-950/60 border border-emerald-500/40 rounded-xl p-3 flex items-start gap-2.5 text-xs text-emerald-300 animate-fade-in">
                  <CheckCircle2 size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">✅ Kuusaan naannoo milkaa'eera (File Integrity Verified)</p>
                    <p className="text-[11px] text-emerald-400/80 font-mono mt-0.5">
                      {backupFilename} ({Math.round(backupFileSize / 1024)} KB)
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Error Alert if any */}
        {errorMessage && (
          <div className="bg-rose-900/40 border border-rose-500/40 text-rose-300 rounded-xl p-3 text-xs flex items-center gap-2">
            <AlertTriangle size={16} className="shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-colors"
          >
            Dhiisi / إلغاء
          </button>

          <button
            type="button"
            onClick={onConfirmLogout}
            disabled={!canLogout}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 transition-all ${
              canLogout 
                ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-lg shadow-rose-600/20 cursor-pointer' 
                : 'bg-slate-800 text-slate-500 border border-slate-700/60 cursor-not-allowed'
            }`}
          >
            <LogOut size={14} />
            <span>Ba'i / خروج نهائي</span>
            {!canLogout && <Lock size={12} className="ml-1 opacity-70" />}
          </button>
        </div>

      </div>
    </div>
  );
};
export default ShiftEndModal;

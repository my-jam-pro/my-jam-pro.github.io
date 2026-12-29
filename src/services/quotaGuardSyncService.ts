/**
 * 🛡️ quotaGuardSyncService.ts
 * --------------------------------------------------------------------------
 * Sirna Cal-dhisaa fi Hifannaa Quota Eegu (Silent Quota Guard & Background Sync)
 * JAM System Pro - Enterprise Offline & Spark Plan Protection Engine
 * --------------------------------------------------------------------------
 * 1. Yeroo intarneetiin jirutti adeemsaalee duubaan (background) gara Firebase tti erga.
 * 2. Yoo Firebase Spark QuotaExceeded / ResourceExhausted qunname:
 *    - Hojjetaa daldalaaf (cashier) ergaa sodaachisaa agarsiisuu dhowwa (0ms silent fallback).
 *    - Hojiiwwan hin darbine hatattamaan kuusaa amansiisaa naannoo (IndexedDB / SQLite) keessatti qaba.
 *    - Ergaa icciitii qofa kan Abbaa Pirojektii / SuperAdmin bira ga'u galmeessa:
 *      «⚠️ Hubachiisa Abbaaf: Dukaana [Maqaa/ID] - Hojjetaan [Maqaa] adeemsi [Lakkoofsa] sababa daangaa Firebase guutameef naannootti qabameera.»
 */

import { 
  collection, 
  doc, 
  setDoc, 
  addDoc,
  writeBatch, 
  serverTimestamp 
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { persistentStorageEngine } from './PersistentStorageEngine';

export interface QuotaSyncTask {
  id: string;
  storeId: string;
  storeName?: string;
  cashierId: string;
  cashierName: string;
  collectionName: string;
  action: 'create' | 'update' | 'delete';
  payload: any;
  clientCreatedAt: string;
  syncedAt?: string | null;
  retryCount: number;
  status: 'pending' | 'quota_held' | 'synced' | 'failed';
  lastError?: string;
}

export interface OwnerQuotaAlert {
  id: string;
  storeId: string;
  storeName: string;
  cashierId: string;
  cashierName: string;
  heldCount: number;
  timestamp: string;
  message: string;
  resolved: boolean;
}

const STORAGE_QUEUE_KEY = 'jam_quota_sync_queue_v1';
const OWNER_ALERTS_KEY = 'jam_owner_quota_alerts_v1';

class QuotaGuardSyncService {
  private inMemoryQueue: QuotaSyncTask[] = [];
  private isSyncing: boolean = false;
  private isQuotaExhausted: boolean = false;
  private quotaRetryTimer: any = null;
  private alertListeners: Array<(alerts: OwnerQuotaAlert[]) => void> = [];

  constructor() {
    this.init();
  }

  private async init() {
    if (typeof window === 'undefined') return;

    // Load persisted tasks from persistent storage
    await this.loadQueueFromStorage();

    // Listen to online events for automatic background flushing
    window.addEventListener('online', () => {
      console.log('🌐 [QuotaGuard] Network is online. Triggering silent background sync.');
      this.syncPendingOperations();
    });

    // Periodic background sync check every 60 seconds if online
    setInterval(() => {
      if (navigator.onLine && !this.isQuotaExhausted && this.inMemoryQueue.length > 0) {
        this.syncPendingOperations();
      }
    }, 60000);
  }

  /**
   * Load stored queue from Persistent Storage Engine & LocalStorage
   */
  private async loadQueueFromStorage(): Promise<void> {
    try {
      let raw = localStorage.getItem(STORAGE_QUEUE_KEY);
      if (!raw) {
        raw = await persistentStorageEngine.getItem(STORAGE_QUEUE_KEY);
      }
      if (raw) {
        this.inMemoryQueue = JSON.parse(raw);
      }
    } catch (e) {
      console.warn('⚠️ [QuotaGuard] Notice loading persisted sync queue:', e);
      this.inMemoryQueue = [];
    }
  }

  /**
   * Save queue to both LocalStorage and AES-GCM Encrypted Persistent Storage
   */
  private async persistQueue(): Promise<void> {
    try {
      const serialized = JSON.stringify(this.inMemoryQueue);
      localStorage.setItem(STORAGE_QUEUE_KEY, serialized);
      await persistentStorageEngine.setItem(STORAGE_QUEUE_KEY, serialized, 'master', 'quota_guard');
    } catch (e) {
      console.warn('⚠️ [QuotaGuard] Notice persisting queue:', e);
    }
  }

  /**
   * Enqueue a new operation with clientCreatedAt and syncedAt fields
   */
  public async enqueueOperation(taskData: {
    id?: string;
    storeId: string;
    storeName?: string;
    cashierId?: string;
    cashierName?: string;
    collectionName: string;
    action?: 'create' | 'update' | 'delete';
    payload: any;
  }): Promise<{ success: boolean; taskId: string; queuedLocally: boolean }> {
    const taskId = taskData.id || `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowISO = new Date().toISOString();

    const task: QuotaSyncTask = {
      id: taskId,
      storeId: taskData.storeId || 'master',
      storeName: taskData.storeName || 'Dukaana JAM',
      cashierId: taskData.cashierId || 'cashier_local',
      cashierName: taskData.cashierName || 'Hojjetaa Daldalaa',
      collectionName: taskData.collectionName,
      action: taskData.action || 'create',
      payload: {
        ...taskData.payload,
        clientCreatedAt: taskData.payload.clientCreatedAt || nowISO,
        syncedAt: null
      },
      clientCreatedAt: nowISO,
      retryCount: 0,
      status: 'pending'
    };

    this.inMemoryQueue.push(task);
    await this.persistQueue();

    // Trigger immediate background sync if online and quota is not locked
    if (navigator.onLine && !this.isQuotaExhausted) {
      this.syncPendingOperations().catch(err => {
        console.warn('Silent sync error (tolerated):', err);
      });
    }

    return {
      success: true,
      taskId,
      queuedLocally: true
    };
  }

  /**
   * Detects if an error is Firebase QuotaExceeded / ResourceExhausted
   */
  public isQuotaError(error: any): boolean {
    if (!error) return false;
    const msg = String(error?.message || error?.code || error || '').toLowerCase();
    return (
      msg.includes('quota') ||
      msg.includes('resource-exhausted') ||
      msg.includes('resource_exhausted') ||
      msg.includes('quota-exceeded') ||
      msg.includes('quota_exceeded') ||
      msg.includes('limit exceeded') ||
      msg.includes('too many requests') ||
      msg.includes('429')
    );
  }

  /**
   * Dispatches confidential alert for Store Owner / SuperAdmin
   */
  private async dispatchOwnerQuotaAlert(task: QuotaSyncTask): Promise<void> {
    const heldCount = this.inMemoryQueue.filter(t => t.status === 'quota_held' || t.status === 'pending').length;
    const alertId = `quota_alert_${task.storeId}_${Date.now()}`;
    const alertMessage = `⚠️ Hubachiisa Abbaaf: Dukaana [${task.storeName || task.storeId}] - Hojjetaan [${task.cashierName}] adeemsi [${heldCount}] sababa daangaa Firebase guutameef naannootti qabameera.`;

    const alert: OwnerQuotaAlert = {
      id: alertId,
      storeId: task.storeId,
      storeName: task.storeName || task.storeId,
      cashierId: task.cashierId,
      cashierName: task.cashierName,
      heldCount,
      timestamp: new Date().toISOString(),
      message: alertMessage,
      resolved: false
    };

    try {
      const existingAlerts = await this.getOwnerQuotaAlerts();
      // Deduplicate recent alerts for the same store within 10 minutes
      const hasRecent = existingAlerts.some(
        a => a.storeId === task.storeId && 
        Date.now() - new Date(a.timestamp).getTime() < 10 * 60 * 1000 &&
        !a.resolved
      );

      if (!hasRecent) {
        existingAlerts.unshift(alert);
        const trimmed = existingAlerts.slice(0, 50);
        localStorage.setItem(OWNER_ALERTS_KEY, JSON.stringify(trimmed));
        await persistentStorageEngine.setItem(OWNER_ALERTS_KEY, JSON.stringify(trimmed), 'master', 'quota_guard');
        this.notifyAlertListeners(trimmed);

        // Dispatch to Firestore admin_system_notifications with validated employeeId & shopId
        try {
          const user = auth.currentUser;
          if (user && navigator.onLine) {
            await addDoc(collection(db, 'admin_system_notifications'), {
              type: 'QUOTA_EXHAUSTED_ALERT',
              shopId: task.storeId,
              employeeId: user.uid,
              employeeName: task.cashierName,
              heldCount,
              message: alertMessage,
              createdAt: serverTimestamp(),
              clientCreatedAt: new Date().toISOString(),
              resolved: false
            });
          }
        } catch (pushErr) {
          console.warn('⚠️ Notice pushing to admin_system_notifications:', pushErr);
        }
      }
    } catch (e) {
      console.warn('⚠️ Could not save owner quota alert:', e);
    }
  }

  /**
   * Get confidential alerts for Store Owner or SuperAdmin
   */
  public async getOwnerQuotaAlerts(storeId?: string): Promise<OwnerQuotaAlert[]> {
    try {
      let raw = localStorage.getItem(OWNER_ALERTS_KEY);
      if (!raw) {
        raw = await persistentStorageEngine.getItem(OWNER_ALERTS_KEY);
      }
      if (!raw) return [];
      const alerts: OwnerQuotaAlert[] = JSON.parse(raw);
      if (storeId && storeId !== 'master') {
        return alerts.filter(a => a.storeId === storeId);
      }
      return alerts;
    } catch {
      return [];
    }
  }

  /**
   * Mark alert as resolved
   */
  public async resolveOwnerAlert(alertId: string): Promise<void> {
    const alerts = await this.getOwnerQuotaAlerts();
    const updated = alerts.map(a => a.id === alertId ? { ...a, resolved: true } : a);
    localStorage.setItem(OWNER_ALERTS_KEY, JSON.stringify(updated));
    await persistentStorageEngine.setItem(OWNER_ALERTS_KEY, JSON.stringify(updated), 'master', 'quota_guard');
    this.notifyAlertListeners(updated);
  }

  /**
   * Subscribe to alerts
   */
  public subscribeToOwnerAlerts(callback: (alerts: OwnerQuotaAlert[]) => void): () => void {
    this.alertListeners.push(callback);
    this.getOwnerQuotaAlerts().then(callback);
    return () => {
      this.alertListeners = this.alertListeners.filter(cb => cb !== callback);
    };
  }

  private notifyAlertListeners(alerts: OwnerQuotaAlert[]) {
    this.alertListeners.forEach(cb => {
      try { cb(alerts); } catch (e) { console.warn(e); }
    });
  }

  /**
   * Background Synchronization Engine (Executes Silently)
   */
  public async syncPendingOperations(): Promise<{ synced: number; held: number }> {
    if (this.isSyncing) return { synced: 0, held: 0 };
    if (!navigator.onLine) return { synced: 0, held: this.inMemoryQueue.length };

    this.isSyncing = true;
    let syncedCount = 0;
    let heldCount = 0;

    try {
      const pendingTasks = this.inMemoryQueue.filter(t => t.status === 'pending' || t.status === 'quota_held');

      for (const task of pendingTasks) {
        if (!navigator.onLine) break;

        try {
          if (!db) {
            throw new Error("Firestore instance is not initialized yet");
          }

          // Build Firestore Document Reference
          const colRef = collection(db, task.collectionName);
          const docRef = task.id ? doc(colRef, task.id) : doc(colRef);

          const payloadToSync = {
            ...task.payload,
            clientCreatedAt: task.payload.clientCreatedAt || task.clientCreatedAt,
            syncedAt: serverTimestamp()
          };

          if (task.action === 'create' || task.action === 'update') {
            await setDoc(docRef, payloadToSync, { merge: true });
          }

          // Task successfully synced
          task.status = 'synced';
          task.syncedAt = new Date().toISOString();
          syncedCount++;

        } catch (opErr: any) {
          console.warn(`[QuotaGuard] Silent sync warning for task [${task.id}]:`, opErr?.message);

          // Check if error is Firebase QuotaExceeded
          if (this.isQuotaError(opErr)) {
            this.isQuotaExhausted = true;
            task.status = 'quota_held';
            task.lastError = 'Firebase Quota Exceeded (Spark Plan Limit)';
            heldCount++;

            // Discreetly notify store owner
            await this.dispatchOwnerQuotaAlert(task);

            // Set backoff timer to retry quota flush in 15 minutes
            if (!this.quotaRetryTimer) {
              this.quotaRetryTimer = setTimeout(() => {
                this.isQuotaExhausted = false;
                this.quotaRetryTimer = null;
                console.log('🔄 [QuotaGuard] Resetting quota backoff lock; attempting silent retry.');
                this.syncPendingOperations();
              }, 15 * 60 * 1000);
            }

            // Break loop to avoid spamming the exhausted quota
            break;
          } else {
            task.retryCount = (task.retryCount || 0) + 1;
            if (task.retryCount >= 5) {
              task.status = 'failed';
              task.lastError = opErr?.message || 'Max retries reached';
            }
          }
        }
      }

      // Remove synced tasks and persist updated queue
      this.inMemoryQueue = this.inMemoryQueue.filter(t => t.status !== 'synced');
      await this.persistQueue();

    } finally {
      this.isSyncing = false;
    }

    return { synced: syncedCount, held: heldCount };
  }

  /**
   * Get current queue count
   */
  public getPendingCount(): number {
    return this.inMemoryQueue.filter(t => t.status === 'pending' || t.status === 'quota_held').length;
  }

  /**
   * Force retry all held tasks
   */
  public async forceRetryHeldTasks(): Promise<void> {
    this.isQuotaExhausted = false;
    this.inMemoryQueue.forEach(t => {
      if (t.status === 'quota_held') t.status = 'pending';
    });
    await this.persistQueue();
    await this.syncPendingOperations();
  }
}

export const quotaGuardSyncService = new QuotaGuardSyncService();

/**
 * 🔄 src/services/hybridSyncService.ts
 * =========================================================================
 * JAM System Pro - 4-Tier Hybrid Switching & Local Mesh Sync Engine
 * =========================================================================
 * 4-Tier Sync Priorities:
 *  1. Tier 1 (Instant Local Storage): Write invoice locally with UUIDv4 + shopId + timestamp + deduplication `opId`.
 *  2. Tier 2 (Shop LAN Sync): Zero-Internet real-time transfer via WebSocket / REST to Owner Hub (Port 8765).
 *  3. Tier 3 (Firebase Cloud Sync): Upload to Firestore with `opId` deduplication lock when internet and quota permit.
 *  4. Tier 4 (WebRTC P2P Sync): Direct DataChannel transfer between cashier and owner with 0 Firestore quota usage.
 *
 * Resilience:
 *  - Automatic fallback to "Temporary Isolated Mode" (وضع منفصل مؤقت) on disconnect without blocking cashier.
 *  - Automatic queue flushing on reconnection with `SYNC_COMPLETED` broadcast event.
 */

import { v4 as uuidv4 } from 'uuid';
import { localSecurityService, PairedHubConfig, PairingPayload } from './localSecurityService';
import { persistentStorageEngine } from './PersistentStorageEngine';
import { quotaGuardSyncService } from './quotaGuardSyncService';
import { db, auth } from '../firebase';
import { doc, setDoc, serverTimestamp, increment, runTransaction } from 'firebase/firestore';
import { getWorkerDeviceIdentity, getDeviceRoleHeaders, isWorkerAccount } from './OfflineCore';

export type SyncStateMode = 'online_cloud' | 'local_mesh' | 'disconnected_local';
export type DeviceRole = 'hub' | 'client';

export interface SyncOperationPayload {
  id?: string;
  opId?: string;
  ownerId?: string;
  storeId?: string;
  shopId?: string;
  productId?: string;
  deltaQty?: number;
  quantityDelta?: number;
  createdAt?: string | number;
  timestamp?: number;
  [key: string]: unknown;
}

export type WebRTCSignalPayload =
  | { type: 'OFFER'; sdp: RTCSessionDescriptionInit }
  | { type: 'ANSWER'; sdp: RTCSessionDescriptionInit }
  | { type: 'CANDIDATE'; candidate: RTCIceCandidate };

export interface PendingSyncOperation {
  opId: string;
  type: 'INVOICE_CREATE' | 'INVOICE_UPDATE' | 'CUSTOMER_PAYMENT' | 'JOURNAL_ENTRY' | 'STOCK_ADJUSTMENT';
  shopId: string;
  payload: SyncOperationPayload;
  createdAt: number;
  syncedToLocalHub: boolean;
  syncedToFirebase: boolean;
  syncedToP2P: boolean;
  attempts: number;
  lastAttemptAt?: number;
  error?: string;
}

export interface HybridSyncStats {
  mode: SyncStateMode;
  role: DeviceRole;
  isMeshEnabled: boolean;
  isOnline: boolean;
  isHubConnected: boolean;
  isWebRTCConnected: boolean;
  hubIp: string | null;
  hubPort: number | null;
  hubName: string | null;
  pendingQueueCount: number;
  totalSyncedToday: number;
  lastSuccessfulSyncTime: number | null;
  lastSyncChannel: 'local_mesh' | 'firebase' | 'webrtc' | 'local_cache' | null;
  pingLatencyMs: number | null;
}

const STORAGE_KEY_PENDING_QUEUE = 'jam_hybrid_pending_queue_v2';
const STORAGE_KEY_ROLE = 'jam_mesh_device_role_v2';
const STORAGE_KEY_MESH_ENABLED = 'jam_mesh_enabled_v2';

/**
 * 🔒 AsyncMutexLock & FIFO Transaction Queue
 * Guarantees strict sequential execution (Mutual Exclusion) for queue mutations
 * and Firestore write transactions during offline-to-online transitions.
 */
export class AsyncMutexLock {
  private locked = false;
  private waitQueue: Array<() => void> = [];

  public isLocked(): boolean {
    return this.locked;
  }

  public getWaitingCount(): number {
    return this.waitQueue.length;
  }

  public acquire(): Promise<() => void> {
    return new Promise<() => void>((resolve) => {
      const tryAcquire = () => {
        if (!this.locked) {
          this.locked = true;
          let released = false;
          resolve(() => {
            if (released) return;
            released = true;
            this.locked = false;
            const next = this.waitQueue.shift();
            if (next) {
              next();
            }
          });
        } else {
          this.waitQueue.push(tryAcquire);
        }
      };
      tryAcquire();
    });
  }

  public async runExclusive<T>(task: () => Promise<T>): Promise<T> {
    const release = await this.acquire();
    try {
      return await task();
    } finally {
      release();
    }
  }
}

class HybridSyncService {
  private role: DeviceRole = 'client';
  private isMeshEnabled = true;
  private shopId = 'default_shop';
  private mode: SyncStateMode = 'disconnected_local';
  private pendingQueue: PendingSyncOperation[] = [];

  // 🔒 Mutex Locks & Transaction Queue Controllers
  private readonly queueMutationLock = new AsyncMutexLock();
  private readonly firestoreWriteLock = new AsyncMutexLock();
  private readonly inFlightOpIds = new Set<string>();
  private onlineTransitionTimer: ReturnType<typeof setTimeout> | null = null;
  private listenersBound = false;

  // WebSocket Connection to Local Hub
  private hubSocket: WebSocket | null = null;
  private hubPingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private syncQueueTimer: ReturnType<typeof setInterval> | null = null;
  private isSyncing = false;
  private syncDirtyWhileRunning = false;

  // WebRTC P2P DataChannel Connection
  private peerConnection: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private isWebRTCConnected = false;

  // Stats & Listeners
  private totalSyncedToday = 0;
  private lastSuccessfulSyncTime: number | null = null;
  private lastSyncChannel: 'local_mesh' | 'firebase' | 'webrtc' | 'local_cache' | null = null;
  private pingLatencyMs: number | null = null;
  private subscribers = new Set<(stats: HybridSyncStats) => void>();

  constructor() {
    this.loadStateFromStorage();
  }

  /**
   * 🚀 Initialize Engine
   */
  public async init(shopId: string, role?: DeviceRole): Promise<void> {
    this.shopId = shopId || 'default_shop';
    if (role) {
      this.role = role;
      localStorage.setItem(STORAGE_KEY_ROLE, role);
    }

    await this.queueMutationLock.runExclusive(async () => {
      this.loadPendingQueue();
    });

    this.bindNetworkListeners();

    // Start background sync loop
    this.startSyncLoop();

    // If client mode and paired with hub, establish LAN socket
    if (this.role === 'client' && this.isMeshEnabled) {
      this.connectToLocalHub();
    }

    this.evaluateNetworkMode();
    this.notifySubscribers();
  }

  /**
   * 💾 TIER 1: Instant Local Storage (Protected by Queue Mutation Mutex)
   * Writes invoice immediately to local cache with UUIDv4, shopId, timestamp & opId.
   */
  public async enqueueInvoice(
    invoiceData: SyncOperationPayload,
    type: PendingSyncOperation['type'] = 'INVOICE_CREATE'
  ): Promise<{ success: boolean; opId: string; syncedVia: string }> {
    const safeData = invoiceData && typeof invoiceData === 'object' ? invoiceData : {};
    const opId = String(safeData.opId || safeData.id || `inv-${uuidv4()}`);
    const timestamp = Date.now();

    const enqueueResult = await this.queueMutationLock.runExclusive(async () => {
      // Prevent duplicate enqueue race condition on rapid double-clicks
      if (this.pendingQueue.some(existing => existing.opId === opId) || this.inFlightOpIds.has(opId)) {
        return {
          alreadyExists: true,
          opId
        };
      }

      const cleanPayload: SyncOperationPayload = {
        ...safeData,
        id: opId,
        opId,
        ownerId: String(safeData.ownerId || safeData.shopId || this.shopId),
        storeId: String(safeData.storeId || safeData.shopId || this.shopId),
        shopId: this.shopId,
        timestamp,
        createdAt: safeData.createdAt || new Date().toISOString()
      };

      const operation: PendingSyncOperation = {
        opId,
        type,
        shopId: this.shopId,
        payload: cleanPayload,
        createdAt: timestamp,
        syncedToLocalHub: false,
        syncedToFirebase: false,
        syncedToP2P: false,
        attempts: 0
      };

      // 1. Write immediately to local in-memory & persistent storage (Tier 1)
      this.pendingQueue.push(operation);
      this.pendingQueue.sort((a, b) => a.createdAt - b.createdAt);
      this.savePendingQueue();

      // Mirror to Persistent Storage Engine for zero-loss survival
      try {
        await persistentStorageEngine.setItem(`offline_invoice_${opId}`, cleanPayload);
      } catch {}

      return {
        alreadyExists: false,
        opId
      };
    });

    if (enqueueResult.alreadyExists) {
      return {
        success: true,
        opId,
        syncedVia: 'deduplicated_existing_queue'
      };
    }

    this.notifySubscribers();

    // 2. Trigger serialized multi-tier transaction queue
    if (this.firestoreWriteLock.isLocked() || this.isSyncing) {
      this.syncDirtyWhileRunning = true;
    } else {
      setTimeout(() => {
        void this.flushQueue();
      }, 20);
    }

    return {
      success: true,
      opId,
      syncedVia: 'instant_local_storage'
    };
  }

  /**
   * ⚡ Core Multi-Tier Synchronization Flusher
   * Serialized through `firestoreWriteLock` Transaction Queue so concurrent offline->online
   * transitions and manual flushes never overlap or drop invoices.
   */
  public async flushQueue(): Promise<{ syncedCount: number; errors: string[] }> {
    if (this.pendingQueue.length === 0) {
      return { syncedCount: 0, errors: [] };
    }

    // If a flush transaction is already running, mark dirty and wait on the mutex queue
    if (this.firestoreWriteLock.isLocked()) {
      this.syncDirtyWhileRunning = true;
    }

    return this.firestoreWriteLock.runExclusive(async () => {
      let totalSyncedInLock = 0;
      const allErrors: string[] = [];

      do {
        this.syncDirtyWhileRunning = false;
        if (this.pendingQueue.length === 0) break;

        const passResult = await this.executeSingleFlushPass();
        totalSyncedInLock += passResult.syncedCount;
        if (passResult.errors.length > 0) {
          allErrors.push(...passResult.errors);
          break; // Stop loop on network/quota error until next trigger
        }
      } while (this.syncDirtyWhileRunning && this.pendingQueue.length > 0);

      return { syncedCount: totalSyncedInLock, errors: allErrors };
    });
  }

  /**
   * 🔒 Single Atomic Pass inside the Firestore Transaction Mutex
   */
  private async executeSingleFlushPass(): Promise<{ syncedCount: number; errors: string[] }> {
    this.isSyncing = true;
    let syncedCount = 0;
    const errors: string[] = [];

    try {
      let isWorker = false;
      try {
        const cachedProfile = JSON.parse(localStorage.getItem('jam_cached_user_profile') || '{}');
        isWorker = isWorkerAccount(cachedProfile);
      } catch {}

      const hasPairedHub = Boolean(localSecurityService.getPairedHub()?.hubIp);

      // TIER 2: Try Shop LAN Sync (WebSocket / REST to Master Hub on Port 8765)
      if (this.isMeshEnabled && (this.isHubReachable() || isWorker || hasPairedHub)) {
        const lanResult = await this.syncBatchToLocalHub();
        if (lanResult.syncedCount > 0) {
          syncedCount += lanResult.syncedCount;
          this.lastSyncChannel = 'local_mesh';
          this.lastSuccessfulSyncTime = Date.now();
        }
      }

      // TIER 3: Try Firebase Cloud Sync (Authoritative gateway: Master Hub or standalone accounts)
      const canSyncDirectToCloud = !isWorker || this.role === 'hub';
      if (canSyncDirectToCloud && navigator.onLine && !quotaGuardSyncService.isHardQuotaExceeded()) {
        const cloudResult = await this.syncBatchToFirebase();
        if (cloudResult.syncedCount > 0) {
          syncedCount += cloudResult.syncedCount;
          this.lastSyncChannel = 'firebase';
          this.lastSuccessfulSyncTime = Date.now();
        }
      }

      // TIER 4: Try WebRTC P2P Sync (Direct peer-to-peer over internet when quota restricted)
      if (this.isWebRTCConnected && this.dataChannel && this.dataChannel.readyState === 'open') {
        const p2pResult = await this.syncBatchToWebRTC();
        if (p2pResult.syncedCount > 0) {
          syncedCount += p2pResult.syncedCount;
          this.lastSyncChannel = 'webrtc';
          this.lastSuccessfulSyncTime = Date.now();
        }
      }

      // Prune only operations that have reached their authoritative destination (under queueMutationLock)
      let prunedCount = 0;
      const completedOpIds: string[] = [];

      await this.queueMutationLock.runExclusive(async () => {
        const initialCount = this.pendingQueue.length;
        this.pendingQueue = this.pendingQueue.filter(op => {
          const isAuthoritativelySynced =
            isWorker || (this.role === 'client' && hasPairedHub)
              ? (op.syncedToLocalHub || op.syncedToFirebase || op.syncedToP2P)
              : op.syncedToFirebase;

          if (isAuthoritativelySynced) {
            completedOpIds.push(op.opId);
          }
          return !isAuthoritativelySynced;
        });

        prunedCount = initialCount - this.pendingQueue.length;
        if (prunedCount > 0) {
          this.savePendingQueue();
          this.totalSyncedToday += prunedCount;
        }
      });

      if (completedOpIds.length > 0) {
        for (const doneId of completedOpIds) {
          void persistentStorageEngine.removeItem(`offline_invoice_${doneId}`).catch(() => {});
        }
      }

      if (prunedCount > 0) {
        this.dispatchSyncCompletedEvent(prunedCount);
      }
    } catch (e: any) {
      errors.push(e.message || String(e));
    } finally {
      this.isSyncing = false;
      this.evaluateNetworkMode();
      this.notifySubscribers();
    }

    return { syncedCount, errors };
  }

  /**
   * 🏢 TIER 2: Synchronize Pending Batch to Master Hub (Port 8765) with Device Pinning
   */
  private async syncBatchToLocalHub(): Promise<{ syncedCount: number }> {
    const paired = localSecurityService.getPairedHub();
    let hubIp = paired?.hubIp;
    const hubPort = paired?.port || 8765;

    if (!hubIp && typeof window !== 'undefined') {
      const host = window.location.hostname;
      hubIp = (host === 'localhost' || host === '127.0.0.1') ? '127.0.0.1' : host;
    }

    const batch = this.pendingQueue
      .filter(op => !op.syncedToLocalHub)
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(0, 50);
    if (batch.length === 0) return { syncedCount: 0 };

    try {
      let cachedProfile: any = {};
      try {
        cachedProfile = JSON.parse(localStorage.getItem('jam_cached_user_profile') || '{}');
      } catch {}

      const deviceHeaders = getDeviceRoleHeaders(cachedProfile);
      const secretKey = paired?.shopSecretKey || localSecurityService.getLocalShopSecret(this.shopId);
      const requestPayload = {
        operations: batch,
        workerNodeId: deviceHeaders['X-Worker-Node-Id'],
        staffUid: deviceHeaders['X-Staff-Uid'],
        fixedLocalIp: deviceHeaders['X-Local-Ip'],
        deviceFingerprint: localSecurityService.getDeviceFingerprint()
      };
      const signedHeaders = await localSecurityService.signLocalRequest(
        'POST',
        '/api/mesh/sync-batch',
        requestPayload,
        this.shopId,
        secretKey
      );

      const urlsToTry = [
        hubIp ? `http://${hubIp}:${hubPort}/api/mesh/sync-batch` : null,
        '/api/mesh/sync-batch',
        '/api/lan-sync'
      ].filter(Boolean) as string[];

      for (const url of urlsToTry) {
        try {
          const res = await fetch(url, {
            method: 'POST',
            headers: {
              ...signedHeaders,
              ...deviceHeaders,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(requestPayload)
          });

          if (res.ok) {
            const data = await res.json();
            if (data.success && Array.isArray(data.ackOpIds)) {
              const ackSet = new Set(data.ackOpIds);
              await this.queueMutationLock.runExclusive(async () => {
                this.pendingQueue.forEach(op => {
                  if (ackSet.has(op.opId)) {
                    op.syncedToLocalHub = true;
                  }
                });
                this.savePendingQueue();
              });
              return { syncedCount: data.ackOpIds.length };
            }
          }
        } catch {
          // Continue to next fallback url
        }
      }
    } catch (err) {
      // Tolerated offline LAN failure
    }

    return { syncedCount: 0 };
  }

  /**
   * ☁️ TIER 3: Synchronize Pending Batch to Firebase Firestore with In-Flight Lock & Idempotency
   */
  private async syncBatchToFirebase(): Promise<{ syncedCount: number }> {
    const batch = this.pendingQueue
      .filter(op => !op.syncedToFirebase && !this.inFlightOpIds.has(op.opId))
      .sort((a, b) => a.createdAt - b.createdAt)
      .slice(0, 20);
    if (batch.length === 0) return { syncedCount: 0 };

    let syncedCount = 0;
    for (const op of batch) {
      if (!navigator.onLine) break;
      if (this.inFlightOpIds.has(op.opId)) continue;

      this.inFlightOpIds.add(op.opId);
      try {
        op.attempts = (op.attempts || 0) + 1;
        op.lastAttemptAt = Date.now();

        if (op.type === 'STOCK_ADJUSTMENT' && op.payload?.productId) {
          const deltaQty = Number(op.payload.deltaQty ?? op.payload.quantityDelta ?? 0);
          const invRef = doc(db, 'inventory', String(op.payload.productId));

          // Idempotent transaction prevents double stock deduction if retried on flaky connection
          await runTransaction(db, async (transaction) => {
            const invSnap = await transaction.get(invRef);
            const existingData = invSnap.exists() ? invSnap.data() : {};
            const appliedOps: string[] = Array.isArray(existingData.appliedOpIds) ? existingData.appliedOpIds : [];
            if (existingData.lastOpId === op.opId || appliedOps.includes(op.opId)) {
              return;
            }

            transaction.set(invRef, {
              ...(deltaQty !== 0 ? { quantity: increment(deltaQty), stock: increment(deltaQty) } : {}),
              updatedAt: serverTimestamp(),
              lastOpId: op.opId,
              appliedOpIds: [...appliedOps.slice(-49), op.opId]
            }, { merge: true });
          });
        } else {
          const ownerId = String(op.payload?.ownerId || op.shopId || this.shopId);
          const storeId = String(op.payload?.storeId || op.payload?.shopId || op.shopId || this.shopId);
          const colName =
            op.type === 'CUSTOMER_PAYMENT'
              ? 'payments'
              : op.type === 'JOURNAL_ENTRY'
              ? 'journalEntries'
              : 'sales';
          const docRef = doc(db, colName, op.opId);

          await runTransaction(db, async (transaction) => {
            const existingSnap = await transaction.get(docRef);
            if (existingSnap.exists() && existingSnap.data()?.syncedVia === 'hybrid_cloud_engine') {
              return; // Idempotency guard: already committed to Firestore
            }

            transaction.set(docRef, {
              ...op.payload,
              ownerId,
              storeId,
              shopId: storeId,
              opId: op.opId,
              syncedAt: serverTimestamp(),
              syncedVia: 'hybrid_cloud_engine'
            }, { merge: true });

            if (colName === 'sales') {
              const items: any[] = Array.isArray(op.payload?.items) ? (op.payload.items as any[]) : [];
              const isReturn = op.payload?.type === 'return';
              for (const item of items) {
                const itemId = item?.id || item?.productId || item?.itemId;
                if (!itemId || itemId === 'manual') continue;
                const factor = Number(item?.selectedUnit?.factor || item?.factor || 1);
                const qty = Number(item?.quantity || item?.qty || 0) * factor;
                if (qty <= 0) continue;
                const stockDelta = isReturn ? qty : -qty;
                transaction.set(doc(db, 'inventory', String(itemId)), {
                  stock: increment(stockDelta),
                  updatedAt: serverTimestamp()
                }, { merge: true });
              }

              const finalTotal = Number(op.payload?.total ?? op.payload?.finalTotal ?? op.payload?.amount ?? 0);
              const paymentMethod = String(op.payload?.paymentMethod || 'cash');
              const currency = String(op.payload?.currency || 'YER').toUpperCase();
              const balanceField = currency === 'USD' ? 'balanceUSD' : currency === 'SAR' ? 'balanceSAR' : 'balance';
              const signedDelta = isReturn ? -finalTotal : finalTotal;

              if (paymentMethod === 'debt' && op.payload?.customerId && finalTotal > 0) {
                transaction.set(doc(db, 'customers', String(op.payload.customerId)), {
                  debt: increment(signedDelta),
                  updatedAt: serverTimestamp()
                }, { merge: true });
              } else if (paymentMethod !== 'debt' && finalTotal > 0) {
                const isBank = paymentMethod === 'transfer' || paymentMethod === 'bank';
                const targetVaultId = String(op.payload?.selectedVaultId || (isBank ? 'v2' : 'v1'));
                transaction.set(doc(db, 'stores', storeId, 'vaults', targetVaultId), {
                  id: targetVaultId,
                  type: isBank ? 'bank' : 'cash',
                  [balanceField]: increment(signedDelta),
                  ownerId,
                  storeId,
                  updatedAt: serverTimestamp()
                }, { merge: true });
                transaction.set(doc(db, 'vaults', `${ownerId}-${targetVaultId}`), {
                  id: targetVaultId,
                  type: isBank ? 'bank' : 'cash',
                  [balanceField]: increment(signedDelta),
                  ownerId,
                  storeId,
                  updatedAt: serverTimestamp()
                }, { merge: true });
              }

              if (finalTotal > 0 && paymentMethod !== 'debt') {
                const txId = `tx_${op.opId}`;
                transaction.set(doc(db, 'transactions', txId), {
                  id: txId,
                  ownerId,
                  storeId,
                  shopId: storeId,
                  type: isReturn ? 'expense' : 'income',
                  amount: finalTotal,
                  currency,
                  category: isReturn ? 'return' : 'sale',
                  referenceId: op.opId,
                  paymentMethod,
                  description: String(op.payload?.description || `مزامنة فاتورة أوفلاين #${op.opId.slice(-6)}`),
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp()
                }, { merge: true });
              }
            }
          });
        }

        await this.queueMutationLock.runExclusive(async () => {
          op.syncedToFirebase = true;
          delete op.error;
          this.savePendingQueue();
        });
        syncedCount += 1;
      } catch (err: any) {
        await this.queueMutationLock.runExclusive(async () => {
          op.error = err?.message || String(err);
          this.savePendingQueue();
        });
        // Quota or network error, stop batch
        break;
      } finally {
        this.inFlightOpIds.delete(op.opId);
      }
    }

    return { syncedCount };
  }

  /**
   * 📡 TIER 4: Synchronize Pending Batch over WebRTC P2P DataChannel (Waits for WEBRTC_SYNC_ACK)
   */
  private async syncBatchToWebRTC(): Promise<{ syncedCount: number }> {
    if (!this.dataChannel || this.dataChannel.readyState !== 'open') {
      return { syncedCount: 0 };
    }

    const batch = this.pendingQueue.filter(op => !op.syncedToP2P).slice(0, 30);
    if (batch.length === 0) return { syncedCount: 0 };

    try {
      const packet = JSON.stringify({
        type: 'WEBRTC_SYNC_PAYLOAD',
        shopId: this.shopId,
        sender: localSecurityService.getDeviceFingerprint(),
        operations: batch,
        timestamp: Date.now()
      });

      this.dataChannel.send(packet);
      return { syncedCount: 0 };
    } catch (e) {
      console.warn('WebRTC P2P send notice:', e);
      return { syncedCount: 0 };
    }
  }

  /**
   * 🔗 Connect WebSocket to Local Hub (Cashier -> Owner Hub)
   */
  public connectToLocalHub(): void {
    if (this.role !== 'client' || !this.isMeshEnabled) return;

    const paired = localSecurityService.getPairedHub();
    if (!paired || !paired.hubIp) {
      this.mode = navigator.onLine ? 'online_cloud' : 'disconnected_local';
      this.notifySubscribers();
      return;
    }

    if (this.hubSocket && (this.hubSocket.readyState === WebSocket.OPEN || this.hubSocket.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      const wsUrl = `ws://${paired.hubIp}:${paired.port}/ws`;
      this.hubSocket = new WebSocket(wsUrl);

      this.hubSocket.onopen = async () => {
        // Handshake Auth with HMAC-SHA256
        const timestamp = Date.now();
        const nonce = Math.random().toString(36).substring(2, 10);
        const deviceFingerprint = localSecurityService.getDeviceFingerprint();

        const authPayload = {
          type: 'WS_AUTH',
          shopId: this.shopId,
          deviceFingerprint,
          deviceName: navigator.userAgent.includes('Android') ? 'هاتف كاشير محمول' : 'نقطة بيع طرفية',
          timestamp,
          nonce,
          signature: await this.computeAuthSignature(this.shopId, deviceFingerprint, timestamp, nonce, paired.shopSecretKey)
        };

        this.hubSocket?.send(JSON.stringify(authPayload));
        this.mode = 'local_mesh';
        this.notifySubscribers();

        // Flush pending queue immediately on reconnect
        this.flushQueue();

        // Start ping heartbeat
        this.startHeartbeat();
      };

      this.hubSocket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'PONG') {
            this.pingLatencyMs = Math.max(1, Date.now() - msg.timestamp);
            this.notifySubscribers();
          } else if (msg.type === 'TRANSACTION_ACK') {
            const op = this.pendingQueue.find(o => o.opId === msg.opId);
            if (op) {
              op.syncedToLocalHub = true;
              this.savePendingQueue();
            }
          }
        } catch {}
      };

      this.hubSocket.onclose = () => {
        this.stopHeartbeat();
        this.evaluateNetworkMode();
        this.notifySubscribers();
        // Auto-reconnect after 5 seconds
        this.scheduleReconnect();
      };

      this.hubSocket.onerror = () => {
        this.hubSocket?.close();
      };
    } catch (e) {
      this.scheduleReconnect();
    }
  }

  /**
   * 📲 Pair with Owner Hub using Scanned QR Payload
   */
  public async pairWithHubPayload(scannedPayload: PairingPayload): Promise<{ success: boolean; message: string }> {
    try {
      const url = `http://${scannedPayload.hubIp}:${scannedPayload.port}/api/mesh/pair`;
      const deviceFingerprint = localSecurityService.getDeviceFingerprint();

      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopId: scannedPayload.shopId,
          pairingToken: scannedPayload.pairingToken,
          deviceFingerprint,
          deviceName: navigator.userAgent.includes('Android') ? 'هاتف كاشير أندرويد' : 'نقطة بيع كاشير',
          role: 'cashier'
        })
      });

      if (!res.ok) {
        const errorJson = await res.json().catch(() => ({}));
        throw new Error(errorJson.error || 'فشل الاتصال بسيرفر المحل الرئيسي');
      }

      const data = await res.json();
      if (data.success && data.shopSecretKey) {
        const config: PairedHubConfig = {
          shopId: scannedPayload.shopId,
          shopName: scannedPayload.shopName || 'سيرفر المحل الرئيسي',
          hubIp: scannedPayload.hubIp,
          port: scannedPayload.port,
          hubFingerprint: scannedPayload.hubFingerprint,
          shopSecretKey: data.shopSecretKey,
          pairedAt: Date.now(),
          lastConnectedAt: Date.now(),
          role: 'cashier'
        };

        localSecurityService.savePairedHub(config);
        this.connectToLocalHub();

        return { success: true, message: 'تم إقران نقطة البيع مع سيرفر المحل بنجاح' };
      }

      throw new Error(data.error || 'رمز الإقران غير صالح');
    } catch (err: any) {
      return { success: false, message: err.message || 'تعذر استكمال الإقران الشبكي' };
    }
  }

  /**
   * 🗑️ Unpair from Local Hub
   */
  public unpairHub(): void {
    if (this.hubSocket) {
      this.hubSocket.close();
      this.hubSocket = null;
    }
    localSecurityService.clearPairedHub();
    this.evaluateNetworkMode();
    this.notifySubscribers();
  }

  /**
   * ⚙️ Toggle Local Mesh Sync On/Off
   */
  public setMeshEnabled(enabled: boolean): void {
    this.isMeshEnabled = enabled;
    localStorage.setItem(STORAGE_KEY_MESH_ENABLED, enabled ? 'true' : 'false');
    if (!enabled && this.hubSocket) {
      this.hubSocket.close();
      this.hubSocket = null;
    } else if (enabled) {
      this.connectToLocalHub();
    }
    this.evaluateNetworkMode();
    this.notifySubscribers();
  }

  /**
   * 🔘 Set Device Role (Hub or Client)
   */
  public setDeviceRole(role: DeviceRole): void {
    this.role = role;
    localStorage.setItem(STORAGE_KEY_ROLE, role);
    if (role === 'hub') {
      if (this.hubSocket) {
        this.hubSocket.close();
        this.hubSocket = null;
      }
    } else {
      this.connectToLocalHub();
    }
    this.evaluateNetworkMode();
    this.notifySubscribers();
  }

  /**
   * 🌐 Setup WebRTC P2P Direct DataChannel (Tier 4)
   */
  public async initWebRTCDataChannel(isInitiator: boolean, onSignalSend: (signal: WebRTCSignalPayload) => void): Promise<void> {
    try {
      const config: RTCConfiguration = {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:global.stun.twilio.com:3478' }
        ]
      };

      this.peerConnection = new RTCPeerConnection(config);

      if (isInitiator) {
        this.dataChannel = this.peerConnection.createDataChannel('JAM_P2P_SYNC', { ordered: true });
        this.setupDataChannelEvents(this.dataChannel);

        const offer = await this.peerConnection.createOffer();
        await this.peerConnection.setLocalDescription(offer);
        onSignalSend({ type: 'OFFER', sdp: offer });
      } else {
        this.peerConnection.ondatachannel = (event) => {
          this.dataChannel = event.channel;
          this.setupDataChannelEvents(this.dataChannel);
        };
      }

      this.peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
          onSignalSend({ type: 'CANDIDATE', candidate: event.candidate });
        }
      };
    } catch (e) {
      console.warn('WebRTC P2P init notice:', e);
    }
  }

  private setupDataChannelEvents(channel: RTCDataChannel) {
    channel.onopen = () => {
      this.isWebRTCConnected = true;
      this.evaluateNetworkMode();
      this.notifySubscribers();
      this.flushQueue();
    };

    channel.onclose = () => {
      this.isWebRTCConnected = false;
      this.evaluateNetworkMode();
      this.notifySubscribers();
    };

    channel.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'WEBRTC_SYNC_PAYLOAD' && Array.isArray(data.operations)) {
          void this.queueMutationLock.runExclusive(async () => {
            const existingIds = new Set(this.pendingQueue.map(op => op.opId));
            const ackOpIds: string[] = [];
            let added = 0;

            for (const op of data.operations) {
              if (op && op.opId) {
                ackOpIds.push(op.opId);
                if (!existingIds.has(op.opId)) {
                  this.pendingQueue.push({
                    ...op,
                    syncedToP2P: true,
                    syncedToLocalHub: true,
                    syncedToFirebase: false
                  });
                  existingIds.add(op.opId);
                  added++;
                }
              }
            }

            if (added > 0) {
              this.pendingQueue.sort((a, b) => a.createdAt - b.createdAt);
              this.savePendingQueue();
            }

            // Send explicit ACK back to sender so sender only marks syncedToP2P after confirmed receipt
            if (ackOpIds.length > 0 && channel.readyState === 'open') {
              channel.send(
                JSON.stringify({
                  type: 'WEBRTC_SYNC_ACK',
                  shopId: this.shopId,
                  ackOpIds,
                  timestamp: Date.now()
                })
              );
            }

            if (added > 0 && this.role === 'hub' && navigator.onLine) {
              void this.flushQueue();
            }
          });

          this.dispatchSyncCompletedEvent(data.operations.length || 1);
        } else if (data.type === 'WEBRTC_SYNC_ACK' && Array.isArray(data.ackOpIds)) {
          void this.queueMutationLock.runExclusive(async () => {
            const ackSet = new Set(data.ackOpIds);
            let newlyAcked = 0;
            for (const op of this.pendingQueue) {
              if (ackSet.has(op.opId) && !op.syncedToP2P) {
                op.syncedToP2P = true;
                newlyAcked++;
              }
            }
            if (newlyAcked > 0) {
              this.savePendingQueue();
              void this.flushQueue();
            }
          });
        }
      } catch {}
    };
  }

  /**
   * 📡 Receive Signaling Data for WebRTC
   */
  public async handleWebRTCSignal(signal: any, onSignalSend: (signal: any) => void): Promise<void> {
    if (!this.peerConnection) return;

    if (signal.type === 'OFFER' && signal.sdp) {
      await this.peerConnection.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      const answer = await this.peerConnection.createAnswer();
      await this.peerConnection.setLocalDescription(answer);
      onSignalSend({ type: 'ANSWER', sdp: answer });
    } else if (signal.type === 'ANSWER' && signal.sdp) {
      await this.peerConnection.setRemoteDescription(new RTCSessionDescription(signal.sdp));
    } else if (signal.type === 'CANDIDATE' && signal.candidate) {
      await this.peerConnection.addIceCandidate(new RTCIceCandidate(signal.candidate));
    }
  }

  // === INTERNAL HELPERS ===

  private isHubReachable(): boolean {
    return this.hubSocket !== null && this.hubSocket.readyState === WebSocket.OPEN;
  }

  private evaluateNetworkMode(): void {
    if (this.isHubReachable()) {
      this.mode = 'local_mesh';
    } else if (navigator.onLine) {
      this.mode = 'online_cloud';
    } else {
      this.mode = 'disconnected_local';
    }
  }

  private bindNetworkListeners(): void {
    if (typeof window === 'undefined' || this.listenersBound) return;
    this.listenersBound = true;

    window.addEventListener('online', () => {
      this.evaluateNetworkMode();
      this.notifySubscribers();
      // Debounce rapid offline/online transition flaps and enqueue into Firestore Mutex Lock
      if (this.onlineTransitionTimer) {
        clearTimeout(this.onlineTransitionTimer);
      }
      this.onlineTransitionTimer = setTimeout(() => {
        this.onlineTransitionTimer = null;
        if (navigator.onLine) {
          void this.flushQueue();
        }
      }, 150);
    });

    window.addEventListener('offline', () => {
      if (this.onlineTransitionTimer) {
        clearTimeout(this.onlineTransitionTimer);
        this.onlineTransitionTimer = null;
      }
      this.evaluateNetworkMode();
      this.notifySubscribers();
    });
  }

  private startSyncLoop(): void {
    if (this.syncQueueTimer) {
      clearInterval(this.syncQueueTimer);
    }
    this.syncQueueTimer = setInterval(() => {
      if (this.pendingQueue.length > 0 && !this.firestoreWriteLock.isLocked()) {
        void this.flushQueue();
      }
    }, 10000);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.hubPingTimer = setInterval(() => {
      if (this.hubSocket && this.hubSocket.readyState === WebSocket.OPEN) {
        this.hubSocket.send(JSON.stringify({ type: 'PING', timestamp: Date.now() }));
      }
    }, 15000);
  }

  private stopHeartbeat(): void {
    if (this.hubPingTimer) {
      clearInterval(this.hubPingTimer);
      this.hubPingTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.role === 'client' && this.isMeshEnabled && !this.isHubReachable()) {
        this.connectToLocalHub();
      }
    }, 5000);
  }

  private dispatchSyncCompletedEvent(count: number): void {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('SYNC_COMPLETED', {
          detail: {
            syncedCount: count,
            timestamp: Date.now(),
            channel: this.lastSyncChannel
          }
        })
      );
    }
  }

  private async computeAuthSignature(shopId: string, deviceFingerprint: string, timestamp: number, nonce: string, secretKey: string): Promise<string> {
    const raw = `WS_AUTH:${shopId}:${deviceFingerprint}:${timestamp}:${nonce}`;
    if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
      const enc = new TextEncoder();
      const cryptoKey = await window.crypto.subtle.importKey(
        'raw',
        enc.encode(secretKey),
        { name: 'HMAC', hash: 'SHA-256' },
        false,
        ['sign']
      );
      const signatureBuffer = await window.crypto.subtle.sign('HMAC', cryptoKey, enc.encode(raw));
      return Array.from(new Uint8Array(signatureBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return 'fallback_sig';
  }

  private loadStateFromStorage(): void {
    if (typeof window === 'undefined') return;
    try {
      const storedRole = localStorage.getItem(STORAGE_KEY_ROLE) as DeviceRole;
      if (storedRole === 'hub' || storedRole === 'client') {
        this.role = storedRole;
      }
      const storedEnabled = localStorage.getItem(STORAGE_KEY_MESH_ENABLED);
      if (storedEnabled !== null) {
        this.isMeshEnabled = storedEnabled === 'true';
      }
    } catch {}
  }

  private loadPendingQueue(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY_PENDING_QUEUE);
      if (raw) {
        this.pendingQueue = JSON.parse(raw);
      }
    } catch {}
  }

  private savePendingQueue(): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY_PENDING_QUEUE, JSON.stringify(this.pendingQueue));
    } catch {}
  }

  // === PUBLIC GETTERS & SUBSCRIBERS ===

  public getPendingQueueCount(): number {
    return this.pendingQueue.length;
  }

  /**
   * 🛡️ Force Grace Sync of all un-synced queue items before any subscription lock
   */
  public async executeGraceSync(): Promise<{ remaining: number; synced: number; success: boolean }> {
    const startCount = this.pendingQueue.length;
    if (startCount === 0) {
      return { remaining: 0, synced: 0, success: true };
    }
    const res = await this.flushQueue();
    const remaining = this.pendingQueue.length;
    return {
      remaining,
      synced: res.syncedCount,
      success: remaining === 0
    };
  }

  public getStats(): HybridSyncStats {
    const paired = localSecurityService.getPairedHub();
    return {
      mode: this.mode,
      role: this.role,
      isMeshEnabled: this.isMeshEnabled,
      isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
      isHubConnected: this.isHubReachable(),
      isWebRTCConnected: this.isWebRTCConnected,
      hubIp: paired?.hubIp || null,
      hubPort: paired?.port || null,
      hubName: paired?.shopName || null,
      pendingQueueCount: this.pendingQueue.length,
      totalSyncedToday: this.totalSyncedToday,
      lastSuccessfulSyncTime: this.lastSuccessfulSyncTime,
      lastSyncChannel: this.lastSyncChannel,
      pingLatencyMs: this.pingLatencyMs
    };
  }

  public subscribe(listener: (stats: HybridSyncStats) => void): () => void {
    this.subscribers.add(listener);
    listener(this.getStats());
    return () => {
      this.subscribers.delete(listener);
    };
  }

  private notifySubscribers(): void {
    const stats = this.getStats();
    this.subscribers.forEach(fn => fn(stats));
  }
}

export const hybridSyncService = new HybridSyncService();

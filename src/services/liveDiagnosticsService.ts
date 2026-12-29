// Silent Multi-User Runtime, Accounting, Isolation & Security Monitor Service
// Runs silently in the background for ALL users (merchants, employees, customers)
// and syncs captured issues to Firestore (`system_bug_reports`) so the Master Project Owner
// can inspect every user's errors by name and mark them resolved once fixed.

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { auth, db } from '../firebase';

export type DiagnosticSeverity = 'critical' | 'error' | 'warning' | 'security';
export type DiagnosticCategory =
  | 'runtime'
  | 'accounting'
  | 'firestore'
  | 'network'
  | 'security'
  | 'ui_action';

export interface DiagnosticUserContext {
  uid: string;
  name: string;
  shopName: string;
  ownerId: string;
  storeId: string;
  role: string;
  phone: string;
  email: string;
  isMasterOwner: boolean;
}

export interface LiveDiagnosticEvent {
  id: string;
  timestamp: number;
  lastSeenAt: number;
  severity: DiagnosticSeverity;
  category: DiagnosticCategory;
  title: string;
  message: string;
  details?: string;
  route: string;
  count: number;
  fingerprint: string;
}

export interface CloudDiagnosticReport {
  docId: string;
  source: string;
  status: 'open' | 'resolved';
  severity: DiagnosticSeverity;
  category: DiagnosticCategory;
  title: string;
  message: string;
  details?: string;
  route: string;
  count: number;
  fingerprint?: string;
  sessionId?: string;
  employeeUid: string;
  ownerId: string;
  storeId: string;
  userName: string;
  shopName: string;
  userRole: string;
  userPhone: string;
  userEmail: string;
  createdAtClient: string;
  lastSeenClient?: string;
  resolvedAtClient?: string;
  resolvedBy?: string;
  resolutionNote?: string;
}

const MAX_EVENTS = 250;
const SESSION_STORAGE_KEY = 'jam_owner_live_diagnostics_v1';

const IGNORED_NOISE_PATTERNS = [
  'vite',
  'websocket',
  'hmr',
  'ws://',
  'wss://',
  'resizeobserver loop',
  'width(-1)',
  'height(-1)',
  'the width(',
  'the height(',
  'chart should be greater than 0',
  'extension://',
  'chrome-extension://',
  'moz-extension://',
  'err_aborted',
  'aborterror',
  'signal is aborted',
  'play() request was interrupted',
  'system_bug_reports'
];

type Listener = (events: LiveDiagnosticEvent[]) => void;

class LiveDiagnosticsService {
  private events: LiveDiagnosticEvent[] = [];
  private listeners = new Set<Listener>();
  private paused = false;
  private installed = false;
  private notifyTimer: number | null = null;
  private userContext: DiagnosticUserContext | null = null;
  private sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  private uploadedFingerprints = new Set<string>();
  private pendingUploads: LiveDiagnosticEvent[] = [];
  private uploadFlushTimer: number | null = null;
  private auditedSessions = new Set<string>();

  constructor() {
    this.loadFromSession();
  }

  private loadFromSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.events = parsed.slice(0, MAX_EVENTS);
        }
      }
    } catch {
      this.events = [];
    }
  }

  private saveToSession() {
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(this.events.slice(0, MAX_EVENTS)));
    } catch {
      // Ignore quota errors
    }
  }

  private notify() {
    // Always defer notifications outside the current synchronous call stack so
    // console.error/warnings fired during another component's render never
    // trigger a nested setState inside OwnerLiveMonitorPanel.
    if (this.notifyTimer !== null) return;
    const flush = () => {
      this.notifyTimer = null;
      const snapshot = [...this.events];
      this.listeners.forEach((fn) => {
        try {
          fn(snapshot);
        } catch {
          // Ignore subscriber errors
        }
      });
    };
    if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
      this.notifyTimer = window.setTimeout(flush, 0);
    } else {
      flush();
    }
  }

  private isNoise(text: string): boolean {
    const lower = (text || '').toLowerCase();
    return IGNORED_NOISE_PATTERNS.some((pat) => lower.includes(pat));
  }

  private getCurrentRoute(): string {
    try {
      const hash = window.location.hash || '';
      const path = window.location.pathname || '/';
      return hash ? hash : path;
    } catch {
      return '/';
    }
  }

  public setUserContext(profile: any | null, isMasterOwner = false) {
    if (!profile) {
      this.userContext = null;
      return;
    }
    const uid = String(profile.uid || auth.currentUser?.uid || '');
    const ownerId = String(profile.ownerId || uid || '');
    const storeId = String(profile.shopId || profile.storeId || ownerId || uid || '');
    this.userContext = {
      uid,
      name: String(profile.name || profile.displayName || profile.shopName || profile.phone || 'مستخدم'),
      shopName: String(profile.shopName || profile.storeName || profile.name || 'متجر غير مسمى'),
      ownerId,
      storeId,
      role: String(profile.role || 'staff'),
      phone: String(profile.phone || profile.shopPhone || ''),
      email: String(profile.email || auth.currentUser?.email || ''),
      isMasterOwner
    };

    // Flush any queued errors that occurred right as the user signed in
    if (this.pendingUploads.length > 0) {
      this.scheduleCloudFlush();
    }
  }

  public getUserContext(): DiagnosticUserContext | null {
    return this.userContext;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public setPaused(value: boolean) {
    this.paused = value;
  }

  public getEvents(): LiveDiagnosticEvent[] {
    return [...this.events];
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener([...this.events]);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public clear() {
    this.events = [];
    this.uploadedFingerprints.clear();
    this.sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore
    }
    this.notify();
  }

  private scheduleCloudFlush() {
    if (this.uploadFlushTimer !== null) return;
    if (typeof window === 'undefined') return;
    this.uploadFlushTimer = window.setTimeout(() => {
      this.uploadFlushTimer = null;
      this.flushCloudUploads().catch(() => {});
    }, 3000);
  }

  private async flushCloudUploads() {
    if (this.pendingUploads.length === 0) return;
    if (!auth.currentUser || !this.userContext) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const batchItems = this.pendingUploads.splice(0, 8);
    const ctx = this.userContext;

    for (const ev of batchItems) {
      try {
        await addDoc(collection(db, 'system_bug_reports'), {
          source: 'live_user_monitor',
          status: 'open',
          severity: ev.severity,
          category: ev.category,
          title: ev.title,
          message: ev.message,
          details: ev.details || '',
          route: ev.route,
          count: ev.count,
          fingerprint: ev.fingerprint,
          sessionId: this.sessionId,
          employeeUid: auth.currentUser.uid || ctx.uid,
          ownerId: ctx.ownerId || auth.currentUser.uid,
          storeId: ctx.storeId || ctx.ownerId || auth.currentUser.uid,
          userName: ctx.name,
          shopName: ctx.shopName,
          userRole: ctx.role,
          userPhone: ctx.phone,
          userEmail: ctx.email,
          createdAtClient: new Date(ev.timestamp).toISOString(),
          lastSeenClient: new Date(ev.lastSeenAt).toISOString(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 220) : ''
        });
      } catch {
        // Silently ignore telemetry upload failures so the user experience is never impacted
      }
    }

    if (this.pendingUploads.length > 0) {
      this.scheduleCloudFlush();
    }
  }

  public record(input: {
    severity: DiagnosticSeverity;
    category: DiagnosticCategory;
    title: string;
    message: string;
    details?: string;
    bypassNoiseFilter?: boolean;
    skipCloudUpload?: boolean;
  }) {
    if (this.paused) return;

    const title = String(input.title || 'خطأ غير محدد').slice(0, 180);
    const message = String(input.message || '').slice(0, 800);
    const details = input.details ? String(input.details).slice(0, 2000) : undefined;

    if (!input.bypassNoiseFilter && this.isNoise(`${title} ${message} ${details || ''}`)) {
      return;
    }

    const route = this.getCurrentRoute();
    const now = Date.now();
    const fingerprint = `${input.category}|${input.severity}|${title}|${message.slice(0, 140)}|${route}`;

    const existingIdx = this.events.findIndex((ev) => ev.fingerprint === fingerprint);
    let savedEvent: LiveDiagnosticEvent;

    if (existingIdx !== -1) {
      const existing = this.events[existingIdx];
      savedEvent = {
        ...existing,
        count: existing.count + 1,
        lastSeenAt: now,
        details: details || existing.details
      };
      this.events.splice(existingIdx, 1);
      this.events.unshift(savedEvent);
    } else {
      savedEvent = {
        id: `diag_${now}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: now,
        lastSeenAt: now,
        severity: input.severity,
        category: input.category,
        title,
        message,
        details,
        route,
        count: 1,
        fingerprint
      };
      this.events.unshift(savedEvent);
      if (this.events.length > MAX_EVENTS) {
        this.events = this.events.slice(0, MAX_EVENTS);
      }
    }

    this.saveToSession();
    this.notify();

    // Queue silent cloud upload once per unique fingerprint per session (quota-safe)
    if (!input.skipCloudUpload && !this.uploadedFingerprints.has(fingerprint)) {
      this.uploadedFingerprints.add(fingerprint);
      this.pendingUploads.push(savedEvent);
      this.scheduleCloudFlush();
    }
  }

  public recordAccountingAnomaly(info: {
    title: string;
    message: string;
    details?: string;
    severity?: DiagnosticSeverity;
  }) {
    this.record({
      severity: info.severity || 'critical',
      category: 'accounting',
      title: info.title,
      message: info.message,
      details: info.details,
      bypassNoiseFilter: true
    });
  }

  public recordIsolationViolation(info: {
    collectionName: string;
    docId: string;
    expectedOwnerId: string;
    actualOwnerId: string;
  }) {
    this.record({
      severity: 'security',
      category: 'security',
      title: `تعارض عزل بيانات في ${info.collectionName}`,
      message: `تم رصد مستند (${info.docId}) ينتمي لمتجر آخر (${info.actualOwnerId}) داخل جلسة المتجر (${info.expectedOwnerId}).`,
      details: JSON.stringify(info, null, 2),
      bypassNoiseFilter: true
    });
  }

  public recordFirestoreError(info: {
    operationType: string;
    path: string | null;
    error: string;
    userId?: string;
    email?: string | null;
  }) {
    if (info.path && info.path.includes('system_bug_reports')) return;
    const lower = (info.error || '').toLowerCase();
    const isPerm = lower.includes('permission') || lower.includes('insufficient');
    const isIndex = lower.includes('requires an index') || lower.includes('failed-precondition');

    this.record({
      severity: isPerm ? 'security' : 'error',
      category: isPerm ? 'security' : 'firestore',
      title: isPerm
        ? `رفض صلاحية Firestore (${info.operationType}) على ${info.path || 'مسار غير محدد'}`
        : isIndex
        ? `فهرس مفقود في Firestore على ${info.path || 'استعلام'}`
        : `خطأ قاعدة بيانات (${info.operationType}) على ${info.path || 'مسار غير محدد'}`,
      message: info.error,
      details: `Path: ${info.path || 'N/A'}\nOp: ${info.operationType}\nUID: ${info.userId || 'unauthenticated'}\nEmail: ${info.email || 'N/A'}`,
      bypassNoiseFilter: true
    });
  }

  public recordNetworkIssue(info: {
    url: string;
    method?: string;
    status?: number;
    reason: string;
    details?: string;
  }) {
    const cleanUrl = (info.url || '').split('?')[0];
    if (this.isNoise(cleanUrl)) return;

    this.record({
      severity: info.status && info.status >= 500 ? 'critical' : 'error',
      category: 'network',
      title: `فشل طلب شبكة ${info.method || 'GET'} ${info.status ? `(${info.status})` : ''}`.trim(),
      message: `${cleanUrl} — ${info.reason}`,
      details: info.details
    });
  }

  public recordBlockedNativeDialog(kind: 'confirm' | 'alert' | 'prompt', message: string) {
    this.record({
      severity: 'warning',
      category: 'ui_action',
      title: `تم استدعاء نافذة متصفح أصلية (${kind}) قد تُحظر داخل الإطار`,
      message: message || 'نافذة تأكيد أصلية بدون نص',
      details: new Error(`Native window.${kind} stack trace`).stack,
      bypassNoiseFilter: true
    });
  }

  /**
   * Automatic Accounting, Journal Entry & Tenant Isolation Integrity Audit.
   * Runs passively once per user session (or on-demand by the Master Owner) using bounded reads.
   */
  public async runAccountingAndIsolationAudit(
    profile: any,
    options?: { force?: boolean }
  ): Promise<{ issuesFound: number; checkedCollections: number }> {
    const ownerId = String(profile?.ownerId || profile?.uid || '').trim();
    if (!ownerId || !auth.currentUser) {
      return { issuesFound: 0, checkedCollections: 0 };
    }

    const auditKey = `${this.sessionId}_${ownerId}`;
    if (!options?.force && this.auditedSessions.has(auditKey)) {
      return { issuesFound: 0, checkedCollections: 0 };
    }
    this.auditedSessions.add(auditKey);

    let issuesFound = 0;
    let checkedCollections = 0;
    const isSuper = Boolean(profile?.role === 'superadmin' || profile?.isSuperAdmin);

    const checkIsolation = (colName: string, docId: string, data: any) => {
      if (isSuper) return;
      const docOwner = String(data?.ownerId || data?.storeId || '').trim();
      if (docOwner && docOwner !== ownerId && docOwner !== String(profile?.shopId || '')) {
        issuesFound += 1;
        this.recordIsolationViolation({
          collectionName: colName,
          docId,
          expectedOwnerId: ownerId,
          actualOwnerId: docOwner
        });
      }
    };

    // 1. Audit Journal Entries (Double-Entry Balance Check: Debit === Credit)
    try {
      const qJournals = query(
        collection(db, 'journal_entries'),
        where('ownerId', '==', ownerId),
        limit(60)
      );
      const snap = await getDocs(qJournals);
      checkedCollections += 1;
      snap.docs.forEach((d) => {
        const data = d.data() as any;
        checkIsolation('journal_entries', d.id, data);

        const lines = Array.isArray(data.lines) ? data.lines : Array.isArray(data.entries) ? data.entries : null;
        if (lines && lines.length > 0) {
          let debit = 0;
          let credit = 0;
          for (const line of lines) {
            const dv = Number(line?.debit || 0);
            const cv = Number(line?.credit || 0);
            if (!Number.isFinite(dv) || !Number.isFinite(cv) || dv < 0 || cv < 0) {
              issuesFound += 1;
              this.recordAccountingAnomaly({
                title: 'قيمة محاسبية غير صالحة (NaN أو سالبة) في قيد يومية',
                message: `القيد (${d.id}) يحتوي على مبلغ غير صالح أو سالب في أحد سطوره.`,
                details: JSON.stringify({ docId: d.id, description: data.description, line })
              });
              return;
            }
            debit += dv;
            credit += cv;
          }
          if (Math.abs(debit - credit) > 0.5) {
            issuesFound += 1;
            this.recordAccountingAnomaly({
              title: 'قيد محاسبي غير متوازن (المدين لا يساوي الدائن)',
              message: `القيد "${data.description || d.id}" غير متوازن: مدين (${debit.toLocaleString()}) ≠ دائن (${credit.toLocaleString()}) بفارق ${Math.abs(debit - credit).toLocaleString()}.`,
              details: JSON.stringify({ docId: d.id, debit, credit, diff: debit - credit, ownerId })
            });
          }
        }
      });
    } catch {
      // Collection may not exist or not permitted for role; handled elsewhere
    }

    // 2. Audit Transactions (NaN / Negative / Missing Amount + Isolation)
    try {
      const qTx = query(
        collection(db, 'transactions'),
        where('ownerId', '==', ownerId),
        limit(80)
      );
      const snap = await getDocs(qTx);
      checkedCollections += 1;
      snap.docs.forEach((d) => {
        const data = d.data() as any;
        checkIsolation('transactions', d.id, data);
        const amount = Number(data.amount);
        if (!Number.isFinite(amount) || amount < 0) {
          issuesFound += 1;
          this.recordAccountingAnomaly({
            title: 'حركة مالية بمبلغ غير صالح أو سالب',
            message: `الحركة المالية (${d.id}) "${data.description || 'بدون وصف'}" تحتوي على قيمة شاذة (${String(data.amount)}).`,
            details: JSON.stringify({ docId: d.id, type: data.type, amount: data.amount, ownerId })
          });
        }
      });
    } catch {}

    // 3. Audit Sales (NaN / Negative Total / Paid > Total Anomaly + Isolation)
    try {
      const qSales = query(
        collection(db, 'sales'),
        where('ownerId', '==', ownerId),
        limit(80)
      );
      const snap = await getDocs(qSales);
      checkedCollections += 1;
      snap.docs.forEach((d) => {
        const data = d.data() as any;
        checkIsolation('sales', d.id, data);
        const total = Number(data.total ?? data.finalTotal ?? 0);
        if (!Number.isFinite(total) || total < 0) {
          issuesFound += 1;
          this.recordAccountingAnomaly({
            title: 'فاتورة مبيعات بإجمالي سالب أو تالف (NaN)',
            message: `الفاتورة (${data.invoiceNumber || d.id}) مسجلة بإجمالي غير صالح: ${String(data.total)}.`,
            details: JSON.stringify({ docId: d.id, invoiceNumber: data.invoiceNumber, total: data.total, ownerId })
          });
        }
      });
    } catch {}

    // 4. Audit Cash Vaults (NaN Balance)
    try {
      const qVaults = query(
        collection(db, 'vaults'),
        where('ownerId', '==', ownerId),
        limit(30)
      );
      const snap = await getDocs(qVaults);
      checkedCollections += 1;
      snap.docs.forEach((d) => {
        const data = d.data() as any;
        checkIsolation('vaults', d.id, data);
        const numericKeys = ['balance', 'cashBalance', 'yerBalance', 'sarBalance', 'usdBalance'];
        for (const k of numericKeys) {
          if (k in data && data[k] !== null && data[k] !== undefined && !Number.isFinite(Number(data[k]))) {
            issuesFound += 1;
            this.recordAccountingAnomaly({
              title: 'رصيد خزنة تالف (NaN)',
              message: `الخزنة "${data.name || d.id}" تحتوي على رصيد غير رقمي في الحقل (${k}).`,
              details: JSON.stringify({ docId: d.id, field: k, value: data[k], ownerId })
            });
          }
        }
      });
    } catch {}

    return { issuesFound, checkedCollections };
  }

  /**
   * Master Project Owner ONLY: Fetch all users' captured diagnostics from Firestore.
   */
  public async fetchCloudUserReports(maxDocs = 250): Promise<CloudDiagnosticReport[]> {
    const snap = await getDocs(
      query(
        collection(db, 'system_bug_reports'),
        limit(maxDocs)
      )
    );
    const items: CloudDiagnosticReport[] = snap.docs.map((d) => {
      const data = d.data() as any;
      return {
        docId: d.id,
        source: String(data.source || 'bug_report'),
        status: data.status === 'resolved' ? 'resolved' : 'open',
        severity: (data.severity as DiagnosticSeverity) || 'error',
        category: (data.category as DiagnosticCategory) || 'runtime',
        title: String(data.title || data.errorType || 'خطأ مسجل'),
        message: String(data.message || data.errorMessage || data.description || ''),
        details: String(data.details || data.stack || data.componentStack || ''),
        route: String(data.route || data.url || '/'),
        count: Number(data.count || 1),
        fingerprint: data.fingerprint,
        sessionId: data.sessionId,
        employeeUid: String(data.employeeUid || data.uid || 'unknown'),
        ownerId: String(data.ownerId || data.storeId || 'unknown'),
        storeId: String(data.storeId || data.ownerId || 'unknown'),
        userName: String(data.userName || data.employeeName || data.userEmail || 'مستخدم غير محدد'),
        shopName: String(data.shopName || data.storeName || 'متجر غير محدد'),
        userRole: String(data.userRole || data.role || 'user'),
        userPhone: String(data.userPhone || data.phone || ''),
        userEmail: String(data.userEmail || data.email || ''),
        createdAtClient: String(
          data.createdAtClient ||
            (typeof data.createdAt?.toDate === 'function'
              ? data.createdAt.toDate().toISOString()
              : new Date().toISOString())
        ),
        lastSeenClient: data.lastSeenClient,
        resolvedAtClient: data.resolvedAtClient,
        resolvedBy: data.resolvedBy,
        resolutionNote: data.resolutionNote
      };
    });

    const fixedSignatures = [
      'smartphone is not defined',
      '/api/health',
      'messaging/unsupported-browser',
      'iscustomerappvariant is not a function',
      'invalid hook call',
      "reading 'usestate'"
    ];
    const isFixedHistoricalReport = (r: CloudDiagnosticReport) => {
      const hay = `${r.title} ${r.message} ${r.details}`.toLowerCase();
      return fixedSignatures.some((sig) => hay.includes(sig));
    };

    const toDelete = items.filter(isFixedHistoricalReport);
    if (toDelete.length > 0) {
      try {
        for (let i = 0; i < toDelete.length; i += 400) {
          const chunk = toDelete.slice(i, i + 400);
          const batch = writeBatch(db);
          for (const rep of chunk) {
            batch.delete(doc(db, 'system_bug_reports', rep.docId));
          }
          await batch.commit();
        }
      } catch {
        // Ignore if user lacks delete permission; still filter from current view
      }
      // Also prune matching local session diagnostics
      this.events = this.events.filter((ev) => {
        const hay = `${ev.title} ${ev.message} ${ev.details || ''}`.toLowerCase();
        return !fixedSignatures.some((sig) => hay.includes(sig));
      });
      this.notify();
    }

    const remaining = items.filter((r) => !isFixedHistoricalReport(r));
    remaining.sort((a, b) => b.createdAtClient.localeCompare(a.createdAtClient));
    return remaining;
  }

  public async markCloudReportResolved(
    docId: string,
    resolved: boolean,
    note?: string
  ): Promise<void> {
    await updateDoc(doc(db, 'system_bug_reports', docId), {
      status: resolved ? 'resolved' : 'open',
      resolvedAt: resolved ? serverTimestamp() : null,
      resolvedAtClient: resolved ? new Date().toISOString() : null,
      resolvedBy: resolved ? 'المالك المطور (777503191)' : null,
      resolutionNote: note ?? (resolved ? 'تم الإصلاح بواسطة مالك المشروع' : null),
      updatedAt: serverTimestamp()
    });
  }

  public async markMultipleReportsResolved(docIds: string[]): Promise<void> {
    if (!docIds.length) return;
    const chunks: string[][] = [];
    for (let i = 0; i < docIds.length; i += 400) {
      chunks.push(docIds.slice(i, i + 400));
    }
    const nowIso = new Date().toISOString();
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.update(doc(db, 'system_bug_reports', id), {
          status: 'resolved',
          resolvedAt: serverTimestamp(),
          resolvedAtClient: nowIso,
          resolvedBy: 'المالك المطور (777503191)',
          resolutionNote: 'تم إصلاح جميع أخطاء المستخدم بواسطة مالك المشروع',
          updatedAt: serverTimestamp()
        });
      }
      await batch.commit();
    }
  }

  public async deleteCloudReport(docId: string): Promise<void> {
    await deleteDoc(doc(db, 'system_bug_reports', docId));
  }

  public installGlobalMonitors() {
    if (this.installed || typeof window === 'undefined') return;
    this.installed = true;

    // 1. Runtime JS errors
    window.addEventListener(
      'error',
      (event: ErrorEvent) => {
        const msg = event.message || event.error?.message || '';
        const stack = event.error?.stack || `${event.filename || ''}:${event.lineno || 0}:${event.colno || 0}`;
        if (!msg || this.isNoise(`${msg} ${stack}`)) return;
        this.record({
          severity: 'critical',
          category: 'runtime',
          title: 'خطأ برمجي أثناء التشغيل (Runtime Error)',
          message: msg,
          details: stack
        });
      },
      true
    );

    // 2. Unhandled Promise Rejections (including Firestore permission-denied / index errors)
    window.addEventListener(
      'unhandledrejection',
      (event: PromiseRejectionEvent) => {
        const reason = event.reason;
        const msg = reason?.message || (typeof reason === 'string' ? reason : '');
        const code = reason?.code || '';
        const stack = reason?.stack || '';
        if (!msg && !code) return;

        const lower = `${code} ${msg}`.toLowerCase();
        if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
          this.record({
            severity: 'security',
            category: 'security',
            title: 'رفض صلاحية Firestore (Permission Denied)',
            message: msg || code,
            details: stack,
            bypassNoiseFilter: true
          });
          return;
        }

        if (lower.includes('requires an index')) {
          this.record({
            severity: 'error',
            category: 'firestore',
            title: 'استعلام Firestore يتطلب فهرس مركّب (Missing Index)',
            message: msg,
            details: stack,
            bypassNoiseFilter: true
          });
          return;
        }

        if (this.isNoise(`${msg} ${stack}`)) return;
        this.record({
          severity: 'error',
          category: 'runtime',
          title: 'عملية غير معالجة فشلت (Unhandled Rejection)',
          message: code ? `[${code}] ${msg}` : msg,
          details: stack
        });
      },
      true
    );

    // 3. Detect sandboxed-iframe native confirm() blocking
    try {
      const inIframe = window.self !== window.top;
      if (inIframe && typeof window.confirm === 'function' && !(window as any).__jam_confirm_monitored) {
        (window as any).__jam_confirm_monitored = true;
        const nativeConfirm = window.confirm.bind(window);
        window.confirm = ((msg?: string) => {
          const startedAt = performance.now();
          const result = nativeConfirm(msg);
          const elapsed = performance.now() - startedAt;
          if (!result && elapsed < 15) {
            this.recordBlockedNativeDialog('confirm', String(msg || ''));
          }
          return result;
        }) as typeof window.confirm;
      }
    } catch {
      // Ignore cross-origin frame access errors
    }

    // 4. Console.error spy
    try {
      if (!(console as any).__jam_diag_wrapped) {
        (console as any).__jam_diag_wrapped = true;
        const origErr = console.error.bind(console);
        console.error = (...args: any[]) => {
          try {
            const text = args
              .map((a) => {
                if (a instanceof Error) return `${a.message}\n${a.stack || ''}`;
                if (typeof a === 'object' && a !== null) {
                  try {
                    return JSON.stringify(a);
                  } catch {
                    return String(a);
                  }
                }
                return String(a ?? '');
              })
              .join(' ');

            const lower = text.toLowerCase();
            if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
              this.record({
                severity: 'security',
                category: 'security',
                title: 'تحذير صلاحيات Firestore (Permission Denied)',
                message: text.slice(0, 400),
                details: text,
                bypassNoiseFilter: true
              });
            } else if (lower.includes('requires an index')) {
              this.record({
                severity: 'error',
                category: 'firestore',
                title: 'فهرس Firestore مفقود (Missing Index)',
                message: text.slice(0, 400),
                details: text,
                bypassNoiseFilter: true
              });
            } else if (text && !this.isNoise(text)) {
              this.record({
                severity: 'error',
                category: 'runtime',
                title: 'خطأ مسجل في وحدة التحكم (Console Error)',
                message: text.slice(0, 350),
                details: text.length > 350 ? text : undefined
              });
            }
          } catch {
            // Never break console.error
          }
          origErr(...args);
        };
      }
    } catch {
      // Ignore
    }
  }

  public generateMarkdownReport(): string {
    const events = this.getEvents();
    const nowStr = new Date().toLocaleString('ar-YE');
    if (events.length === 0) {
      return `✅ تقرير مراقب الأخطاء والثغرات المباشر (${nowStr})\nلا توجد أخطاء أو ثغرات مسجلة حتى الآن.`;
    }

    const counts = {
      critical: events.filter((e) => e.severity === 'critical').length,
      security: events.filter((e) => e.severity === 'security').length,
      accounting: events.filter((e) => e.category === 'accounting').length,
      error: events.filter((e) => e.severity === 'error').length
    };

    const lines: string[] = [
      `🛡️ تقرير مراقب الأخطاء والثغرات المباشر — JAM System Pro`,
      `التاريخ: ${nowStr}`,
      `المسار الحالي: ${this.getCurrentRoute()}`,
      `الإجمالي: ${events.length} حدث (حرج: ${counts.critical} | محاسبة: ${counts.accounting} | أمني/عزل: ${counts.security} | أخطاء: ${counts.error})`,
      `--------------------------------------------------`
    ];

    events.forEach((ev, idx) => {
      const time = new Date(ev.lastSeenAt).toLocaleTimeString('en-GB');
      lines.push(
        `${idx + 1}. [${ev.severity.toUpperCase()} | ${ev.category}] ${ev.title} (تكرار: ${ev.count}x — ${time})`
      );
      lines.push(`   المسار: ${ev.route}`);
      lines.push(`   الرسالة: ${ev.message}`);
      if (ev.details) {
        const shortDetails = ev.details.split('\n').slice(0, 4).join(' | ');
        lines.push(`   التفاصيل: ${shortDetails}`);
      }
    });

    return lines.join('\n');
  }

  public generateCloudUserMarkdownReport(
    userTitle: string,
    reports: CloudDiagnosticReport[]
  ): string {
    const nowStr = new Date().toLocaleString('ar-YE');
    const openReports = reports.filter((r) => r.status === 'open');
    const lines: string[] = [
      `🛡️ تقرير أخطاء المستخدم/المحل: ${userTitle}`,
      `التاريخ: ${nowStr}`,
      `أخطاء نشطة: ${openReports.length} | إجمالي المسجل: ${reports.length}`,
      `--------------------------------------------------`
    ];

    const list = openReports.length > 0 ? openReports : reports;
    list.forEach((r, idx) => {
      const dt = new Date(r.createdAtClient).toLocaleString('en-GB');
      lines.push(
        `${idx + 1}. [${r.status === 'resolved' ? 'RESOLVED' : 'OPEN'} | ${r.category.toUpperCase()}] ${r.title} (${dt})`
      );
      lines.push(`   المتجر: ${r.shopName} | المستخدم: ${r.userName} (${r.userPhone || r.userEmail || r.employeeUid})`);
      lines.push(`   المسار: ${r.route}`);
      lines.push(`   الرسالة: ${r.message}`);
      if (r.details) {
        lines.push(`   التفاصيل: ${r.details.split('\n').slice(0, 3).join(' | ')}`);
      }
    });

    return lines.join('\n');
  }
}

export const liveDiagnosticsService = new LiveDiagnosticsService();

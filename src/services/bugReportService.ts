import { collection, addDoc, updateDoc, deleteDoc, doc, onSnapshot, query, orderBy, serverTimestamp, getDocs, limit } from 'firebase/firestore';
import { db, auth } from '../firebase';
import { getServerAuthHeaders } from './resilientAuthService';
import { UserProfile } from '../types';
import html2canvas from 'html2canvas';

export type BugReportType = 
  | 'accounting_discount' 
  | 'cross_store_data' 
  | 'display_print' 
  | 'crash_freeze' 
  | 'feature_suggestion';

export type BugReportStatus = 
  | 'new' 
  | 'in_progress' 
  | 'resolved' 
  | 'rejected_invalid';

export interface SystemBugReport {
  id: string;
  shopId: string;
  shopName: string;
  employeeName: string;
  employeeUid: string;
  employeePhone: string;
  employeeRole: string;
  bugType: BugReportType;
  bugTypeLabel: string;
  description: string;
  screenshot?: string; // Base64 data URL
  route: string;
  platform: 'apk' | 'exe' | 'web';
  platformDetails: string;
  screenResolution: string;
  status: BugReportStatus;
  severity: 'normal' | 'high' | 'critical';
  errorStack?: string;
  errorId?: string;
  consoleLogs?: string[];
  createdAt: any;
  createdAtClient: string;
  resolvedAt?: any;
  resolvedBy?: string;
  notes?: string;
}

export const BUG_TYPE_LABELS: Record<BugReportType, string> = {
  accounting_discount: 'خطأ محاسبي / خصم',
  cross_store_data: 'تداخل بيانات متاجر أخرى',
  display_print: 'عطل في العرض أو الطباعة',
  crash_freeze: 'توقف النظام / كراش',
  feature_suggestion: 'اقتراح وتعديل'
};

// -------------------------------------------------------------
// 1. In-memory Console Log Ring Buffer for Telemetry Diagnostics
// -------------------------------------------------------------
const MAX_CONSOLE_BUFFER = 25;
const consoleLogsBuffer: string[] = [];

if (typeof window !== 'undefined' && !(window as any).__jam_console_intercepted) {
  (window as any).__jam_console_intercepted = true;
  const originalLog = console.log;
  const originalWarn = console.warn;
  const originalError = console.error;

  const pushToBuffer = (level: string, args: any[]) => {
    try {
      const msg = args.map(arg => {
        if (typeof arg === 'string') return arg;
        if (arg instanceof Error) return `${arg.name}: ${arg.message}\n${arg.stack || ''}`;
        try {
          return JSON.stringify(arg).slice(0, 300);
        } catch {
          return String(arg);
        }
      }).join(' ');

      const timestamp = new Date().toLocaleTimeString('ar-YE');
      consoleLogsBuffer.push(`[${timestamp}][${level}] ${msg.slice(0, 500)}`);
      if (consoleLogsBuffer.length > MAX_CONSOLE_BUFFER) {
        consoleLogsBuffer.shift();
      }
    } catch {}
  };

  console.log = (...args) => {
    pushToBuffer('LOG', args);
    originalLog.apply(console, args);
  };
  console.warn = (...args) => {
    pushToBuffer('WARN', args);
    originalWarn.apply(console, args);
  };
  console.error = (...args) => {
    pushToBuffer('ERROR', args);
    originalError.apply(console, args);
  };
}

// -------------------------------------------------------------
// 2. Platform & Environment Detection
// -------------------------------------------------------------
export const detectPlatform = (): { type: 'apk' | 'exe' | 'web'; details: string } => {
  if (typeof window === 'undefined') {
    return { type: 'web', details: 'Server/Node' };
  }

  const ua = navigator.userAgent.toLowerCase();
  const isElectron = !!(
    (window as any).electron || 
    (window as any).ElectronBridge || 
    ua.includes('electron') ||
    typeof (window as any).require === 'function' ||
    (window as any).process?.versions?.electron
  );

  if (isElectron) {
    return { type: 'exe', details: 'تطبيق كمبيوتر سطح المكتب (Electron/EXE)' };
  }

  const isCapacitor = !!(
    (window as any).Capacitor?.isNativePlatform?.() || 
    (ua.includes('android') && (window as any).Capacitor)
  );

  if (isCapacitor) {
    return { type: 'apk', details: 'تطبيق أندرويد للهواتف الذكية (Capacitor/APK)' };
  }

  return { type: 'web', details: `متصفح ويب (${navigator.userAgent.slice(0, 80)})` };
};

// -------------------------------------------------------------
// 3. Automated Screenshot Capture via html2canvas
// -------------------------------------------------------------
export const captureScreen = async (targetElement?: HTMLElement | null): Promise<string> => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return '';
  }

  const element = targetElement || document.getElementById('root') || document.body;
  if (!element) return '';

  try {
    const canvas = await html2canvas(element, {
      scale: 0.8, // Good resolution while keeping memory & size minimal
      useCORS: true,
      allowTaint: true,
      logging: false,
      backgroundColor: '#0f172a',
      ignoreElements: (el) => {
        // Exclude the bug report modal itself, floating triggers, and toasts
        return el.getAttribute('data-bug-ignore') === 'true' ||
               el.classList.contains('bug-report-ignore');
      }
    });

    // Resize canvas to max 1280px width if it's very large to keep Base64 lightweight
    let finalCanvas = canvas;
    if (canvas.width > 1280) {
      const scaleFactor = 1280 / canvas.width;
      const resized = document.createElement('canvas');
      resized.width = 1280;
      resized.height = Math.round(canvas.height * scaleFactor);
      const ctx = resized.getContext('2d');
      if (ctx) {
        ctx.drawImage(canvas, 0, 0, resized.width, resized.height);
        finalCanvas = resized;
      }
    }

    // Compress to JPEG with 0.6 quality for ultra-fast payload under 250KB
    return finalCanvas.toDataURL('image/jpeg', 0.6);
  } catch (err) {
    console.warn('⚠️ html2canvas capture failed or was blocked:', err);
    return '';
  }
};

// -------------------------------------------------------------
// 4. Offline Queue & Dispatch Management
// -------------------------------------------------------------
const OFFLINE_STORAGE_KEY = 'jam_pending_bug_reports';

export const getOfflineReports = (): SystemBugReport[] => {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(OFFLINE_STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
};

export const saveOfflineReport = (report: SystemBugReport): void => {
  if (typeof window === 'undefined') return;
  try {
    const slimReport: SystemBugReport = {
      ...report,
      screenshot: '', // Never store heavy Base64 screenshots in localStorage
      errorStack: (report.errorStack || '').slice(0, 1000),
      consoleLogs: (report.consoleLogs || []).slice(-10)
    };
    const queue = getOfflineReports();
    queue.unshift(slimReport);
    localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(queue.slice(0, 15)));
  } catch {
    // Silently ignore storage quota limits
  }
};

export const flushOfflineReports = async (): Promise<number> => {
  if (typeof window === 'undefined' || !navigator.onLine || !db) return 0;
  const queue = getOfflineReports();
  if (queue.length === 0) return 0;

  let flushedCount = 0;
  const remaining: SystemBugReport[] = [];

  for (const report of queue) {
    try {
      const col = collection(db, 'system_bug_reports');
      await addDoc(col, {
        ...report,
        createdAt: serverTimestamp(),
        syncedFromOffline: true
      });
      flushedCount++;
    } catch {
      remaining.push(report);
    }
  }

  try {
    localStorage.setItem(OFFLINE_STORAGE_KEY, JSON.stringify(remaining.slice(0, 15)));
  } catch {}

  return flushedCount;
};

// Auto-flush when device comes online
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    flushOfflineReports().then(count => {
      if (count > 0) {
        console.log(`✅ [BugTracker] Successfully flushed ${count} offline bug reports to cloud Firestore.`);
      }
    }).catch(() => {});
  });
}

// -------------------------------------------------------------
// 5. Bug Report Service Core
// -------------------------------------------------------------
export const bugReportService = {
  getRecentLogs(): string[] {
    return [...consoleLogsBuffer];
  },

  async submitReport(payload: {
    profile?: UserProfile | null;
    bugType: BugReportType;
    description: string;
    screenshot?: string;
    errorStack?: string;
    errorId?: string;
    severity?: 'normal' | 'high' | 'critical';
    customRoute?: string;
  }): Promise<{ success: boolean; reportId: string; isOffline: boolean }> {
    const reportId = `BUG-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
    const platformInfo = detectPlatform();

    const report: SystemBugReport = {
      id: reportId,
      shopId: payload.profile?.shopId || payload.profile?.ownerId || 'store_unknown',
      shopName: payload.profile?.shopName || 'متجر غير محدد',
      employeeName: payload.profile?.name || 'مستخدم النظام',
      employeeUid: payload.profile?.uid || auth.currentUser?.uid || 'guest_user',
      employeePhone: payload.profile?.phone || payload.profile?.shopPhone || '',
      employeeRole: payload.profile?.role || 'staff',
      bugType: payload.bugType,
      bugTypeLabel: BUG_TYPE_LABELS[payload.bugType] || payload.bugType,
      description: payload.description.trim(),
      screenshot: payload.screenshot || '',
      route: payload.customRoute || (typeof window !== 'undefined' ? (window.location.pathname + window.location.search + window.location.hash) : ''),
      platform: platformInfo.type,
      platformDetails: platformInfo.details,
      screenResolution: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'N/A',
      status: 'new',
      severity: payload.severity || (payload.bugType === 'crash_freeze' ? 'critical' : 'normal'),
      errorStack: payload.errorStack || '',
      errorId: payload.errorId || '',
      consoleLogs: this.getRecentLogs(),
      createdAt: serverTimestamp(),
      createdAtClient: new Date().toISOString()
    };

    // If offline, save locally
    if (typeof window !== 'undefined' && (!navigator.onLine || !db)) {
      saveOfflineReport(report);
      return { success: true, reportId, isOffline: true };
    }

    try {
      const col = collection(db, 'system_bug_reports');
      await addDoc(col, report);
      return { success: true, reportId, isOffline: false };
    } catch (err) {
      console.warn('⚠️ Direct Firestore submission failed, saving to offline persistence queue:', err);
      saveOfflineReport(report);
      return { success: true, reportId, isOffline: true };
    }
  },

  /**
   * 🛡️ Log silent crash to local storage and background cloud Firestore
   * Strictly non-intrusive: zero popups, zero alerts, viewable only by master owner in SuperAdmin
   */
  async logSilentCrash(error: any, componentStack?: string, customMeta?: Record<string, any>): Promise<void> {
    try {
      const errMessage = error?.message || String(error) || 'Unknown runtime error';
      // Prevent recursive telemetry loops on browser storage quota errors
      if (
        errMessage.includes('QuotaExceededError') ||
        errMessage.includes('exceeded the quota') ||
        error?.name === 'QuotaExceededError'
      ) {
        return;
      }

      const errorId = `CRASH-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      const crashReport = {
        id: errorId,
        timestamp: new Date().toISOString(),
        message: errMessage.slice(0, 500),
        stack: (error?.stack || '').slice(0, 1000),
        componentStack: (componentStack || '').slice(0, 800),
        url: typeof window !== 'undefined' ? window.location.href : '',
        isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
        userUid: auth.currentUser?.uid || 'guest_or_offline',
        ...customMeta
      };

      try {
        localStorage.setItem('jam_last_crash_report', JSON.stringify(crashReport));
        const history = JSON.parse(localStorage.getItem('jam_crash_history') || '[]');
        history.unshift(crashReport);
        localStorage.setItem('jam_crash_history', JSON.stringify(history.slice(0, 10)));
      } catch {}

      if (typeof window !== 'undefined' && navigator.onLine && db) {
        const platformInfo = detectPlatform();
        const reportDoc: SystemBugReport = {
          id: errorId,
          shopId: 'system',
          shopName: 'سجل الأعطال الصامت (JAM Shield)',
          employeeName: auth.currentUser?.displayName || auth.currentUser?.email || 'مستخدم النظام',
          employeeUid: auth.currentUser?.uid || 'guest_user',
          employeePhone: auth.currentUser?.phoneNumber || '',
          employeeRole: 'automated_crash_telemetry',
          bugType: 'crash_freeze',
          bugTypeLabel: 'توقف النظام / كراش',
          description: errMessage.slice(0, 500),
          errorStack: `${(error?.stack || '').slice(0, 1000)}\n${(componentStack || '').slice(0, 800)}`.trim(),
          errorId: errorId,
          route: typeof window !== 'undefined' ? (window.location.pathname + window.location.search + window.location.hash) : '',
          platform: platformInfo.type,
          platformDetails: platformInfo.details,
          screenResolution: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}` : 'N/A',
          status: 'new',
          severity: 'critical',
          consoleLogs: this.getRecentLogs().slice(-15),
          createdAt: serverTimestamp(),
          createdAtClient: new Date().toISOString()
        };

        const col = collection(db, 'system_bug_reports');
        await addDoc(col, reportDoc).catch(() => {
          saveOfflineReport(reportDoc);
        });
      }
    } catch {
      // Completely silent
    }
  },

  getCachedReports(): (SystemBugReport & { docId: string })[] {
    if (typeof window === 'undefined') return [];
    try {
      return JSON.parse(localStorage.getItem('jam_cached_system_bug_reports') || '[]');
    } catch {
      return [];
    }
  },

  saveCachedReports(list: (SystemBugReport & { docId: string })[]): void {
    if (typeof window === 'undefined') return;
    try {
      const slimList = list.slice(0, 15).map(item => ({
        ...item,
        screenshot: '', // Never persist Base64 images in localStorage cache
        errorStack: (item.errorStack || '').slice(0, 800),
        consoleLogs: (item.consoleLogs || []).slice(-10)
      }));
      localStorage.setItem('jam_cached_system_bug_reports', JSON.stringify(slimList));
    } catch {
      // Silently ignore storage quota limits
    }
  },

  getMergedCrashAndOfflineReports(): (SystemBugReport & { docId: string })[] {
    if (typeof window === 'undefined') return [];
    const list: (SystemBugReport & { docId: string })[] = [];

    // 1. Pending offline bug reports
    try {
      const offline = getOfflineReports();
      offline.forEach(r => {
        list.push({
          ...r,
          docId: `offline_${r.id}`
        });
      });
    } catch {}

    // 2. Uncaught UI crashes from ErrorBoundary
    try {
      const crashHistory = JSON.parse(localStorage.getItem('jam_crash_history') || '[]');
      crashHistory.forEach((c: any) => {
        list.push({
          id: c.id || `CRASH-${Date.now()}`,
          docId: `crash_${c.id || Date.now()}`,
          shopId: 'system',
          shopName: 'رصد كراش مباشر (Crashlytics)',
          employeeName: c.userUid || 'مستخدم النظام',
          employeeUid: c.userUid || 'guest',
          employeePhone: '',
          employeeRole: 'crash_telemetry',
          bugType: 'crash_freeze',
          bugTypeLabel: 'توقف النظام / كراش',
          description: c.message || 'خطأ غير معالج في واجهة المستخدم',
          errorStack: `${c.stack || ''}\n${c.componentStack || ''}`.trim(),
          errorId: c.id,
          route: c.url || '',
          platform: 'web',
          platformDetails: 'JAM Shield Crashlytics Guardian',
          screenResolution: 'N/A',
          status: 'new',
          severity: 'critical',
          createdAt: c.timestamp,
          createdAtClient: c.timestamp || new Date().toISOString()
        });
      });
    } catch {}

    return list;
  },

  async fetchServerReports(): Promise<(SystemBugReport & { docId: string })[]> {
    if (typeof window === 'undefined' || !navigator.onLine || !db) return [];
    try {
      const snap = await getDocs(query(collection(db, 'system_bug_reports'), limit(200)));
      const reports = snap.docs.map(d => ({ ...(d.data() as SystemBugReport), docId: d.id }));
      reports.sort((a: any, b: any) => {
        const timeA = new Date(a.createdAtClient || a.createdAt?.toDate?.() || 0).getTime();
        const timeB = new Date(b.createdAtClient || b.createdAt?.toDate?.() || 0).getTime();
        return timeB - timeA;
      });
      return reports;
    } catch (err) {
      console.warn('Firestore bug reports fetch notice:', err);
      return [];
    }
  },

  async updateStatus(
    docId: string, 
    status: BugReportStatus, 
    notes?: string, 
    resolvedBy?: string
  ): Promise<void> {
    // 1. Update in local cache immediately
    const cached = this.getCachedReports();
    const updated = cached.map(r => r.docId === docId ? { ...r, status, notes: notes ?? r.notes, resolvedBy } : r);
    this.saveCachedReports(updated);

    // 2. Update directly in Firestore via authenticated client SDK
    if (db && !docId.startsWith('offline_') && !docId.startsWith('crash_')) {
      try {
        const ref = doc(db, 'system_bug_reports', docId);
        const updateData: any = {
          status,
          updatedAt: serverTimestamp()
        };
        if (notes !== undefined) updateData.notes = notes;
        if (status === 'resolved') {
          updateData.resolvedAt = serverTimestamp();
          if (resolvedBy) updateData.resolvedBy = resolvedBy;
        }
        await updateDoc(ref, updateData);
      } catch (e) {
        console.warn('Firestore updateStatus note:', e);
      }
    }
  },

  async deleteReport(docId: string): Promise<void> {
    // 1. Remove from local cache immediately
    const cached = this.getCachedReports();
    this.saveCachedReports(cached.filter(r => r.docId !== docId));

    // 2. Remove from crash history if it was a crash item
    if (docId.startsWith('crash_')) {
      try {
        const crashId = docId.replace(/^crash_/, '');
        const history = JSON.parse(localStorage.getItem('jam_crash_history') || '[]');
        localStorage.setItem('jam_crash_history', JSON.stringify(history.filter((c: any) => c.id !== crashId)));
      } catch {}
    }

    // 3. Delete directly from Firestore via authenticated client SDK
    if (db && !docId.startsWith('offline_') && !docId.startsWith('crash_')) {
      try {
        await deleteDoc(doc(db, 'system_bug_reports', docId));
      } catch (e) {
        console.warn('Firestore deleteReport note:', e);
      }
    }
  },

  subscribeToReports(callback: (reports: (SystemBugReport & { docId: string })[]) => void) {
    // Helper to merge, deduplicate, and sort reports stably
    const emitConsolidated = (firestoreList: (SystemBugReport & { docId: string })[] = []) => {
      const mergedMap = new Map<string, (SystemBugReport & { docId: string })>();

      // A. Seed with localStorage cached reports
      this.getCachedReports().forEach(r => {
        const key = r.id || r.docId;
        if (key) mergedMap.set(key, r);
      });

      // B. Merge pending offline reports and crash telemetry
      this.getMergedCrashAndOfflineReports().forEach(r => {
        const key = r.id || r.docId;
        if (key) mergedMap.set(key, r);
      });

      // C. Overlay live Firestore docs (authoritative)
      firestoreList.forEach(r => {
        const key = r.id || r.docId;
        if (key) mergedMap.set(key, r);
        if (r.docId) mergedMap.set(r.docId, r);
      });

      const rawList = Array.from(mergedMap.values());
      const uniqueConsolidated: (SystemBugReport & { docId: string })[] = [];
      const seenKeys = new Set<string>();
      for (const item of rawList) {
        const uniqueKey = item.id || item.docId;
        if (uniqueKey && !seenKeys.has(uniqueKey)) {
          seenKeys.add(uniqueKey);
          uniqueConsolidated.push(item);
        }
      }

      uniqueConsolidated.sort((a, b) => {
        const timeA = new Date(a.createdAtClient || (a as any).createdAt || 0).getTime();
        const timeB = new Date(b.createdAtClient || (b as any).createdAt || 0).getTime();
        return timeB - timeA;
      });

      this.saveCachedReports(uniqueConsolidated);
      callback(uniqueConsolidated);
    };

    // 1. Immediately emit cached reports so UI shows them with 0ms delay without flashing empty
    emitConsolidated();

    // 2. Subscribe to Firestore via authenticated client SDK (bounded for quota efficiency)
    if (!db) return () => {};

    const q = query(collection(db, 'system_bug_reports'), limit(200));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const list: (SystemBugReport & { docId: string })[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data() as SystemBugReport;
        list.push({
          ...data,
          docId: docSnap.id
        });
      });
      emitConsolidated(list);
    }, (error) => {
      console.warn('⚠️ Notice subscribing to system_bug_reports in cloud:', error?.message || error);
      // NEVER clear the list on error; preserve cached local reports
      emitConsolidated([]);
    });

    return () => {
      unsubscribe();
    };
  }
};

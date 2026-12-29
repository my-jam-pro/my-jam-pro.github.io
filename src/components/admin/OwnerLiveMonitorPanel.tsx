import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bug,
  Calculator,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Copy,
  Database,
  Globe,
  History,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
  X
} from 'lucide-react';
import { isMasterProjectOwner } from '../../services/accountPrefixService';
import {
  CloudDiagnosticReport,
  DiagnosticCategory,
  LiveDiagnosticEvent,
  liveDiagnosticsService
} from '../../services/liveDiagnosticsService';
import type { UserProfile } from '../../types';

interface OwnerLiveMonitorPanelProps {
  profile: UserProfile | null;
  user?: any;
}

interface GroupedUserBucket {
  userKey: string;
  userName: string;
  shopName: string;
  userPhone: string;
  userEmail: string;
  userRole: string;
  openCount: number;
  resolvedCount: number;
  latestAt: string;
  reports: CloudDiagnosticReport[];
}

export const OwnerLiveMonitorPanel: React.FC<OwnerLiveMonitorPanelProps> = ({
  profile,
  user
}) => {
  const isOwner = Boolean(
    isMasterProjectOwner(profile) || isMasterProjectOwner(user)
  );

  // Local session live events
  const [events, setEvents] = useState<LiveDiagnosticEvent[]>(() =>
    liveDiagnosticsService.getEvents()
  );
  const [isOpen, setIsOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'users_cloud' | 'my_session'>('users_cloud');
  const [isPaused, setIsPaused] = useState(() => liveDiagnosticsService.isPaused());
  const [activeFilter, setActiveFilter] = useState<'all' | DiagnosticCategory>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Cloud multi-user monitoring state
  const [cloudReports, setCloudReports] = useState<CloudDiagnosticReport[]>([]);
  const [loadingCloud, setLoadingCloud] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [selectedUserKey, setSelectedUserKey] = useState<string>('ALL');
  const [statusTab, setStatusTab] = useState<'open' | 'resolved'>('open');
  const [userSearch, setUserSearch] = useState('');
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [auditingNow, setAuditingNow] = useState(false);
  const [auditToast, setAuditToast] = useState<string | null>(null);

  useEffect(() => {
    if (!isOwner) return;
    return liveDiagnosticsService.subscribe(setEvents);
  }, [isOwner]);

  const loadCloudReports = useCallback(async () => {
    if (!isOwner) return;
    setLoadingCloud(true);
    setCloudError(null);
    try {
      const list = await liveDiagnosticsService.fetchCloudUserReports(250);
      setCloudReports(list);
    } catch (err: any) {
      setCloudError(err?.message || 'تعذر تحميل تقارير المستخدمين السحابية');
    } finally {
      setLoadingCloud(false);
    }
  }, [isOwner]);

  // Load cloud reports whenever the owner opens the drawer on the cloud tab
  useEffect(() => {
    if (isOwner && isOpen && viewMode === 'users_cloud') {
      loadCloudReports();
    }
  }, [isOwner, isOpen, viewMode, loadCloudReports]);

  // Periodic light refresh for open badge count (every 90s while owner is active)
  useEffect(() => {
    if (!isOwner) return;
    const initTimer = window.setTimeout(() => {
      loadCloudReports();
    }, 6000);
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadCloudReports();
      }
    }, 90000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
    };
  }, [isOwner, loadCloudReports]);

  // Group cloud reports by user / store
  const userBuckets = useMemo<GroupedUserBucket[]>(() => {
    const map = new Map<string, GroupedUserBucket>();
    for (const r of cloudReports) {
      const key =
        r.employeeUid && r.employeeUid !== 'unknown'
          ? r.employeeUid
          : r.userPhone || r.userEmail || r.ownerId || r.userName;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          userKey: key,
          userName: r.userName || 'مستخدم',
          shopName: r.shopName || 'متجر',
          userPhone: r.userPhone || '',
          userEmail: r.userEmail || '',
          userRole: r.userRole || 'user',
          openCount: r.status === 'open' ? 1 : 0,
          resolvedCount: r.status === 'resolved' ? 1 : 0,
          latestAt: r.createdAtClient,
          reports: [r]
        });
      } else {
        if (r.status === 'open') existing.openCount += 1;
        else existing.resolvedCount += 1;
        if (r.createdAtClient > existing.latestAt) existing.latestAt = r.createdAtClient;
        existing.reports.push(r);
      }
    }

    const q = userSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter((u) => {
        if (!q) return true;
        return (
          u.userName.toLowerCase().includes(q) ||
          u.shopName.toLowerCase().includes(q) ||
          u.userPhone.toLowerCase().includes(q) ||
          u.userEmail.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (b.openCount !== a.openCount) return b.openCount - a.openCount;
        return b.latestAt.localeCompare(a.latestAt);
      });
  }, [cloudReports, userSearch]);

  const selectedBucket = useMemo(
    () => userBuckets.find((u) => u.userKey === selectedUserKey) || null,
    [userBuckets, selectedUserKey]
  );

  const visibleCloudReports = useMemo(() => {
    const source =
      selectedUserKey === 'ALL'
        ? cloudReports
        : cloudReports.filter((r) => {
            const key =
              r.employeeUid && r.employeeUid !== 'unknown'
                ? r.employeeUid
                : r.userPhone || r.userEmail || r.ownerId || r.userName;
            return key === selectedUserKey;
          });
    return source.filter((r) => {
      if (r.status !== statusTab) return false;
      if (activeFilter !== 'all' && r.category !== activeFilter) return false;
      return true;
    });
  }, [cloudReports, selectedUserKey, statusTab, activeFilter]);

  const totalCloudOpen = useMemo(
    () => cloudReports.filter((r) => r.status === 'open').length,
    [cloudReports]
  );

  const localStats = useMemo(() => {
    let security = 0;
    let runtime = 0;
    let accounting = 0;
    let firestore = 0;
    let network = 0;
    let uiAction = 0;
    for (const ev of events) {
      if (ev.category === 'security') security += 1;
      else if (ev.category === 'accounting') accounting += 1;
      else if (ev.category === 'runtime') runtime += 1;
      else if (ev.category === 'firestore') firestore += 1;
      else if (ev.category === 'network') network += 1;
      else if (ev.category === 'ui_action') uiAction += 1;
    }
    return { total: events.length, security, accounting, runtime, firestore, network, uiAction };
  }, [events]);

  const filteredLocalEvents = useMemo(() => {
    if (activeFilter === 'all') return events;
    return events.filter((e) => e.category === activeFilter);
  }, [events, activeFilter]);

  // Strict privacy & access gate: NEVER render anything for merchants, staff, or customers
  if (!isOwner) return null;

  const copyTextSafe = async (text: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {}
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2200);
  };

  const handleCopyReport = async () => {
    if (viewMode === 'users_cloud') {
      const label = selectedBucket
        ? `${selectedBucket.userName} (${selectedBucket.shopName})`
        : 'جميع المستخدمين والمحلات';
      const targetReports = selectedBucket ? selectedBucket.reports : cloudReports;
      await copyTextSafe(liveDiagnosticsService.generateCloudUserMarkdownReport(label, targetReports));
    } else {
      await copyTextSafe(liveDiagnosticsService.generateMarkdownReport());
    }
  };

  const handleToggleResolve = async (report: CloudDiagnosticReport) => {
    const nextResolved = report.status !== 'resolved';
    setResolvingId(report.docId);
    try {
      await liveDiagnosticsService.markCloudReportResolved(report.docId, nextResolved);
      setCloudReports((prev) =>
        prev.map((item) =>
          item.docId === report.docId
            ? {
                ...item,
                status: nextResolved ? 'resolved' : 'open',
                resolvedAtClient: nextResolved ? new Date().toISOString() : undefined,
                resolvedBy: nextResolved ? 'المالك المطور (777503191)' : undefined
              }
            : item
        )
      );
    } catch (err: any) {
      setCloudError(err?.message || 'فشل تحديث حالة الخطأ');
    } finally {
      setResolvingId(null);
    }
  };

  const handleResolveAllForSelection = async () => {
    const openIds = visibleCloudReports.filter((r) => r.status === 'open').map((r) => r.docId);
    if (!openIds.length) return;
    setResolvingId('BULK');
    try {
      await liveDiagnosticsService.markMultipleReportsResolved(openIds);
      const idSet = new Set(openIds);
      const nowIso = new Date().toISOString();
      setCloudReports((prev) =>
        prev.map((item) =>
          idSet.has(item.docId)
            ? { ...item, status: 'resolved', resolvedAtClient: nowIso, resolvedBy: 'المالك المطور (777503191)' }
            : item
        )
      );
    } catch (err: any) {
      setCloudError(err?.message || 'فشل تحديث الأخطاء الجماعي');
    } finally {
      setResolvingId(null);
    }
  };

  const handleDeleteCloudReport = async (docId: string) => {
    setResolvingId(docId);
    try {
      await liveDiagnosticsService.deleteCloudReport(docId);
      setCloudReports((prev) => prev.filter((item) => item.docId !== docId));
    } catch (err: any) {
      setCloudError(err?.message || 'فشل حذف السجل');
    } finally {
      setResolvingId(null);
    }
  };

  const handleRunAuditNow = async () => {
    if (!profile || auditingNow) return;
    setAuditingNow(true);
    setAuditToast(null);
    try {
      const res = await liveDiagnosticsService.runAccountingAndIsolationAudit(profile, { force: true });
      setAuditToast(
        res.issuesFound > 0
          ? `⚠️ تم رصد ${res.issuesFound} مشكلة في القيود أو العزل (فحص ${res.checkedCollections} أقسام)`
          : `✅ القيود المحاسبية والعزل سليمة 100% (تم فحص ${res.checkedCollections} أقسام)`
      );
      if (viewMode === 'users_cloud') {
        window.setTimeout(() => loadCloudReports(), 3500);
      }
    } finally {
      setAuditingNow(false);
    }
  };

  const handleTogglePause = () => {
    const next = !isPaused;
    liveDiagnosticsService.setPaused(next);
    setIsPaused(next);
  };

  const totalCombinedBadge = totalCloudOpen + localStats.total;
  const hasAlert = totalCombinedBadge > 0;
  const hasCritical =
    events.some((e) => e.severity === 'security' || e.severity === 'critical') ||
    cloudReports.some((r) => r.status === 'open' && (r.severity === 'security' || r.severity === 'critical' || r.category === 'accounting'));

  const categoryIcon = (cat: DiagnosticCategory) => {
    if (cat === 'accounting') return Calculator;
    if (cat === 'security') return ShieldAlert;
    if (cat === 'firestore') return Database;
    if (cat === 'network') return Globe;
    return AlertTriangle;
  };

  const categoryLabelAr = (cat: DiagnosticCategory) => {
    switch (cat) {
      case 'accounting':
        return 'محاسبة وقيود';
      case 'security':
        return 'عزل وصلاحيات';
      case 'firestore':
        return 'قاعدة بيانات';
      case 'network':
        return 'شبكة';
      case 'ui_action':
        return 'واجهة/أزرار';
      default:
        return 'برمجي';
    }
  };

  return (
    <div className="fixed bottom-4 left-4 z-[99990] font-cairo select-none" dir="rtl">
      {!isOpen ? (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className={`group flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border shadow-2xl backdrop-blur-xl transition-all active:scale-95 cursor-pointer ${
            hasCritical
              ? 'bg-red-950/90 border-red-500/60 text-red-100 hover:bg-red-900/95'
              : hasAlert
              ? 'bg-amber-950/90 border-amber-500/50 text-amber-100 hover:bg-amber-900/95'
              : 'bg-slate-950/90 border-emerald-500/40 text-emerald-100 hover:bg-slate-900'
          }`}
          title="مركز مراقبة أخطاء المستخدمين والمحاسبة والعزل (للمالك فقط)"
        >
          <span className="relative flex h-2.5 w-2.5">
            {!isPaused && (
              <span
                className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                  hasCritical ? 'bg-red-400' : hasAlert ? 'bg-amber-400' : 'bg-emerald-400'
                }`}
              />
            )}
            <span
              className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                isPaused
                  ? 'bg-slate-500'
                  : hasCritical
                  ? 'bg-red-500'
                  : hasAlert
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
              }`}
            />
          </span>

          <Activity size={15} className="shrink-0" />
          <span className="text-xs font-black tracking-wide">مراقب الأخطاء</span>

          <span
            className={`px-2 py-0.5 rounded-lg text-[11px] font-black tabular-nums ${
              hasCritical
                ? 'bg-red-500 text-white'
                : hasAlert
                ? 'bg-amber-500 text-slate-950'
                : 'bg-emerald-500/20 text-emerald-300'
            }`}
          >
            {totalCombinedBadge}
          </span>

          {totalCloudOpen > 0 && (
            <span className="px-1.5 py-0.5 rounded-lg bg-sky-500/25 border border-sky-400/40 text-sky-200 text-[10px] font-black flex items-center gap-1">
              <Users size={11} />
              {totalCloudOpen}
            </span>
          )}
        </button>
      ) : (
        <div className="w-[95vw] sm:w-[540px] max-h-[86vh] bg-slate-950/95 border border-slate-700/80 rounded-3xl shadow-[0_24px_80px_rgba(0,0,0,0.9)] backdrop-blur-2xl flex flex-col overflow-hidden text-slate-100">
          {/* Header */}
          <div className="px-4 py-3 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  hasCritical
                    ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                    : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                }`}
              >
                <Bug size={18} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs sm:text-sm font-black text-white truncate">
                    مركز مراقبة أخطاء المستخدمين والقيود والعزل
                  </h3>
                  <span className="px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[9px] font-black text-amber-300 shrink-0">
                    للمالك فقط
                  </span>
                </div>
                <p className="text-[10px] text-slate-400 truncate">
                  يعمل بصمت عند جميع المستخدمين ويُظهر لك أخطاء كل مستخدم حسب اسمه
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
              title="تصغير"
            >
              <X size={16} />
            </button>
          </div>

          {/* Mode Switcher: Cloud Users vs My Session */}
          <div className="grid grid-cols-2 gap-1.5 p-2 bg-slate-900/70 border-b border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('users_cloud')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
                viewMode === 'users_cloud'
                  ? 'bg-emerald-500 text-slate-950 shadow-lg'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Users size={14} />
              <span>أخطاء المستخدمين والمحلات</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums ${
                  viewMode === 'users_cloud'
                    ? 'bg-slate-950/20 text-slate-950'
                    : totalCloudOpen > 0
                    ? 'bg-red-500 text-white'
                    : 'bg-slate-700 text-slate-300'
                }`}
              >
                {totalCloudOpen}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode('my_session')}
              className={`flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer ${
                viewMode === 'my_session'
                  ? 'bg-amber-500 text-slate-950 shadow-lg'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Activity size={14} />
              <span>مراقب جلستي الآن</span>
              <span
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-black tabular-nums ${
                  viewMode === 'my_session'
                    ? 'bg-slate-950/20 text-slate-950'
                    : localStats.total > 0
                    ? 'bg-red-500 text-white'
                    : 'bg-slate-700 text-slate-300'
                }`}
              >
                {localStats.total}
              </span>
            </button>
          </div>

          {/* Accounting & Isolation Audit Trigger Bar */}
          <div className="px-3 py-2 bg-slate-900/40 border-b border-slate-800/80 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleRunAuditNow}
              disabled={auditingNow}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/30 text-indigo-200 text-[10px] font-black transition-colors cursor-pointer disabled:opacity-50"
            >
              {auditingNow ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={13} />}
              <span>فحص تطابق القيود والعزل الآن</span>
            </button>

            <div className="flex items-center gap-1.5">
              {viewMode === 'users_cloud' ? (
                <button
                  type="button"
                  onClick={loadCloudReports}
                  disabled={loadingCloud}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
                  title="تحديث أخطاء المستخدمين من السحابة"
                >
                  <RefreshCw size={13} className={loadingCloud ? 'animate-spin' : ''} />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleTogglePause}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
                    title={isPaused ? 'استئناف المراقبة' : 'إيقاف مؤقت'}
                  >
                    {isPaused ? <Play size={13} /> : <Pause size={13} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => liveDiagnosticsService.clear()}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-900/60 text-slate-300 hover:text-red-300 transition-colors cursor-pointer"
                    title="مسح سجل جلستي"
                  >
                    <Trash2 size={13} />
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={handleCopyReport}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 text-[10px] font-black transition-all active:scale-95 cursor-pointer"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
                <span>{copied ? 'تم النسخ!' : 'نسخ التقرير'}</span>
              </button>
            </div>
          </div>

          {auditToast && (
            <div className="px-3 py-1.5 bg-indigo-950/70 border-b border-indigo-500/30 text-[10px] font-bold text-indigo-200 flex items-center justify-between gap-2">
              <span>{auditToast}</span>
              <button type="button" onClick={() => setAuditToast(null)} className="text-indigo-300 hover:text-white">
                <X size={12} />
              </button>
            </div>
          )}

          {viewMode === 'users_cloud' ? (
            <>
              {/* User / Shop Selector Strip */}
              <div className="p-2.5 bg-slate-900/60 border-b border-slate-800 space-y-2">
                <div className="relative">
                  <Search size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="ابحث باسم المستخدم أو اسم المحل أو الرقم..."
                    className="w-full pr-8 pl-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60"
                  />
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    type="button"
                    onClick={() => setSelectedUserKey('ALL')}
                    className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[10px] font-black transition-all cursor-pointer ${
                      selectedUserKey === 'ALL'
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <span>كل المستخدمين ({userBuckets.length})</span>
                    {totalCloudOpen > 0 && (
                      <span className="px-1.5 py-0.2 rounded bg-red-500 text-white text-[9px]">
                        {totalCloudOpen}
                      </span>
                    )}
                  </button>

                  {userBuckets.map((u) => (
                    <button
                      key={u.userKey}
                      type="button"
                      onClick={() => setSelectedUserKey(u.userKey)}
                      className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[10px] font-bold transition-all cursor-pointer ${
                        selectedUserKey === u.userKey
                          ? 'bg-emerald-500/20 border-emerald-400 text-white'
                          : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <span className="max-w-[130px] truncate">{u.userName}</span>
                      {u.shopName && u.shopName !== u.userName && (
                        <span className="text-[9px] text-slate-400 max-w-[90px] truncate">
                          ({u.shopName})
                        </span>
                      )}
                      {u.openCount > 0 ? (
                        <span className="px-1.5 py-0.2 rounded bg-red-500 text-white text-[9px] font-black">
                          {u.openCount}
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-black">
                          ✓
                        </span>
                      )}
                    </button>
                  ))}
                </div>

                {/* Active vs Resolved Archive + Resolve All */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setStatusTab('open')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                        statusTab === 'open'
                          ? 'bg-red-500/25 border border-red-500/50 text-red-200'
                          : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <AlertTriangle size={11} />
                      <span>أخطاء نشطة</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusTab('resolved')}
                      className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                        statusTab === 'resolved'
                          ? 'bg-emerald-500/25 border border-emerald-500/50 text-emerald-200'
                          : 'bg-slate-800/80 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <History size={11} />
                      <span>جلسات سابقة (تم إصلاحها)</span>
                    </button>
                  </div>

                  {statusTab === 'open' && visibleCloudReports.length > 0 && (
                    <button
                      type="button"
                      onClick={handleResolveAllForSelection}
                      disabled={resolvingId === 'BULK'}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-black transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {resolvingId === 'BULK' ? (
                        <Loader2 size={11} className="animate-spin" />
                      ) : (
                        <CheckCheck size={12} />
                      )}
                      <span>تم إصلاح الكل ({visibleCloudReports.length})</span>
                    </button>
                  )}
                </div>

                {/* Category Filter Pills */}
                <div className="flex items-center gap-1 flex-wrap">
                  {(
                    [
                      { id: 'all', label: 'الكل' },
                      { id: 'accounting', label: 'محاسبة وقيود' },
                      { id: 'security', label: 'عزل وصلاحيات' },
                      { id: 'runtime', label: 'برمجي' },
                      { id: 'firestore', label: 'بيانات' },
                      { id: 'network', label: 'شبكة' }
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveFilter(tab.id)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                        activeFilter === tab.id
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800/70 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cloud Reports List */}
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2 min-h-[200px] max-h-[46vh]">
                {cloudError && (
                  <div className="p-2.5 rounded-xl bg-red-950/60 border border-red-500/40 text-[11px] text-red-200 font-bold">
                    {cloudError}
                  </div>
                )}

                {loadingCloud && cloudReports.length === 0 ? (
                  <div className="py-10 flex flex-col items-center justify-center gap-2 text-slate-400">
                    <Loader2 size={22} className="animate-spin text-emerald-400" />
                    <span className="text-xs font-bold">جاري جلب سجل أخطاء المستخدمين...</span>
                  </div>
                ) : visibleCloudReports.length === 0 ? (
                  <div className="py-10 text-center flex flex-col items-center justify-center gap-2 text-slate-400">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
                      <CheckCircle2 size={22} />
                    </div>
                    <p className="text-xs font-bold text-emerald-300">
                      {statusTab === 'open'
                        ? 'ممتاز! لا توجد أخطاء نشطة لهذا الاختيار حالياً'
                        : 'لا توجد أخطاء مؤرشفة (تم إصلاحها) بعد'}
                    </p>
                    <p className="text-[10px] text-slate-500 max-w-xs">
                      المراقب يعمل بصمت لدى كل مستخدم ومتجر؛ أي خطأ في الحسابات أو القيود أو العزل أو الواجهة سيصل هنا تلقائياً باسم المستخدم.
                    </p>
                  </div>
                ) : (
                  visibleCloudReports.map((rep) => {
                    const isExpanded = expandedId === rep.docId;
                    const Icon = categoryIcon(rep.category);
                    const badgeStyle =
                      rep.category === 'accounting'
                        ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                        : rep.severity === 'security'
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        : rep.severity === 'critical'
                        ? 'bg-red-500/20 text-red-300 border-red-500/40'
                        : 'bg-amber-500/20 text-amber-300 border-amber-500/40';

                    return (
                      <div
                        key={rep.docId}
                        className="rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-slate-700 transition-colors overflow-hidden"
                      >
                        <div className="p-2.5">
                          <div className="flex items-start gap-2">
                            <div className={`p-1.5 rounded-lg border shrink-0 mt-0.5 ${badgeStyle}`}>
                              <Icon size={13} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-black text-white truncate">
                                  {rep.title}
                                </span>
                                <span className="text-[9px] font-mono text-slate-500 shrink-0">
                                  {new Date(rep.createdAtClient).toLocaleString('en-GB', {
                                    month: '2-digit',
                                    day: '2-digit',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </span>
                              </div>

                              {/* User & Store Identity Strip */}
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <span className="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-[9px] font-black text-sky-300">
                                  👤 {rep.userName}
                                </span>
                                {rep.shopName && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[9px] font-bold text-slate-300">
                                    🏪 {rep.shopName}
                                  </span>
                                )}
                                <span className="px-1.5 py-0.5 rounded bg-slate-800/80 text-[9px] font-bold text-amber-300">
                                  {categoryLabelAr(rep.category)}
                                </span>
                                {rep.userPhone && (
                                  <span className="text-[9px] font-mono text-slate-400">
                                    {rep.userPhone}
                                  </span>
                                )}
                              </div>

                              <p className="text-[10px] text-slate-300 mt-1.5 break-words leading-relaxed">
                                {rep.message}
                              </p>

                              {/* Action Footer */}
                              <div className="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-slate-800/70">
                                <button
                                  type="button"
                                  onClick={() => setExpandedId(isExpanded ? null : rep.docId)}
                                  className="text-[10px] font-bold text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                                >
                                  <span className="font-mono max-w-[140px] truncate">{rep.route}</span>
                                  {rep.details && (
                                    <ChevronDown
                                      size={12}
                                      className={`transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                                    />
                                  )}
                                </button>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={resolvingId === rep.docId}
                                    onClick={() => handleToggleResolve(rep)}
                                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer disabled:opacity-50 ${
                                      rep.status === 'open'
                                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                                        : 'bg-slate-800 hover:bg-amber-500/20 text-amber-300'
                                    }`}
                                  >
                                    {resolvingId === rep.docId ? (
                                      <Loader2 size={11} className="animate-spin" />
                                    ) : rep.status === 'open' ? (
                                      <CheckCircle2 size={11} />
                                    ) : (
                                      <RotateCcw size={11} />
                                    )}
                                    <span>{rep.status === 'open' ? 'تم الإصلاح' : 'إعادة فتح'}</span>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={resolvingId === rep.docId}
                                    onClick={() => handleDeleteCloudReport(rep.docId)}
                                    className="p-1 rounded-lg bg-slate-800 hover:bg-red-900/60 text-slate-400 hover:text-red-300 transition-colors cursor-pointer"
                                    title="حذف السجل نهائياً"
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {isExpanded && rep.details && (
                          <div
                            className="px-3 pb-3 pt-1.5 border-t border-slate-800/80 bg-slate-950/70"
                            dir="ltr"
                          >
                            <pre className="text-[10px] font-mono text-slate-300 whitespace-pre-wrap break-all max-h-40 overflow-y-auto">
                              {rep.details}
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <>
              {/* Local Session KPI Strip */}
              <div className="grid grid-cols-4 gap-1.5 p-2.5 bg-slate-900/50 border-b border-slate-800/80 text-center">
                <div className="rounded-xl bg-purple-950/40 border border-purple-500/25 py-1.5 px-1">
                  <div className="text-xs font-black text-purple-300 tabular-nums">
                    {localStats.accounting}
                  </div>
                  <div className="text-[9px] font-bold text-slate-400">محاسبة وقيود</div>
                </div>
                <div className="rounded-xl bg-rose-950/40 border border-rose-500/25 py-1.5 px-1">
                  <div className="text-xs font-black text-rose-400 tabular-nums">
                    {localStats.security}
                  </div>
                  <div className="text-[9px] font-bold text-slate-400">عزل/صلاحيات</div>
                </div>
                <div className="rounded-xl bg-red-950/40 border border-red-500/20 py-1.5 px-1">
                  <div className="text-xs font-black text-red-400 tabular-nums">
                    {localStats.runtime + localStats.firestore}
                  </div>
                  <div className="text-[9px] font-bold text-slate-400">برمجي/بيانات</div>
                </div>
                <div className="rounded-xl bg-sky-950/40 border border-sky-500/20 py-1.5 px-1">
                  <div className="text-xs font-black text-sky-400 tabular-nums">
                    {localStats.network + localStats.uiAction}
                  </div>
                  <div className="text-[9px] font-bold text-slate-400">شبكة/أزرار</div>
                </div>
              </div>

              {/* Local Event List */}
              <div className="flex-1 overflow-y-auto p-2.5 space-y-2 min-h-[180px] max-h-[50vh]">
                {filteredLocalEvents.length === 0 ? (
                  <div className="py-10 text-center flex flex-col items-center justify-center gap-2 text-slate-400">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
                      <Activity size={20} />
                    </div>
                    <p className="text-xs font-bold text-emerald-300">
                      لا توجد أخطاء مسجلة في جلستك الحالية
                    </p>
                  </div>
                ) : (
                  filteredLocalEvents.map((ev) => {
                    const isExpanded = expandedId === ev.id;
                    const Icon = categoryIcon(ev.category);
                    const badgeStyle =
                      ev.category === 'accounting'
                        ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                        : ev.severity === 'security'
                        ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                        : ev.severity === 'critical'
                        ? 'bg-red-500/20 text-red-300 border-red-500/40'
                        : 'bg-amber-500/20 text-amber-300 border-amber-500/40';

                    return (
                      <div
                        key={ev.id}
                        className="rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-slate-700 transition-colors overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : ev.id)}
                          className="w-full p-2.5 text-right flex items-start gap-2 cursor-pointer"
                        >
                          <div className={`p-1.5 rounded-lg border shrink-0 mt-0.5 ${badgeStyle}`}>
                            <Icon size={13} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-black text-white truncate">
                                {ev.title}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                {ev.count > 1 && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[9px] font-black text-amber-300">
                                    {ev.count}×
                                  </span>
                                )}
                                <span className="text-[9px] font-mono text-slate-500">
                                  {new Date(ev.lastSeenAt).toLocaleTimeString('en-GB')}
                                </span>
                              </div>
                            </div>
                            <p className="text-[10px] text-slate-300 mt-0.5 line-clamp-2 break-words">
                              {ev.message}
                            </p>
                            <div className="flex items-center justify-between mt-1">
                              <span className="text-[9px] font-mono text-slate-500 truncate max-w-[260px]">
                                {ev.route}
                              </span>
                              {ev.details && (
                                <ChevronDown
                                  size={12}
                                  className={`text-slate-400 transition-transform ${
                                    isExpanded ? 'rotate-180' : ''
                                  }`}
                                />
                              )}
                            </div>
                          </div>
                        </button>

                        {isExpanded && ev.details && (
                          <div
                            className="px-3 pb-3 pt-1 border-t border-slate-800/80 bg-slate-950/70"
                            dir="ltr"
                          >
                            <pre className="text-[10px] font-mono text-slate-300 whitespace-pre-wrap break-all max-h-40 overflow-y-auto">
                              {ev.details}
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default OwnerLiveMonitorPanel;

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Bug, 
  X, 
  Search, 
  Filter, 
  CheckCircle, 
  Clock, 
  AlertCircle, 
  Check, 
  Copy, 
  ExternalLink, 
  Trash2, 
  RefreshCw, 
  Maximize2, 
  Download, 
  Phone, 
  MessageSquare, 
  Terminal, 
  Store, 
  User, 
  Smartphone, 
  Monitor, 
  Globe, 
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  FileCode,
  Calendar,
  Layers
} from 'lucide-react';
import { 
  bugReportService, 
  SystemBugReport, 
  BugReportStatus, 
  BugReportType, 
  BUG_TYPE_LABELS 
} from '../../services/bugReportService';
import { UserProfile } from '../../types';
import { isMasterProjectOwner } from '../../services/accountPrefixService';

interface DeveloperBugTrackerModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile?: UserProfile | null;
}

export const DeveloperBugTrackerModal: React.FC<DeveloperBugTrackerModalProps> = ({
  isOpen,
  onClose,
  profile
}) => {
  if (!isOpen || !isMasterProjectOwner(profile)) return null;

  const [reports, setReports] = useState<(SystemBugReport & { docId: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<BugReportStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('all');
  const [selectedScreenshot, setSelectedScreenshot] = useState<string | null>(null);
  const [expandedDiagnostics, setExpandedDiagnostics] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);

  // Real-time listener for bug reports
  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    const unsubscribe = bugReportService.subscribeToReports((list) => {
      setReports(list);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [isOpen]);

  const handleManualRefresh = async () => {
    setLoading(true);
    try {
      const serverList = await bugReportService.fetchServerReports();
      if (serverList && serverList.length > 0) {
        setReports(serverList);
      }
    } finally {
      setLoading(false);
    }
  };

  // Tab counts
  const counts = useMemo(() => {
    const res = {
      all: reports.length,
      new: 0,
      in_progress: 0,
      resolved: 0,
      rejected_invalid: 0
    };
    reports.forEach(r => {
      const s = r.status || 'new';
      if (s in res) {
        res[s as keyof typeof res]++;
      } else {
        res.new++;
      }
    });
    return res;
  }, [reports]);

  // Filtered reports
  const filteredReports = useMemo(() => {
    return reports.filter(report => {
      const s = report.status || 'new';
      // Tab filter
      if (activeTab !== 'all' && s !== activeTab) {
        return false;
      }

      // Bug type filter
      if (selectedTypeFilter !== 'all' && report.bugType !== selectedTypeFilter) {
        return false;
      }

      // Text search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const shop = (report.shopName || '').toLowerCase();
        const emp = (report.employeeName || '').toLowerCase();
        const phone = (report.employeePhone || '').toLowerCase();
        const desc = (report.description || '').toLowerCase();
        const id = (report.id || '').toLowerCase();
        const type = (report.bugTypeLabel || '').toLowerCase();
        return shop.includes(q) || emp.includes(q) || phone.includes(q) || desc.includes(q) || id.includes(q) || type.includes(q);
      }

      return true;
    });
  }, [reports, activeTab, selectedTypeFilter, searchQuery]);

  const toggleDiagnostics = (docId: string) => {
    setExpandedDiagnostics(prev => ({
      ...prev,
      [docId]: !prev[docId]
    }));
  };

  const handleCopy = (text: string, id: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  };

  const handleUpdateStatus = async (docId: string, status: BugReportStatus, notes?: string) => {
    setActionInProgress(docId);
    try {
      await bugReportService.updateStatus(docId, status, notes, profile?.name || 'SuperAdmin');
    } catch (err: any) {
      alert('فشل تحديث حالة البلاغ: ' + err.message);
    } finally {
      setActionInProgress(null);
    }
  };

  const handleDelete = async (docId: string) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا البلاغ نهائياً من قاعدة البيانات؟')) return;
    setActionInProgress(docId);
    try {
      await bugReportService.deleteReport(docId);
    } catch (err: any) {
      alert('فشل حذف البلاغ: ' + err.message);
    } finally {
      setActionInProgress(null);
    }
  };

  const formatWhatsAppUrl = (phone: string, report: SystemBugReport) => {
    let clean = (phone || '').replace(/[^0-9]/g, '');
    if (clean.startsWith('00')) clean = clean.substring(2);
    if (clean.length === 9 && clean.startsWith('7')) {
      clean = '967' + clean; // Yemen country code default if local mobile
    }
    const message = encodeURIComponent(
      `السلام عليكم أخي ${report.employeeName} (${report.shopName}).\nبخصوص بلاغك الفني رقم [${report.id}] حول [${report.bugTypeLabel}]:\n«${report.description}»\n-- تم استلام البلاغ ومراجعته من قبل المطور.`
    );
    return `https://wa.me/${clean}?text=${message}`;
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[99999] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 text-right font-sans overflow-hidden"
      dir="rtl"
    >
      <div className="bg-slate-900 border border-slate-700/80 rounded-3xl max-w-6xl w-full h-[92vh] flex flex-col shadow-2xl text-slate-100 overflow-hidden animate-fade-in">
        
        {/* Header */}
        <div className="p-4 sm:p-5 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-400 flex items-center justify-center shrink-0">
              <Bug size={26} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-xl font-black text-white">
                  مركز بلاغات وأخطاء النظام الميدانية
                </h2>
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 animate-pulse">
                  ● رصد حي ومباشر
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                متابعة بلاغات الموظفين، فحص لقطات الشاشة، تشخيص الأعطال البرمجية والرد المباشر عبر واتساب
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleManualRefresh}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-400 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer border border-slate-700"
              title="تحديث وسحب أحدث البلاغات من السحابة"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">تحديث</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Tab Navigation with Live Badges */}
        <div className="px-4 py-3 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between gap-2 overflow-x-auto custom-scrollbar">
          <div className="flex items-center gap-2 shrink-0">
            {/* New Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('new')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'new'
                  ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/25'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <span>🔴 تقارير جديدة قيد المراجعة</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'new' ? 'bg-white text-rose-700' : 'bg-rose-950 text-rose-400 border border-rose-500/30'
              }`}>
                {counts.new}
              </span>
            </button>

            {/* In Progress Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('in_progress')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'in_progress'
                  ? 'bg-amber-500 text-slate-950 shadow-lg shadow-amber-500/25'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <span>🟡 قيد المعالجة والإصلاح</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'in_progress' ? 'bg-slate-950 text-amber-400' : 'bg-amber-950 text-amber-400 border border-amber-500/30'
              }`}>
                {counts.in_progress}
              </span>
            </button>

            {/* Resolved Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('resolved')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'resolved'
                  ? 'bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/25'
                  : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <span>🟢 تقارير تم إصلاحها</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'resolved' ? 'bg-slate-950 text-emerald-400' : 'bg-emerald-950 text-emerald-400 border border-emerald-500/30'
              }`}>
                {counts.resolved}
              </span>
            </button>

            {/* Rejected / Invalid Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('rejected_invalid')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
                activeTab === 'rejected_invalid'
                  ? 'bg-slate-600 text-white shadow-lg'
                  : 'bg-slate-800/80 text-slate-400 hover:bg-slate-700'
              }`}
            >
              <span>⚪ بلاغات خاطئة أو استفسارات</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                activeTab === 'rejected_invalid' ? 'bg-slate-900 text-slate-200' : 'bg-slate-900 text-slate-400'
              }`}>
                {counts.rejected_invalid}
              </span>
            </button>

            {/* All Tab */}
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-slate-200 text-slate-950 shadow-md'
                  : 'bg-slate-800/80 text-slate-400 hover:bg-slate-700'
              }`}
            >
              الكل ({counts.all})
            </button>
          </div>
        </div>

        {/* Filter and Search Bar */}
        <div className="p-3 bg-slate-950/60 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search size={15} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="بحث بالمتجر، الموظف، رقم الهاتف، أو نص المشكلة..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700/80 rounded-xl pr-9 pl-3.5 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 shrink-0">تصنيف العطل:</span>
            <select
              value={selectedTypeFilter}
              onChange={(e) => setSelectedTypeFilter(e.target.value)}
              className="bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              <option value="all">كافة التصنيفات</option>
              <option value="accounting_discount">خطأ محاسبي / خصم</option>
              <option value="cross_store_data">تداخل بيانات متاجر أخرى</option>
              <option value="display_print">عطل في العرض أو الطباعة</option>
              <option value="crash_freeze">توقف النظام / كراش</option>
              <option value="feature_suggestion">اقتراح وتعديل</option>
            </select>
          </div>
        </div>

        {/* Reports Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 custom-scrollbar bg-slate-900/60">
          {loading ? (
            <div className="py-20 text-center space-y-3">
              <RefreshCw size={28} className="animate-spin mx-auto text-amber-400" />
              <p className="text-xs text-slate-400">جاري تحميل وسحب تقارير الأعطال من السحابة...</p>
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="py-20 text-center space-y-3 bg-slate-950/40 rounded-3xl border border-dashed border-slate-800">
              <div className="w-14 h-14 rounded-full bg-slate-800 text-slate-500 flex items-center justify-center mx-auto">
                <CheckCircle size={28} />
              </div>
              <h4 className="text-sm font-bold text-slate-300">
                لا توجد بلاغات تطابق التصفية الحالية
              </h4>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                النظام مستقر، أو تم معالجة كافة البلاغات السابقة في هذا التبويب.
              </p>
            </div>
          ) : (
            filteredReports.map((report) => {
              const isDiagExpanded = !!expandedDiagnostics[report.docId];
              const isWorking = actionInProgress === report.docId;

              return (
                <div 
                  key={report.docId}
                  className={`bg-slate-950/70 border rounded-2xl p-4 sm:p-5 space-y-4 transition-all shadow-lg ${
                    report.status === 'new' 
                      ? 'border-rose-500/40 hover:border-rose-500/70' 
                      : report.status === 'in_progress'
                      ? 'border-amber-500/40 hover:border-amber-500/70'
                      : report.status === 'resolved'
                      ? 'border-emerald-500/30'
                      : 'border-slate-800 opacity-75'
                  }`}
                >
                  {/* Top Bar of Card */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800/80">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-black flex items-center gap-1.5 ${
                        report.status === 'new' 
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' 
                          : report.status === 'in_progress'
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                          : report.status === 'resolved'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400'
                      }`}>
                        {report.status === 'new' && '🔴 جديد قيد المراجعة'}
                        {report.status === 'in_progress' && '🟡 قيد المعالجة'}
                        {report.status === 'resolved' && '🟢 تم الإصلاح'}
                        {report.status === 'rejected_invalid' && '⚪ بلاغ غير مطابق'}
                      </span>

                      <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-800 text-slate-200 border border-slate-700">
                        {report.bugTypeLabel}
                      </span>

                      <span className="text-[11px] font-mono text-slate-400">
                        رقم البلاغ: <strong className="text-amber-400">{report.id}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-slate-400">
                      <Calendar size={13} className="text-slate-500" />
                      <span>{new Date(report.createdAtClient || 0).toLocaleString('ar-YE')}</span>
                    </div>
                  </div>

                  {/* Body Layout: Screenshot Thumbnail + Details */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                    
                    {/* Screenshot Column */}
                    <div className="md:col-span-4 space-y-2">
                      {report.screenshot ? (
                        <div className="relative rounded-xl border border-slate-700 bg-slate-900 overflow-hidden group">
                          <img 
                            src={report.screenshot} 
                            alt="Screenshot" 
                            className="w-full h-44 object-cover object-top cursor-pointer group-hover:scale-105 transition-transform"
                            onClick={() => setSelectedScreenshot(report.screenshot || null)}
                          />
                          <div className="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedScreenshot(report.screenshot || null)}
                              className="px-3 py-1.5 rounded-lg bg-slate-900/90 text-white text-[11px] font-bold border border-slate-700 flex items-center gap-1.5 cursor-pointer shadow-lg"
                            >
                              <Maximize2 size={13} />
                              <span>تكبير وفحص</span>
                            </button>
                            <a
                              href={report.screenshot}
                              download={`JAM-Bug-${report.id}.jpg`}
                              className="p-1.5 rounded-lg bg-slate-900/90 text-amber-400 text-[11px] font-bold border border-slate-700 flex items-center justify-center hover:text-white"
                              title="تنزيل الصورة"
                            >
                              <Download size={14} />
                            </a>
                          </div>
                        </div>
                      ) : (
                        <div className="h-44 rounded-xl border border-dashed border-slate-800 bg-slate-900/40 flex flex-col items-center justify-center p-3 text-center text-xs text-slate-500">
                          <AlertCircle size={24} className="mb-1 text-slate-600" />
                          <span>لم يتم إرفاق لقطة شاشة</span>
                        </div>
                      )}
                    </div>

                    {/* Report Text & Staff info Column */}
                    <div className="md:col-span-8 space-y-3">
                      {/* Description Box */}
                      <div className="bg-slate-900 border border-slate-800 rounded-xl p-3.5 space-y-1">
                        <div className="text-[11px] font-bold text-amber-400">
                          شرح وتوضيح المشكلة من الموظف:
                        </div>
                        <p className="text-xs sm:text-sm text-slate-100 leading-relaxed font-medium whitespace-pre-wrap">
                          {report.description}
                        </p>
                      </div>

                      {/* Store & Employee Badges */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {/* Store Info */}
                        <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center gap-2.5">
                          <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 shrink-0">
                            <Store size={15} />
                          </div>
                          <div className="overflow-hidden">
                            <div className="text-[10px] text-slate-400">المتجر / الفرع:</div>
                            <div className="font-bold text-slate-200 truncate">{report.shopName}</div>
                            <div className="text-[9px] font-mono text-slate-500 truncate">{report.shopId}</div>
                          </div>
                        </div>

                        {/* Employee Info */}
                        <div className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 overflow-hidden">
                            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 shrink-0">
                              <User size={15} />
                            </div>
                            <div className="overflow-hidden">
                              <div className="text-[10px] text-slate-400">الموظف المبلغ:</div>
                              <div className="font-bold text-slate-200 truncate">{report.employeeName}</div>
                              <div className="text-[10px] text-slate-400">{report.employeePhone || 'بدون هاتف'}</div>
                            </div>
                          </div>

                          {/* Direct WhatsApp Button */}
                          {report.employeePhone && (
                            <a
                              href={formatWhatsAppUrl(report.employeePhone, report)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors"
                              title="فتح محادثة واتساب فورية مع الموظف"
                            >
                              <MessageSquare size={13} />
                              <span>واتساب</span>
                            </a>
                          )}
                        </div>
                      </div>

                      {/* Technical Diagnostics Summary Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 bg-slate-900/50 rounded-xl border border-slate-800/80 text-[11px]">
                        <div className="flex items-center gap-3 flex-wrap">
                          <span className="flex items-center gap-1 text-slate-300">
                            {report.platform === 'apk' ? <Smartphone size={13} className="text-emerald-400" /> : report.platform === 'exe' ? <Monitor size={13} className="text-cyan-400" /> : <Globe size={13} className="text-amber-400" />}
                            <span>{report.platformDetails || report.platform}</span>
                          </span>

                          <span className="text-slate-500">•</span>
                          <span className="text-slate-300">الشاشة: <strong className="font-mono text-slate-200">{report.screenResolution}</strong></span>

                          <span className="text-slate-500">•</span>
                          <span className="text-slate-300">المسار: <strong className="font-mono text-amber-300 text-[10px]">{report.route}</strong></span>
                        </div>

                        {/* Toggle deep diagnostics */}
                        <button
                          type="button"
                          onClick={() => toggleDiagnostics(report.docId)}
                          className="text-[11px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Terminal size={12} />
                          <span>{isDiagExpanded ? 'إخفاء السجلات التقنية' : 'فحص كود الخطأ والـ Logs'}</span>
                          {isDiagExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>
                      </div>

                      {/* Collapsible Deep Diagnostics (Error Stack + Console Logs) */}
                      {isDiagExpanded && (
                        <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl space-y-3 animate-fade-in text-xs font-mono text-left" dir="ltr">
                          {report.errorStack && (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px] text-rose-400 font-bold">
                                <span>Error Stack Trace:</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(report.errorStack || '', `${report.docId}-stack`)}
                                  className="text-slate-400 hover:text-white flex items-center gap-1"
                                >
                                  {copiedId === `${report.docId}-stack` ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                                  <span>Copy</span>
                                </button>
                              </div>
                              <pre className="p-2.5 bg-slate-900 border border-slate-800 rounded-lg text-[10px] text-rose-300 overflow-x-auto max-h-40 custom-scrollbar whitespace-pre-wrap">
                                {report.errorStack}
                              </pre>
                            </div>
                          )}

                          {report.consoleLogs && report.consoleLogs.length > 0 && (
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[11px] text-amber-400 font-bold">
                                <span>Recent Telemetry Logs ({report.consoleLogs.length} events):</span>
                                <button
                                  type="button"
                                  onClick={() => handleCopy(report.consoleLogs?.join('\n') || '', `${report.docId}-logs`)}
                                  className="text-slate-400 hover:text-white flex items-center gap-1"
                                >
                                  {copiedId === `${report.docId}-logs` ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
                                  <span>Copy</span>
                                </button>
                              </div>
                              <div className="p-2.5 bg-slate-900 border border-slate-800 rounded-lg text-[10px] text-slate-300 overflow-x-auto max-h-40 custom-scrollbar space-y-0.5">
                                {report.consoleLogs.map((logLine, idx) => (
                                  <div key={idx} className="whitespace-pre-wrap break-all hover:bg-slate-800/60 p-0.5 rounded">
                                    {logLine}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Quick Action Buttons for Developer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Mark Resolved */}
                      {report.status !== 'resolved' && (
                        <button
                          type="button"
                          disabled={isWorking}
                          onClick={() => handleUpdateStatus(report.docId, 'resolved')}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-md shadow-emerald-600/20 active:scale-95 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle size={14} />
                          <span>✅ تم الإصلاح والتحديث</span>
                        </button>
                      )}

                      {/* Mark In Progress */}
                      {report.status !== 'in_progress' && (
                        <button
                          type="button"
                          disabled={isWorking}
                          onClick={() => handleUpdateStatus(report.docId, 'in_progress')}
                          className="px-3 py-2 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 text-amber-300 border border-amber-500/40 font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                        >
                          <Clock size={14} />
                          <span>🟡 قيد المعالجة والإصلاح</span>
                        </button>
                      )}

                      {/* Mark Rejected / Invalid */}
                      {report.status !== 'rejected_invalid' && (
                        <button
                          type="button"
                          disabled={isWorking}
                          onClick={() => handleUpdateStatus(report.docId, 'rejected_invalid', 'تقرير خاطئ أو سوء استخدام')}
                          className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                        >
                          <X size={14} />
                          <span>❌ تقرير خاطئ / سوء استخدام</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {/* Delete Report */}
                      <button
                        type="button"
                        disabled={isWorking}
                        onClick={() => handleDelete(report.docId)}
                        className="px-3 py-2 rounded-xl bg-rose-950/60 hover:bg-rose-900 text-rose-300 border border-rose-500/30 font-bold text-xs flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                        title="حذف البلاغ نهائياً"
                      >
                        <Trash2 size={13} />
                        <span>حذف</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-950/90 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>إجمالي البلاغات المسجلة في السحابة: <strong className="text-white">{reports.length}</strong></span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-colors cursor-pointer"
          >
            إغلاق النافذة
          </button>
        </div>
      </div>

      {/* Lightbox Modal for Fullscreen Screenshot Examination */}
      {selectedScreenshot && (
        <div 
          className="fixed inset-0 z-[100000] bg-slate-950/95 flex flex-col items-center justify-center p-4 backdrop-blur-md animate-fade-in"
          dir="rtl"
        >
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between text-white">
            <span className="text-sm font-bold text-slate-200 flex items-center gap-2">
              <Maximize2 size={16} className="text-amber-400" />
              <span>فحص لقطة الشاشة بأعلى دقة مأخوذة</span>
            </span>
            <div className="flex items-center gap-2">
              <a
                href={selectedScreenshot}
                download="JAM-Bug-Inspection.jpg"
                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shadow-lg"
              >
                <Download size={14} />
                <span>تنزيل الصورة</span>
              </a>
              <button
                type="button"
                onClick={() => setSelectedScreenshot(null)}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          <div className="max-w-6xl max-h-[85vh] overflow-auto rounded-2xl border border-slate-700/80 shadow-2xl p-2 bg-slate-900 mt-12">
            <img 
              src={selectedScreenshot} 
              alt="Screenshot full view" 
              className="w-full h-auto object-contain rounded-xl max-h-[80vh]"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default DeveloperBugTrackerModal;

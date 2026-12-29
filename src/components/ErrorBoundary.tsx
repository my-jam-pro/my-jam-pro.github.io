import React, { Component, ErrorInfo, ReactNode } from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { bugReportService } from '../services/bugReportService';
import { liveDiagnosticsService } from '../services/liveDiagnosticsService';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  silent?: boolean;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  autoRetried: boolean;
}

/**
 * 🛡️ Intelligent Silent Stability Guard (JAM Shield)
 * حارس استقرار صامت وذكي:
 * - يعالج أخطاء تحميل الوحدات وانقطاع الشبكة (Failed to fetch, ChunkLoadError) تلقائياً في الخلفية دون إيقاف الشاشة.
 * - يمنع ظهور الشاشات الحمراء أو نصوص الـ stack والأكواد التقنية في وجه المستخدمين والزبائن.
 * - يسجل الأعطال بصمت تام في سجل المطور ليطلع عليها المالك الأساسي (a777503191) فقط من لوحة المبرمج.
 * - يعرض زراً صغيراً وأنيقاً لإعادة تنشيط القسم المتأثر فقط دون إغلاق باقي واجهات النظام.
 */
export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
    autoRetried: false
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // 1. تسجيل الخطأ بصمت تام في الخلفية للمالك والمطور فقط
    bugReportService.logSilentCrash(error, errorInfo?.componentStack);
    liveDiagnosticsService.record({
      severity: 'critical',
      category: 'runtime',
      title: 'تعطل واجهة مكون React (ErrorBoundary)',
      message: error?.message || String(error),
      details: `${error?.stack || ''}\n${errorInfo?.componentStack || ''}`.trim(),
      bypassNoiseFilter: true
    });

    // 2. فحص ما إذا كان الخطأ متعلقاً بانقطاع الشبكة أو فشل تحميل حزم الكود (Dynamic Import / Chunk / Vite dep hash mismatch)
    const errStr = String(error?.message || error || '').toLowerCase();
    const isNetworkOrChunkError = 
      errStr.includes('failed to fetch') ||
      errStr.includes('dynamically imported module') ||
      errStr.includes('chunkloaderror') ||
      errStr.includes('loading chunk') ||
      errStr.includes('networkerror') ||
      errStr.includes('importing a module script failed') ||
      errStr.includes("reading 'usestate'") ||
      errStr.includes("reading 'useeffect'") ||
      errStr.includes("reading 'usecontext'") ||
      errStr.includes('invalid hook call');

    if (isNetworkOrChunkError && !this.state.autoRetried) {
      const reloadKey = 'jam_shield_auto_recovered';
      const lastReload = sessionStorage.getItem(reloadKey);
      const now = Date.now();

      // إعادة تحميل ذكية لمرة واحدة تفادياً للتكرار المستمر (cooldown: 12 seconds)
      if (!lastReload || now - parseInt(lastReload, 10) > 12000) {
        sessionStorage.setItem(reloadKey, now.toString());
        this.setState({ autoRetried: true });

        // محاولة إعادة تنشيط المكون بعد مهلة قصيرة أو تحديث الصفحة بسلاسة
        setTimeout(() => {
          window.location.reload();
        }, 350);
        return;
      }
    }
  }

  private handleRetry = () => {
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null,
      autoRetried: false
    });
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      // عرض بطاقة خفيفة وهادئة لإعادة التنشيط بدلاً من الشاشات الحمراء أو النصوص التقنية
      return (
        <div 
          className="my-3 p-4 bg-slate-900/60 border border-slate-800 rounded-2xl flex items-center justify-between gap-3 text-right font-cairo shadow-sm max-w-lg mx-auto select-none"
          dir="rtl"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
              <RefreshCw size={15} />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-200">تعذر عرض هذا القسم مؤقتاً</p>
              <p className="text-[10px] text-slate-400">يمكنك المتابعة وإعادة التنشيط بضغطة زر</p>
            </div>
          </div>

          <button
            type="button"
            onClick={this.handleRetry}
            className="px-3 py-1.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-xl text-xs transition-all shadow-md active:scale-95 cursor-pointer flex items-center gap-1.5 shrink-0"
          >
            <RotateCcw size={13} />
            <span>إعادة تنشيط</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;

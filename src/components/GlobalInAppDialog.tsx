import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, Trash2, X } from 'lucide-react';

export interface InAppConfirmOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface PendingConfirm {
  id: string;
  message: string;
  title: string;
  confirmLabel: string;
  cancelLabel: string;
  danger: boolean;
  resolve: (value: boolean) => void;
}

interface ToastItem {
  id: string;
  message: string;
  type: 'info' | 'success' | 'error' | 'warning';
}

type ConfirmListener = (req: PendingConfirm) => void;
type ToastListener = (toast: ToastItem) => void;

const confirmListeners = new Set<ConfirmListener>();
const toastListeners = new Set<ToastListener>();

/**
 * Reliable in-app confirmation modal that works 100% inside sandboxed browser iframes,
 * mobile APK WebViews, and desktop browsers (never blocked like native window.confirm).
 */
export function inAppConfirm(message: string, options?: InAppConfirmOptions): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    if (confirmListeners.size === 0) {
      // Fallback only if dialog host is not mounted yet
      try {
        resolve(window.confirm(message));
      } catch {
        resolve(false);
      }
      return;
    }

    const lower = message.toLowerCase();
    const autoDanger =
      options?.danger ??
      (message.includes('حذف') ||
        message.includes('مسح') ||
        message.includes('شطب') ||
        message.includes('إلغاء') ||
        message.includes('نهائياً') ||
        lower.includes('delete') ||
        lower.includes('wipe'));

    const req: PendingConfirm = {
      id: `cfm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      message,
      title: options?.title || (autoDanger ? 'تأكيد إجراء حساس' : 'تأكيد العملية'),
      confirmLabel: options?.confirmLabel || (autoDanger ? 'نعم، تنفيذ الحذف' : 'نعم، متابعة'),
      cancelLabel: options?.cancelLabel || 'إلغاء',
      danger: autoDanger,
      resolve
    };

    confirmListeners.forEach((fn) => fn(req));
  });
}

/**
 * Reliable in-app toast notification (replaces native window.alert inside iframes & mobile).
 */
export function inAppAlert(
  message: string,
  type?: 'info' | 'success' | 'error' | 'warning'
): void {
  const autoType: 'info' | 'success' | 'error' | 'warning' =
    type ||
    (message.includes('✅') || message.includes('بنجاح')
      ? 'success'
      : message.includes('❌') || message.includes('فشل') || message.includes('خطأ') || message.includes('⛔')
      ? 'error'
      : message.includes('⚠️') || message.includes('تحذير')
      ? 'warning'
      : 'info');

  if (toastListeners.size === 0) {
    console.info('[inAppAlert]', message);
    return;
  }

  const toast: ToastItem = {
    id: `tst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    message,
    type: autoType
  };
  toastListeners.forEach((fn) => fn(toast));
}

export const GlobalInAppDialog: React.FC = () => {
  const [queue, setQueue] = useState<PendingConfirm[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const onConfirm: ConfirmListener = (req) => {
      setQueue((prev) => [...prev, req]);
    };
    const onToast: ToastListener = (toast) => {
      setToasts((prev) => [...prev.slice(-3), toast]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== toast.id));
      }, 4500);
    };

    confirmListeners.add(onConfirm);
    toastListeners.add(onToast);
    return () => {
      confirmListeners.delete(onConfirm);
      toastListeners.delete(onToast);
    };
  }, []);

  const current = queue[0] || null;

  const handleDecision = (accepted: boolean) => {
    if (!current) return;
    current.resolve(accepted);
    setQueue((prev) => prev.slice(1));
  };

  return (
    <>
      {current && (
        <div
          className="fixed inset-0 z-[100000] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 font-cairo"
          dir="rtl"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div
              className={`px-5 py-4 flex items-center justify-between border-b ${
                current.danger
                  ? 'bg-red-950/40 border-red-500/20'
                  : 'bg-slate-800/70 border-slate-700/60'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                    current.danger
                      ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                      : 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                  }`}
                >
                  {current.danger ? <Trash2 size={18} /> : <AlertTriangle size={18} />}
                </div>
                <h3 className="text-sm font-black text-white">{current.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => handleDecision(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                aria-label="إغلاق"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5">
              <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">
                {current.message}
              </p>
            </div>

            <div className="px-5 py-4 bg-slate-950/60 border-t border-slate-800 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => handleDecision(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                {current.cancelLabel}
              </button>
              <button
                type="button"
                onClick={() => handleDecision(true)}
                className={`px-5 py-2.5 rounded-xl text-xs font-black transition-all shadow-lg active:scale-95 cursor-pointer ${
                  current.danger
                    ? 'bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-white'
                    : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950'
                }`}
              >
                {current.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}

      {toasts.length > 0 && (
        <div
          className="fixed top-4 left-1/2 -translate-x-1/2 z-[100001] flex flex-col gap-2 w-[92vw] max-w-md pointer-events-none font-cairo"
          dir="rtl"
        >
          {toasts.map((t) => {
            const styles =
              t.type === 'success'
                ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-100'
                : t.type === 'error'
                ? 'bg-red-950/95 border-red-500/40 text-red-100'
                : t.type === 'warning'
                ? 'bg-amber-950/95 border-amber-500/40 text-amber-100'
                : 'bg-slate-900/95 border-sky-500/40 text-slate-100';
            const Icon =
              t.type === 'success'
                ? CheckCircle2
                : t.type === 'error'
                ? ShieldAlert
                : t.type === 'warning'
                ? AlertTriangle
                : Info;
            return (
              <div
                key={t.id}
                className={`pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-2xl border shadow-2xl backdrop-blur-md text-xs font-bold ${styles}`}
              >
                <Icon size={16} className="shrink-0 mt-0.5" />
                <span className="flex-1 leading-relaxed whitespace-pre-line">{t.message}</span>
                <button
                  type="button"
                  onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                  className="text-current/70 hover:text-current shrink-0"
                >
                  <X size={14} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
};

export default GlobalInAppDialog;

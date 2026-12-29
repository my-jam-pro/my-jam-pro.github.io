import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  Trash2,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  RefreshCw,
  ShieldAlert,
  FileCheck,
  Loader2,
} from 'lucide-react';
import { db } from '../../firebase';

export interface AccountDeletionRequestRecord {
  id: string;
  requestCode: string;
  accountType: 'merchant' | 'employee' | 'customer';
  identifier: string;
  storeName?: string;
  reason?: string;
  acknowledgedPolicy: boolean;
  status: 'pending' | 'in_review' | 'completed' | 'rejected';
  submittedByUid?: string;
  targetCompletionDate?: string;
  createdAt?: any;
  adminNotes?: string;
  processedAt?: any;
}

const STATUS_META: Record<
  AccountDeletionRequestRecord['status'],
  { label: string; className: string }
> = {
  pending: {
    label: 'بانتظار المراجعة',
    className: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  },
  in_review: {
    label: 'قيد التحقق والتنفيذ',
    className: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  },
  completed: {
    label: 'تم الحذف بنجاح',
    className: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  },
  rejected: {
    label: 'مرفوض / غير مطابق',
    className: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  },
};

const ACCOUNT_TYPE_AR: Record<AccountDeletionRequestRecord['accountType'], string> = {
  merchant: 'صاحب محل / تاجر',
  employee: 'موظف / كاشير',
  customer: 'زبون / عميل',
};

export default function AccountDeletionRequestsPanel() {
  const [requests, setRequests] = useState<AccountDeletionRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | AccountDeletionRequestRecord['status']>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'account_deletion_requests'),
      orderBy('createdAt', 'desc')
    );

    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list: AccountDeletionRequestRecord[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AccountDeletionRequestRecord, 'id'>),
        }));
        setRequests(list);
        setLoading(false);
        setErrorMsg('');
      },
      (err) => {
        console.error('[SuperAdmin] Failed to load account deletion requests:', err);
        setErrorMsg('تعذر تحميل طلبات حذف الحساب. تأكد من صلاحيات الإدارة العليا واتصال الشبكة.');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const filteredRequests = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return requests.filter((req) => {
      if (statusFilter !== 'all' && req.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(req.requestCode || '').toLowerCase().includes(q) ||
        String(req.identifier || '').toLowerCase().includes(q) ||
        String(req.storeName || '').toLowerCase().includes(q) ||
        String(req.reason || '').toLowerCase().includes(q)
      );
    });
  }, [requests, statusFilter, searchTerm]);

  const counts = useMemo(() => {
    return {
      all: requests.length,
      pending: requests.filter((r) => r.status === 'pending').length,
      in_review: requests.filter((r) => r.status === 'in_review').length,
      completed: requests.filter((r) => r.status === 'completed').length,
      rejected: requests.filter((r) => r.status === 'rejected').length,
    };
  }, [requests]);

  const handleUpdateStatus = async (
    req: AccountDeletionRequestRecord,
    nextStatus: AccountDeletionRequestRecord['status']
  ) => {
    setSavingId(req.id);
    setToast(null);
    try {
      const noteValue = (notesDraft[req.id] ?? req.adminNotes ?? '').trim().slice(0, 500);
      await updateDoc(doc(db, 'account_deletion_requests', req.id), {
        status: nextStatus,
        adminNotes: noteValue,
        processedAt: serverTimestamp(),
      });
      setToast({
        type: 'success',
        text: `تم تحديث حالة الطلب ${req.requestCode} إلى "${STATUS_META[nextStatus].label}".`,
      });
    } catch (err: any) {
      console.error('[SuperAdmin] Failed to update deletion request:', err);
      setToast({
        type: 'error',
        text: 'فشل تحديث حالة الطلب: ' + (err?.message || 'خطأ غير معروف'),
      });
    } finally {
      setSavingId(null);
    }
  };

  const getDaysRemaining = (targetIso?: string): number | null => {
    if (!targetIso) return null;
    const ms = new Date(targetIso).getTime() - Date.now();
    if (Number.isNaN(ms)) return null;
    return Math.ceil(ms / (1000 * 60 * 60 * 24));
  };

  return (
    <div className="space-y-5 text-right" dir="rtl">
      <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-lg font-black text-white flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-rose-400" />
            <span>طلبات حذف الحسابات (سياسة Google Play — مهلة 30 يوماً)</span>
          </h3>
          <p className="text-xs text-slate-400">
            مراجعة وتوثيق الطلبات الواردة من الرابط العام <span className="font-mono text-emerald-400">/delete-account</span>{' '}
            ومتابعة إتمامها ضمن المهلة القانونية.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="بحث بالرقم المرجعي أو الهاتف..."
            className="w-full rounded-xl bg-slate-950 border border-slate-700 pr-9 pl-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Status Filters */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: `الكل (${counts.all})` },
            { id: 'pending', label: `بانتظار المراجعة (${counts.pending})` },
            { id: 'in_review', label: `قيد التحقق (${counts.in_review})` },
            { id: 'completed', label: `مكتمل (${counts.completed})` },
            { id: 'rejected', label: `مرفوض (${counts.rejected})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
              statusFilter === tab.id
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {toast && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-bold ${
            toast.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {toast.text}
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 text-rose-300 text-xs font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="p-10 rounded-3xl border border-slate-800 bg-slate-900/50 flex items-center justify-center gap-2 text-slate-400 text-sm font-bold">
          <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
          <span>جاري تحميل طلبات حذف الحساب...</span>
        </div>
      ) : filteredRequests.length === 0 ? (
        <div className="p-10 rounded-3xl border border-slate-800 bg-slate-900/50 text-center space-y-2">
          <FileCheck className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="text-sm font-bold text-slate-300">لا توجد طلبات حذف حساب مطابقة حالياً</p>
          <p className="text-xs text-slate-500">
            أي طلب يُرسل عبر صفحة /delete-account سيظهر هنا تلقائياً لمتابعته خلال 30 يوماً.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRequests.map((req) => {
            const meta = STATUS_META[req.status] || STATUS_META.pending;
            const daysLeft = getDaysRemaining(req.targetCompletionDate);
            const currentNote = notesDraft[req.id] ?? req.adminNotes ?? '';
            const isSaving = savingId === req.id;

            return (
              <div
                key={req.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-black text-sm text-emerald-400" dir="ltr">
                        {req.requestCode}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${meta.className}`}>
                        {meta.label}
                      </span>
                      <span className="text-xs font-bold text-slate-400">
                        {ACCOUNT_TYPE_AR[req.accountType] || req.accountType}
                      </span>
                    </div>
                    <div className="text-sm font-black text-white" dir="ltr">
                      {req.identifier}
                    </div>
                    {req.storeName && (
                      <div className="text-xs text-slate-400">
                        المتجر / الحساب: <strong className="text-slate-200">{req.storeName}</strong>
                      </div>
                    )}
                  </div>

                  {daysLeft !== null && req.status !== 'completed' && req.status !== 'rejected' && (
                    <div
                      className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                        daysLeft <= 5
                          ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                          : 'bg-slate-800 border-slate-700 text-slate-300'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>
                        {daysLeft > 0 ? `متبقي ${daysLeft} يوم للمهلة` : 'تجاوزت مهلة الـ 30 يوماً'}
                      </span>
                    </div>
                  )}
                </div>

                {req.reason && (
                  <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-xs text-slate-300 leading-relaxed">
                    <span className="text-slate-500 font-bold">سبب الطلب: </span>
                    {req.reason}
                  </div>
                )}

                <div className="flex flex-col md:flex-row gap-3 pt-2 border-t border-slate-800/80">
                  <input
                    type="text"
                    maxLength={500}
                    value={currentNote}
                    onChange={(e) =>
                      setNotesDraft((prev) => ({ ...prev, [req.id]: e.target.value }))
                    }
                    placeholder="ملاحظة إدارية (توثيق إتمام الحذف أو سبب الرفض)..."
                    className="flex-1 rounded-xl bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-emerald-500"
                  />

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleUpdateStatus(req, 'in_review')}
                      className="px-3 py-2 rounded-xl bg-sky-600/20 hover:bg-sky-600/30 border border-sky-500/30 text-sky-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>قيد التحقق</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleUpdateStatus(req, 'completed')}
                      className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>تأكيد الإتمام</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => handleUpdateStatus(req, 'rejected')}
                      className="px-3 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 text-rose-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>رفض</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

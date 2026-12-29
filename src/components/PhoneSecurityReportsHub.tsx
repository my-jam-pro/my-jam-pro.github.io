import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldAlert,
  Smartphone,
  Search,
  CheckCircle2,
  AlertTriangle,
  User,
  Phone,
  MapPin,
  Calendar,
  Clock,
  PlusCircle,
  X,
  RefreshCw,
  CreditCard,
  Camera,
  Gift,
  Bell,
  BellRing,
  MessageSquare,
  Send,
  FileText,
  Sparkles,
  Check
} from 'lucide-react';
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  where,
  doc,
  updateDoc
} from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile } from '../types';
import {
  PhoneSecurityReportRecord,
  PhoneFinderMessage,
  submitPhoneSecurityReport,
  resolvePhoneSecurityReport,
  submitPhoneFinderAlertMessage
} from '../services/phoneSecurityRegistryService';

interface PhoneSecurityReportsHubProps {
  profile?: UserProfile | null;
  onClose?: () => void;
  embedded?: boolean;
}

export const PhoneSecurityReportsHub: React.FC<PhoneSecurityReportsHubProps> = ({
  profile,
  onClose,
  embedded = false,
}) => {
  // Reports & Lost-and-Found Market items
  const [reports, setReports] = useState<PhoneSecurityReportRecord[]>([]);
  const [loadingReports, setLoadingReports] = useState(false);
  const [marketSearchQuery, setMarketSearchQuery] = useState('');

  // In-app messages & instant notifications for the reporter
  const [myFinderAlerts, setMyFinderAlerts] = useState<PhoneFinderMessage[]>([]);
  const [showInboxModal, setShowInboxModal] = useState(false);
  const [latestPopupAlert, setLatestPopupAlert] = useState<PhoneFinderMessage | null>(null);
  const seenMessageIdsRef = useRef<Set<string>>(new Set());

  // Main Report Submission Modal state
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [ownershipType, setOwnershipType] = useState<'self' | 'other'>('self');
  const [actualOwnerName, setActualOwnerName] = useState('');
  const [reportType, setReportType] = useState<'lost' | 'stolen'>('lost');
  const [reporterName, setReporterName] = useState(
    profile?.name ||
      (profile as any)?.fullName ||
      localStorage.getItem('customerName') ||
      ''
  );
  const [reporterPhone, setReporterPhone] = useState(
    (profile as any)?.phone || localStorage.getItem('customerPhone') || ''
  );
  const [deviceModel, setDeviceModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [isSerialUnknown, setIsSerialUnknown] = useState(false);
  const [deviceColor, setDeviceColor] = useState('');
  const [hasReward, setHasReward] = useState(false);
  const [rewardAmount, setRewardAmount] = useState('');
  const [incidentLocation, setIncidentLocation] = useState('');
  const [incidentDateInput, setIncidentDateInput] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [incidentTimeInput, setIncidentTimeInput] = useState(() =>
    new Date().toTimeString().slice(0, 5)
  );
  const [notes, setNotes] = useState('');
  const [additionalDetails, setAdditionalDetails] = useState('');
  const [idFrontImageDataUrl, setIdFrontImageDataUrl] = useState('');
  const [idBackImageDataUrl, setIdBackImageDataUrl] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // Finder Alert / "I Found This Phone" Modal state
  const [activeReportForFinder, setActiveReportForFinder] =
    useState<PhoneSecurityReportRecord | null>(null);
  const [finderName, setFinderName] = useState(
    profile?.name || localStorage.getItem('customerName') || ''
  );
  const [finderPhone, setFinderPhone] = useState(
    (profile as any)?.phone || localStorage.getItem('customerPhone') || ''
  );
  const [finderLocation, setFinderLocation] = useState('');
  const [finderMessageText, setFinderMessageText] = useState('');
  const [sendingFinderAlert, setSendingFinderAlert] = useState(false);

  // Feedback banner
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const idFrontInputRef = useRef<HTMLInputElement | null>(null);
  const idBackInputRef = useRef<HTMLInputElement | null>(null);

  const currentUserPhone = (
    (profile as any)?.phone ||
    localStorage.getItem('customerPhone') ||
    reporterPhone ||
    ''
  )
    .replace(/[\s\-\(\)]/g, '')
    .trim();

  const currentUserId =
    profile?.uid || (profile as any)?.id || currentUserPhone || 'guest_user';

  const currentUserName =
    profile?.name ||
    (profile as any)?.fullName ||
    localStorage.getItem('customerName') ||
    reporterName ||
    'مستخدم النظام';

  const showFeedback = (type: 'success' | 'error', text: string) => {
    setFeedbackBanner({ type, text });
    setTimeout(() => {
      setFeedbackBanner((prev) => (prev?.text === text ? null : prev));
    }, 6000);
  };

  // Compress ID photo (front or back) to safe DataURL for Firestore
  const compressIdImageFile = (
    file: File,
    onResult: (dataUrl: string) => void
  ) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 750;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          const compressed = canvas.toDataURL('image/jpeg', 0.65);
          onResult(compressed);
        }
      };
      img.src = ev.target?.result as string;
    };
    reader.readAsDataURL(file);
  };

  // 1. Live subscription to phone_security_reports (Citizens' Lost Items Market)
  useEffect(() => {
    setLoadingReports(true);
    const q = query(
      collection(db, 'phone_security_reports'),
      orderBy('submittedAt', 'desc'),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: PhoneSecurityReportRecord[] = [];
        snap.forEach((d) =>
          list.push({ id: d.id, ...(d.data() as PhoneSecurityReportRecord) })
        );
        setReports(list);
        setLoadingReports(false);
      },
      () => {
        setLoadingReports(false);
      }
    );
    return () => unsub();
  }, []);

  // 2. Live subscription to in-app finder messages (phone_report_messages) for instant notification to reporter
  useEffect(() => {
    if (!currentUserPhone) return;
    const qMsgs = query(
      collection(db, 'phone_report_messages'),
      where('reporterPhone', '==', currentUserPhone),
      limit(50)
    );
    const unsub = onSnapshot(
      qMsgs,
      (snap) => {
        const msgs: PhoneFinderMessage[] = [];
        snap.forEach((d) => {
          const data = d.data() as PhoneFinderMessage;
          const item = { ...data, id: d.id };
          msgs.push(item);
          if (!seenMessageIdsRef.current.has(d.id) && !item.isRead) {
            seenMessageIdsRef.current.add(d.id);
            setLatestPopupAlert(item);
          } else {
            seenMessageIdsRef.current.add(d.id);
          }
        });
        msgs.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setMyFinderAlerts(msgs);
      },
      (err) => {
        console.warn('Finder messages listener warning:', err);
      }
    );
    return () => unsub();
  }, [currentUserPhone]);

  const unreadAlertsCount = myFinderAlerts.filter((m) => !m.isRead).length;

  const handleMarkAlertAsRead = async (msgId: string) => {
    try {
      await updateDoc(doc(db, 'phone_report_messages', msgId), {
        isRead: true,
      });
    } catch {}
  };

  // Submit Comprehensive Report Form
  const handleSubmitComprehensiveReport = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!reporterName.trim() || !reporterPhone.trim()) {
      showFeedback('error', 'يرجى إدخال الاسم ورقم الهاتف للتواصل.');
      return;
    }
    if (!deviceModel.trim()) {
      showFeedback('error', 'يرجى إدخال نوع الجوال المفقود أو المسروق.');
      return;
    }
    if (!deviceColor.trim()) {
      showFeedback('error', 'يرجى تحديد لون الجوال.');
      return;
    }
    if (!incidentLocation.trim()) {
      showFeedback('error', 'يرجى إدخال مكان الفقدان أو السرقة.');
      return;
    }
    if (!idFrontImageDataUrl) {
      showFeedback('error', 'صورة البطاقة الأمامية حقل إجباري، يرجى إرفاقها لإرسال البلاغ.');
      return;
    }
    if (!idBackImageDataUrl) {
      showFeedback('error', 'صورة خلف البطاقة حقل إجباري، يرجى إرفاقها لإرسال البلاغ.');
      return;
    }

    setSubmittingReport(true);
    try {
      const cleanPhone = reporterPhone.replace(/[\s\-\(\)]/g, '').trim();
      const isMerchant =
        profile?.role === 'owner' ||
        profile?.role === 'admin' ||
        profile?.role === 'staff';

      const combinedNotes = [
        notes.trim(),
        additionalDetails.trim() ? `تفاصيل إضافية: ${additionalDetails.trim()}` : '',
        ownershipType === 'other' && actualOwnerName.trim()
          ? `الجوال ملك لـ: ${actualOwnerName.trim()}`
          : 'الجوال ملك شخصي للمبلّغ',
        hasReward
          ? `مكافأة العثور: ${rewardAmount.trim() || 'نعم توجد مكافأة'}`
          : '',
      ]
        .filter(Boolean)
        .join(' | ');

      await submitPhoneSecurityReport({
        serialNumber: isSerialUnknown ? '' : serialNumber.trim(),
        deviceName: deviceModel.trim(),
        deviceModel: deviceModel.trim(),
        deviceColor: deviceColor.trim(),
        reportType,
        ownershipType,
        actualOwnerName:
          ownershipType === 'other'
            ? actualOwnerName.trim() || reporterName.trim()
            : reporterName.trim(),
        hasReward,
        rewardAmount: hasReward ? rewardAmount.trim() || 'توجد مكافأة مجزية' : '',
        reporterName: reporterName.trim(),
        reporterPhone: cleanPhone,
        reporterType: isMerchant ? 'merchant' : 'citizen',
        nationalIdFrontImageDataUrl: idFrontImageDataUrl,
        nationalIdBackImageDataUrl: idBackImageDataUrl,
        nationalIdImageDataUrl: idFrontImageDataUrl,
        incidentLocation: incidentLocation.trim(),
        incidentDateInput,
        incidentTimeInput,
        description:
          combinedNotes ||
          (reportType === 'stolen' ? 'بلاغ سرقة جوال' : 'بلاغ فقدان جوال'),
        additionalDetails: additionalDetails.trim(),
        ownerId: profile?.ownerId || profile?.uid || '',
        shopId: profile?.ownerId || profile?.uid || '',
        submittedByUserId: currentUserId,
        submittedByUserName: currentUserName,
      });

      setIsReportModalOpen(false);
      setDeviceModel('');
      setSerialNumber('');
      setIsSerialUnknown(false);
      setDeviceColor('');
      setHasReward(false);
      setRewardAmount('');
      setIncidentLocation('');
      setNotes('');
      setAdditionalDetails('');
      setIdFrontImageDataUrl('');
      setIdBackImageDataUrl('');

      showFeedback(
        'success',
        'تم إرسال البلاغ بنجاح ونشره مباشرة في قسم مفقودات المواطنين بسوق المفقودات! سيصلك إشعار ورسالة فورية داخل البرنامج فور تسجيل أي شخص لبلاغ عثور على الجهاز.'
      );
    } catch (err: any) {
      showFeedback(
        'error',
        err?.message || 'حدث خطأ أثناء إرسال البلاغ، يرجى المحاولة مرة أخرى.'
      );
    } finally {
      setSubmittingReport(false);
    }
  };

  // Submit Finder Alert ("I found this phone")
  const handleSendFinderAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReportForFinder || !activeReportForFinder.id) return;
    if (!finderName.trim() || !finderPhone.trim()) {
      showFeedback('error', 'يرجى إدخال اسمك ورقم هاتفك ليتمكن صاحب الجهاز من التواصل معك.');
      return;
    }

    setSendingFinderAlert(true);
    try {
      await submitPhoneFinderAlertMessage({
        reportId: activeReportForFinder.id,
        serialNumber: activeReportForFinder.serialNumber,
        deviceName: activeReportForFinder.deviceName,
        reporterName: activeReportForFinder.reporterName,
        reporterPhone: (activeReportForFinder.reporterPhone || '')
          .replace(/[\s\-\(\)]/g, '')
          .trim(),
        finderName: finderName.trim(),
        finderPhone: finderPhone.trim(),
        finderLocation: finderLocation.trim(),
        message:
          finderMessageText.trim() ||
          'السلام عليكم، لقد عثرت على هذا الجهاز المفقود، يرجى التواصل معي لاستلامه.',
      });

      setActiveReportForFinder(null);
      setFinderLocation('');
      setFinderMessageText('');
      showFeedback(
        'success',
        'جزاك الله خيراً! تم إرسال تنبيه ورسالة فورية داخل البرنامج إلى صاحب البلاغ.'
      );
    } catch (err: any) {
      showFeedback('error', err?.message || 'تعذر إرسال تنبيه العثور، حاول مجدداً.');
    } finally {
      setSendingFinderAlert(false);
    }
  };

  // Mark report as resolved/recovered
  const handleResolveReport = async (rep: PhoneSecurityReportRecord) => {
    try {
      await resolvePhoneSecurityReport({
        serialNumber: rep.serialNumber,
        reportId: rep.id,
        resolvedByName: currentUserName,
        resolvedByUserId: currentUserId,
        resolutionNotes: 'تم العثور على الجهاز واستلامه وإغلاق البلاغ.',
      });
      showFeedback('success', 'تم إغلاق البلاغ وتحديث حالة الجهاز إلى مسترد بنجاح ✓');
    } catch (err: any) {
      showFeedback('error', err?.message || 'تعذر تحديث حالة البلاغ.');
    }
  };

  const activeMarketReports = reports.filter((r) => {
    if (r.status !== 'active') return false;
    if (!marketSearchQuery.trim()) return true;
    const q = marketSearchQuery.toLowerCase().trim();
    return (
      (r.deviceName || '').toLowerCase().includes(q) ||
      (r.deviceColor || '').toLowerCase().includes(q) ||
      (r.serialNumber || '').toLowerCase().includes(q) ||
      (r.incidentLocation || '').toLowerCase().includes(q) ||
      (r.reporterName || '').toLowerCase().includes(q)
    );
  });

  return (
    <div
      className={`w-full ${
        embedded ? 'p-2 sm:p-4' : 'p-4 sm:p-6'
      } bg-[#050b16] text-white rounded-3xl border border-amber-500/20 shadow-2xl space-y-5`}
      dir="rtl"
    >
      {/* Top Simplified Header with Single Primary Report Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gradient-to-l from-[#0c1a36] via-[#091326] to-[#050b16] p-5 rounded-2xl border border-amber-500/30">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-500/25 to-amber-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 shadow-lg shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base sm:text-xl font-black text-white">
              بلاغات الجوالات وسوق المفقودات
            </h2>
            <p className="text-xs text-slate-300 mt-0.5 font-bold">
              قدّم بلاغ فقدان أو سرقة ليُنشر فوراً في قسم مفقودات المواطنين مع تنبيهات فورية عند العثور عليه
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* In-app Finder Alerts Inbox Button */}
          <button
            type="button"
            onClick={() => setShowInboxModal(true)}
            className="relative px-3.5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-amber-500/35 text-amber-300 text-xs font-black flex items-center gap-2 transition cursor-pointer"
            title="رسائل وإشعارات العثور على الأجهزة"
          >
            <BellRing className="w-4 h-4 text-amber-400" />
            <span>إشعارات العثور</span>
            {unreadAlertsCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black animate-bounce">
                {unreadAlertsCount}
              </span>
            )}
          </button>

          {/* SINGLE MAIN PRIMARY REPORT BUTTON */}
          <button
            type="button"
            onClick={() => setIsReportModalOpen(true)}
            className="flex-1 sm:flex-initial px-6 py-3.5 rounded-2xl bg-gradient-to-r from-rose-600 via-red-600 to-amber-600 hover:brightness-110 active:scale-95 text-white font-black text-xs sm:text-sm shadow-[0_10px_30px_rgba(225,29,72,0.35)] border border-rose-400/40 flex items-center justify-center gap-2 transition cursor-pointer"
          >
            <PlusCircle className="w-5 h-5" />
            <span>تقديم بلاغ فقدان أو سرقة جوال</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-slate-700 transition cursor-pointer"
              title="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Instant In-App Notification Popup when someone reports finding the user's phone */}
      {latestPopupAlert && (
        <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-950/95 via-teal-950/90 to-emerald-950/95 border-2 border-emerald-400/60 shadow-[0_15px_40px_rgba(16,185,129,0.3)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-bounce">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
              <BellRing className="w-5 h-5 animate-ping" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500 text-slate-950 text-[10px] font-black">
                  إشعار عثور فوري 🔔
                </span>
                <h4 className="text-xs sm:text-sm font-black text-white">
                  تم تسجيل بلاغ عثور على جهازك ({latestPopupAlert.deviceName})!
                </h4>
              </div>
              <p className="text-xs text-emerald-200 font-bold mt-1">
                المُبلّغ بالعثور: {latestPopupAlert.finderName} — هاتف:{' '}
                <span className="font-mono text-amber-300">{latestPopupAlert.finderPhone}</span>
                {latestPopupAlert.finderLocation ? ` — المكان: ${latestPopupAlert.finderLocation}` : ''}
              </p>
              <p className="text-[11px] text-slate-200 mt-0.5">{latestPopupAlert.message}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <a
              href={`tel:${latestPopupAlert.finderPhone}`}
              className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-1.5"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>اتصال مباشر</span>
            </a>
            <button
              type="button"
              onClick={() => {
                handleMarkAlertAsRead(latestPopupAlert.id);
                setLatestPopupAlert(null);
              }}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 text-xs sm:text-sm font-bold ${
            feedbackBanner.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0 text-rose-400" />
            )}
            <span>{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 🏪 Citizens' Lost Items Section in Lost & Found Market (قسم مفقودات المواطنين في سوق المفقودات) */}
      <div className="space-y-4 bg-[#091326]/90 border border-slate-800 rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
          <div>
            <h3 className="text-sm sm:text-base font-black text-amber-400 flex items-center gap-2">
              <Smartphone className="w-4 h-4" />
              <span>قسم مفقودات المواطنين — سوق المفقودات</span>
            </h3>
            <p className="text-[11px] text-slate-400 font-bold mt-0.5">
              إذا عثرت على أي جوال من الأجهزة المفقودة أدناه، اضغط على "إبلاغ بالعثور على الجهاز" لإرسال رسالة وتنبيه فوري لصاحبه
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={marketSearchQuery}
              onChange={(e) => setMarketSearchQuery(e.target.value)}
              placeholder="ابحث بنوع الجوال، اللون، المكان، أو الرقم التسلسلي..."
              className="w-full bg-slate-950/90 border border-slate-700 focus:border-amber-400 rounded-xl pr-9 pl-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
            />
          </div>
        </div>

        {loadingReports ? (
          <div className="py-12 text-center text-slate-400 text-xs font-bold flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
            <span>جاري تحميل مفقودات المواطنين في سوق المفقودات...</span>
          </div>
        ) : activeMarketReports.length === 0 ? (
          <div className="py-10 text-center space-y-3 bg-slate-950/50 rounded-2xl border border-slate-800/80 p-6">
            <ShieldAlert className="w-10 h-10 text-amber-400/50 mx-auto" />
            <p className="text-sm font-black text-white">
              لا توجد بلاغات مفقودات مطابقة حالياً في سوق المفقودات
            </p>
            <p className="text-xs text-slate-400 font-bold max-w-md mx-auto">
              يمكنك الضغط على زر "تقديم بلاغ فقدان أو سرقة جوال" في الأعلى لنشر بلاغك فوراً في سوق المفقودات.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {activeMarketReports.map((rep) => {
              const isMine =
                (currentUserPhone &&
                  (rep.reporterPhone || '').replace(/[\s\-\(\)]/g, '') ===
                    currentUserPhone) ||
                rep.submittedByUserId === currentUserId;

              return (
                <div
                  key={rep.id}
                  className="p-4 rounded-2xl bg-slate-950/90 border border-rose-500/30 hover:border-amber-500/40 transition flex flex-col justify-between gap-3.5 shadow-lg"
                >
                  <div className="space-y-2.5">
                    {/* Badges Row */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${
                            rep.reportType === 'stolen'
                              ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                              : 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                          }`}
                        >
                          {rep.reportType === 'stolen' ? '🚨 حالة البلاغ: سرقة' : '⚠️ حالة البلاغ: مفقود'}
                        </span>

                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                          {rep.ownershipType === 'other'
                            ? `ملك لشخص آخر (${rep.actualOwnerName || 'مواطن'})`
                            : 'ملك شخصي'}
                        </span>
                      </div>

                      {rep.hasReward && (
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 flex items-center gap-1">
                          <Gift className="w-3 h-3" />
                          <span>مكافأة: {rep.rewardAmount || 'نعم توجد مكافأة'}</span>
                        </span>
                      )}
                    </div>

                    {/* Device Title & Color */}
                    <div>
                      <h4 className="text-sm sm:text-base font-black text-white flex items-center gap-2">
                        <span>{rep.deviceName}</span>
                        {rep.deviceColor && (
                          <span className="text-xs font-bold text-amber-300 bg-amber-500/10 px-2 py-0.5 rounded-lg border border-amber-500/20">
                            اللون: {rep.deviceColor}
                          </span>
                        )}
                      </h4>
                      <p className="text-[11px] text-slate-400 font-mono mt-1">
                        الرقم التسلسلي (IMEI/SN):{' '}
                        <span className="text-amber-300 font-bold">
                          {rep.isSerialUnknown || (rep.serialNumber || '').startsWith('NO-IMEI-')
                            ? 'غير معروف (بلاغ بالوصف والنوع)'
                            : rep.serialNumber}
                        </span>
                      </p>
                    </div>

                    {/* Location, Date, Time */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-[11px] text-slate-300 bg-slate-900/70 p-2.5 rounded-xl border border-slate-800">
                      <div className="flex items-center gap-1.5 truncate">
                        <MapPin className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                        <span className="truncate" title={rep.incidentLocation || 'غير محدد'}>
                          {rep.incidentLocation || 'غير محدد'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        <span>
                          {rep.incidentDateInput ||
                            (rep.incidentDate ? rep.incidentDate.slice(0, 10) : '—')}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span>{rep.incidentTimeInput || '—'}</span>
                      </div>
                    </div>

                    {/* Description & Notes */}
                    {rep.description && (
                      <p className="text-xs text-slate-300 leading-relaxed bg-slate-900/40 p-2.5 rounded-xl border border-slate-800/60">
                        {rep.description}
                      </p>
                    )}

                    {/* Reporter Contact */}
                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                      <span className="flex items-center gap-1 font-bold text-slate-300">
                        <User className="w-3.5 h-3.5 text-amber-400" />
                        <span>المبلّغ: {rep.reporterName}</span>
                      </span>
                      <span className="font-mono text-amber-300 font-bold">
                        {rep.reporterPhone}
                      </span>
                    </div>
                  </div>

                  {/* Card Footer Action Buttons */}
                  <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveReportForFinder(rep);
                        setFinderMessageText('');
                      }}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-md transition cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>إبلاغ بالعثور على الجهاز (إرسال رسالة للمبلّغ)</span>
                    </button>

                    {isMine && (
                      <button
                        type="button"
                        onClick={() => handleResolveReport(rep)}
                        className="py-2.5 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 font-black text-xs transition cursor-pointer"
                      >
                        استلمت الجهاز ✓
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ===================================================================== */}
      {/* 📝 COMPREHENSIVE REPORT SUBMISSION MODAL (نافذة نموذج تقديم البلاغ الشاملة) */}
      {/* ===================================================================== */}
      {isReportModalOpen && (
        <div
          className="fixed inset-0 z-[100000] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          dir="rtl"
          onClick={() => setIsReportModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-[#071022] border-2 border-amber-500/40 rounded-3xl shadow-[0_25px_90px_rgba(0,0,0,0.95)] overflow-hidden my-auto max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-gradient-to-l from-rose-950/60 via-[#0b1730] to-[#071022] border-b border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
                  <ShieldAlert className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">
                    نموذج تقديم بلاغ فقدان أو سرقة جوال
                  </h3>
                  <p className="text-[11px] text-slate-300 font-bold">
                    يُنشر البلاغ مباشرة في قسم مفقودات المواطنين بسوق المفقودات مع تفعيل رسائل التنبيه الفوري
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Scrollable Form Body */}
            <form
              onSubmit={handleSubmitComprehensiveReport}
              className="p-4 sm:p-6 overflow-y-auto space-y-5 flex-1"
            >
              {/* 1. تحديد ملكية الجوال: هل الجوال ملكك أم ملك لشخص آخر؟ */}
              <div className="space-y-2">
                <label className="block text-xs font-black text-amber-400">
                  1. تحديد ملكية الجوال: هل الجوال ملكك أم ملك لشخص آخر؟ *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setOwnershipType('self')}
                    className={`py-3 px-3 rounded-2xl font-black text-xs border flex items-center justify-center gap-2 transition cursor-pointer ${
                      ownershipType === 'self'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300 shadow-md'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    <User className="w-4 h-4" />
                    <span>الجوال ملكي الشخصي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOwnershipType('other')}
                    className={`py-3 px-3 rounded-2xl font-black text-xs border flex items-center justify-center gap-2 transition cursor-pointer ${
                      ownershipType === 'other'
                        ? 'bg-amber-500/20 border-amber-400 text-amber-300 shadow-md'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    <User className="w-4 h-4" />
                    <span>الجوال ملك لشخص آخر</span>
                  </button>
                </div>

                {ownershipType === 'other' && (
                  <div className="pt-2">
                    <input
                      type="text"
                      value={actualOwnerName}
                      onChange={(e) => setActualOwnerName(e.target.value)}
                      placeholder="أدخل اسم مالك الجوال الأصلي..."
                      className="w-full bg-slate-950 border border-amber-500/40 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                    />
                  </div>
                )}
              </div>

              {/* 2. هل الحالة مفقود أم سرقة؟ */}
              <div className="space-y-2">
                <label className="block text-xs font-black text-amber-400">
                  2. هل الحالة مفقود أم سرقة؟ *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setReportType('lost')}
                    className={`py-3 px-3 rounded-2xl font-black text-xs border flex items-center justify-center gap-2 transition cursor-pointer ${
                      reportType === 'lost'
                        ? 'bg-amber-500/25 border-amber-400 text-amber-300 shadow-md'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4" />
                    <span>مفقود (ضاع مني)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportType('stolen')}
                    className={`py-3 px-3 rounded-2xl font-black text-xs border flex items-center justify-center gap-2 transition cursor-pointer ${
                      reportType === 'stolen'
                        ? 'bg-rose-500/25 border-rose-500 text-rose-300 shadow-md'
                        : 'bg-slate-900 border-slate-800 text-slate-400'
                    }`}
                  >
                    <ShieldAlert className="w-4 h-4" />
                    <span>سرقة (تعرض للسرقة)</span>
                  </button>
                </div>
              </div>

              {/* 3. الاسم ورقم الهاتف */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-black text-slate-200 mb-1.5">
                    الاسم الكامل *
                  </label>
                  <input
                    type="text"
                    required
                    value={reporterName}
                    onChange={(e) => setReporterName(e.target.value)}
                    placeholder="أدخل الاسم الثلاثي أو الكامل..."
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-200 mb-1.5">
                    رقم الهاتف للتواصل والإشعارات *
                  </label>
                  <input
                    type="tel"
                    required
                    value={reporterPhone}
                    onChange={(e) => setReporterPhone(e.target.value)}
                    placeholder="77XXXXXXX"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono outline-none"
                  />
                </div>
              </div>

              {/* 4. نوع الجوال، اللون، والرقم التسلسلي (مع السماح بالإرسال بدون رقم تسلسلي) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-black text-slate-200 mb-1.5">
                    نوع الجوال (الموديل والطراز) *
                  </label>
                  <input
                    type="text"
                    required
                    value={deviceModel}
                    onChange={(e) => setDeviceModel(e.target.value)}
                    placeholder="مثال: iPhone 15 Pro Max / Samsung S24"
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-200 mb-1.5">
                    اللون *
                  </label>
                  <input
                    type="text"
                    required
                    value={deviceColor}
                    onChange={(e) => setDeviceColor(e.target.value)}
                    placeholder="مثال: أسود، تيتانيوم طبيعي، أبيض، أزرق..."
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                  />
                </div>
              </div>

              {/* الرقم التسلسلي (IMEI / S/N) اختياري مع خيار عدم المعرفة */}
              <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="text-xs font-black text-amber-300">
                    الرقم التسلسلي (IMEI / S/N) — اختياري
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSerialUnknown(!isSerialUnknown);
                      if (!isSerialUnknown) setSerialNumber('');
                    }}
                    className={`px-3 py-1 rounded-xl text-[11px] font-black border transition cursor-pointer flex items-center gap-1.5 ${
                      isSerialUnknown
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                        : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>لا أعرف الرقم التسلسلي (إرسال البلاغ بدونه)</span>
                  </button>
                </div>

                {!isSerialUnknown ? (
                  <input
                    type="text"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    placeholder="أدخل الرقم التسلسلي IMEI أو S/N إن وجد (أو اتركه فارغاً إذا كنت لا تعرفه)..."
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono outline-none"
                  />
                ) : (
                  <p className="text-[11px] text-emerald-300 font-bold">
                    ✓ سيتم إرسال البلاغ ونشره في سوق المفقودات اعتماداً على نوع الجوال ولونه ومواصفاته دون الحاجة للرقم التسلسلي.
                  </p>
                )}
              </div>

              {/* 5. المكان، التاريخ، والوقت */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-black text-slate-200 mb-1.5">
                    المكان (موقع الفقدان أو السرقة) *
                  </label>
                  <input
                    type="text"
                    required
                    value={incidentLocation}
                    onChange={(e) => setIncidentLocation(e.target.value)}
                    placeholder="مثال: صنعاء - شارع حدة / السوق..."
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-200 mb-1.5">
                    التاريخ *
                  </label>
                  <input
                    type="date"
                    required
                    value={incidentDateInput}
                    onChange={(e) => setIncidentDateInput(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-200 mb-1.5">
                    الوقت *
                  </label>
                  <input
                    type="time"
                    required
                    value={incidentTimeInput}
                    onChange={(e) => setIncidentTimeInput(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
                  />
                </div>
              </div>

              {/* 6. هل توجد مكافأة؟ */}
              <div className="p-3.5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                    <Gift className="w-4 h-4" />
                    <span>هل توجد مكافأة لمن يعثر على الجوال؟</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setHasReward(true)}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-black border transition cursor-pointer ${
                        hasReward
                          ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                          : 'bg-slate-800 text-slate-300 border-slate-700'
                      }`}
                    >
                      نعم توجد مكافأة
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHasReward(false);
                        setRewardAmount('');
                      }}
                      className={`px-3.5 py-1.5 rounded-xl text-xs font-black border transition cursor-pointer ${
                        !hasReward
                          ? 'bg-slate-700 text-white border-slate-500'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      لا
                    </button>
                  </div>
                </div>

                {hasReward && (
                  <input
                    type="text"
                    value={rewardAmount}
                    onChange={(e) => setRewardAmount(e.target.value)}
                    placeholder="اكتب قيمة المكافأة أو تفاصيلها (مثال: 50,000 ريال أو مكافأة مالية مجزية)..."
                    className="w-full bg-slate-950 border border-emerald-500/40 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                  />
                )}
              </div>

              {/* 7. صورة البطاقة الأمامية وصورة خلف البطاقة (حقلان إجباريان) */}
              <div className="p-4 rounded-2xl bg-amber-500/5 border-2 border-amber-500/35 space-y-3">
                <div className="flex items-center gap-2 text-amber-300 font-black text-xs">
                  <CreditCard className="w-4 h-4 shrink-0" />
                  <span>إرفاق صور البطاقة الشخصية / الهوية (حقلان إجباريان لتوثيق البلاغ *)</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Front ID Image (Mandatory) */}
                  <div className="p-3 rounded-2xl bg-slate-950/90 border border-slate-700 space-y-2 text-center">
                    <label className="block text-xs font-black text-amber-300">
                      صورة البطاقة الأمامية (إجباري *)
                    </label>
                    <input
                      ref={idFrontInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) compressIdImageFile(file, setIdFrontImageDataUrl);
                      }}
                    />
                    {idFrontImageDataUrl ? (
                      <div className="space-y-2">
                        <img
                          src={idFrontImageDataUrl}
                          alt="صورة البطاقة الأمامية"
                          className="w-full h-28 object-cover rounded-xl border border-emerald-500/50"
                        />
                        <button
                          type="button"
                          onClick={() => idFrontInputRef.current?.click()}
                          className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-bold"
                        >
                          تغيير الصورة الأمامية
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => idFrontInputRef.current?.click()}
                        className="w-full h-28 rounded-xl border-2 border-dashed border-amber-500/40 hover:border-amber-400 bg-amber-500/5 flex flex-col items-center justify-center gap-1.5 text-amber-300 transition cursor-pointer"
                      >
                        <Camera className="w-6 h-6" />
                        <span className="text-xs font-black">التقاط أو اختيار الوجه الأمامي</span>
                      </button>
                    )}
                  </div>

                  {/* Back ID Image (Mandatory) */}
                  <div className="p-3 rounded-2xl bg-slate-950/90 border border-slate-700 space-y-2 text-center">
                    <label className="block text-xs font-black text-amber-300">
                      صورة خلف البطاقة (إجباري *)
                    </label>
                    <input
                      ref={idBackInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) compressIdImageFile(file, setIdBackImageDataUrl);
                      }}
                    />
                    {idBackImageDataUrl ? (
                      <div className="space-y-2">
                        <img
                          src={idBackImageDataUrl}
                          alt="صورة خلف البطاقة"
                          className="w-full h-28 object-cover rounded-xl border border-emerald-500/50"
                        />
                        <button
                          type="button"
                          onClick={() => idBackInputRef.current?.click()}
                          className="w-full py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-bold"
                        >
                          تغيير الصورة الخلفية
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => idBackInputRef.current?.click()}
                        className="w-full h-28 rounded-xl border-2 border-dashed border-amber-500/40 hover:border-amber-400 bg-amber-500/5 flex flex-col items-center justify-center gap-1.5 text-amber-300 transition cursor-pointer"
                      >
                        <Camera className="w-6 h-6" />
                        <span className="text-xs font-black">التقاط أو اختيار خلف البطاقة</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* 8. ملاحظات وتفاصيل إضافية */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-black text-slate-200 mb-1.5">
                    ملاحظات حول البلاغ
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="اكتب كيف فقدت الجهاز أو أي ملاحظات مهمة..."
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl p-3 text-xs text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-slate-200 mb-1.5">
                    تفاصيل إضافية (علامات مميزة بالجوال)
                  </label>
                  <textarea
                    rows={3}
                    value={additionalDetails}
                    onChange={(e) => setAdditionalDetails(e.target.value)}
                    placeholder="مثال: لون الجراب، خدش بسيط في الزاوية، صورة خلفية الشاشة..."
                    className="w-full bg-slate-950 border border-slate-700 focus:border-amber-400 rounded-xl p-3 text-xs text-white outline-none"
                  />
                </div>
              </div>

              {/* Submit & Cancel Buttons */}
              <div className="pt-2 flex flex-col sm:flex-row items-center gap-3">
                <button
                  type="submit"
                  disabled={submittingReport}
                  className="w-full sm:flex-1 py-3.5 px-6 rounded-2xl bg-gradient-to-r from-rose-600 via-red-600 to-amber-600 hover:brightness-110 text-white font-black text-xs sm:text-sm shadow-xl flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                >
                  {submittingReport ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>إرسال البلاغ ونشره في سوق المفقودات الآن</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsReportModalOpen(false)}
                  className="w-full sm:w-auto py-3.5 px-5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 🤝 FINDER ALERT MODAL (تسجيل بلاغ عثور / حصول على الجهاز وإرسال إشعار فوري للمبلّغ) */}
      {/* ===================================================================== */}
      {activeReportForFinder && (
        <div
          className="fixed inset-0 z-[100005] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
          dir="rtl"
          onClick={() => setActiveReportForFinder(null)}
        >
          <div
            className="w-full max-w-md bg-[#071224] border-2 border-emerald-500/45 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm sm:text-base font-black text-white">
                    تسجيل بلاغ عثور على الجهاز
                  </h4>
                  <p className="text-[11px] text-emerald-300 font-bold">
                    سيصل تنبيه وإشعار فوري للمبلّغ ({activeReportForFinder.reporterName}) داخل البرنامج
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveReportForFinder(null)}
                className="p-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSendFinderAlert} className="space-y-3.5">
              <div>
                <label className="block text-xs font-black text-slate-200 mb-1">
                  اسمك الكريم *
                </label>
                <input
                  type="text"
                  required
                  value={finderName}
                  onChange={(e) => setFinderName(e.target.value)}
                  placeholder="أدخل اسمك أو اسم المحل..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-200 mb-1">
                  رقم هاتفك للتواصل *
                </label>
                <input
                  type="tel"
                  required
                  value={finderPhone}
                  onChange={(e) => setFinderPhone(e.target.value)}
                  placeholder="77XXXXXXX"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-200 mb-1">
                  مكان تواجد الجهاز حالياً
                </label>
                <input
                  type="text"
                  value={finderLocation}
                  onChange={(e) => setFinderLocation(e.target.value)}
                  placeholder="مثال: موجود لدى محل... أو في منطقة..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-slate-200 mb-1">
                  رسالتك لصاحب الجهاز
                </label>
                <textarea
                  rows={3}
                  value={finderMessageText}
                  onChange={(e) => setFinderMessageText(e.target.value)}
                  placeholder="اكتب رسالتك لصاحب الجهاز ليتم إشعاره فوراً..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-white outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={sendingFinderAlert}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>إرسال إشعار ورسالة فورية لصاحب الجهاز</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* 📬 IN-APP MESSAGES & FINDER ALERTS INBOX MODAL (صندوق رسائل وإشعارات العثور) */}
      {/* ===================================================================== */}
      {showInboxModal && (
        <div
          className="fixed inset-0 z-[100005] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
          dir="rtl"
          onClick={() => setShowInboxModal(false)}
        >
          <div
            className="w-full max-w-lg bg-[#071224] border-2 border-amber-500/40 rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 my-auto max-h-[88vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <BellRing className="w-5 h-5 text-amber-400" />
                <h4 className="text-base font-black text-white">
                  رسائل وإشعارات العثور على أجهزتك ({myFinderAlerts.length})
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowInboxModal(false)}
                className="p-1.5 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-3 flex-1 pr-1">
              {myFinderAlerts.length === 0 ? (
                <div className="py-10 text-center space-y-2 text-slate-400">
                  <Bell className="w-8 h-8 mx-auto opacity-40" />
                  <p className="text-xs font-bold">
                    لا توجد رسائل عثور واردة حتى الآن. سيظهر هنا أي بلاغ عثور يرسله المواطنون أو المتاجر فوراً.
                  </p>
                </div>
              ) : (
                myFinderAlerts.map((msg) => (
                  <div
                    key={msg.id}
                    className={`p-3.5 rounded-2xl border space-y-2 ${
                      !msg.isRead
                        ? 'bg-emerald-950/40 border-emerald-500/50'
                        : 'bg-slate-900/80 border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-emerald-300">
                        بلاغ عثور على: {msg.deviceName || 'جوال مفقود'}
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {msg.createdAt ? msg.createdAt.slice(0, 16).replace('T', ' ') : ''}
                      </span>
                    </div>
                    <p className="text-xs text-white font-bold">{msg.message}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-300">
                      <span>
                        المرسل: <strong>{msg.finderName}</strong> — هاتف:{' '}
                        <strong className="font-mono text-amber-300">{msg.finderPhone}</strong>
                      </span>
                      {msg.finderLocation && <span>المكان: {msg.finderLocation}</span>}
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <a
                        href={`tel:${msg.finderPhone}`}
                        className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-xs flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3" />
                        <span>اتصال بالمعثور لديه</span>
                      </a>
                      {!msg.isRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkAlertAsRead(msg.id)}
                          className="px-3 py-1.5 rounded-xl bg-white/10 text-white text-xs font-bold"
                        >
                          تحديد كمقروء ✓
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PhoneSecurityReportsHub;

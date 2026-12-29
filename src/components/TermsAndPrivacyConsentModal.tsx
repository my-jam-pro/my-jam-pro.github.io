import React, { useState, useEffect } from 'react';
import { ShieldCheck, Building2, Target, Lock, Award, CheckCircle2, FileText, Sparkles, Cpu } from 'lucide-react';
import { collection, addDoc, doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

export const TERMS_CONSENT_STORAGE_KEY = 'jam_terms_privacy_consent_v1_0_3';

export interface TermsConsentRecord {
  accepted: boolean;
  acceptedAt: string;
  acceptedDateFormatted: string;
  acceptedTimestamp: number;
  version: string;
  deviceId: string;
  userAgent: string;
  userId?: string;
  userName?: string;
}

interface TermsAndPrivacyConsentModalProps {
  currentUserId?: string;
  currentUserName?: string;
  appVersion?: string;
  onAccepted?: (record: TermsConsentRecord) => void;
}

export const TermsAndPrivacyConsentModal: React.FC<TermsAndPrivacyConsentModalProps> = () => {
  return null;
};

export const _DisabledTermsAndPrivacyConsentModal: React.FC<TermsAndPrivacyConsentModalProps> = ({
  currentUserId,
  currentUserName,
  appVersion = '1.0.5',
  onAccepted,
}) => {
  const [hasAccepted, setHasAccepted] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(TERMS_CONSENT_STORAGE_KEY) || localStorage.getItem('jam_terms_privacy_consent_v1');
      if (!saved) return false;
      const parsed = JSON.parse(saved);
      return Boolean(parsed && parsed.accepted === true);
    } catch {
      return false;
    }
  });

  const [checkedAgreement, setCheckedAgreement] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Sync to cloud if user logs in after accepting locally
  useEffect(() => {
    if (!hasAccepted || !currentUserId) return;
    const syncKey = `jam_terms_cloud_synced_${currentUserId}`;
    if (localStorage.getItem(syncKey)) return;

    try {
      const saved = localStorage.getItem(TERMS_CONSENT_STORAGE_KEY) || localStorage.getItem('jam_terms_privacy_consent_v1');
      if (!saved) return;
      const record: TermsConsentRecord = JSON.parse(saved);
      setDoc(
        doc(db, 'terms_consents', currentUserId),
        {
          ...record,
          userId: currentUserId,
          userName: currentUserName || record.userName || 'مستخدم النظام',
          syncedAt: new Date().toISOString(),
        },
        { merge: true }
      )
        .then(() => {
          localStorage.setItem(syncKey, 'true');
        })
        .catch(() => {
          // Silent fallback if offline
        });
    } catch {
      // Ignore
    }
  }, [hasAccepted, currentUserId, currentUserName]);

  if (hasAccepted) {
    return null;
  }

  const getOrCreateDeviceId = (): string => {
    try {
      let devId = localStorage.getItem('jam_device_unique_id');
      if (!devId) {
        devId = `DEV_${Date.now().toString(36)}_${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
        localStorage.setItem('jam_device_unique_id', devId);
      }
      return devId;
    } catch {
      return `DEV_${Date.now()}`;
    }
  };

  const handleConfirmConsent = async () => {
    if (!checkedAgreement || isSaving) return;
    setIsSaving(true);

    const now = new Date();
    const nowIso = now.toISOString();
    const formattedDate = now.toLocaleString('ar-YE', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const deviceId = getOrCreateDeviceId();
    const record: TermsConsentRecord = {
      accepted: true,
      acceptedAt: nowIso,
      acceptedDateFormatted: formattedDate,
      acceptedTimestamp: now.getTime(),
      version: appVersion,
      deviceId,
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
      userId: currentUserId || 'first_launch_device',
      userName: currentUserName || 'مستخدم جديد',
    };

    try {
      localStorage.setItem(TERMS_CONSENT_STORAGE_KEY, JSON.stringify(record));
      localStorage.setItem('jam_terms_privacy_consent_v1', JSON.stringify(record));
      localStorage.setItem('jam_terms_accepted_timestamp', String(record.acceptedTimestamp));
      localStorage.setItem('jam_terms_accepted_date', nowIso);
    } catch {
      // Ignore storage quota issues
    }

    // Save to Firestore asynchronously (does not block offline users)
    try {
      const docId = currentUserId || deviceId;
      await Promise.race([
        setDoc(doc(db, 'terms_consents', docId), record, { merge: true }),
        addDoc(collection(db, 'terms_consents_log'), record),
        new Promise((resolve) => setTimeout(resolve, 1200)),
      ]);
      if (currentUserId) {
        localStorage.setItem(`jam_terms_cloud_synced_${currentUserId}`, 'true');
      }
    } catch {
      // Will auto-sync when online
    }

    setIsSaving(false);
    setHasAccepted(true);
    if (onAccepted) {
      onAccepted(record);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[99999] flex items-center justify-center bg-[#040711]/95 backdrop-blur-md p-3 sm:p-5 overflow-y-auto select-none"
    >
      <div className="relative w-full max-w-2xl rounded-3xl bg-gradient-to-b from-[#0e1526] via-[#0b101d] to-[#080c16] border-2 border-[#d4af37]/60 shadow-[0_25px_80px_rgba(0,0,0,0.95),0_0_40px_rgba(212,175,55,0.18)] overflow-hidden my-auto max-h-[94vh] flex flex-col">
        {/* Top Golden Decorative Bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#8a6d1b] via-[#f5d061] to-[#8a6d1b]" />

        {/* Header */}
        <div className="px-5 pt-5 pb-4 border-b border-[#d4af37]/25 bg-[#0b1120]/90 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#d4af37] to-[#9a7617] p-0.5 shadow-lg shadow-[#d4af37]/20 shrink-0">
              <div className="w-full h-full bg-[#090d18] rounded-[14px] flex items-center justify-center">
                <ShieldCheck className="w-6 h-6 text-[#f5d061]" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-md bg-[#d4af37]/15 border border-[#d4af37]/40 text-[#f5d061] text-[10px] font-black tracking-wide">
                  وثيقة رسمية ملزمة • الإصدار v{appVersion}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                  حماية وتشفير مالي معتمد
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-black text-white mt-1 leading-snug">
                وثيقة اتفاقية المشروع وشروط الاستخدام وخصوصية المستخدم
              </h1>
              <p className="text-[11px] text-[#f5d061]/90 font-bold">
                شركة العصر الحديث للأنظمة المحاسبية والتقنية — منظومة JAM System Pro
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Legal & Commercial Terms Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 text-right custom-scrollbar flex-1">
          {/* 1. من نحن (About Us) */}
          <div className="rounded-2xl bg-[#11182b]/90 border border-[#d4af37]/25 p-3.5 sm:p-4">
            <div className="flex items-center gap-2.5 mb-1.5">
              <div className="w-8 h-8 rounded-xl bg-[#d4af37]/15 border border-[#d4af37]/40 flex items-center justify-center text-[#f5d061] shrink-0">
                <Building2 className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-black text-[#f5d061]">
                1. من نحن (About Us)
              </h2>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed font-medium">
              <span className="text-[#f5d061] font-black">
                شركة العصر الحديث للأنظمة المحاسبية والتقنية
              </span>
              ، الجهة المالكة والمطورة لمنظومة <span className="text-white font-black">JAM System Pro</span> المتكاملة لإدارة المحلات التجارية، أنظمة نقاط البيع الذكية (POS)، والربط التجاري المباشر بين المتاجر والموردين (B2B) وتطبيق خدمات الزبائن.
            </p>
          </div>

          {/* 2. الهدف من المشروع */}
          <div className="rounded-2xl bg-[#11182b]/90 border border-sky-500/25 p-3.5 sm:p-4">
            <div className="flex items-center gap-2.5 mb-1.5">
              <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/40 flex items-center justify-center text-sky-400 shrink-0">
                <Target className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-black text-sky-300">
                2. الهدف من المشروع
              </h2>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed font-medium">
              تنظيم أعمال المتاجر والمنشآت التجارية، تسهيل عمليات البيع والمشتريات اليومية، حماية وضبط المخزون بدقة، وربط شبكة الموردين وتجار الجملة والتجزئة والعملاء بكفاءة وموثوقية فائقة.
            </p>
          </div>

          {/* 3. لماذا صُنِع النظام */}
          <div className="rounded-2xl bg-[#11182b]/90 border border-indigo-500/25 p-3.5 sm:p-4">
            <div className="flex items-center gap-2.5 mb-1.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0">
                <Cpu className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-black text-indigo-300">
                3. لماذا صُنِع النظام
              </h2>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed font-medium">
              صُنِع النظام للقضاء التام على الفوضى اليدوية وضياع الديون والفواتير الورقية، وتوفير أعلى درجات الأمان المالي والتقني، وسرعة إنجاز العمليات المحاسبية والتجارية اليومية دون أخطاء.
            </p>
          </div>

          {/* 4. خصوصية المستخدم وحمايتها (Privacy & Security) */}
          <div className="rounded-2xl bg-[#11182b]/90 border border-emerald-500/25 p-3.5 sm:p-4">
            <div className="flex items-center gap-2.5 mb-1.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <h2 className="text-sm font-black text-emerald-300">
                4. خصوصية المستخدم وحمايتها (Privacy & Security)
              </h2>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed font-medium">
              نؤكد التزامنا التام بأن كافة بيانات المتاجر، الفواتير، الأرصدة، وسجلات العملاء معزولة ومشفرة بالكامل بأعلى معايير الحماية، ولا يتم مشاركتها أو كشفها لأي طرف ثالث إطلاقاً، مع توفير مزامنة آمنة ومستقرة (محلياً وسحابياً).
            </p>
          </div>

          {/* 5. الأسعار وشروط الاشتراك (Pricing & Subscriptions) */}
          <div className="rounded-2xl bg-gradient-to-r from-[#1b160b] via-[#151c2e] to-[#1b160b] border border-[#d4af37]/45 p-3.5 sm:p-4">
            <div className="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#d4af37]/20 border border-[#d4af37]/50 flex items-center justify-center text-[#f5d061] shrink-0">
                  <Award className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-black text-[#f5d061]">
                  5. الأسعار وشروط الاشتراك (Pricing & Subscriptions)
                </h2>
              </div>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#d4af37] text-[#090d16] text-[10px] font-black">
                60 يوماً فترة تجريبية مجانية
              </span>
            </div>
            <p className="text-xs text-slate-200 leading-relaxed font-medium">
              يُمنح كل متجر أو تاجر جديد <span className="text-emerald-300 font-black">فترة تجريبية مجانية لمدة 60 يوماً (شهران كاملان)</span> لتجربة كافة خصائص النظام المحاسبي والربط التجاري. وبعد انتهاء الفترة التجريبية، يمكن للمتجر الترقية بسهولة إلى باقات الاشتراك المدفوعة المعتمدة (الشهرية أو السنوية) عبر إدارة المنظومة لضمان استمرارية الخدمة السحابية والدعم الفني، بينما يظل تطبيق الزبائن للمواطنين متاحاً مجاناً.
            </p>
          </div>
        </div>

        {/* Mandatory Consent Checkbox & Prominent Action Button */}
        <div className="p-4 sm:p-5 border-t border-[#d4af37]/30 bg-[#080c17] space-y-3 shrink-0">
          <label className="flex items-start gap-3 p-2.5 rounded-xl bg-[#101729] border border-[#d4af37]/40 hover:border-[#d4af37]/70 cursor-pointer transition-colors select-none">
            <input
              type="checkbox"
              checked={checkedAgreement}
              onChange={(e) => setCheckedAgreement(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded accent-[#d4af37] cursor-pointer shrink-0"
            />
            <span className="text-xs text-slate-200 font-bold leading-relaxed">
              لقد قرأت كافة بنود اتفاقية المشروع وشروط الاستخدام وسياسة الخصوصية الخاصة بـ{' '}
              <span className="text-[#f5d061]">شركة العصر الحديث للأنظمة المحاسبية والتقنية</span>، وأوافق عليها بالكامل.
            </span>
          </label>

          <button
            type="button"
            disabled={!checkedAgreement || isSaving}
            onClick={handleConfirmConsent}
            className={`w-full py-3.5 px-5 rounded-2xl font-black text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all shadow-lg ${
              checkedAgreement && !isSaving
                ? 'bg-gradient-to-r from-[#d4af37] via-[#f5d061] to-[#c59b27] text-[#080c16] hover:brightness-110 active:scale-[0.99] shadow-[#d4af37]/25 cursor-pointer'
                : 'bg-slate-800/80 text-slate-500 border border-slate-700/60 cursor-not-allowed'
            }`}
          >
            {isSaving ? (
              <>
                <Sparkles className="w-5 h-5 animate-spin" />
                <span>جاري توثيق الموافقة وحفظ التاريخ والوقت...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-5 h-5" />
                <span>[ موافق وأوافق على الشروط والسياسة ]</span>
              </>
            )}
          </button>

          <div className="flex items-center justify-between text-[10px] text-slate-400 px-1">
            <span className="flex items-center gap-1">
              <FileText className="w-3 h-3 text-[#d4af37]" />
              يتم توثيق تاريخ ووقت الموافقة إلكترونياً لمرة واحدة عند أول دخول
            </span>
            <span>الإصدار v{appVersion}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TermsAndPrivacyConsentModal;

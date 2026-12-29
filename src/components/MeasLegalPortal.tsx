import React, { useMemo, useState } from 'react';
import {
  Building2,
  ShieldCheck,
  Trash2,
  Mail,
  Copy,
  Check,
  ArrowRight,
  Lock,
  Clock,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Store,
  UserCheck,
  Users,
  Layers,
} from 'lucide-react';
import { collection, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '../firebase';
import {
  MEAS_LEGAL_CONFIG,
  MeasLegalTab,
  navigateToLegalPage,
} from '../config/measLegalConfig';
import JAMLogoSVG from './JAMLogoSVG';

interface MeasLegalPortalProps {
  initialTab: MeasLegalTab;
  onExit?: () => void;
  prefillIdentifier?: string;
  prefillStoreName?: string;
  prefillAccountType?: 'merchant' | 'employee' | 'customer';
}

type AccountTypeOption = 'merchant' | 'employee' | 'customer';

interface DeletionReceipt {
  requestCode: string;
  accountType: AccountTypeOption;
  identifier: string;
  storeName: string;
  targetDateDisplay: string;
}

const generateRequestCode = (): string => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `MEAS-DEL-${suffix}`;
};

const ACCOUNT_TYPE_LABELS: Record<AccountTypeOption, { label: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = {
  merchant: {
    label: 'صاحب محل / تاجر',
    desc: 'حساب منشأة تجارية في Jam Store ERP',
    icon: Store,
  },
  employee: {
    label: 'موظف / كاشير',
    desc: 'حساب موظف مرتبط بمتجر مسجل',
    icon: UserCheck,
  },
  customer: {
    label: 'زبون / عميل',
    desc: 'حساب بوابة الزبائن Store Pro',
    icon: Users,
  },
};

export default function MeasLegalPortal({
  initialTab,
  onExit,
  prefillIdentifier = '',
  prefillStoreName = '',
  prefillAccountType = 'merchant',
}: MeasLegalPortalProps) {
  const [activeTab, setActiveTab] = useState<MeasLegalTab>(initialTab);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Account Deletion Form State
  const [accountType, setAccountType] = useState<AccountTypeOption>(prefillAccountType);
  const [identifier, setIdentifier] = useState(prefillIdentifier);
  const [storeName, setStoreName] = useState(prefillStoreName);
  const [reason, setReason] = useState('');
  const [acknowledgedPolicy, setAcknowledgedPolicy] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<DeletionReceipt | null>(null);

  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const targetCompletionDate = useMemo(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + MEAS_LEGAL_CONFIG.deletionSlaDays);
    return dt;
  }, []);

  const targetDateFormatted = useMemo(() => {
    try {
      return targetCompletionDate.toLocaleDateString('ar-EG', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return targetCompletionDate.toISOString().slice(0, 10);
    }
  }, [targetCompletionDate]);

  const handleSwitchTab = (tab: MeasLegalTab) => {
    setActiveTab(tab);
    navigateToLegalPage(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReturnToApp = () => {
    if (onExit) {
      onExit();
      return;
    }
    try {
      if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
        window.history.pushState({}, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
      } else {
        window.location.hash = '#/';
      }
    } catch {
      window.location.href = '/';
    }
  };

  const handleCopyText = async (text: string, type: 'email' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    if (type === 'email') {
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2000);
    } else {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleSubmitDeletionRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanIdentifier = identifier.trim();
    const cleanStoreName = storeName.trim();
    const cleanReason = reason.trim();

    if (cleanIdentifier.length < 4 || cleanIdentifier.length > 120) {
      setFormError('يرجى إدخال رقم هاتف أو بريد إلكتروني أو اسم مستخدم صحيح (بين 4 و120 حرفاً).');
      return;
    }

    if (cleanStoreName.length > 120) {
      setFormError('يجب ألا يتجاوز اسم المتجر 120 حرفاً.');
      return;
    }

    if (cleanReason.length > 500) {
      setFormError('يجب ألا يتجاوز سبب الحذف 500 حرف.');
      return;
    }

    if (!acknowledgedPolicy) {
      setFormError('يرجى تأكيد الإقرار بفهم أثر حذف الحساب ومهلة المعالجة (30 يوماً) قبل الإرسال.');
      return;
    }

    setIsSubmitting(true);
    try {
      const requestCode = generateRequestCode();
      const docId = `${requestCode.toLowerCase().replace(/[^a-z0-9_-]/g, '')}_${Date.now()}`;
      const targetIso = targetCompletionDate.toISOString();
      const currentUid = auth.currentUser?.uid || 'public_web';

      const payload = {
        requestCode,
        accountType,
        identifier: cleanIdentifier,
        storeName: cleanStoreName,
        reason: cleanReason,
        acknowledgedPolicy: true,
        status: 'pending',
        submittedByUid: currentUid.slice(0, 128),
        targetCompletionDate: targetIso,
        createdAt: serverTimestamp(),
      };

      await setDoc(doc(collection(db, 'account_deletion_requests'), docId), payload);

      setReceipt({
        requestCode,
        accountType,
        identifier: cleanIdentifier,
        storeName: cleanStoreName,
        targetDateDisplay: targetDateFormatted,
      });
    } catch (err: any) {
      console.error('[MEAS-Legal] Account deletion request submission failed:', err);
      setFormError(
        'تعذر تسجيل الطلب سحابياً في الوقت الحالي. يرجى التحقق من اتصالك بالإنترنت والمحاولة مجدداً، أو مراسلتنا مباشرة على البريد الرسمي.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="min-h-[100dvh] bg-slate-50 text-slate-900 dark:bg-[#0b1120] dark:text-slate-100 font-sans antialiased flex flex-col"
    >
      {/* Top 3-Zone Institutional Navigation Bar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0b1120]/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Zone 1: Clean Brand Lockup */}
          <button
            type="button"
            onClick={() => handleSwitchTab('about')}
            className="flex items-center gap-2.5 text-right cursor-pointer shrink-0"
          >
            <JAMLogoSVG className="w-8 h-8 shrink-0" />
            <span className="font-black text-sm sm:text-base tracking-tight text-slate-900 dark:text-white">
              {MEAS_LEGAL_CONFIG.entityNameAr}
            </span>
          </button>

          {/* Zone 2: Desktop Section Navigation */}
          <nav className="hidden md:flex items-center gap-1" aria-label="التنقل القانوني والتعريفي">
            {[
              { id: 'about' as MeasLegalTab, label: 'من نحن' },
              { id: 'privacy-policy' as MeasLegalTab, label: 'سياسة الخصوصية' },
              { id: 'delete-account' as MeasLegalTab, label: 'طلب حذف الحساب' },
            ].map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSwitchTab(item.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Return to Application */}
          <button
            type="button"
            onClick={handleReturnToApp}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer shrink-0"
          >
            <span>العودة للتطبيق</span>
            <ArrowRight className="w-3.5 h-3.5 rotate-180" />
          </button>
        </div>

        {/* Mobile Tab Switcher */}
        <div className="md:hidden border-t border-slate-200 dark:border-slate-800 px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: 'about' as MeasLegalTab, label: 'من نحن', icon: Building2 },
            { id: 'privacy-policy' as MeasLegalTab, label: 'سياسة الخصوصية', icon: ShieldCheck },
            { id: 'delete-account' as MeasLegalTab, label: 'حذف الحساب', icon: Trash2 },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSwitchTab(item.id)}
                className={`flex-1 min-w-fit px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {/* ================= ABOUT US ================= */}
        {activeTab === 'about' && (
          <div className="space-y-10">
            {/* Hero Proposition */}
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-6 sm:p-10 space-y-5">
              <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tracking-wide">
                {MEAS_LEGAL_CONFIG.entityNameEn}
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white leading-tight">
                {MEAS_LEGAL_CONFIG.entityNameFullAr}
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                نطوّر في <strong>{MEAS_LEGAL_CONFIG.entityNameAr}</strong> أنظمة تجارية ومحاسبية سحابية عملية تساعد
                المتاجر والمنشآت على إدارة المبيعات والمخزون والحسابات والصيانة والربط المباشر مع الزبائن بموثوقية
                عالية، مع التزام كامل بعزل البيانات وحماية خصوصية المستخدمين.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleSwitchTab('privacy-policy')}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer inline-flex items-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>قراءة سياسة الخصوصية</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchTab('delete-account')}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-bold transition-colors cursor-pointer inline-flex items-center gap-2"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>طلب حذف الحساب</span>
                </button>
              </div>
            </section>

            {/* Ecosystem Products */}
            <section className="space-y-4">
              <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                <Layers className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                <h2 className="text-lg sm:text-xl font-black">منظومة تطبيقاتنا</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {MEAS_LEGAL_CONFIG.apps.map((app) => (
                  <div
                    key={app.name}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6 space-y-2.5"
                  >
                    <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                      {app.name}
                    </h3>
                    <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      {app.subtitle}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {app.description}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Core Engineering & Trust Pillars */}
            <section className="space-y-4">
              <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                مرتكزات العمل والموثوقية
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {MEAS_LEGAL_CONFIG.aboutPillars.map((pillar) => (
                  <div
                    key={pillar.number}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6 space-y-2"
                  >
                    <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 font-mono">
                      {pillar.number}
                    </span>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      {pillar.title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {pillar.description}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Official Contact Card */}
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="space-y-1.5">
                <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                  التواصل الرسمي والدعم المؤسسي
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  للاستفسارات الرسمية، الدعم الفني، أو طلبات الخصوصية وحماية البيانات الخاصة بتطبيقات{' '}
                  {MEAS_LEGAL_CONFIG.entityNameAr}:
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <a
                  href={`mailto:${MEAS_LEGAL_CONFIG.officialEmail}`}
                  className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-600 hover:opacity-90 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-opacity"
                  dir="ltr"
                >
                  <Mail className="w-4 h-4" />
                  <span>{MEAS_LEGAL_CONFIG.officialEmail}</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleCopyText(MEAS_LEGAL_CONFIG.officialEmail, 'email')}
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedEmail ? (
                    <>
                      <Check className="w-4 h-4 text-emerald-600" />
                      <span>تم النسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4" />
                      <span>نسخ البريد</span>
                    </>
                  )}
                </button>
              </div>
            </section>
          </div>
        )}

        {/* ================= PRIVACY POLICY ================= */}
        {activeTab === 'privacy-policy' && (
          <div className="space-y-8">
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-6 sm:p-10 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-bold">
                <span>{MEAS_LEGAL_CONFIG.entityNameFullAr}</span>
                <span>تاريخ آخر تحديث: {MEAS_LEGAL_CONFIG.effectiveDateAr}</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white">
                سياسة الخصوصية وحماية البيانات
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-[72ch]">
                تضع <strong>{MEAS_LEGAL_CONFIG.entityNameAr}</strong> حماية خصوصية المستخدمين وبيانات المتاجر في مقدمة
                أولوياتها. توضح هذه الوثيقة بشفافية كاملة ما نجمعه من بيانات، لماذا نجمعها، كيف نحميها، وكيف يمكنك
                ممارسة حقوقك بما فيها طلب حذف حسابك نهائياً.
              </p>

              {/* Quick Jump Table of Contents */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-black text-slate-500 dark:text-slate-400 mb-2.5">فهرس البنود:</p>
                <div className="flex flex-wrap gap-2">
                  {MEAS_LEGAL_CONFIG.privacySections.map((section) => (
                    <a
                      key={section.id}
                      href={`#privacy-${section.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        document.getElementById(`privacy-${section.id}`)?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 hover:border-emerald-500 text-xs font-bold text-slate-700 dark:text-slate-200 transition-colors"
                    >
                      {section.number}. {section.title}
                    </a>
                  ))}
                </div>
              </div>
            </section>

            {/* Clauses */}
            <div className="space-y-4">
              {MEAS_LEGAL_CONFIG.privacySections.map((section) => (
                <article
                  key={section.id}
                  id={`privacy-${section.id}`}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6 sm:p-7 space-y-3 scroll-mt-24"
                >
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-xs font-black font-mono text-emerald-600 dark:text-emerald-400">
                      {section.number}
                    </span>
                    <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                      {section.title}
                    </h2>
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed max-w-[72ch]">
                    {section.summary}
                  </p>
                  <ul className="space-y-2 pt-1 max-w-[72ch]">
                    {section.bullets.map((bullet, idx) => (
                      <li
                        key={idx}
                        className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex items-start gap-2.5"
                      >
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 mt-2 shrink-0" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>

            {/* Bottom Callout to Account Deletion & Contact */}
            <section className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  هل ترغب في ممارسة حق حذف الحساب أو لديك استفسار عن بياناتك؟
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  يمكنك تقديم طلب حذف حسابك مباشرة عبر النموذج المخصص أو مراسلة مسؤول الخصوصية على{' '}
                  <a
                    href={`mailto:${MEAS_LEGAL_CONFIG.privacyEmail}`}
                    className="font-bold text-emerald-700 dark:text-emerald-400 underline"
                    dir="ltr"
                  >
                    {MEAS_LEGAL_CONFIG.privacyEmail}
                  </a>
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSwitchTab('delete-account')}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shrink-0 cursor-pointer"
              >
                الانتقال لصفحة حذف الحساب
              </button>
            </section>
          </div>
        )}

        {/* ================= ACCOUNT DELETION ================= */}
        {activeTab === 'delete-account' && (
          <div className="space-y-8">
            <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-6 sm:p-10 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                <span>{MEAS_LEGAL_CONFIG.entityNameAr}</span>
                <span>•</span>
                <span>مهلة المعالجة القصوى: {MEAS_LEGAL_CONFIG.deletionSlaDays} يوماً</span>
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white">
                طلب حذف الحساب والبيانات الشخصية
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-[72ch]">
                يتيح لك هذا النموذج الرسمي المستقل (دون اشتراط تسجيل الدخول) تقديم طلب حذف حسابك في تطبيقات{' '}
                <strong>Jam Store ERP</strong> أو <strong>Store Pro</strong> التابعة لـ{' '}
                <strong>{MEAS_LEGAL_CONFIG.entityNameAr}</strong>. بعد إرسال الطلب، يتولى فريق الإدارة التحقق من ملكية
                الحساب واستكمال الحذف خلال مدة أقصاها <strong>30 يوماً</strong>.
              </p>
            </section>

            {/* Transparency Matrix: Deleted vs Retained (Google Play Requirement) */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6 space-y-3">
                <div className="flex items-center gap-2 text-rose-700 dark:text-rose-400">
                  <Trash2 className="w-5 h-5 shrink-0" />
                  <h2 className="text-base font-black">بيانات تُحذف نهائياً خلال 30 يوماً</h2>
                </div>
                <ul className="space-y-2.5">
                  {MEAS_LEGAL_CONFIG.deletionMatrix.deletedWithin30Days.map((item, idx) => (
                    <li
                      key={idx}
                      className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex items-start gap-2.5"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-600 dark:bg-rose-400 mt-2 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 p-6 space-y-3">
                <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200">
                  <FileText className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <h2 className="text-base font-black">بيانات قد يُحتفظ بها للالتزامات القانونية والمحاسبية</h2>
                </div>
                <ul className="space-y-2.5">
                  {MEAS_LEGAL_CONFIG.deletionMatrix.retainedForCompliance.map((item, idx) => (
                    <li
                      key={idx}
                      className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed flex items-start gap-2.5"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 mt-2 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Deletion Request Form or Confirmation Receipt */}
            {receipt ? (
              <section className="rounded-3xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900/80 p-6 sm:p-8 space-y-6">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white">
                      تم استلام طلب حذف الحساب بنجاح
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      تم تسجيل طلبك في سجل المراجعة لدى {MEAS_LEGAL_CONFIG.entityNameAr}. احتفظ بالرقم المرجعي أدناه
                      لمتابعة الطلب عند الحاجة.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 p-4 text-sm">
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">الرقم المرجعي للطلب</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-black text-base text-emerald-700 dark:text-emerald-400" dir="ltr">
                        {receipt.requestCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(receipt.requestCode, 'code')}
                        className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedCode ? 'تم النسخ' : 'نسخ'}</span>
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">تاريخ الإتمام الأقصى (30 يوماً)</span>
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>{receipt.targetDateDisplay}</span>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">نوع الحساب</span>
                    <div className="font-bold text-slate-900 dark:text-white">
                      {ACCOUNT_TYPE_LABELS[receipt.accountType].label}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-500 dark:text-slate-400">المعرف المسجل</span>
                    <div className="font-bold text-slate-900 dark:text-white" dir="ltr">
                      {receipt.identifier}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setReceipt(null);
                      setIdentifier('');
                      setStoreName('');
                      setReason('');
                      setAcknowledgedPolicy(false);
                    }}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    تقديم طلب آخر
                  </button>
                  <button
                    type="button"
                    onClick={handleReturnToApp}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold cursor-pointer"
                  >
                    العودة إلى التطبيق
                  </button>
                </div>
              </section>
            ) : (
              <section className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-6 sm:p-8">
                <form onSubmit={handleSubmitDeletionRequest} className="space-y-6">
                  <div>
                    <h2 className="text-lg font-black text-slate-900 dark:text-white">نموذج تقديم طلب حذف الحساب</h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                      املأ البيانات التالية بدقة ليتمكن فريقنا من التحقق من الحساب ومعالجة الطلب خلال 30 يوماً.
                    </p>
                  </div>

                  {/* Step 1: Account Type */}
                  <div className="space-y-2">
                    <label className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                      1. نوع الحساب المطلوب حذفه <span className="text-rose-600">*</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {(['merchant', 'employee', 'customer'] as AccountTypeOption[]).map((type) => {
                        const meta = ACCOUNT_TYPE_LABELS[type];
                        const Icon = meta.icon;
                        const selected = accountType === type;
                        return (
                          <button
                            key={type}
                            type="button"
                            onClick={() => setAccountType(type)}
                            className={`p-3.5 rounded-2xl border text-right transition-colors cursor-pointer space-y-1 ${
                              selected
                                ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 hover:border-slate-400'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <Icon
                                className={`w-4 h-4 ${
                                  selected ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'
                                }`}
                              />
                              <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                                {meta.label}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{meta.desc}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Step 2: Account Identifier */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="meas-del-identifier"
                        className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200"
                      >
                        2. رقم الهاتف أو البريد أو اسم المستخدم <span className="text-rose-600">*</span>
                      </label>
                      <input
                        id="meas-del-identifier"
                        type="text"
                        required
                        maxLength={120}
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="مثال: 77XXXXXXX أو name@example.com"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="meas-del-store"
                        className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200"
                      >
                        3. اسم المتجر أو الحساب (اختياري)
                      </label>
                      <input
                        id="meas-del-store"
                        type="text"
                        maxLength={120}
                        value={storeName}
                        onChange={(e) => setStoreName(e.target.value)}
                        placeholder="اسم المحل لتسهيل المطابقة"
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                      />
                    </div>
                  </div>

                  {/* Step 3: Optional Reason */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="meas-del-reason"
                      className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200"
                    >
                      4. سبب طلب الحذف (اختياري)
                    </label>
                    <textarea
                      id="meas-del-reason"
                      rows={3}
                      maxLength={500}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="يمكنك ذكر سبب الطلب أو أي ملاحظات إضافية..."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 resize-none"
                    />
                  </div>

                  {/* Step 4: Mandatory Policy Acknowledgement */}
                  <label className="flex items-start gap-3 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acknowledgedPolicy}
                      onChange={(e) => setAcknowledgedPolicy(e.target.checked)}
                      className="mt-1 w-4 h-4 rounded accent-emerald-600 shrink-0 cursor-pointer"
                    />
                    <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      أقر بأنني صاحب الحساب أو مفوض رسمياً عنه، وأفهم أن حذف الحساب إجراء نهائي يُنفّذ خلال مهلة أقصاها{' '}
                      <strong>30 يوماً</strong> بعد التحقق، مع مراعاة الالتزامات المحاسبية والقانونية الموضحة أعلاه.
                    </span>
                  </label>

                  {formError && (
                    <div className="p-3.5 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 text-xs sm:text-sm font-bold flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{formError}</span>
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <Lock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>بيانات الطلب محمية ولا يطلع عليها سوى فريق الخصوصية المختص.</span>
                    </div>

                    <button
                      type="submit"
                      disabled={isSubmitting}
                      className="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-black inline-flex items-center justify-center gap-2 transition-colors cursor-pointer shrink-0"
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>جاري تسجيل الطلب...</span>
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-4 h-4" />
                          <span>تأكيد إرسال طلب حذف الحساب</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0b1120] mt-12">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="text-center sm:text-right">
            <span className="font-bold text-slate-800 dark:text-slate-200">
              {MEAS_LEGAL_CONFIG.entityNameFullAr}
            </span>{' '}
            — جميع الحقوق محفوظة © {new Date().getFullYear()}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 font-bold">
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                handleSwitchTab('about');
              }}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
            >
              من نحن
            </a>
            <a
              href="/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                handleSwitchTab('privacy-policy');
              }}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
            >
              سياسة الخصوصية
            </a>
            <a
              href="/delete-account"
              onClick={(e) => {
                e.preventDefault();
                handleSwitchTab('delete-account');
              }}
              className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer"
            >
              طلب حذف الحساب
            </a>
            <a
              href={`mailto:${MEAS_LEGAL_CONFIG.officialEmail}`}
              className="hover:text-emerald-600 dark:hover:text-emerald-400"
              dir="ltr"
            >
              {MEAS_LEGAL_CONFIG.officialEmail}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

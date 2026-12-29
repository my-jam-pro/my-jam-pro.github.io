import React, { useState, useEffect } from 'react';
import { 
  Bug, 
  Camera, 
  Send, 
  X, 
  CheckCircle2, 
  AlertTriangle, 
  Smartphone, 
  Monitor, 
  Globe, 
  Loader2, 
  Eye, 
  RefreshCw, 
  HelpCircle,
  Maximize2
} from 'lucide-react';
import { 
  bugReportService, 
  captureScreen, 
  detectPlatform, 
  BugReportType, 
  BUG_TYPE_LABELS 
} from '../../services/bugReportService';
import { UserProfile } from '../../types';

interface BugReportButtonProps {
  profile?: UserProfile | null;
  /** When true, renders an in-page full button rather than floating dock icon (useful for ErrorBoundary) */
  embedded?: boolean;
  buttonText?: string;
  className?: string;
  initialError?: Error | null;
  initialErrorStack?: string;
  initialErrorId?: string;
  onSubmitted?: () => void;
}

export const BugReportButton: React.FC<BugReportButtonProps> = ({
  profile,
  embedded = false,
  buttonText = '🐞 إرسال تقرير الخطأ وصورة الشاشة فوراً للمبرمج',
  className = '',
  initialError,
  initialErrorStack,
  initialErrorId,
  onSubmitted
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitIsOffline, setSubmitIsOffline] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Form inputs
  const [bugType, setBugType] = useState<BugReportType>(
    initialError ? 'crash_freeze' : 'accounting_discount'
  );
  const [description, setDescription] = useState('');
  const [screenshot, setScreenshot] = useState<string>('');
  const [previewLightbox, setPreviewLightbox] = useState(false);

  // Platform and diagnostics
  const [platformInfo, setPlatformInfo] = useState(() => detectPlatform());
  const [screenRes, setScreenRes] = useState(() => 
    typeof window !== 'undefined' ? `${window.innerWidth} × ${window.innerHeight}` : 'N/A'
  );

  useEffect(() => {
    setPlatformInfo(detectPlatform());
    if (typeof window !== 'undefined') {
      setScreenRes(`${window.innerWidth} × ${window.innerHeight}`);
    }
  }, [isOpen]);

  const handleOpenAndCapture = async () => {
    setIsCapturing(true);
    setErrorMessage('');
    setSubmitSuccess(false);

    try {
      // Allow DOM to settle before snapshot
      await new Promise(r => setTimeout(r, 60));
      const imageBase64 = await captureScreen();
      setScreenshot(imageBase64);
    } catch (err) {
      console.warn('Screenshot capture failed:', err);
    } finally {
      setIsCapturing(false);
      setIsOpen(true);
    }
  };

  const handleRetakeScreenshot = async () => {
    setIsCapturing(true);
    // Hide modal temporarily to take clean screenshot
    setIsOpen(false);
    await new Promise(r => setTimeout(r, 120));

    try {
      const img = await captureScreen();
      setScreenshot(img);
    } catch (err) {
      console.warn('Screenshot retake failed:', err);
    } finally {
      setIsCapturing(false);
      setIsOpen(true);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      setErrorMessage('يرجى كتابة شرح وتوضيح موجز للمشكلة لمساعدة المبرمج في فحصها.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage('');

    try {
      const res = await bugReportService.submitReport({
        profile,
        bugType,
        description: description.trim(),
        screenshot,
        errorStack: initialErrorStack || initialError?.stack,
        errorId: initialErrorId,
        severity: initialError ? 'critical' : 'normal'
      });

      if (res.success) {
        setSubmitSuccess(true);
        setSubmitIsOffline(res.isOffline);
        if (onSubmitted) onSubmitted();

        setTimeout(() => {
          setIsOpen(false);
          setSubmitSuccess(false);
          setDescription('');
          setScreenshot('');
        }, 2800);
      }
    } catch (err: any) {
      setErrorMessage('فشل إرسال البلاغ: ' + (err.message || 'حدث خطأ غير متوقع'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      {/* 1. Trigger Button */}
      {embedded ? (
        <button
          type="button"
          onClick={handleOpenAndCapture}
          disabled={isCapturing}
          data-bug-ignore="true"
          className={`py-3 px-4 rounded-xl bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-lg shadow-rose-600/25 active:scale-95 cursor-pointer disabled:opacity-50 ${className}`}
        >
          {isCapturing ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              <span>جاري التقاط لقطة الشاشة...</span>
            </>
          ) : (
            <>
              <Bug size={17} className="animate-bounce" />
              <span>{buttonText}</span>
            </>
          )}
        </button>
      ) : (
        /* Floating Calm Bug Icon Trigger */
        <div 
          data-bug-ignore="true"
          className="fixed bottom-6 left-6 z-[99990] flex items-center gap-2 font-sans select-none"
          dir="rtl"
        >
          <button
            type="button"
            onClick={handleOpenAndCapture}
            disabled={isCapturing}
            title="🐞 إبلاغ فوري عن خطأ أو مشكلة في النظام للمبرمج"
            className="group relative flex items-center justify-center w-12 h-12 rounded-full bg-slate-900/95 hover:bg-slate-800 text-amber-400 border-2 border-amber-500/50 hover:border-amber-400 shadow-2xl shadow-amber-500/20 hover:scale-105 active:scale-95 transition-all cursor-pointer backdrop-blur-md"
          >
            {isCapturing ? (
              <Loader2 size={20} className="animate-spin text-amber-400" />
            ) : (
              <Bug size={22} className="group-hover:rotate-12 transition-transform" />
            )}

            {/* Glowing Ping indicator */}
            <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-rose-500 border border-slate-900"></span>
            </span>

            {/* Tooltip on hover */}
            <span className="absolute right-14 whitespace-nowrap bg-slate-900/95 text-slate-100 text-[11px] font-bold py-1.5 px-3 rounded-xl border border-slate-700 shadow-xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none hidden sm:block">
              🐞 إبلاغ فوري عن عطل / خطأ للمبرمج
            </span>
          </button>
        </div>
      )}

      {/* 2. Capturing Screen Overlay */}
      {isCapturing && (
        <div 
          data-bug-ignore="true"
          className="fixed inset-0 z-[99999] bg-slate-950/70 backdrop-blur-sm flex flex-col items-center justify-center text-white space-y-3 animate-fade-in"
          dir="rtl"
        >
          <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center animate-pulse">
            <Camera size={32} />
          </div>
          <p className="text-sm font-black text-amber-300">
            جاري تجميد الشاشة والتقاط صورة للخلل البرمجي تلقائياً...
          </p>
          <span className="text-xs text-slate-400">
            يتم فحص أرقام الواجهة وجمع بيانات التشخيص اللحظية
          </span>
        </div>
      )}

      {/* 3. Sleek Report Submission Modal */}
      {isOpen && (
        <div 
          data-bug-ignore="true"
          className="fixed inset-0 z-[99999] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 text-right font-sans overflow-y-auto"
          dir="rtl"
        >
          <div className="bg-slate-900 border border-slate-700/90 rounded-3xl p-5 sm:p-7 max-w-xl w-full shadow-2xl text-slate-100 space-y-5 animate-fade-in relative my-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                  <Bug size={24} />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                    <span>منظومة بلاغات وأعطال النظام الفورية</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      مباشر للمطور
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    التقاط تلقائي للشاشة وإرسال فوري للمبرمج / السوبر أدمن بضغطة زر واحدة
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Success Feedback Screen */}
            {submitSuccess ? (
              <div className="py-8 text-center space-y-3 animate-fade-in">
                <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 size={36} />
                </div>
                <h4 className="text-lg font-black text-white">
                  {submitIsOffline ? 'تم حفظ البلاغ محلياً بنجاح (وضع أوفلاين)' : 'تم إرسال البلاغ الفني للمبرمج بنجاح!'}
                </h4>
                <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
                  {submitIsOffline 
                    ? 'الجهاز حالياً غير متصل بالإنترنت. تم تخزين لقطة الشاشة وبيانات العطل بأمان تام، وسيتم رفعها لسيرفر المبرمج فور عودة الاتصال.'
                    : 'وصل التقرير التشخيصي وصورة الشاشة مباشرة إلى لوحة تحكم السوبر أدمن، وسيتم التدقيق والتواصل معك عبر الواتساب إذا لزم الأمر.'}
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Error Banner */}
                {errorMessage && (
                  <div className="p-3 bg-rose-950/60 border border-rose-500/40 rounded-xl text-xs text-rose-300 flex items-center gap-2">
                    <AlertTriangle size={16} className="shrink-0 text-rose-400" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* Bug Type Dropdown */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span>تصنيف نوع المشكلة أو العطل: <span className="text-rose-400">*</span></span>
                    <span className="text-[10px] text-slate-500">اختر النوع الأقرب</span>
                  </label>
                  <select
                    value={bugType}
                    onChange={(e) => setBugType(e.target.value as BugReportType)}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500 transition-colors cursor-pointer"
                  >
                    <option value="accounting_discount">💰 خطأ محاسبي / خصم (فوارق حسابية، تصفير خاطئ)</option>
                    <option value="cross_store_data">🏢 تداخل بيانات متاجر أخرى (أصناف أو عملاء من محل آخر)</option>
                    <option value="display_print">🖨️ عطل في العرض أو الطباعة (تعليق شاشة، خطأ طابعة)</option>
                    <option value="crash_freeze">⚠️ توقف النظام / كراش (شاشة بيضاء أو تجميد)</option>
                    <option value="feature_suggestion">💡 اقتراح وتعديل (فكرة تطويرية أو تسهيل إجراء)</option>
                  </select>
                </div>

                {/* Problem Description (Mandatory) */}
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 flex items-center justify-between">
                    <span>شرح وتوضيح المشكلة من الموظف: <span className="text-rose-400">*</span></span>
                    <span className="text-[10px] text-amber-400">إلزامي لتشخيص الخلل</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="اكتب ماذا حدث معك بالتحديد (مثال: قمت بخصم مبلغ معين وظهر الحساب بالسالب، أو زر الطباعة لم يستجب...)"
                    className="w-full bg-slate-800/90 border border-slate-700 rounded-xl p-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-500 transition-colors leading-relaxed"
                  />
                </div>

                {/* Screenshot Preview */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <Camera size={14} className="text-amber-400" />
                      <span>لقطة الشاشة الملتقطة تلقائياً:</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleRetakeScreenshot}
                      className="text-[11px] text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <RefreshCw size={12} />
                      <span>إعادة الالتقاط</span>
                    </button>
                  </div>

                  {screenshot ? (
                    <div className="relative rounded-2xl border border-slate-700 bg-slate-950 p-1.5 overflow-hidden group">
                      <img 
                        src={screenshot} 
                        alt="Screenshot preview" 
                        className="w-full h-32 object-cover object-top rounded-xl border border-slate-800/60 cursor-pointer"
                        onClick={() => setPreviewLightbox(true)}
                      />
                      <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPreviewLightbox(true)}
                          className="px-3 py-1.5 rounded-lg bg-slate-900/90 text-white text-[11px] font-bold border border-slate-700 flex items-center gap-1.5 shadow-lg"
                        >
                          <Maximize2 size={13} />
                          <span>معاينة مكبرة</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 bg-slate-800/50 border border-dashed border-slate-700 rounded-xl text-center text-xs text-slate-400">
                      تعذر التقاط لقطة الشاشة تلقائياً (سيتم إرسال البلاغ الفني وسجلات التشخيص بدون صورة).
                    </div>
                  )}
                </div>

                {/* System Telemetry & Metadata Preview Badge */}
                <div className="p-3 bg-slate-950/70 border border-slate-800 rounded-2xl space-y-2 text-[11px] text-slate-400">
                  <div className="flex items-center justify-between text-slate-300 font-bold border-b border-slate-800/80 pb-1.5">
                    <span className="flex items-center gap-1.5 text-amber-400">
                      <Globe size={13} />
                      <span>بيانات التشخيص التلقائية المرفقة بالتقرير:</span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {new Date().toLocaleTimeString('ar-YE')}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[10px]">
                    <div>
                      <span className="text-slate-500">المتجر: </span>
                      <span className="font-bold text-slate-200">{profile?.shopName || 'متجر غير محدد'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">الموظف: </span>
                      <span className="font-bold text-slate-200">{profile?.name || 'مستخدم النظام'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500">المنصة: </span>
                      <span className="font-bold text-slate-200">
                        {platformInfo.type === 'apk' ? '📱 أندرويد APK' : platformInfo.type === 'exe' ? '💻 كمبيوتر EXE' : '🌐 متصفح ويب'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">الشاشة: </span>
                      <span className="font-mono text-slate-200">{screenRes}</span>
                    </div>
                    {initialErrorId && (
                      <div className="col-span-2">
                        <span className="text-slate-500">معرف العطل: </span>
                        <span className="font-mono text-amber-400 font-bold">{initialErrorId}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Submit Actions */}
                <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsOpen(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold text-xs transition-colors cursor-pointer"
                  >
                    إلغاء
                  </button>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-amber-500/20 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>جاري الإرسال...</span>
                      </>
                    ) : (
                      <>
                        <Send size={15} />
                        <span>إرسال البلاغ فوراً للمبرمج</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* 4. Lightbox Fullscreen View of Screenshot */}
      {previewLightbox && screenshot && (
        <div 
          data-bug-ignore="true"
          className="fixed inset-0 z-[100000] bg-slate-950/95 flex flex-col items-center justify-center p-4 backdrop-blur-md animate-fade-in"
          dir="rtl"
        >
          <div className="absolute top-4 left-4 right-4 flex items-center justify-between text-white">
            <span className="text-xs font-bold text-slate-300">
              معاينة لقطة الشاشة الملتقطة (كاملة الدقة)
            </span>
            <button
              type="button"
              onClick={() => setPreviewLightbox(false)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>

          <div className="max-w-5xl max-h-[85vh] overflow-auto rounded-2xl border border-slate-700/80 shadow-2xl p-2 bg-slate-900 mt-10">
            <img 
              src={screenshot} 
              alt="Screenshot full view" 
              className="w-full h-auto object-contain rounded-xl max-h-[80vh]"
            />
          </div>
        </div>
      )}
    </>
  );
};

export default BugReportButton;

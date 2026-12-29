import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  X, 
  QrCode, 
  ShieldCheck, 
  Clock, 
  RefreshCw, 
  Users, 
  CheckCircle2, 
  Maximize2, 
  Minimize2, 
  Lock, 
  AlertTriangle,
  Building,
  Sparkles
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  attendanceCryptoService, 
  RollingPresenceToken, 
  OfflineAttendanceRecord 
} from '../services/attendanceCryptoService';
import { UserProfile } from '../types';

interface DynamicPresenceModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  shopId: string;
  shopName?: string;
}

export const DynamicPresenceModal: React.FC<DynamicPresenceModalProps> = ({
  isOpen,
  onClose,
  profile,
  shopId,
  shopName
}) => {
  const [token, setToken] = useState<RollingPresenceToken | null>(null);
  const [qrValue, setQrValue] = useState<string>('');
  const [secondsRemaining, setSecondsRemaining] = useState<number>(30);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [todayRecords, setTodayRecords] = useState<OfflineAttendanceRecord[]>([]);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const modalContainerRef = useRef<HTMLDivElement>(null);

  // Strict Permission Check: Only Owner, Manager, or SuperAdmin
  const isAuthorized = profile ? (
    ['owner', 'manager', 'admin', 'superadmin', 'developer'].includes((profile.role || '').toLowerCase()) ||
    ['a777503191@gmail.com', 'joad7723@gmail.com', 'system@jam-pro.net'].includes((profile.email || '').toLowerCase())
  ) : false;

  const effectiveShopId = shopId || profile?.ownerId || profile?.storeId || 'master';
  const effectiveShopName = shopName || profile?.shopName || 'المحل الرئيسي';

  // Generate a fresh Rolling Token
  const refreshRollingToken = useCallback(async () => {
    if (!isAuthorized) return;
    setIsRefreshing(true);
    try {
      const newToken = await attendanceCryptoService.generateRollingPresenceToken(
        effectiveShopId,
        effectiveShopName
      );
      setToken(newToken);
      setQrValue(attendanceCryptoService.serializeTokenForQR(newToken));
    } catch (err) {
      console.error('Failed generating rolling token:', err);
    } finally {
      setIsRefreshing(false);
    }
  }, [effectiveShopId, effectiveShopName, isAuthorized]);

  // Load today's attendance records
  const loadAttendanceLog = useCallback(async () => {
    const list = await attendanceCryptoService.getStoredAttendanceRecords(effectiveShopId);
    const todayStr = new Date().toISOString().split('T')[0];
    setTodayRecords(list.filter(r => r.date === todayStr));
  }, [effectiveShopId]);

  // Initial generation and listener
  useEffect(() => {
    if (!isOpen || !isAuthorized) return;

    refreshRollingToken();
    loadAttendanceLog();

    const handleAttendanceEvent = () => {
      loadAttendanceLog();
    };
    window.addEventListener('jam-attendance-verified', handleAttendanceEvent);

    return () => {
      window.removeEventListener('jam-attendance-verified', handleAttendanceEvent);
    };
  }, [isOpen, isAuthorized, refreshRollingToken, loadAttendanceLog]);

  // 30-Second TOTP Countdown Timer
  useEffect(() => {
    if (!isOpen || !isAuthorized) return;

    const interval = setInterval(() => {
      const now = Date.now();
      const currentSecondsInWindow = Math.floor(now / 1000) % 30;
      const remaining = 30 - currentSecondsInWindow;
      setSecondsRemaining(remaining);

      // When window wraps around, regenerate token
      if (remaining === 30 || remaining === 0) {
        refreshRollingToken();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isOpen, isAuthorized, refreshRollingToken]);

  // Toggle Kiosk Fullscreen
  const toggleKioskFullscreen = () => {
    if (!modalContainerRef.current) return;
    if (!document.fullscreenElement) {
      modalContainerRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  if (!isOpen) return null;

  // Strict Authorization Lock Screen
  if (!isAuthorized) {
    return (
      <div className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/85 backdrop-blur-md p-4 rtl">
        <div className="bg-slate-900 border border-rose-500/40 rounded-3xl p-6 sm:p-8 max-w-md w-full text-center text-white shadow-2xl">
          <div className="w-16 h-16 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-400 mx-auto flex items-center justify-center mb-4">
            <Lock size={32} />
          </div>
          <h2 className="text-xl font-black text-rose-400 mb-2">منطقة إدارية مشفرة ومحمية</h2>
          <p className="text-xs sm:text-sm text-slate-300 mb-6 leading-relaxed">
            عذراً، نافذة توليد باركود الحضور اللحظي مقتصرة حصراً على شاشة كمبيوتر المالك أو المشرف المعتمد لمنع التلاعب بسجلات الدوام.
          </p>
          <button
            onClick={onClose}
            className="w-full py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm transition-all"
          >
            إغلاق النافذة
          </button>
        </div>
      </div>
    );
  }

  // Progress Bar percentage (0 to 100)
  const progressPercent = ((30 - secondsRemaining) / 30) * 100;
  const strokeDashoffset = 100 - progressPercent;

  // Color transition based on urgency
  const getTimerColor = () => {
    if (secondsRemaining <= 6) return 'text-rose-500 stroke-rose-500';
    if (secondsRemaining <= 12) return 'text-amber-400 stroke-amber-400';
    return 'text-emerald-400 stroke-emerald-400';
  };

  const todayFormatted = new Date().toLocaleDateString('ar-YE', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });

  return (
    <div 
      ref={modalContainerRef}
      className={`fixed inset-0 z-[999990] flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-2 sm:p-4 overflow-y-auto rtl ${
        isFullscreen ? '!p-0 !rounded-none !max-w-none !h-screen' : ''
      }`}
    >
      <div 
        className={`relative w-full max-w-4xl bg-gradient-to-b from-slate-900 via-navy-950 to-slate-950 border border-emerald-500/30 rounded-3xl shadow-[0_0_50px_rgba(16,185,129,0.15)] text-white overflow-hidden flex flex-col my-auto transition-all duration-300 ${
          isFullscreen ? '!max-w-none !h-full !rounded-none !border-none' : 'max-h-[95vh]'
        }`}
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-white/10 bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shadow-lg shadow-emerald-500/10">
              <QrCode size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white">
                  باركود الحضور اللحظي المتغير (Rolling OTP)
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse">
                  مشفر أوفلاين 100%
                </span>
              </div>
              <p className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                <Building size={12} className="text-gold-400" />
                <span className="font-bold text-slate-300">{effectiveShopName}</span>
                <span>•</span>
                <span>{todayFormatted}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Fullscreen Kiosk Mode Button */}
            <button
              onClick={toggleKioskFullscreen}
              className="p-2 sm:px-3 sm:py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold transition-all border border-slate-700 flex items-center gap-1.5 cursor-pointer"
              title="تفعيل وضع الشاشة الكاملة للمحل"
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
              <span className="hidden sm:inline">{isFullscreen ? 'تصغير' : 'ملء الشاشة'}</span>
            </button>

            {/* Manual Refresh Button */}
            <button
              onClick={refreshRollingToken}
              disabled={isRefreshing}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all border border-slate-700 cursor-pointer disabled:opacity-50"
              title="تحديث الرمز الآن"
            >
              <RefreshCw size={16} className={isRefreshing ? 'animate-spin text-emerald-400' : ''} />
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-all border border-slate-700 cursor-pointer"
              title="إغلاق"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modal Main Content: Split Grid (QR Code on Left, Live Log on Right) */}
        <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center flex-1 overflow-y-auto">
          
          {/* Section 1: Massive QR Code Card with Circular Countdown */}
          <div className="lg:col-span-7 flex flex-col items-center justify-center bg-slate-900/60 border border-white/5 rounded-3xl p-5 sm:p-8 text-center relative overflow-hidden shadow-inner">
            
            {/* Security constitution banner */}
            <div className="w-full mb-4 px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <ShieldCheck size={14} className="text-emerald-400" />
                تحقق مشفر بـ HMAC-SHA256 (بدون إنترنت)
              </span>
              <span className="text-[11px] font-mono text-emerald-200">نافذة: 30 ثانية</span>
            </div>

            {/* QR Container with High Contrast and Glow */}
            <div className="relative p-4 sm:p-5 bg-white rounded-3xl shadow-2xl border-4 border-emerald-500/40 group transition-transform duration-300 hover:scale-[1.02]">
              {qrValue ? (
                <QRCodeSVG 
                  value={qrValue}
                  size={260}
                  level="M"
                  includeMargin={false}
                  bgColor="#ffffff"
                  fgColor="#0a0f1d"
                  className="rounded-xl"
                />
              ) : (
                <div className="w-[260px] h-[260px] flex items-center justify-center bg-slate-100 rounded-xl">
                  <RefreshCw className="animate-spin text-slate-400" size={36} />
                </div>
              )}

              {/* Center Logo Shield Badge */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 bg-slate-950 border-2 border-emerald-400 rounded-2xl flex items-center justify-center text-emerald-400 shadow-xl pointer-events-none">
                <ShieldCheck size={24} />
              </div>
            </div>

            {/* Dynamic Countdown Circular Indicator */}
            <div className="mt-5 flex items-center gap-3">
              <div className="relative w-12 h-12 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                  {/* Background Track */}
                  <path
                    className="text-slate-800"
                    strokeWidth="3.5"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  {/* Active Animated Ring */}
                  <path
                    className={`${getTimerColor()} transition-all duration-1000 ease-linear`}
                    strokeDasharray="100, 100"
                    strokeDashoffset={strokeDashoffset}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <span className={`absolute text-sm font-black font-mono ${getTimerColor()}`}>
                  {secondsRemaining}
                </span>
              </div>

              <div className="text-right">
                <p className="text-xs font-black text-white flex items-center gap-1.5">
                  <Clock size={13} className="text-slate-400" />
                  <span>يتغير الرمز تلقائياً بعد {secondsRemaining} ثانية</span>
                </p>
                <p className="text-[10px] text-slate-400">
                  صلاحية المسح الصارمة: 45 ثانية لمنع تصوير الشاشة وإرسالها
                </p>
              </div>
            </div>

            {/* Instruction Callout for Employees */}
            <div className="mt-4 px-4 py-2.5 rounded-2xl bg-slate-800/60 border border-slate-700/60 text-[11px] text-slate-300 max-w-md">
              💡 يوجه العامل كاميرا هاتفه من تطبيق <b className="text-emerald-400">JAM System Pro</b> نحو الشاشة للتحقق اللحظي والتقاط لقطة الحضور.
            </div>
          </div>

          {/* Section 2: Live Attendance Today Log */}
          <div className="lg:col-span-5 flex flex-col h-full justify-between bg-slate-900/40 border border-white/5 rounded-3xl p-5">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
                <div className="flex items-center gap-2">
                  <Users size={18} className="text-gold-400" />
                  <h3 className="text-sm font-black text-white">سجل حضور اليوم المباشر</h3>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-gold-500/20 text-gold-300 border border-gold-500/30 text-xs font-black">
                  {todayRecords.length} موظف حاضر
                </span>
              </div>

              {/* Records Scroll List */}
              <div className="space-y-2.5 max-h-[300px] lg:max-h-[360px] overflow-y-auto pr-1">
                {todayRecords.length === 0 ? (
                  <div className="py-12 text-center text-slate-500 text-xs">
                    <Clock size={28} className="mx-auto mb-2 text-slate-600 opacity-60" />
                    <span>لا توجد تسجيلات حضور حتى الآن لليوم.</span>
                    <br />
                    <span>وجّه العمال لمسح الباركود المقابل فور بدء الوردية.</span>
                  </div>
                ) : (
                  todayRecords.map((rec) => (
                    <div 
                      key={rec.id}
                      className="p-3 rounded-2xl bg-slate-800/70 border border-white/5 hover:border-emerald-500/30 transition-all flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        {rec.selfieSnapshot ? (
                          <img 
                            src={rec.selfieSnapshot} 
                            alt={rec.userName} 
                            className="w-10 h-10 rounded-xl object-cover border border-emerald-500/40 shadow"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-xl bg-slate-700 flex items-center justify-center text-slate-300 font-bold text-xs">
                            {rec.userName.charAt(0)}
                          </div>
                        )}
                        <div>
                          <p className="text-xs font-black text-white line-clamp-1">{rec.userName}</p>
                          <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                            <span className="text-emerald-400 font-bold">{rec.checkInTime}</span>
                            <span>•</span>
                            <span className={rec.status === 'late' ? 'text-amber-400' : 'text-emerald-400'}>
                              {rec.status === 'late' ? 'متأخر' : 'في الموعد'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end">
                        <span className="px-2 py-0.5 rounded-lg text-[9px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                          <CheckCircle2 size={10} />
                          موثق أوفلاين
                        </span>
                        <span className="text-[9px] text-slate-500 font-mono mt-0.5">
                          #{rec.tokenNonce.substring(0, 4)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Bottom Safe Note */}
            <div className="pt-4 mt-4 border-t border-white/5 text-[10px] text-slate-400 flex items-center justify-between">
              <span className="flex items-center gap-1 text-slate-400">
                <Sparkles size={12} className="text-gold-400" />
                تزامن تلقائي مع سحابة Firestore
              </span>
              <span className="text-emerald-400 font-mono font-bold">SHA256::OFFLINE_READY</span>
            </div>

          </div>

        </div>

      </div>
    </div>
  );
};

export default DynamicPresenceModal;

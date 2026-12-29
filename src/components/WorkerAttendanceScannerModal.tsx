import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Camera, 
  ShieldCheck, 
  CheckCircle2, 
  AlertTriangle, 
  RefreshCw, 
  Clock, 
  Lock, 
  Sparkles,
  SwitchCamera
} from 'lucide-react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { motion, AnimatePresence } from 'motion/react';
import { 
  attendanceCryptoService, 
  OfflineAttendanceRecord, 
  AttendanceVerificationResult 
} from '../services/attendanceCryptoService';
import { UserProfile } from '../types';

interface WorkerAttendanceScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  shopId: string;
  shopName?: string;
  onSuccess?: (record: OfflineAttendanceRecord) => void;
}

export const WorkerAttendanceScannerModal: React.FC<WorkerAttendanceScannerModalProps> = ({
  isOpen,
  onClose,
  profile,
  shopId,
  shopName,
  onSuccess
}) => {
  const [scannerState, setScannerState] = useState<'idle' | 'scanning' | 'verifying' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [successRecord, setSuccessRecord] = useState<OfflineAttendanceRecord | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [hasMultipleCameras, setHasMultipleCameras] = useState<boolean>(false);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isStoppingRef = useRef<boolean>(false);

  const effectiveShopId = shopId || profile?.ownerId || profile?.storeId || 'master';
  const effectiveShopName = shopName || profile?.shopName || 'المحل التجاري';

  // Stop scanner safely
  const stopScanner = async () => {
    if (isStoppingRef.current) return;
    isStoppingRef.current = true;
    try {
      if (scannerRef.current && scannerRef.current.isScanning) {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      }
    } catch (err) {
      console.warn('Scanner stop notice:', err);
    } finally {
      scannerRef.current = null;
      isStoppingRef.current = false;
    }
  };

  // Start live camera QR scanner
  const startScanner = async (preferredFacing: 'environment' | 'user' = facingMode) => {
    await stopScanner();
    setScannerState('scanning');
    setErrorMessage('');

    try {
      const devices = await Html5Qrcode.getCameras().catch(() => []);
      setHasMultipleCameras(devices.length > 1);

      const html5QrCode = new Html5Qrcode("attendance-scanner-reader", {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false
      });
      scannerRef.current = html5QrCode;

      const config = {
        fps: 15,
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1.0
      };

      await html5QrCode.start(
        { facingMode: preferredFacing },
        config,
        async (decodedText) => {
          // On QR Code detected:
          await handleScanSuccess(decodedText);
        },
        () => {
          // Frame scanner tick (silent)
        }
      );
    } catch (err: any) {
      console.error('Camera startup error:', err);
      setScannerState('error');
      setErrorMessage(
        err?.message?.includes('Permission') || err?.name === 'NotAllowedError'
          ? 'تعذر الوصول إلى الكاميرا. يرجى السماح للتطبيق بصلاحية استخدام الكاميرا لإثبات الحضور.'
          : 'تعذر تشغيل الكاميرا المباشرة. تأكد من أن الكاميرا غير مستخدمة من تطبيق آخر.'
      );
    }
  };

  // Handle scanned QR code
  const handleScanSuccess = async (decodedText: string) => {
    if (scannerState === 'verifying' || scannerState === 'success') return;
    setScannerState('verifying');

    // 📸 Capture live selfie snapshot directly from active video stream
    let snapshotBase64: string | undefined = undefined;
    try {
      const videoEl = document.querySelector('#attendance-scanner-reader video') as HTMLVideoElement;
      if (videoEl && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = Math.round((videoEl.videoHeight / videoEl.videoWidth) * 320);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
          snapshotBase64 = canvas.toDataURL('image/jpeg', 0.65);
        }
      }
    } catch (snapErr) {
      console.warn('Snapshot capture warning:', snapErr);
    }

    // Stop camera immediately
    await stopScanner();

    // 🛡️ Perform 100% Offline Cryptographic Verification
    try {
      const verifyResult: AttendanceVerificationResult = await attendanceCryptoService.verifyRollingOTP(
        decodedText,
        effectiveShopId
      );

      if (!verifyResult.valid || !verifyResult.token) {
        setScannerState('error');
        setErrorMessage(verifyResult.reason || 'فشل التحقق من صلاحية الباركود اللحظي.');
        return;
      }

      // Record verified attendance
      const record = await attendanceCryptoService.recordOfflineAttendance(
        {
          uid: profile?.uid || 'offline_cashier',
          name: profile?.displayName || profile?.name || 'موظف المحل',
          role: profile?.role || 'employee'
        },
        {
          id: effectiveShopId,
          name: effectiveShopName
        },
        verifyResult.token,
        snapshotBase64
      );

      setSuccessRecord(record);
      setScannerState('success');
      onSuccess?.(record);

    } catch (verErr: any) {
      console.error('Attendance processing error:', verErr);
      setScannerState('error');
      setErrorMessage(verErr?.message || 'حدث خطأ أثناء معالجة بيانات الحضور المشفرة.');
    }
  };

  // Switch between front and back camera
  const handleToggleFacingMode = async () => {
    const nextFacing = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    await startScanner(nextFacing);
  };

  useEffect(() => {
    if (isOpen) {
      startScanner(facingMode);
    } else {
      stopScanner();
      setScannerState('idle');
      setErrorMessage('');
      setSuccessRecord(null);
    }

    return () => {
      stopScanner();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[999990] flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-3 sm:p-4 overflow-y-auto rtl">
      <div className="relative w-full max-w-lg bg-gradient-to-b from-slate-900 via-navy-950 to-slate-950 border border-emerald-500/40 rounded-3xl shadow-[0_0_50px_rgba(16,185,129,0.2)] text-white overflow-hidden flex flex-col my-auto">
        
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shadow-md">
              <Camera size={22} />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white">
                تسجيل الحضور اليومي الذاتي
              </h2>
              <p className="text-[11px] text-slate-400">
                مسح الباركود اللحظي المتغير (Rolling OTP) من شاشة المحل
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {hasMultipleCameras && scannerState === 'scanning' && (
              <button
                onClick={handleToggleFacingMode}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all border border-slate-700 cursor-pointer"
                title="تبديل الكاميرا (أمامية / خلفية)"
              >
                <SwitchCamera size={16} />
              </button>
            )}

            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-all border border-slate-700 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-6 flex flex-col items-center justify-center">

          {/* STATE 1: Live Scanning View */}
          {scannerState === 'scanning' && (
            <div className="w-full flex flex-col items-center">
              <div className="w-full mb-3 px-3.5 py-2 rounded-2xl bg-emerald-950/50 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck size={14} className="text-emerald-400" />
                  كاميرا حية مباشرة (حظر المعرض نهائياً)
                </span>
                <span className="text-[10px] bg-emerald-500/20 px-2 py-0.5 rounded-full border border-emerald-500/30 font-mono">
                  أوفلاين 100%
                </span>
              </div>

              {/* Video Reader Element */}
              <div className="relative w-full aspect-square max-w-[320px] rounded-3xl overflow-hidden border-2 border-emerald-500/50 bg-black shadow-2xl flex items-center justify-center">
                <div id="attendance-scanner-reader" className="w-full h-full" />

                {/* Scanning Frame Overlay */}
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div className="w-52 h-52 border-2 border-dashed border-emerald-400 rounded-2xl relative animate-pulse shadow-[0_0_15px_rgba(16,185,129,0.3)]">
                    {/* Corner Reticles */}
                    <div className="absolute -top-1 -left-1 w-5 h-5 border-t-4 border-l-4 border-emerald-400 rounded-tl-lg" />
                    <div className="absolute -top-1 -right-1 w-5 h-5 border-t-4 border-r-4 border-emerald-400 rounded-tr-lg" />
                    <div className="absolute -bottom-1 -left-1 w-5 h-5 border-b-4 border-l-4 border-emerald-400 rounded-bl-lg" />
                    <div className="absolute -bottom-1 -right-1 w-5 h-5 border-b-4 border-r-4 border-emerald-400 rounded-br-lg" />
                  </div>
                </div>

                <div className="absolute bottom-3 inset-x-0 text-center pointer-events-none">
                  <span className="px-3 py-1 rounded-full bg-slate-950/80 text-[10px] font-black text-emerald-300 border border-emerald-500/30 backdrop-blur-sm">
                    وجّه الكاميرا نحو باركود كمبيوتر المحل
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-slate-400 mt-4 text-center max-w-sm">
                سيتم فك التشفير الرقمي والتقاط لقطة حضور حية في أجزاء من الثانية دون الحاجة لأي اتصال بالإنترنت.
              </p>
            </div>
          )}

          {/* STATE 2: Verifying Cryptographic Signature */}
          {scannerState === 'verifying' && (
            <div className="py-12 flex flex-col items-center justify-center text-center">
              <div className="w-20 h-20 rounded-full bg-emerald-500/20 border-2 border-emerald-500/50 flex items-center justify-center text-emerald-400 mb-5 relative">
                <RefreshCw size={36} className="animate-spin" />
                <Sparkles size={16} className="text-yellow-400 absolute top-2 right-2 animate-bounce" />
              </div>
              <h3 className="text-base font-black text-white mb-1">
                جاري التحقق الرقمي وفك التوقيع الأوفلاين...
              </h3>
              <p className="text-xs text-slate-400 font-mono">
                HMAC_SHA256 :: LATENCY_CHECK_WINDOW
              </p>
            </div>
          )}

          {/* STATE 3: Success Screen */}
          {scannerState === 'success' && successRecord && (
            <div className="py-6 flex flex-col items-center text-center w-full animate-fadeIn">
              <div className="w-20 h-20 rounded-full bg-emerald-500/20 border-2 border-emerald-500 text-emerald-400 flex items-center justify-center mb-4 shadow-[0_0_30px_rgba(16,185,129,0.3)]">
                <CheckCircle2 size={44} />
              </div>

              <h3 className="text-lg font-black text-emerald-400 mb-1">
                ✅ تم إثبات حضورك بنجاح!
              </h3>
              <p className="text-xs text-slate-300 mb-4">
                الساعة <b className="text-white font-mono text-sm">{successRecord.checkInTime}</b> • {successRecord.date}
              </p>

              {/* Employee & Selfie Confirmation Card */}
              <div className="w-full bg-slate-900/80 border border-emerald-500/30 rounded-2xl p-4 flex items-center gap-4 text-right mb-5 shadow-lg">
                {successRecord.selfieSnapshot ? (
                  <img 
                    src={successRecord.selfieSnapshot} 
                    alt="Selfie" 
                    className="w-16 h-16 rounded-xl object-cover border-2 border-emerald-400 shadow-md"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-emerald-400 font-black text-xl">
                    {successRecord.userName.charAt(0)}
                  </div>
                )}
                <div className="flex-1">
                  <p className="text-sm font-black text-white">{successRecord.userName}</p>
                  <p className="text-xs text-slate-400">{effectiveShopName}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      الوردية: نشطة وموثقة
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      #{successRecord.tokenNonce}
                    </span>
                  </div>
                </div>
              </div>

              <div className="w-full px-4 py-2.5 rounded-xl bg-emerald-950/60 border border-emerald-500/30 text-emerald-300 text-xs font-bold text-center mb-5">
                🔒 تم قفل زر الحضور لليوم وحفظ الختم الرقمي محلياً بنجاح.
              </div>

              <button
                onClick={onClose}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-sm shadow-lg shadow-emerald-500/20 active:scale-95 transition-all cursor-pointer"
              >
                متابعة وبدء العمل
              </button>
            </div>
          )}

          {/* STATE 4: Verification Error Screen */}
          {scannerState === 'error' && (
            <div className="py-6 flex flex-col items-center text-center w-full">
              <div className="w-16 h-16 rounded-full bg-rose-500/20 border-2 border-rose-500/40 text-rose-400 flex items-center justify-center mb-4">
                <AlertTriangle size={36} />
              </div>

              <h3 className="text-base font-black text-rose-400 mb-2">
                فشل التحقق من الحضور
              </h3>
              
              <div className="w-full p-4 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-rose-200 text-xs text-right leading-relaxed mb-6">
                {errorMessage || 'تعذر التحقق من الباركود. يرجى إعادة المحاولة من شاشة كمبيوتر المحل مباشرة.'}
              </div>

              <div className="flex items-center gap-3 w-full">
                <button
                  onClick={() => startScanner(facingMode)}
                  className="flex-1 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md"
                >
                  <RefreshCw size={15} />
                  <span>إعادة المحاولة والمسح</span>
                </button>
                <button
                  onClick={onClose}
                  className="px-5 py-3 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-all cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </div>
          )}

        </div>

      </div>
    </div>
  );
};

export default WorkerAttendanceScannerModal;

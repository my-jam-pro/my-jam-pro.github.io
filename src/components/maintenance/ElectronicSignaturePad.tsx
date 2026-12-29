import React, { useRef, useState, useEffect, useCallback } from 'react';
import { PenTool, Eraser, CheckCircle2, RotateCcw, Maximize2, X } from 'lucide-react';

interface ElectronicSignaturePadProps {
  label: string;
  subtitle?: string;
  value?: string;
  onChange: (signatureDataUrl: string) => void;
  signedAt?: any;
  badgeColor?: 'indigo' | 'emerald' | 'amber';
  required?: boolean;
  compact?: boolean;
}

export const ElectronicSignaturePad: React.FC<ElectronicSignaturePadProps> = ({
  label,
  subtitle = 'وقّع بإصبعك على شاشة الهاتف أو بالماوس داخل المربع أدناه',
  value = '',
  onChange,
  signedAt,
  badgeColor = 'indigo',
  required = false,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fullScreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasStrokes, setHasStrokes] = useState(false);
  const [isEditingExisting, setIsEditingExisting] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);

  const initCanvas = useCallback((canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = rect.width > 0 ? rect.width : 340;
    const height = rect.height > 0 ? rect.height : compact ? 120 : 145;

    canvas.width = width * dpr;
    canvas.height = height * dpr;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      // Clean white background for crisp image export and receipt printing
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);

      // Subtle baseline guide line
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(20, height - 28);
      ctx.lineTo(width - 20, height - 28);
      ctx.stroke();
      ctx.setLineDash([]);

      // Signature pen style
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
  }, [compact]);

  useEffect(() => {
    if (!value || isEditingExisting) {
      const timer = setTimeout(() => {
        initCanvas(canvasRef.current);
      }, 40);
      return () => clearTimeout(timer);
    }
  }, [value, isEditingExisting, initCanvas]);

  useEffect(() => {
    if (isFullScreen) {
      const timer = setTimeout(() => {
        initCanvas(fullScreenCanvasRef.current);
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isFullScreen, initCanvas]);

  const getCoordinates = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
    targetCanvas: HTMLCanvasElement
  ) => {
    const rect = targetCanvas.getBoundingClientRect();
    if ('touches' in e) {
      const touch = e.touches[0] || e.changedTouches[0];
      return {
        x: touch.clientX - rect.left,
        y: touch.clientY - rect.top,
      };
    } else {
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    }
  };

  const exportSignatureDataUrl = (sourceCanvas: HTMLCanvasElement) => {
    // Export to a compact standardized offscreen canvas (360x140) so Firestore payload stays < 8KB
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 360;
    exportCanvas.height = 140;
    const exportCtx = exportCanvas.getContext('2d');
    if (exportCtx) {
      exportCtx.fillStyle = '#ffffff';
      exportCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
      exportCtx.drawImage(sourceCanvas, 0, 0, exportCanvas.width, exportCanvas.height);
      return exportCanvas.toDataURL('image/png');
    }
    return sourceCanvas.toDataURL('image/png');
  };

  const handleStart = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
    targetCanvas: HTMLCanvasElement | null
  ) => {
    if (!targetCanvas) return;
    if ('touches' in e && e.cancelable) {
      e.preventDefault();
    }
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;

    const coords = getCoordinates(e, targetCanvas);
    setIsDrawing(true);
    setHasStrokes(true);
    lastPosRef.current = coords;

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(coords.x, coords.y);
    ctx.lineTo(coords.x + 0.1, coords.y + 0.1);
    ctx.stroke();
  };

  const handleMove = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
    targetCanvas: HTMLCanvasElement | null
  ) => {
    if (!isDrawing || !targetCanvas) return;
    if ('touches' in e && e.cancelable) {
      e.preventDefault();
    }
    const ctx = targetCanvas.getContext('2d');
    if (!ctx || !lastPosRef.current) return;

    const coords = getCoordinates(e, targetCanvas);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(lastPosRef.current.x, lastPosRef.current.y);
    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();

    lastPosRef.current = coords;
  };

  const handleEnd = (targetCanvas: HTMLCanvasElement | null, autoCommit = true) => {
    if (!isDrawing || !targetCanvas) return;
    setIsDrawing(false);
    lastPosRef.current = null;

    if (autoCommit) {
      const dataUrl = exportSignatureDataUrl(targetCanvas);
      onChange(dataUrl);
    }
  };

  const handleClear = (targetCanvas: HTMLCanvasElement | null) => {
    setHasStrokes(false);
    initCanvas(targetCanvas);
    if (!isFullScreen) {
      onChange('');
    }
  };

  const handleConfirmFullScreen = () => {
    if (fullScreenCanvasRef.current && hasStrokes) {
      const dataUrl = exportSignatureDataUrl(fullScreenCanvasRef.current);
      onChange(dataUrl);
      setIsEditingExisting(false);
    }
    setIsFullScreen(false);
  };

  const formatSignedTime = (ts: any) => {
    if (!ts) return '';
    try {
      const d = ts?.seconds ? new Date(ts.seconds * 1000) : new Date(ts);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleString('ar-YE', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const themeClasses = {
    indigo: {
      border: 'border-indigo-500/30',
      bg: 'bg-indigo-500/5',
      headerText: 'text-indigo-400',
      badgeBg: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
    },
    emerald: {
      border: 'border-emerald-500/30',
      bg: 'bg-emerald-500/5',
      headerText: 'text-emerald-400',
      badgeBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
    },
    amber: {
      border: 'border-amber-500/30',
      bg: 'bg-amber-500/5',
      headerText: 'text-amber-400',
      badgeBg: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
    },
  }[badgeColor];

  return (
    <div className={`rounded-2xl border ${themeClasses.border} ${themeClasses.bg} p-3.5 transition-all`}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <div className={`p-1.5 rounded-lg border ${themeClasses.badgeBg}`}>
            <PenTool className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className={`text-xs font-black ${themeClasses.headerText}`}>
                {label}
              </span>
              {required && (
                <span className="text-[10px] font-bold text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded-md border border-rose-500/20">
                  مطلوب
                </span>
              )}
              {value && (
                <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-400 bg-emerald-500/15 px-2 py-0.5 rounded-md border border-emerald-500/30">
                  <CheckCircle2 className="w-3 h-3" />
                  تم التوقيع
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setHasStrokes(false);
              setIsFullScreen(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
            title="تكبير شاشة التوقيع للعميل"
          >
            <Maximize2 className="w-3.5 h-3.5 text-indigo-400" />
            <span>ملء الشاشة للتوقيع</span>
          </button>

          {(value || hasStrokes) && (
            <button
              type="button"
              onClick={() => {
                setIsEditingExisting(true);
                handleClear(canvasRef.current);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>مسح وإعادة</span>
            </button>
          )}
        </div>
      </div>

      {/* Saved Signature Preview OR Interactive Canvas */}
      {value && !isEditingExisting ? (
        <div className="relative rounded-xl overflow-hidden border-2 border-emerald-500/40 bg-white p-2 flex flex-col items-center justify-center shadow-inner">
          <img
            src={value}
            alt={label}
            className="max-h-28 w-auto object-contain select-none"
          />
          <div className="w-full flex items-center justify-between px-2 pt-1.5 mt-1 border-t border-slate-100 text-[10px] font-bold text-slate-500">
            <span className="text-emerald-600 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              التوقيع الإلكتروني محفوظ ومرتبط بملف الصيانة
            </span>
            {signedAt && <span>{formatSignedTime(signedAt)}</span>}
          </div>
        </div>
      ) : (
        <div className="relative rounded-xl overflow-hidden border-2 border-dashed border-slate-600 hover:border-indigo-400 bg-white shadow-inner select-none">
          <canvas
            ref={canvasRef}
            style={{ touchAction: 'none' }}
            className={`w-full ${compact ? 'h-[120px]' : 'h-[145px]'} cursor-crosshair block touch-none`}
            onMouseDown={(e) => handleStart(e, canvasRef.current)}
            onMouseMove={(e) => handleMove(e, canvasRef.current)}
            onMouseUp={() => handleEnd(canvasRef.current, true)}
            onMouseLeave={() => handleEnd(canvasRef.current, true)}
            onTouchStart={(e) => handleStart(e, canvasRef.current)}
            onTouchMove={(e) => handleMove(e, canvasRef.current)}
            onTouchEnd={() => handleEnd(canvasRef.current, true)}
          />
          {!hasStrokes && !value && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-400/80">
              <PenTool className="w-5 h-5 mb-1 opacity-50" />
              <span className="text-xs font-bold">وقّع هنا بإصبعك على الشاشة</span>
            </div>
          )}
        </div>
      )}

      {/* Full-Screen Mobile Signing Modal for Customer Handover */}
      {isFullScreen && (
        <div className="fixed inset-0 z-[200] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-lg p-5 shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  <PenTool className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-base font-black text-white">{label}</h4>
                  <p className="text-xs text-slate-400">
                    يرجى من العميل التوقيع بإصبعه داخل المساحة البيضاء أدناه
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsFullScreen(false)}
                className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative rounded-2xl overflow-hidden border-2 border-indigo-500 bg-white shadow-inner mb-4">
              <canvas
                ref={fullScreenCanvasRef}
                style={{ touchAction: 'none' }}
                className="w-full h-[220px] cursor-crosshair block touch-none"
                onMouseDown={(e) => handleStart(e, fullScreenCanvasRef.current)}
                onMouseMove={(e) => handleMove(e, fullScreenCanvasRef.current)}
                onMouseUp={() => handleEnd(fullScreenCanvasRef.current, false)}
                onMouseLeave={() => handleEnd(fullScreenCanvasRef.current, false)}
                onTouchStart={(e) => handleStart(e, fullScreenCanvasRef.current)}
                onTouchMove={(e) => handleMove(e, fullScreenCanvasRef.current)}
                onTouchEnd={() => handleEnd(fullScreenCanvasRef.current, false)}
              />
              {!hasStrokes && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-slate-400">
                  <PenTool className="w-7 h-7 mb-1.5 opacity-40" />
                  <span className="text-sm font-black">مساحة توقيع العميل</span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handleClear(fullScreenCanvasRef.current)}
                className="flex-1 py-3 px-4 rounded-xl font-bold text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center justify-center gap-1.5"
              >
                <Eraser className="w-4 h-4 text-rose-400" />
                <span>مسح التوقيع</span>
              </button>
              <button
                type="button"
                onClick={handleConfirmFullScreen}
                disabled={!hasStrokes}
                className="flex-[2] py-3 px-4 rounded-xl font-black text-xs bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>اعتماد وحفظ التوقيع</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

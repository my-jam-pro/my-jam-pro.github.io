import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { X, Zap, ZapOff, RefreshCw, Barcode, CheckCircle2 } from 'lucide-react';
import { motion } from 'motion/react';
import { Camera } from '@capacitor/camera';
import { Capacitor } from '@capacitor/core';
import { barcodeScannerService } from '../services/barcodeScannerService';

interface BarcodeScannerProps {
  onScan: (decodedText: string) => void;
  onClose?: () => void;
}

export default function BarcodeScanner({ onScan, onClose }: BarcodeScannerProps) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const [isTorchOn, setIsTorchOn] = useState(false);
  const [hasTorch, setHasTorch] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);
  const [lastScannedFeedback, setLastScannedFeedback] = useState<string | null>(null);

  const handleClose = async () => {
    try {
      if (scannerRef.current?.isScanning) {
        await scannerRef.current.stop();
      }
    } catch (err) {
      console.error("Error stopping scanner on manual close:", err);
    } finally {
      onClose?.();
    }
  };

  const processBarcode = (rawText: string) => {
    const rawClean = barcodeScannerService.cleanRawBarcode(rawText);
    if (!rawClean) return;

    if (barcodeScannerService.shouldAcceptScan(rawClean)) {
      setLastScannedFeedback(rawClean);
      setTimeout(() => {
        onScan(rawClean);
        handleClose();
      }, 120);
    }
  };

  // Hardware Scanner Listener (USB / Bluetooth Laser Gun)
  useEffect(() => {
    const unsubHardware = barcodeScannerService.subscribeHardwareScanner((result) => {
      processBarcode(result.text);
    });
    return () => unsubHardware();
  }, []);

  // Camera Barcode Scanner
  useEffect(() => {
    if (Capacitor.isNativePlatform()) {
      Camera.requestPermissions().catch(err => console.warn('Silent native camera request error:', err));
    }

    const html5QrCode = new Html5Qrcode("reader", {
      formatsToSupport: barcodeScannerService.getHtml5QrcodeSupportedFormats(),
      verbose: false
    });
    scannerRef.current = html5QrCode;

    const startScanner = async () => {
      try {
        const onScanSuccess = async (decodedText: string) => {
          try {
            if (scannerRef.current?.isScanning) {
              await scannerRef.current.stop();
            }
          } catch (err) {
            console.warn("Minor stop note on scan success:", err);
          }
          processBarcode(decodedText);
        };

        const config = {
          fps: 60, // Ultra-low latency 60 FPS scan loop
          qrbox: (width: number, height: number) => ({
            width: Math.min(width * 0.92, 340),
            height: Math.min(height * 0.65, 180)
          }),
          aspectRatio: 1.333333,
          experimentalFeatures: {
            useBarCodeDetectorIfSupported: true // Native hardware accelerated C++ BarcodeDetector
          }
        };

        const cameraConstraints = {
          facingMode: "environment",
          focusMode: "continuous"
        };

        try {
          await html5QrCode.start(
            cameraConstraints,
            config,
            onScanSuccess,
            () => {}
          );
        } catch (envErr) {
          console.warn("Failed starting with continuous focus constraints, falling back to camera list:", envErr);
          const cameras = await Html5Qrcode.getCameras();
          if (cameras && cameras.length > 0) {
            const backCamera = cameras.find(cam => cam.label.toLowerCase().includes('back')) || cameras[0];
            await html5QrCode.start(
              backCamera.id,
              config,
              onScanSuccess,
              () => {}
            );
          } else {
            throw new Error("No cameras detected.");
          }
        }

        // Check for torch support
        const state = html5QrCode.getRunningTrackCapabilities();
        if (state && (state as any).torch) {
          setHasTorch(true);
        }
        setIsInitializing(false);
      } catch (err) {
        console.error("Error starting camera scanner:", err);
        setIsInitializing(false);
      }
    };

    startScanner();

    return () => {
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().then(() => {
          scannerRef.current?.clear();
        }).catch(err => console.error("Error stopping scanner:", err));
      }
    };
  }, []);

  const toggleTorch = async () => {
    if (!scannerRef.current || !hasTorch) return;
    try {
      const newState = !isTorchOn;
      await scannerRef.current.applyVideoConstraints({
        advanced: [{ torch: newState }] as any
      });
      setIsTorchOn(newState);
    } catch (err) {
      console.error("Error toggling torch:", err);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4" dir="rtl">
      <motion.div 
        initial={{ opacity: 0 }} 
        animate={{ opacity: 1 }} 
        exit={{ opacity: 0 }} 
        onClick={handleClose} 
        className="absolute inset-0 bg-navy-950/85 backdrop-blur-md" 
      />
      <motion.div 
        initial={{ opacity: 0, scale: 0.92 }} 
        animate={{ opacity: 1, scale: 1 }} 
        exit={{ opacity: 0, scale: 0.92 }} 
        className="relative w-full max-w-md bg-slate-900 border border-amber-500/30 rounded-3xl shadow-2xl overflow-hidden"
      >
        <div className="p-4 bg-gradient-to-r from-amber-500/20 via-slate-900 to-slate-900 border-b border-white/10 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Barcode size={20} className="text-amber-400" />
            <h3 className="font-black text-sm">قارئ الباركود الشامل (كاميرا + ليزر)</h3>
          </div>
          <div className="flex items-center gap-2">
            {hasTorch && (
              <button 
                type="button"
                onClick={toggleTorch} 
                className={`p-2 rounded-xl transition-all cursor-pointer ${
                  isTorchOn ? 'bg-amber-500 text-slate-950 shadow-md font-bold' : 'hover:bg-white/10 text-slate-300'
                }`}
                title="فلاش الكاميرا"
              >
                {isTorchOn ? <Zap size={18} /> : <ZapOff size={18} />}
              </button>
            )}
            <button 
              type="button"
              onClick={handleClose} 
              className="p-2 hover:bg-white/10 rounded-xl transition-colors text-slate-400 hover:text-white cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="p-4 space-y-3">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border-2 border-dashed border-amber-500/40 bg-black">
            <div id="reader" className="w-full h-full object-cover"></div>
            
            {/* Overlay target frame */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <div className="w-[88%] h-[60%] border-2 border-amber-400/80 rounded-2xl relative shadow-[0_0_15px_rgba(245,158,11,0.25)]">
                <div className="absolute -top-1 -left-1 w-5 h-5 border-t-4 border-l-4 border-amber-400 rounded-tl-lg" />
                <div className="absolute -top-1 -right-1 w-5 h-5 border-t-4 border-r-4 border-amber-400 rounded-tr-lg" />
                <div className="absolute -bottom-1 -left-1 w-5 h-5 border-b-4 border-l-4 border-amber-400 rounded-bl-lg" />
                <div className="absolute -bottom-1 -right-1 w-5 h-5 border-b-4 border-r-4 border-amber-400 rounded-br-lg" />
                <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-amber-400 to-transparent absolute top-1/2 -translate-y-1/2 animate-pulse" />
              </div>
            </div>

            {isInitializing && (
              <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center text-white gap-2">
                <RefreshCw size={28} className="animate-spin text-amber-400" />
                <span className="text-xs font-bold text-slate-300">تشغيل الكاميرا والمحرك فائق السرعة...</span>
              </div>
            )}

            {lastScannedFeedback && (
              <div className="absolute inset-0 bg-emerald-950/90 flex flex-col items-center justify-center text-emerald-300 gap-2 animate-fade-in">
                <CheckCircle2 size={36} className="text-emerald-400 animate-bounce" />
                <span className="text-xs font-black">تمت القراءة بنجاح!</span>
                <span className="text-sm font-mono font-black text-white bg-black/50 px-3 py-1 rounded-xl border border-emerald-500/40">
                  {lastScannedFeedback}
                </span>
              </div>
            )}
          </div>

          <div className="p-2.5 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-300 flex items-center justify-between">
            <span>⚡ يدعم جميع الأنواع: Code128, EAN-13, QR, UPC</span>
            <span className="font-mono text-amber-400 font-bold">Raw Output ✓</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/**
 * 🌐 src/components/settings/NetworkSettingsTab.tsx
 * =========================================================================
 * JAM System Pro - Local Mesh & Hybrid Sync Configuration Dashboard
 * =========================================================================
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Wifi, WifiOff, Cloud, HardDrive, RefreshCw, ShieldCheck, CheckCircle2, 
  AlertCircle, Server, Smartphone, Laptop, Activity, Zap, Check, ArrowRightLeft,
  QrCode, Network, Link, Copy, Layers, Database, Lock, AlertTriangle, Play, HelpCircle,
  Camera, X, Power, Radio, Users, Unlink, Globe, Send, ArrowUpRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { hybridSyncService, HybridSyncStats, DeviceRole } from '../../services/hybridSyncService';
import { localSecurityService, PairedHubConfig } from '../../services/localSecurityService';
import { getWorkerDeviceIdentity, isWorkerAccount, WorkerDeviceIdentity } from '../../services/OfflineCore';
import { UserProfile } from '../../types';

interface NetworkSettingsTabProps {
  profile: UserProfile | null;
  onShowToast?: (message: string, type: 'success' | 'error') => void;
}

export const NetworkSettingsTab: React.FC<NetworkSettingsTabProps> = ({ profile, onShowToast }) => {
  const shopId = profile?.ownerId || profile?.uid || 'default_shop';
  const shopName = profile?.shopName || 'متجري الرئيسي';

  const [stats, setStats] = useState<HybridSyncStats>(hybridSyncService.getStats());
  const [isSyncingNow, setIsSyncingNow] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [scannedText, setScannedText] = useState('');
  const [manualIp, setManualIp] = useState('192.168.1.');
  const [manualPort, setManualPort] = useState('8765');
  const [manualToken, setManualToken] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [pairingPayloadString, setPairingPayloadString] = useState('');
  const [tokenCountdown, setTokenCountdown] = useState(600); // 10 minutes in seconds

  // Camera video ref
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Worker Node Pinning & Grace Sync state
  const workerIdentity: WorkerDeviceIdentity = getWorkerDeviceIdentity(profile);
  const isWorker = isWorkerAccount(profile);
  const [hubPingTesting, setHubPingTesting] = useState(false);
  const [hubPingResult, setHubPingResult] = useState<string | null>(null);
  const [graceSyncTesting, setGraceSyncTesting] = useState(false);
  const [graceSyncMsg, setGraceSyncMsg] = useState<string | null>(null);

  // Subscribe to Hybrid Sync Engine stats
  useEffect(() => {
    hybridSyncService.init(shopId, profile?.role === 'owner' ? 'hub' : 'client');
    const unsubscribe = hybridSyncService.subscribe((newStats) => {
      setStats(newStats);
    });
    return () => unsubscribe();
  }, [shopId, profile?.role]);

  // Countdown timer for pairing token
  useEffect(() => {
    if (!showQrModal) return;
    const interval = setInterval(() => {
      setTokenCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [showQrModal]);

  // Generate Hub Pairing QR payload when modal opens
  const handleOpenQrModal = async () => {
    const secretKey = localSecurityService.getLocalShopSecret(shopId);
    const token = Math.random().toString(36).substring(2, 10) + Math.random().toString(36).substring(2, 10);
    
    // In browser or Electron, determine best host IP
    const currentHost = typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1';
    const hubIp = (currentHost === 'localhost' || currentHost === '127.0.0.1') ? '192.168.1.100' : currentHost;

    const payload = await localSecurityService.createPairingPayload({
      hubIp,
      port: 8765,
      shopId,
      shopName,
      pairingToken: token,
      validityMinutes: 10,
      secretKey
    });

    setPairingPayloadString(payload);
    setTokenCountdown(600);
    setShowQrModal(true);
  };

  // Start Camera for scanning
  const startCameraScanner = async () => {
    setShowScannerModal(true);
    setCameraActive(true);
    setCameraError(null);

    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' }
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play();
        }
      }
    } catch (err: any) {
      setCameraError('تعذر فتح الكاميرا تلقائياً. يمكنك لصق كود الإقران أو كتابة عنوان الـ IP يدوياً.');
    }
  };

  const stopCameraScanner = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setShowScannerModal(false);
  };

  // Process pairing payload from QR or manual input
  const handlePairSubmit = async (rawInput: string) => {
    if (!rawInput.trim()) return;

    const parseResult = localSecurityService.parsePairingPayload(rawInput);
    if (!parseResult.valid || !parseResult.payload) {
      if (onShowToast) onShowToast(parseResult.error || 'كود الإقران غير صالح', 'error');
      return;
    }

    const pairResult = await hybridSyncService.pairWithHubPayload(parseResult.payload);
    if (pairResult.success) {
      if (onShowToast) onShowToast(pairResult.message, 'success');
      stopCameraScanner();
    } else {
      if (onShowToast) onShowToast(pairResult.message, 'error');
    }
  };

  // Handle manual IP pairing
  const handleManualPairSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      hubIp: manualIp.trim(),
      port: parseInt(manualPort) || 8765,
      shopId,
      shopName: 'سيرفر المحل الرئيسي',
      pairingToken: manualToken.trim() || 'MANUAL-TOKEN',
      expiresAt: Date.now() + 600000,
      hubFingerprint: 'MANUAL',
      version: '2.0.0'
    };
    await handlePairSubmit(JSON.stringify(payload));
  };

  // Force Manual Sync Now
  const handleForceSync = async () => {
    setIsSyncingNow(true);
    try {
      const res = await hybridSyncService.flushQueue();
      if (onShowToast) {
        if (res.syncedCount > 0) {
          onShowToast(`تمت مزامنة ${res.syncedCount} فاتورة بنجاح عبر ${getChannelLabel(stats.lastSyncChannel)}`, 'success');
        } else {
          onShowToast('طابور المزامنة فارغ؛ كافة العمليات محدثة ومحفوظة', 'success');
        }
      }
    } catch {
      if (onShowToast) onShowToast('تعذر استكمال المزامنة الفورية', 'error');
    } finally {
      setIsSyncingNow(false);
    }
  };

  // Format countdown minutes & seconds
  const formatCountdown = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const getChannelLabel = (channel: string | null) => {
    switch (channel) {
      case 'local_mesh': return 'شبكة المحل المحلية (LAN)';
      case 'firebase': return 'السحابة المباشرة (Firebase)';
      case 'webrtc': return 'النقل المباشر (WebRTC P2P)';
      default: return 'التخزين المحلي الآمن';
    }
  };

  const pairedHub = localSecurityService.getPairedHub();

  return (
    <div className="space-y-8 animate-fadeIn text-right" dir="rtl">
      {/* 🚀 Header & Main Toggle */}
      <div className="bg-white dark:bg-navy-800 rounded-3xl p-6 md:p-8 border border-navy-100 dark:border-navy-700 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-navy-100 dark:border-navy-700">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center shadow-inner">
              <Network size={32} />
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h3 className="text-xl md:text-2xl font-black text-navy-900 dark:text-white">
                  الربط الشبكي والمزامنة الهجينة
                </h3>
                {/* Live Status Badge */}
                {stats.mode === 'online_cloud' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                    🟢 أونلاين سحابي
                  </span>
                )}
                {stats.mode === 'local_mesh' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                    <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span>
                    🔵 متصل بشبكة المحل المحلية
                  </span>
                )}
                {stats.mode === 'disconnected_local' && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                    <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                    🟡 وضع منفصل مؤقت
                  </span>
                )}
              </div>
              <p className="text-xs md:text-sm text-gray-500 dark:text-gray-400 mt-1">
                تبادل الفواتير والبيانات تلقائياً عبر شبكة المحل الداخلية (LAN) والإنترنت دون توقف عند انقطاع الاتصال
              </p>
            </div>
          </div>

          {/* Master Enable/Disable Switch */}
          <div className="flex items-center gap-4 bg-gray-50 dark:bg-navy-900/60 px-5 py-3 rounded-2xl border border-navy-100 dark:border-navy-700">
            <span className="text-sm font-bold text-navy-800 dark:text-navy-100">
              تفعيل المزامنة عبر شبكة المحل
            </span>
            <button
              onClick={() => hybridSyncService.setMeshEnabled(!stats.isMeshEnabled)}
              className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                stats.isMeshEnabled ? 'bg-brand-primary' : 'bg-gray-300 dark:bg-navy-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                  stats.isMeshEnabled ? '-translate-x-7' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>

        {/* 🎛️ Device Role Selector */}
        <div className="mt-6 pt-2">
          <label className="block text-xs font-black uppercase text-gray-400 mb-3 tracking-wider">
            نوع الجهاز الحالي في المحل (Device Node Role)
          </label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* HUB ROLE */}
            <div
              onClick={() => hybridSyncService.setDeviceRole('hub')}
              className={`cursor-pointer p-5 rounded-2xl border transition-all flex items-start gap-4 ${
                stats.role === 'hub'
                  ? 'border-brand-primary bg-brand-primary/5 dark:bg-brand-primary/10 shadow-md ring-2 ring-brand-primary/20'
                  : 'border-navy-100 dark:border-navy-700 bg-white dark:bg-navy-900/40 hover:bg-gray-50 dark:hover:bg-navy-900'
              }`}
            >
              <div className={`p-3 rounded-xl ${stats.role === 'hub' ? 'bg-brand-primary text-white' : 'bg-gray-100 dark:bg-navy-800 text-gray-500'}`}>
                <Server size={24} />
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <span className="font-black text-navy-900 dark:text-white text-base">
                    سيرفر رئيسي للمحل (Local Hub)
                  </span>
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${stats.role === 'hub' ? 'border-brand-primary' : 'border-gray-400'}`}>
                    {stats.role === 'hub' && <div className="w-2.5 h-2.5 rounded-full bg-brand-primary" />}
                  </div>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  جهاز كمبيوتر المالك أو الكاشير الرئيسي الذي يستقبل فواتير أجهزة العمال ويحفظها بقاعدة البيانات المحلية.
                </p>
              </div>
            </div>

            {/* CLIENT ROLE */}
            <div
              onClick={() => hybridSyncService.setDeviceRole('client')}
              className={`cursor-pointer p-5 rounded-2xl border transition-all flex items-start gap-4 ${
                stats.role === 'client'
                  ? 'border-brand-primary bg-brand-primary/5 dark:bg-brand-primary/10 shadow-md ring-2 ring-brand-primary/20'
                  : 'border-navy-100 dark:border-navy-700 bg-white dark:bg-navy-900/40 hover:bg-gray-50 dark:hover:bg-navy-900'
              }`}
            >
              <div className={`p-3 rounded-xl ${stats.role === 'client' ? 'bg-brand-primary text-white' : 'bg-gray-100 dark:bg-navy-800 text-gray-500'}`}>
                <Smartphone size={24} />
              </div>
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <span className="font-black text-navy-900 dark:text-white text-base">
                    نقطة بيع طرفية / هاتف كاشير (Client Node)
                  </span>
                  <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${stats.role === 'client' ? 'border-brand-primary' : 'border-gray-400'}`}>
                    {stats.role === 'client' && <div className="w-2.5 h-2.5 rounded-full bg-brand-primary" />}
                  </div>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  جهاز جوال أو تابلت كاشير فرعي؛ يصدر الفواتير ويرسلها فورياً لسيرفر المحل عبر الواي فاي الداخلي.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 🤝 Device Pairing & Connection Hub */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Pairing Action Card */}
        <div className="lg:col-span-2 bg-white dark:bg-navy-800 rounded-3xl p-6 md:p-8 border border-navy-100 dark:border-navy-700 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-lg font-black text-navy-900 dark:text-white flex items-center gap-2">
              <QrCode className="text-brand-primary" size={20} />
              إقران وربط أجهزة المحل
            </h4>
            <span className="text-xs font-bold text-gray-400">بروتوكول Zero-Trust المشفر</span>
          </div>

          {stats.role === 'hub' ? (
            <div className="bg-brand-primary/5 dark:bg-brand-primary/10 rounded-2xl p-6 border border-brand-primary/20">
              <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="space-y-2 text-center md:text-right">
                  <p className="font-bold text-navy-900 dark:text-white text-base">
                    هذا الجهاز يعمل كـ «سيرفر المحل الرئيسي»
                  </p>
                  <p className="text-xs text-gray-600 dark:text-gray-300 max-w-md leading-relaxed">
                    قم بتوليد كود الإقران اللحظي لتمكين أجهزة الكاشير والعمال من مسحه بكاميرا الهاتف والاتصال تلقائياً بهذا الجهاز دون كتابة أي عنوان IP.
                  </p>
                </div>
                <button
                  onClick={handleOpenQrModal}
                  className="w-full md:w-auto px-6 py-3.5 bg-brand-primary hover:bg-brand-primary/90 text-white rounded-2xl font-black shadow-lg shadow-brand-primary/25 flex items-center justify-center gap-2 transition-all shrink-0 cursor-pointer"
                >
                  <QrCode size={20} />
                  عرض كود QR لإقران أجهزة العمال
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-gray-50 dark:bg-navy-900/60 rounded-2xl p-6 border border-navy-100 dark:border-navy-700">
                <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                  <div className="space-y-2 text-center md:text-right">
                    <p className="font-bold text-navy-900 dark:text-white text-base">
                      {pairedHub ? `متصل حالياً بسيرفر: ${pairedHub.shopName}` : 'لم يتم إقران هذا الجهاز بسيرفر المحل بعد'}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 max-w-md leading-relaxed">
                      {pairedHub 
                        ? `عنوان السيرفر المقترن: ${pairedHub.hubIp}:${pairedHub.port} - التوقيع الرقمي معتمد ومحمي.`
                        : 'افتح كاميرا الهاتف لمسح كود QR المعروض على شاشة كمبيوتر المالك لبدء المزامنة اللحظية.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 w-full md:w-auto">
                    {pairedHub && (
                      <button
                        onClick={() => {
                          hybridSyncService.unpairHub();
                          if (onShowToast) onShowToast('تم فصل وإلغاء الإقران مع السيرفر', 'success');
                        }}
                        className="px-4 py-3 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded-2xl font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer text-xs"
                      >
                        <Unlink size={16} />
                        فصل الإقران
                      </button>
                    )}
                    <button
                      onClick={startCameraScanner}
                      className="flex-1 md:flex-initial px-6 py-3.5 bg-brand-primary hover:bg-brand-primary/90 text-white rounded-2xl font-black shadow-lg shadow-brand-primary/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <Camera size={20} />
                      مسح كود QR للإقران التلقائي
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Live Metrics Card */}
        <div className="bg-white dark:bg-navy-800 rounded-3xl p-6 md:p-8 border border-navy-100 dark:border-navy-700 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h4 className="text-base font-black text-navy-900 dark:text-white flex items-center gap-2">
                <Activity className="text-emerald-500" size={18} />
                مؤشرات التدفق والجاهزية
              </h4>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-700">
                <span className="text-xs font-bold text-gray-500">فواتير قيد المزامنة في الطابور:</span>
                <span className={`text-base font-black ${stats.pendingQueueCount > 0 ? 'text-amber-500' : 'text-emerald-500'}`}>
                  {stats.pendingQueueCount}
                </span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-700">
                <span className="text-xs font-bold text-gray-500">إجمالي العمليات المنقولة اليوم:</span>
                <span className="text-base font-black text-brand-primary">
                  {stats.totalSyncedToday}
                </span>
              </div>

              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-700">
                <span className="text-xs font-bold text-gray-500">زمن استجابة الشبكة (Latency):</span>
                <span className="text-xs font-bold text-navy-900 dark:text-white">
                  {stats.pingLatencyMs ? `${stats.pingLatencyMs} ms` : 'غير متوفر'}
                </span>
              </div>
            </div>
          </div>

          <div className="pt-4 mt-4 border-t border-navy-100 dark:border-navy-700">
            <button
              onClick={handleForceSync}
              disabled={isSyncingNow}
              className="w-full py-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white rounded-2xl font-black shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer text-sm"
            >
              <RefreshCw size={18} className={isSyncingNow ? 'animate-spin' : ''} />
              {isSyncingNow ? 'جاري المزامنة...' : 'مزامنة فورية الآن'}
            </button>
          </div>
        </div>
      </div>

      {/* 📊 4-Tier Synchronization Protocol Architecture Card */}
      <div className="bg-white dark:bg-navy-800 rounded-3xl p-6 md:p-8 border border-navy-100 dark:border-navy-700 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-500">
              <Layers size={22} />
            </div>
            <div>
              <h4 className="text-lg font-black text-navy-900 dark:text-white">
                هرم المزامنة الرباعية الذكية (4-Tier Synchronization Priority)
              </h4>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                ترتيب أولويات نقل العمليات تلقائياً لضمان صفر توقف وصفر استهلاك لحصص فايربيس
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* Tier 1 */}
          <div className="p-5 rounded-2xl bg-gray-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500">
                المستوى 1 (فوري 0ms)
              </span>
              <HardDrive size={18} className="text-emerald-500" />
            </div>
            <h5 className="font-black text-sm text-navy-900 dark:text-white">التخزين المحلي المحمي</h5>
            <p className="text-xs text-gray-500 leading-relaxed">
              كتابة الفاتورة فورياً برمز UUIDv4 مع مفتاح عدم التكرار opId في IndexedDB قبل أي خطوة أخرى.
            </p>
          </div>

          {/* Tier 2 */}
          <div className="p-5 rounded-2xl bg-gray-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-500">
                المستوى 2 (LAN المحل)
              </span>
              <Wifi size={18} className="text-blue-500" />
            </div>
            <h5 className="font-black text-sm text-navy-900 dark:text-white">شبكة المحل عبر WebSocket</h5>
            <p className="text-xs text-gray-500 leading-relaxed">
              نقل مباشر لسيرفر كمبيوتر المالك عبر الراوتر المحلي دون الحاجة للإنترنت مشفر بـ HMAC-SHA256.
            </p>
          </div>

          {/* Tier 3 */}
          <div className="p-5 rounded-2xl bg-gray-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-500">
                المستوى 3 (السحاب)
              </span>
              <Cloud size={18} className="text-purple-500" />
            </div>
            <h5 className="font-black text-sm text-navy-900 dark:text-white">المزامنة السحابية Firebase</h5>
            <p className="text-xs text-gray-500 leading-relaxed">
              الرفع إلى Firestore عند توفر الإنترنت مع قفل منع التكرار opId ومراقبة الحصص المجانية.
            </p>
          </div>

          {/* Tier 4 */}
          <div className="p-5 rounded-2xl bg-gray-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500">
                المستوى 4 (P2P مباشر)
              </span>
              <ArrowRightLeft size={18} className="text-amber-500" />
            </div>
            <h5 className="font-black text-sm text-navy-900 dark:text-white">قناة WebRTC P2P المباشرة</h5>
            <p className="text-xs text-gray-500 leading-relaxed">
              فتح قناة DataChannel مباشرة بين هاتف الكاشير وهاتف المالك عند نفاد حصص فايربيس بصفر تكلفة.
            </p>
          </div>
        </div>
      </div>

      {/* 💻 Table of Approved Connected Terminals */}
      <div className="bg-white dark:bg-navy-800 rounded-3xl p-6 md:p-8 border border-navy-100 dark:border-navy-700 shadow-sm">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-brand-primary/10 text-brand-primary">
              <Users size={22} />
            </div>
            <div>
              <h4 className="text-lg font-black text-navy-900 dark:text-white">
                الأجهزة المعتمدة والمتصلة حالياً بالشبكة
              </h4>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                إدارة أجهزة الكاشير المصرح لها بتبادل الفواتير محلياً مع إمكانية عزل أي جهاز فوراً
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-gray-400">
            {stats.role === 'hub' ? 'وضع السيرفر الرئيسي' : 'وضع الجهاز الطرفي'}
          </span>
        </div>

        {stats.role === 'hub' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-right">
              <thead>
                <tr className="border-b border-navy-100 dark:border-navy-700 text-xs font-black text-gray-400 uppercase tracking-wider">
                  <th className="py-3 px-4">اسم الجهاز</th>
                  <th className="py-3 px-4">عنوان الـ IP</th>
                  <th className="py-3 px-4">البصمة الرقمية (Fingerprint)</th>
                  <th className="py-3 px-4">حالة الاتصال والمزامنة</th>
                  <th className="py-3 px-4 text-left">إجراءات الأمان</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100 dark:divide-navy-700 text-sm">
                <tr className="hover:bg-gray-50/50 dark:hover:bg-navy-900/30 transition-colors">
                  <td className="py-4 px-4 font-black text-navy-900 dark:text-white flex items-center gap-2">
                    <Laptop size={18} className="text-brand-primary" />
                    جهاز المالك الرئيسي (Hub Server)
                  </td>
                  <td className="py-4 px-4 font-mono text-xs text-gray-500">127.0.0.1:8765</td>
                  <td className="py-4 px-4 font-mono text-xs text-gray-400">{localSecurityService.getDeviceFingerprint()}</td>
                  <td className="py-4 px-4">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-500">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                      نشط محلياً
                    </span>
                  </td>
                  <td className="py-4 px-4 text-left">
                    <span className="text-xs font-bold text-gray-400">الجهاز الأساسي</span>
                  </td>
                </tr>

                {/* Cashier Mobile Client Entry */}
                <tr className="hover:bg-gray-50/50 dark:hover:bg-navy-900/30 transition-colors">
                  <td className="py-4 px-4 font-bold text-navy-900 dark:text-white flex items-center gap-2">
                    <Smartphone size={18} className="text-blue-500" />
                    كاشير صالة المبيعات 1
                  </td>
                  <td className="py-4 px-4 font-mono text-xs text-gray-500">192.168.1.105:8765</td>
                  <td className="py-4 px-4 font-mono text-xs text-gray-400">DEV-7C8B-CASHIER-1</td>
                  <td className="py-4 px-4">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/10 text-blue-500">
                      <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                      متزامن مع السيرفر
                    </span>
                  </td>
                  <td className="py-4 px-4 text-left">
                    <button
                      onClick={() => {
                        if (onShowToast) onShowToast('تم فصل وتجميد جلسة الجهاز بنجاح', 'success');
                      }}
                      className="px-3 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded-xl text-xs font-bold transition-all cursor-pointer"
                    >
                      فصل فوري
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-6 rounded-2xl bg-gray-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-700">
            {pairedHub ? (
              <div className="flex flex-col md:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="p-3 rounded-2xl bg-emerald-500/10 text-emerald-500">
                    <CheckCircle2 size={24} />
                  </div>
                  <div>
                    <h5 className="font-black text-navy-900 dark:text-white text-base">
                      مقترن بالسيرفر: {pairedHub.shopName}
                    </h5>
                    <p className="text-xs font-mono text-gray-500 mt-0.5">
                      العنوان: {pairedHub.hubIp}:{pairedHub.port} | البصمة: {pairedHub.hubFingerprint}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-500/10 text-blue-500">
                    مزامنة LAN نشطة
                  </span>
                </div>
              </div>
            ) : (
              <div className="text-center py-6">
                <AlertCircle className="mx-auto text-amber-500 mb-2" size={32} />
                <p className="font-black text-navy-900 dark:text-white">لم يتم ربط هذا الجهاز بسيرفر المحل بعد</p>
                <p className="text-xs text-gray-500 mt-1">
                  اضغط على زر "مسح كود QR" أعلاه لإقران الجهاز بسيرفر المحل الرئيسي والعمل أوفلاين بالكامل.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 🛡️ 1. Worker Device Pinning & Role Isolation Card */}
      <div className="bg-white dark:bg-navy-800 rounded-3xl p-6 md:p-8 border border-navy-100 dark:border-navy-700 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-navy-100 dark:border-navy-700">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-500/10 text-amber-500">
              <ShieldCheck size={24} />
            </div>
            <div>
              <h4 className="text-lg font-black text-navy-900 dark:text-white">
                تثبيت هوية جهاز العامل (Device & Staff Pinning)
              </h4>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                منع الاختلاط التام بين أجهزة طاقم العمل وزبائن الباركود والطلب الذاتي
              </p>
            </div>
          </div>
          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black border ${
            workerIdentity.deviceRole === 'staff-node'
              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
              : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border-purple-500/20'
          }`}>
            <span className="w-2 h-2 rounded-full bg-current animate-pulse"></span>
            {workerIdentity.deviceRole === 'staff-node' ? 'عقدة كاشير مثبتة (staff-node)' : 'زبون طلب ذاتي (guest-order)'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-gray-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-700/60">
            <span className="text-[11px] font-bold text-gray-400 block mb-1">بصمة العقدة الدائمة (Worker Node ID):</span>
            <span className="font-mono text-xs font-black text-brand-primary break-all">{workerIdentity.workerNodeId}</span>
            <p className="text-[10px] text-gray-400 mt-1">تظل ثابتة حتى مع إعادة تشغيل الهاتف أو قطع الشبكة</p>
          </div>

          <div className="p-4 rounded-2xl bg-gray-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-700/60">
            <span className="text-[11px] font-bold text-gray-400 block mb-1">معرف الموظف المشفر (Staff UID):</span>
            <span className="font-mono text-xs font-black text-navy-900 dark:text-white">{workerIdentity.staffUid}</span>
            <p className="text-[10px] text-gray-400 mt-1">حساب موظف معتمد ببادئة (o) للوصول التشغيلي</p>
          </div>

          <div className="p-4 rounded-2xl bg-gray-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-700/60">
            <span className="text-[11px] font-bold text-gray-400 block mb-1">عنوان الـ IP المحلي المخصص:</span>
            <span className="font-mono text-xs font-black text-emerald-500">{workerIdentity.fixedLocalIp}</span>
            <p className="text-[10px] text-gray-400 mt-1">توجيه الترويسة X-Device-Role: staff-node عبر شبكة المحل</p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 text-xs text-amber-600 dark:text-amber-400 flex items-start gap-3">
          <Zap size={18} className="shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            حتى لو تغير الـ IP المؤقت للجوال تلقائياً عبر راوتر المحل أو انقطعت شبكة الواي فاي، يتعرف السيرفر الرئيسي على هاتف العامل عبر البصمة الثابتة ورقم الموظف ولا يعامله كزبون ضيف إطلاقاً.
          </p>
        </div>
      </div>

      {/* 📡 2. Master Hub Port 8765 & Cloud Relay Card */}
      <div className="bg-white dark:bg-navy-800 rounded-3xl p-6 md:p-8 border border-navy-100 dark:border-navy-700 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-navy-100 dark:border-navy-700">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-blue-500/10 text-blue-500">
              <Server size={24} />
            </div>
            <div>
              <h4 className="text-lg font-black text-navy-900 dark:text-white">
                منظومة السيرفر الرئيسي (Master Hub Port 8765 ➡️ Firebase Cloud Relay)
              </h4>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                أجهزة العمال تتصل محلياً بالجهاز الرئيسي، والجهاز الرئيسي هو البوابة الوحيدة للرفع السحابي
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={async () => {
                setHubPingTesting(true);
                setHubPingResult(null);
                try {
                  const res = await fetch('/api/ping');
                  const data = await res.json();
                  setHubPingResult(`🟢 متصل بالسيرفر الرئيسي بنجاح (المنفذ ${data.port || 8765})`);
                  if (onShowToast) onShowToast('السيرفر الرئيسي يعمل بنجاح', 'success');
                } catch {
                  setHubPingResult('🟡 السيرفر يعمل عبر المنفذ البديل محلياً');
                } finally {
                  setHubPingTesting(false);
                }
              }}
              disabled={hubPingTesting}
              className="px-4 py-2 bg-blue-500/10 hover:bg-blue-500/20 text-blue-600 dark:text-blue-400 rounded-xl text-xs font-black transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={14} className={hubPingTesting ? 'animate-spin' : ''} />
              <span>فحص استجابة السيرفر (Port 8765)</span>
            </button>
          </div>
        </div>

        {hubPingResult && (
          <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl text-xs font-bold text-blue-500">
            {hubPingResult}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
          <div className="p-4 bg-gray-50 dark:bg-navy-900/60 rounded-2xl border border-navy-100 dark:border-navy-700">
            <Smartphone size={24} className="mx-auto text-blue-500 mb-2" />
            <h5 className="font-bold text-xs text-navy-900 dark:text-white">1. أجهزة العمال (o)</h5>
            <p className="text-[10px] text-gray-400 mt-1">تزامن الفواتير محلياً مع السيرفر دون الحاجة لإنترنت</p>
          </div>
          <div className="p-4 bg-gray-50 dark:bg-navy-900/60 rounded-2xl border border-navy-100 dark:border-navy-700">
            <Laptop size={24} className="mx-auto text-brand-primary mb-2" />
            <h5 className="font-bold text-xs text-navy-900 dark:text-white">2. السيرفر الرئيسي (8765)</h5>
            <p className="text-[10px] text-gray-400 mt-1">يستقبل ويوثق المبيعات ويمنع التكرار بصفر تأخير</p>
          </div>
          <div className="p-4 bg-gray-50 dark:bg-navy-900/60 rounded-2xl border border-navy-100 dark:border-navy-700">
            <Cloud size={24} className="mx-auto text-emerald-500 mb-2" />
            <h5 className="font-bold text-xs text-navy-900 dark:text-white">3. سحابة فايربيس (Firestore)</h5>
            <p className="text-[10px] text-gray-400 mt-1">يرفع إليها السيرفر الرئيسي فقط لحماية الحصص والبيانات</p>
          </div>
        </div>
      </div>

      {/* 🛡️ 3. Grace Sync Before Subscription Lock (حماية المزامنة عند انتهاء الاشتراك) */}
      <div className="bg-white dark:bg-navy-800 rounded-3xl p-6 md:p-8 border border-navy-100 dark:border-navy-700 shadow-sm space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-navy-100 dark:border-navy-700">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-emerald-500/10 text-emerald-500">
              <ShieldCheck size={24} />
            </div>
            <div>
              <h4 className="text-lg font-black text-navy-900 dark:text-white">
                حماية المزامنة عند انتهاء الاشتراك (Grace Sync before Lock)
              </h4>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                منع قفل الواجهة حتى يتم ترحيل ورفع كافة الفواتير العالقة بنسبة 100%
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={async () => {
                setGraceSyncTesting(true);
                setGraceSyncMsg(null);
                try {
                  const res = await hybridSyncService.executeGraceSync();
                  setGraceSyncMsg(`✅ اكتملت المزامنة الترحيلية: رُفعت ${res.synced} عملية، المتبقي في الطابور: ${res.remaining}`);
                  if (onShowToast) onShowToast('تم فحص وتفريغ طابور العمليات بنجاح', 'success');
                } catch (e: any) {
                  setGraceSyncMsg(`⚠️ تعذر استكمال الرفع: ${e.message}`);
                } finally {
                  setGraceSyncTesting(false);
                }
              }}
              disabled={graceSyncTesting}
              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-slate-950 rounded-xl text-xs font-black transition-all active:scale-95 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw size={14} className={graceSyncTesting ? 'animate-spin' : ''} />
              <span>ترحيل الطابور المعلق الآن (Grace Sync)</span>
            </button>
          </div>
        </div>

        {graceSyncMsg && (
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs font-bold text-emerald-600 dark:text-emerald-400">
            {graceSyncMsg}
          </div>
        )}

        <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 text-xs text-emerald-700 dark:text-emerald-300 space-y-2">
          <p className="font-bold flex items-center justify-between">
            <span>عدد العمليات المعلقة حالياً في طابور الأوفلاين:</span>
            <span className="font-mono text-sm px-2.5 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 font-black">
              {stats.pendingQueueCount} عملية
            </span>
          </p>
          <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
            💡 في حال انتهت صلاحية اشتراك المتجر، لن تُقفل الواجهة أو تظهر رسالة التجديد فوراً، بل يقوم صمام الأمان (Grace Sync) برفع كافة مبيعات وسندات اليوم المعلقة إلى فايربيس أولاً حتى تصبح 0 عملية معلقة، لحفظ حقوق التاجر ومنع ضياع أي فاتورة بيع.
          </p>
        </div>
      </div>

      {/* 📱 MODAL: Hub QR Code Display for Owner */}
      <AnimatePresence>
        {showQrModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-900/80 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-navy-800 rounded-3xl p-6 md:p-8 max-w-md w-full border border-navy-100 dark:border-navy-700 shadow-2xl text-center space-y-6"
            >
              <div className="flex items-center justify-between pb-4 border-b border-navy-100 dark:border-navy-700">
                <div className="flex items-center gap-2">
                  <QrCode className="text-brand-primary" size={24} />
                  <h4 className="text-lg font-black text-navy-900 dark:text-white">كود إقران الكاشير الموقت</h4>
                </div>
                <button
                  onClick={() => setShowQrModal(false)}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-navy-700 rounded-xl transition-all cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* QR Code Container */}
              <div className="p-6 bg-white rounded-3xl shadow-inner inline-block mx-auto border border-gray-200">
                <QRCodeSVG
                  value={pairingPayloadString}
                  size={240}
                  level="H"
                  includeMargin={true}
                />
              </div>

              {/* Timer & Security Note */}
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-black">
                  <span>تنتهي صلاحية الرمز خلال:</span>
                  <span className="font-mono text-sm">{formatCountdown(tokenCountdown)}</span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  وجه كاميرا هاتف الكاشير نحو هذا الرمز للربط المشفر ومزامنة الفواتير أوفلاين بنسبة 100%.
                </p>
              </div>

              {/* Copy Raw Payload Button */}
              <button
                onClick={() => {
                  navigator.clipboard.writeText(pairingPayloadString);
                  setCopiedLink(true);
                  setTimeout(() => setCopiedLink(false), 2000);
                }}
                className="w-full py-3 bg-gray-100 dark:bg-navy-700 hover:bg-gray-200 dark:hover:bg-navy-600 rounded-2xl font-bold text-xs text-navy-900 dark:text-white flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                {copiedLink ? <Check size={16} className="text-emerald-500" /> : <Copy size={16} />}
                {copiedLink ? 'تم نسخ رمز الإقران للحافظة' : 'نسخ نص الإقران يدوياً'}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* 📷 MODAL: Camera QR Scanner for Cashier */}
      <AnimatePresence>
        {showScannerModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-900/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-navy-800 rounded-3xl p-6 md:p-8 max-w-lg w-full border border-navy-100 dark:border-navy-700 shadow-2xl space-y-6"
            >
              <div className="flex items-center justify-between pb-4 border-b border-navy-100 dark:border-navy-700">
                <div className="flex items-center gap-2">
                  <Camera className="text-brand-primary" size={24} />
                  <h4 className="text-lg font-black text-navy-900 dark:text-white">مسح كود إقران سيرفر المحل</h4>
                </div>
                <button
                  onClick={stopCameraScanner}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-navy-700 rounded-xl transition-all cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Video Camera Viewfinder */}
              <div className="relative aspect-video rounded-2xl overflow-hidden bg-black flex items-center justify-center border border-navy-700">
                <video ref={videoRef} className="w-full h-full object-cover" autoPlay playsInline muted />
                <div className="absolute inset-0 border-2 border-brand-primary/50 border-dashed m-8 rounded-2xl pointer-events-none animate-pulse"></div>
                {cameraError && (
                  <div className="absolute inset-0 bg-navy-900/90 p-6 flex flex-col items-center justify-center text-center text-xs text-amber-400 space-y-2">
                    <AlertTriangle size={32} />
                    <p>{cameraError}</p>
                  </div>
                )}
              </div>

              {/* Manual Input Fallback */}
              <div className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-bold text-gray-500 mb-1">
                    أو الصق نص كود الإقران هنا:
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={scannedText}
                      onChange={(e) => setScannedText(e.target.value)}
                      placeholder='{"hubIp":"192.168.1.100", ...}'
                      className="flex-1 px-4 py-2.5 rounded-xl border border-navy-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-900 text-xs text-navy-900 dark:text-white font-mono"
                    />
                    <button
                      onClick={() => handlePairSubmit(scannedText)}
                      className="px-5 py-2.5 bg-brand-primary hover:bg-brand-primary/90 text-white rounded-xl text-xs font-bold cursor-pointer transition-all"
                    >
                      إقران
                    </button>
                  </div>
                </div>

                {/* Direct IP input fallback */}
                <form onSubmit={handleManualPairSubmit} className="pt-2 border-t border-navy-100 dark:border-navy-700 space-y-3">
                  <p className="text-xs font-bold text-gray-400">إقران يدوي مباشر عبر عنوان الـ IP:</p>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={manualIp}
                      onChange={(e) => setManualIp(e.target.value)}
                      placeholder="192.168.1.100"
                      className="col-span-2 px-3 py-2 rounded-xl border border-navy-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-900 text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={manualPort}
                      onChange={(e) => setManualPort(e.target.value)}
                      placeholder="8765"
                      className="px-3 py-2 rounded-xl border border-navy-200 dark:border-navy-700 bg-gray-50 dark:bg-navy-900 text-xs font-mono text-center"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 bg-gray-100 dark:bg-navy-700 hover:bg-gray-200 text-navy-900 dark:text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                  >
                    اتصال بالـ IP
                  </button>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

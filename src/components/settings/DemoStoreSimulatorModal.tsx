import React, { useState, useEffect, useMemo } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { 
  FlaskConical, 
  X, 
  ExternalLink, 
  Copy, 
  Check, 
  Trash2, 
  RefreshCw, 
  Globe, 
  Wifi, 
  ShoppingBag, 
  Flame, 
  ShieldCheck, 
  Database, 
  HardDrive, 
  Loader2, 
  AlertTriangle,
  Sparkles,
  Layers,
  ArrowRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { 
  demoStoreService, 
  DEMO_STORE_ID, 
  DEMO_STORE_NAME, 
  DEMO_STORE_PHONE, 
  DEMO_STORE_ADDRESS,
  DEMO_STORE_LOGO,
  DEMO_STORE_PRODUCTS, 
  DEMO_STORE_DEALS 
} from '../../services/demoStoreService';
import { localMeshServer } from '../../services/localMeshServer';
import { storeLinkService } from '../../services/storeLinkService';

interface DemoStoreSimulatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  cloudDomain?: string;
  lanIp?: string;
}

export const DemoStoreSimulatorModal: React.FC<DemoStoreSimulatorModalProps> = ({
  isOpen,
  onClose,
  cloudDomain,
  lanIp
}) => {
  const navigate = useNavigate();
  const [activeQrMode, setActiveQrMode] = useState<'cloud' | 'lan'>('cloud');
  const [copiedCloud, setCopiedCloud] = useState(false);
  const [copiedLan, setCopiedLan] = useState(false);
  
  // Status state
  const [isReady, setIsReady] = useState<{ inFirestore: boolean; inLocalCache: boolean }>({
    inFirestore: false,
    inLocalCache: false
  });
  const [isSeeding, setIsSeeding] = useState(false);
  const [isWiping, setIsWiping] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'qr' | 'products' | 'deals'>('qr');

  // Compute URLs
  const urls = useMemo(() => {
    return demoStoreService.getDemoStoreUrls(cloudDomain, lanIp);
  }, [cloudDomain, lanIp]);

  const activeUrl = activeQrMode === 'cloud' ? urls.cloudUrl : urls.lanUrl;

  // Check store status on open
  useEffect(() => {
    if (isOpen) {
      checkStatus();
    }
  }, [isOpen]);

  const checkStatus = async () => {
    const status = await demoStoreService.isDemoStoreReady();
    setIsReady(status);
    
    // Auto-seed if neither in Firestore nor in local cache to ensure 0-friction immediate test
    if (!status.inFirestore && !status.inLocalCache) {
      handleSeed(false);
    }
  };

  const handleSeed = async (showToast: boolean = true) => {
    setIsSeeding(true);
    setActionNotice(null);
    try {
      const res = await demoStoreService.seedDemoStore();
      const status = await demoStoreService.isDemoStoreReady();
      setIsReady(status);
      if (showToast) {
        setActionNotice(res.message);
        setTimeout(() => setActionNotice(null), 4000);
      }
    } catch (err: any) {
      setActionNotice('حدث خطأ أثناء تجهيز المتجر: ' + (err?.message || err));
    } finally {
      setIsSeeding(false);
    }
  };

  const handleWipe = async () => {
    const confirmed = window.confirm(
      'هل أنت متأكد من مسح المتجر التجريبي (DEMO-STORE-01) وكافة المنتجات والعروض التجريبية من قاعدة البيانات والكاش المحلي نهائياً؟'
    );
    if (!confirmed) return;

    setIsWiping(true);
    setActionNotice(null);
    try {
      const res = await demoStoreService.wipeDemoStore();
      setIsReady({ inFirestore: false, inLocalCache: false });
      setActionNotice(res.message);
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err: any) {
      setActionNotice('حدث خطأ أثناء المسح: ' + (err?.message || err));
    } finally {
      setIsWiping(false);
    }
  };

  const handleCopy = (mode: 'cloud' | 'lan') => {
    const target = mode === 'cloud' ? urls.cloudUrl : urls.lanUrl;
    navigator.clipboard.writeText(target);
    if (mode === 'cloud') {
      setCopiedCloud(true);
      setTimeout(() => setCopiedCloud(false), 2000);
    } else {
      setCopiedLan(true);
      setTimeout(() => setCopiedLan(false), 2000);
    }
  };

  const handleOpenAsCustomer = () => {
    onClose();
    storeLinkService.openInternalQuickOrderPortal(DEMO_STORE_ID, navigate);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-fade-in" dir="rtl">
      <div 
        className="relative w-full max-w-4xl max-h-[92vh] bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border-2 border-amber-500/40 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100"
      >
        {/* Modal Header */}
        <div className="p-4 sm:p-6 bg-gradient-to-r from-amber-500/20 via-purple-500/10 to-slate-900 border-b border-amber-500/30 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center shadow-lg shrink-0">
              <FlaskConical size={24} className="stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-xl font-black text-white">
                  محاكي المتجر التجريبي والطلب الذاتي (Demo Store Simulator)
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  {DEMO_STORE_ID}
                </span>
              </div>
              <p className="text-xs text-slate-300 font-medium mt-0.5">
                اختبار فوري لتجربة الزبون ومسح الباركود، والخصومات، والطلب بدون إنترنت عبر الراوتر
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center border border-slate-700 transition-all shrink-0"
          >
            <X size={18} />
          </button>
        </div>

        {/* Action Notice Alert */}
        {actionNotice && (
          <div className="bg-emerald-500/15 border-b border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-300 flex items-center justify-between gap-2 text-center animate-fade-in">
            <span className="flex items-center gap-2 mx-auto font-bold">
              <Check size={16} />
              <span>{actionNotice}</span>
            </span>
            <button onClick={() => setActionNotice(null)} className="text-emerald-400 hover:text-white p-1">
              <X size={14} />
            </button>
          </div>
        )}

        {/* Sub-Tabs: QR View vs Products vs Deals */}
        <div className="px-6 pt-4 pb-2 flex items-center justify-between gap-3 border-b border-slate-800/80 shrink-0 bg-slate-950/40">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('qr')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                activeTab === 'qr'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                  : 'bg-slate-800/70 text-slate-400 hover:text-white'
              }`}
            >
              <FlaskConical size={14} />
              <span>الباركود وروابط المحاكاة</span>
            </button>

            <button
              onClick={() => setActiveTab('products')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                activeTab === 'products'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                  : 'bg-slate-800/70 text-slate-400 hover:text-white'
              }`}
            >
              <ShoppingBag size={14} />
              <span>المنتجات التجريبية ({DEMO_STORE_PRODUCTS.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('deals')}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-2 ${
                activeTab === 'deals'
                  ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20'
                  : 'bg-slate-800/70 text-slate-400 hover:text-white'
              }`}
            >
              <Flame size={14} />
              <span>العروض التجريبية ({DEMO_STORE_DEALS.length})</span>
            </button>
          </div>

          {/* Status Badges */}
          <div className="hidden sm:flex items-center gap-2">
            <span 
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                isReady.inFirestore 
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' 
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
              title="حالة التسجيل في قاعدة بيانات Cloud Firestore"
            >
              <Database size={11} />
              <span>قاعدة البيانات: {isReady.inFirestore ? 'متصل ومحفوظ' : 'كاش محلي'}</span>
            </span>

            <span 
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                isReady.inLocalCache 
                  ? 'bg-blue-500/10 text-blue-400 border-blue-500/30' 
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
              title="حالة التخزين في كاش الراوتر الأوفلاين المحلي"
            >
              <HardDrive size={11} />
              <span>كاش الراوتر: {isReady.inLocalCache ? 'مفعّل (0ms)' : 'غير متوفر'}</span>
            </span>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">

          {activeTab === 'qr' && (
            <div className="space-y-6">
              
              {/* Top Banner Notice */}
              <div className="bg-gradient-to-r from-amber-500/10 via-yellow-500/10 to-amber-500/5 border border-amber-500/30 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <img 
                    src={DEMO_STORE_LOGO} 
                    alt="Logo" 
                    className="w-12 h-12 rounded-xl object-cover border-2 border-amber-500/40 shrink-0" 
                  />
                  <div>
                    <h4 className="text-sm font-black text-white">{DEMO_STORE_NAME}</h4>
                    <p className="text-xs text-slate-400 font-medium">
                      {DEMO_STORE_ADDRESS} • هاتف: {DEMO_STORE_PHONE}
                    </p>
                  </div>
                </div>

                {/* Primary Launch Button */}
                <button
                  type="button"
                  onClick={handleOpenAsCustomer}
                  className="w-full sm:w-auto flex items-center justify-center gap-2.5 px-6 py-3 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-2xl text-xs sm:text-sm shadow-xl shadow-amber-500/25 active:scale-95 transition-all shrink-0"
                >
                  <ExternalLink size={18} />
                  <span>📱 فتح كزبون في نافذة جديدة للتجربة فوراً</span>
                </button>
              </div>

              {/* Mode Switcher: Cloud vs Local Router */}
              <div className="grid grid-cols-2 gap-3 p-1.5 bg-slate-950/80 rounded-2xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setActiveQrMode('cloud')}
                  className={`py-3 px-4 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 ${
                    activeQrMode === 'cloud'
                      ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-lg shadow-amber-500/20'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Globe size={18} />
                  <span>🌐 الباركود السحابي (/order/DEMO-STORE-01)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveQrMode('lan')}
                  className={`py-3 px-4 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center justify-center gap-2 ${
                    activeQrMode === 'lan'
                      ? 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-lg shadow-blue-500/20'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Wifi size={18} />
                  <span>📶 باركود الراوتر المحلي (:8765/order/DEMO-STORE-01)</span>
                </button>
              </div>

              {/* QR & Details Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                
                {/* QR Display */}
                <div className="lg:col-span-5 flex flex-col items-center justify-center bg-slate-950/60 p-6 rounded-3xl border border-slate-800/80 space-y-4">
                  <div className="p-4 bg-white rounded-2xl shadow-xl border-4 border-amber-500/30">
                    <QRCodeSVG
                      value={activeUrl}
                      size={200}
                      level="H"
                      includeMargin={true}
                      imageSettings={{
                        src: DEMO_STORE_LOGO,
                        x: undefined,
                        y: undefined,
                        height: 38,
                        width: 38,
                        excavate: true
                      }}
                    />
                  </div>
                  <div className="text-center space-y-1">
                    <span className="px-3 py-1 rounded-full text-[11px] font-black bg-slate-800 text-amber-300 border border-slate-700">
                      {activeQrMode === 'cloud' ? '🌐 رابط الإنترنت السحابي' : '📶 شبكة المحل والراوتر (أوفلاين)'}
                    </span>
                    <p className="text-[11px] text-slate-400 font-medium">
                      وجّه كاميرا هاتفك نحو الباركود لفتح المتجر كزبون
                    </p>
                  </div>
                </div>

                {/* Right Details */}
                <div className="lg:col-span-7 space-y-4">
                  
                  {/* Cloud URL Box */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <Globe size={14} className="text-amber-400" />
                      <span>الرابط السحابي المعتمد للمتجر التجريبي:</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={urls.cloudUrl}
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-amber-400 outline-none text-left"
                        dir="ltr"
                      />
                      <button
                        onClick={() => handleCopy('cloud')}
                        className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700 flex items-center gap-1.5 transition-all shrink-0"
                      >
                        {copiedCloud ? <Check size={15} className="text-emerald-400" /> : <Copy size={15} />}
                        <span>{copiedCloud ? 'تم النسخ' : 'نسخ'}</span>
                      </button>
                    </div>
                  </div>

                  {/* LAN URL Box */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                      <Wifi size={14} className="text-cyan-400" />
                      <span>رابط شبكة الواي فاي والراوتر المحلي (Hub 8765):</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={urls.lanUrl}
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs font-mono text-cyan-300 outline-none text-left"
                        dir="ltr"
                      />
                      <button
                        onClick={() => handleCopy('lan')}
                        className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700 flex items-center gap-1.5 transition-all shrink-0"
                      >
                        {copiedLan ? <Check size={15} className="text-emerald-400" /> : <Copy size={15} />}
                        <span>{copiedLan ? 'تم النسخ' : 'نسخ'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Offline Capability Highlight */}
                  <div className="p-3.5 bg-gradient-to-r from-blue-950/40 to-slate-900 border border-blue-500/30 rounded-2xl text-xs text-blue-200 space-y-1">
                    <div className="font-bold flex items-center gap-2">
                      <ShieldCheck size={16} className="text-cyan-400" />
                      <span>جاهزية التشغيل بدون إنترنت (Zero-Internet LAN Ready):</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      البيانات مخزنة مسبقاً في كاش المتصفح المحلي. حتى عند انقطاع الإنترنت أو عدم وجود رصيد، يمكن للزبائن المتصلين براوتر المحل مسح الباركود، تصفح المنتجات الـ 8 بأسعارها، وتوليد باركود السلة لإرسال الطلب فورياً للكاشير.
                    </p>
                  </div>

                </div>

              </div>

            </div>
          )}

          {activeTab === 'products' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-400">
                  قائمة المنتجات التجريبية الـ 8 المعتمدة المتوفرة في المتجر بأسعارها ومخزونها:
                </p>
                <span className="text-xs text-amber-400 font-bold">
                  8 منتجات متنوعة
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {DEMO_STORE_PRODUCTS.map((prod) => (
                  <div 
                    key={prod.id}
                    className="p-3 bg-slate-950/70 border border-slate-800 rounded-2xl flex items-center gap-3 hover:border-amber-500/40 transition-all"
                  >
                    <img 
                      src={prod.imageUrl} 
                      alt={prod.name} 
                      className="w-16 h-16 rounded-xl object-cover border border-slate-800 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-bold">
                          {prod.category}
                        </span>
                        <span className="text-[10px] text-emerald-400 font-bold">
                          المتوفر: {prod.stock} {prod.unit}
                        </span>
                      </div>
                      <h5 className="text-xs font-bold text-white truncate mt-1">
                        {prod.name}
                      </h5>
                      <div className="flex items-center justify-between mt-1 text-xs">
                        <span className="font-black text-amber-400">
                          {prod.retailPrice.toLocaleString()} ريال
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          {prod.barcode}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'deals' && (
            <div className="space-y-4">
              <p className="text-xs text-slate-400">
                العروض الترويجية والخصومات النشطة داخل المتجر التجريبي لتجربة محرك الخصومات الذكي:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {DEMO_STORE_DEALS.map((deal) => (
                  <div 
                    key={deal.id}
                    className="p-4 bg-gradient-to-br from-slate-950 to-slate-900 border border-amber-500/30 rounded-2xl space-y-2 relative overflow-hidden"
                  >
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-amber-500 text-slate-950">
                        {deal.badgeText}
                      </span>
                      <span className="text-[10px] text-emerald-400 font-bold">
                        نشط الآن 🟢
                      </span>
                    </div>
                    <h5 className="text-sm font-black text-white mt-1">
                      {deal.title}
                    </h5>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {deal.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer with Seed & Single-Click Wipe Actions */}
        <div className="p-4 sm:p-5 bg-slate-950 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          
          <div className="flex items-center gap-2 w-full sm:w-auto">
            {/* Refresh / Re-Seed Button */}
            <button
              type="button"
              disabled={isSeeding || isWiping}
              onClick={() => handleSeed(true)}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700 active:scale-95 transition-all disabled:opacity-50"
              title="إعادة تجهيز وتحديث المنتجات والعروض التجريبية"
            >
              <RefreshCw size={14} className={isSeeding ? 'animate-spin text-amber-400' : ''} />
              <span>{isSeeding ? 'جاري التجهيز...' : 'إعادة تجهيز المتجر التجريبي'}</span>
            </button>

            {/* Single-Click Wipe Button (Requirement 4) */}
            <button
              type="button"
              disabled={isWiping || isSeeding}
              onClick={handleWipe}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-500/15 hover:bg-rose-500 text-rose-300 hover:text-white rounded-xl text-xs font-bold border border-rose-500/40 active:scale-95 transition-all disabled:opacity-50"
              title="مسح المتجر التجريبي وكامل بياناته بنقرة واحدة"
            >
              <Trash2 size={14} className={isWiping ? 'animate-spin' : ''} />
              <span>{isWiping ? 'جاري المسح...' : '🗑️ مسح المتجر والبيانات التجريبية بنقرة واحدة'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={handleOpenAsCustomer}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-amber-500/20 active:scale-95 transition-all"
            >
              <ExternalLink size={15} />
              <span>فتح المتجر كزبون الآن</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition-all"
            >
              إغلاق
            </button>
          </div>

        </div>

      </div>
    </div>
  );
};

export default DemoStoreSimulatorModal;

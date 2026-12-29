import React, { useState, useMemo } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { 
  X, 
  Share2, 
  Copy, 
  Check, 
  ExternalLink, 
  Printer, 
  Store, 
  Sparkles, 
  ShieldCheck, 
  Smartphone,
  MessageCircle,
  QrCode,
  Globe,
  Wifi
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { UserProfile } from '../types';
import { storeLinkService } from '../services/storeLinkService';

interface SelfOrderShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  shopSettings?: any;
  currentStore?: any;
}

export const SelfOrderShareModal: React.FC<SelfOrderShareModalProps> = ({
  isOpen,
  onClose,
  profile,
  shopSettings,
  currentStore
}) => {
  const navigate = useNavigate();
  if (!isOpen) return null;

  // Resolve guaranteed shop ID
  const shopId = useMemo(() => {
    const candidates = [
      currentStore?.id,
      currentStore?.storeId,
      shopSettings?.shopId,
      shopSettings?.storeId,
      profile?.shopId,
      profile?.storeId,
      profile?.ownerId,
      profile?.uid,
      typeof window !== 'undefined' ? localStorage.getItem('jam_admin_store_id') : null,
      typeof window !== 'undefined' ? localStorage.getItem('jam_shop_owner_id') : null,
      typeof window !== 'undefined' ? localStorage.getItem('last_visited_shop_id') : null,
      typeof window !== 'undefined' ? localStorage.getItem('jam_linked_store_id') : null,
      'main_store'
    ];
    for (const c of candidates) {
      if (c && typeof c === 'string' && c.trim()) {
        const clean = c.replace(/^master-/, '').trim();
        if (clean) return clean;
      }
    }
    return 'main_store';
  }, [currentStore, shopSettings, profile]);

  const shopName = currentStore?.name || shopSettings?.shopName || profile?.shopName || profile?.name || 'متجرنا المعتمد';
  const shopPhone = currentStore?.phone || shopSettings?.shopPhone || profile?.shopPhone || profile?.phone || '';
  const shopAddress = currentStore?.address || shopSettings?.shopAddress || profile?.shopAddress || '';
  const shopLogo = currentStore?.logoUrl || shopSettings?.shopLogo || profile?.shopLogo || '';

  // Generate resilient public URL (guaranteed public domain, no 403 on external mobile phones)
  const orderUrl = useMemo(() => {
    return storeLinkService.generateCloudOrderUrl(shopId, undefined, false);
  }, [shopId]);

  const hashOrderUrl = useMemo(() => {
    return storeLinkService.generateCloudOrderUrl(shopId, undefined, true);
  }, [shopId]);

  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'cloud' | 'lan'>('cloud');

  const lanUrl = useMemo(() => {
    return storeLinkService.generateLanOrderUrl(shopId);
  }, [shopId]);

  const activeUrl = activeTab === 'cloud' ? orderUrl : lanUrl;

  const handleCopy = () => {
    navigator.clipboard.writeText(activeUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `بوابة الطلب الذاتي • ${shopName}`,
          text: `مرحباً بك! يمكنك الآن تصفح قائمة منتجات ${shopName} والطلب مباشرة عبر الرابط التالي بدون تسجيل دخول:`,
          url: activeUrl
        });
      } catch (e) {}
    } else {
      handleCopy();
    }
  };

  const handleWhatsAppShare = () => {
    const text = encodeURIComponent(
      `🛍️ *قائمة منتجات ${shopName} والطلب الذاتي*\n\n` +
      `مرحباً بك! تفضل بزيارة كتالوج المتجر المباشر واختر طلبك بكل سهولة وسرعة عبر الرابط:\n` +
      `${activeUrl}\n\n` +
      `✨ متاح 24/7 وبدون أي تسجيل أو حساب!`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const handlePrintPoster = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
        <head>
          <meta charset="utf-8">
          <title>ملصق الطلب الذاتي - ${shopName}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap');
            * { box-sizing: border-box; margin: 0; padding: 0; }
            body {
              font-family: 'Cairo', sans-serif;
              background: #fff;
              color: #0f172a;
              display: flex;
              align-items: center;
              justify-content: center;
              min-height: 100vh;
              padding: 24px;
            }
            .poster {
              width: 100%;
              max-width: 420px;
              border: 3px solid #d97706;
              border-radius: 28px;
              padding: 32px 24px;
              text-align: center;
              background: linear-gradient(180deg, #fffbeb 0%, #ffffff 100%);
              box-shadow: 0 20px 40px rgba(217, 119, 6, 0.12);
            }
            .brand-badge {
              display: inline-block;
              background: #d97706;
              color: #fff;
              padding: 6px 16px;
              border-radius: 999px;
              font-size: 13px;
              font-weight: 900;
              margin-bottom: 16px;
              letter-spacing: 0.5px;
            }
            h1 {
              font-size: 26px;
              font-weight: 900;
              color: #0f172a;
              margin-bottom: 6px;
            }
            .subtitle {
              font-size: 13px;
              color: #64748b;
              font-weight: 700;
              margin-bottom: 24px;
            }
            .qr-box {
              background: #fff;
              border: 2px solid #fef3c7;
              border-radius: 20px;
              padding: 18px;
              display: inline-block;
              margin-bottom: 20px;
              box-shadow: 0 8px 20px rgba(0,0,0,0.06);
            }
            .callout {
              font-size: 15px;
              font-weight: 900;
              color: #b45309;
              margin-bottom: 8px;
            }
            .instructions {
              font-size: 12px;
              color: #475569;
              font-weight: 600;
              line-height: 1.6;
              margin-bottom: 20px;
            }
            .footer-info {
              border-top: 1px dashed #cbd5e1;
              padding-top: 14px;
              font-size: 11px;
              color: #94a3b8;
              font-weight: 700;
            }
            @media print {
              body { padding: 0; background: none; }
              .poster { border: 2px solid #000; box-shadow: none; max-width: 100%; border-radius: 0; }
            }
          </style>
        </head>
        <body>
          <div class="poster">
            <div class="brand-badge">⚡ بوابة الطلب الذاتي المعتمدة</div>
            <h1>${shopName}</h1>
            <p class="subtitle">امسح الباركود بكاميرا هاتفك للطلب مباشرة</p>
            <div class="qr-box">
              <svg id="qr-svg" width="220" height="220">${document.getElementById('self-order-qr-code-svg')?.innerHTML || ''}</svg>
            </div>
            <div class="callout">📱 اطلب الآن بدون انتظار</div>
            <p class="instructions">
              وجه كاميرا هاتفك نحو الباركود أعلاه لتصفح الكتالوج والأسعار وإرسال طلبك فوراً بدون الحاجة لأي حساب أو تسجيل دخول.
            </p>
            <div class="footer-info">
              ${shopPhone ? '📞 هاتف: ' + shopPhone + ' • ' : ''}رمز المتجر: ${shopId}
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-xl animate-in fade-in duration-300 font-cairo" dir="rtl">
      <div className="relative w-full max-w-lg bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border-2 border-amber-500/30 rounded-[2.5rem] shadow-[0_25px_80px_rgba(0,0,0,0.85)] p-6 sm:p-8 space-y-6 overflow-hidden">
        
        {/* Glow ambient accent */}
        <div className="absolute top-0 right-1/2 translate-x-1/2 w-64 h-32 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800 relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-400 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/20 font-black">
              <QrCode size={24} />
            </div>
            <div>
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                <span>مشاركة باركود الطلب الذاتي</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  معزول للزبائن
                </span>
              </h3>
              <p className="text-xs text-slate-400 font-medium">
                {shopName} • رمز المتجر: <span className="font-mono text-amber-400 font-bold">{shopId}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-all"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-2xl border border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('cloud')}
            className={`py-2 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 ${
              activeTab === 'cloud'
                ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-md shadow-amber-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Globe size={14} />
            <span>🌐 سحابي عام (Cloud Online)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('lan')}
            className={`py-2 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 ${
              activeTab === 'lan'
                ? 'bg-gradient-to-r from-blue-500 to-cyan-500 text-white shadow-md shadow-blue-500/20'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Wifi size={14} />
            <span>📶 راوتر المحل (Local Wi-Fi)</span>
          </button>
        </div>

        {/* QR Box */}
        <div className="flex flex-col items-center justify-center p-6 bg-slate-950/80 rounded-3xl border border-slate-800/90 relative group">
          <div className="p-4 bg-white rounded-2xl shadow-2xl border-4 border-amber-500/30 relative">
            <div id="self-order-qr-code-svg">
              <QRCodeSVG
                value={activeUrl}
                size={180}
                level="H"
                includeMargin={true}
                imageSettings={shopLogo ? {
                  src: shopLogo,
                  x: undefined,
                  y: undefined,
                  height: 36,
                  width: 36,
                  excavate: true
                } : undefined}
              />
            </div>
          </div>

          <div className="mt-4 text-center space-y-1">
            <p className="text-xs font-bold text-amber-400 flex items-center justify-center gap-1.5">
              <ShieldCheck size={14} />
              <span>دخول مجاني 100% للزبون بدون حساب أو تسجيل دخول</span>
            </p>
            <p className="text-[11px] text-slate-400 max-w-sm">
              يفتح واجهة المنتجات المعزولة لمخزون هذا المتجر فقط بدون أي خلط مع أي متجر آخر.
            </p>
          </div>
        </div>

        {/* Link Input Bar */}
        <div className="flex items-center gap-2 p-2 bg-slate-950 rounded-2xl border border-slate-800 text-right">
          <input
            type="text"
            readOnly
            value={activeUrl}
            className="flex-1 bg-transparent px-3 text-xs font-mono text-slate-300 outline-none select-all overflow-hidden text-ellipsis"
            dir="ltr"
          />
          <button
            type="button"
            onClick={handleCopy}
            className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
              copied
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
            }`}
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            <span>{copied ? 'تم النسخ' : 'نسخ الرابط'}</span>
          </button>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
          <button
            type="button"
            onClick={handleNativeShare}
            className="py-3 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-2xl text-xs border border-slate-700 flex flex-col items-center justify-center gap-1.5 transition-all shadow-md"
          >
            <Share2 size={16} className="text-blue-400" />
            <span>مشاركة الرابط</span>
          </button>

          <button
            type="button"
            onClick={handleWhatsAppShare}
            className="py-3 px-3 bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-300 font-bold rounded-2xl text-xs border border-emerald-500/30 flex flex-col items-center justify-center gap-1.5 transition-all shadow-md"
          >
            <MessageCircle size={16} className="text-emerald-400" />
            <span>إرسال واتساب</span>
          </button>

          <button
            type="button"
            onClick={handlePrintPoster}
            className="py-3 px-3 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold rounded-2xl text-xs border border-slate-700 flex flex-col items-center justify-center gap-1.5 transition-all shadow-md"
          >
            <Printer size={16} className="text-amber-400" />
            <span>طباعة ملصق</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              storeLinkService.openInternalQuickOrderPortal(shopId, navigate);
            }}
            className="py-3 px-3 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-2xl text-xs flex flex-col items-center justify-center gap-1.5 transition-all shadow-lg shadow-amber-500/20 cursor-pointer"
          >
            <ExternalLink size={16} />
            <span>تجربة كزبون</span>
          </button>
        </div>

      </div>
    </div>
  );
};

export default SelfOrderShareModal;

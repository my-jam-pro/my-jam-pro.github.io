import React, { useState, useEffect, useMemo, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { 
  QrCode, 
  Copy, 
  Check, 
  Share2, 
  Printer, 
  ExternalLink, 
  MessageCircle, 
  Store, 
  Layers, 
  Download, 
  Sparkles,
  CheckSquare,
  Square,
  Save,
  Loader2,
  Wifi,
  Globe,
  Radio,
  Edit2,
  Flame,
  FlaskConical,
  Trash2,
  ShieldCheck,
  RotateCcw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { doc, getDoc, updateDoc, setDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import { UserProfile } from '../../types';
import { localMeshServer, LAN_DEFAULT_PORT } from '../../services/localMeshServer';
import { storeLinkService, DEFAULT_PRODUCTION_DOMAIN } from '../../services/storeLinkService';
import PromotionsManagerModal from '../admin/promotions/PromotionsManagerModal';

interface ShopQrShareCardProps {
  profile: UserProfile | null;
  shopSettings?: any;
  currentStore?: any;
  user?: any;
  onSettingsUpdated?: () => void;
}

export const ShopQrShareCard: React.FC<ShopQrShareCardProps> = ({
  profile,
  shopSettings,
  currentStore,
  user,
  onSettingsUpdated
}) => {
  const rawShopKey = useMemo(() => {
    const candidates = [
      currentStore?.id,
      currentStore?.storeId,
      shopSettings?.shopId,
      shopSettings?.storeId,
      profile?.shopId,
      profile?.storeId,
      profile?.ownerId,
      profile?.uid,
      user?.shopId,
      user?.uid,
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
  }, [currentStore, user, profile, shopSettings]);

  const navigate = useNavigate();
  const shopKey = rawShopKey;
  const cleanShopId = rawShopKey;
  const shopId = rawShopKey;
  const orderUrl = useMemo(() => {
    return storeLinkService.generateCloudOrderUrl(cleanShopId);
  }, [cleanShopId]);
  const shopName = currentStore?.name || shopSettings?.shopName || profile?.shopName || profile?.name || 'متجرنا المعتمد';
  const shopLogo = currentStore?.logoUrl || shopSettings?.shopLogo || profile?.shopLogo || '';

  // Mode Selection: Cloud vs Local Mesh
  const [activeQrMode, setActiveQrMode] = useState<'cloud' | 'lan'>('cloud');
  const [copied, setCopied] = useState(false);
  
  // Cloud Production Domain management (blocks sandbox run.app & aistudio.google.com 404s)
  const [cloudDomain, setCloudDomain] = useState<string>(() => {
    const savedSetting = shopSettings?.productionCloudDomain;
    if (savedSetting && !storeLinkService.isDevOrSandboxUrl(savedSetting)) {
      return storeLinkService.normalizeDomain(savedSetting);
    }
    return storeLinkService.getProductionCloudDomain();
  });
  const [isEditingCloudDomain, setIsEditingCloudDomain] = useState(false);
  const [tempCloudDomain, setTempCloudDomain] = useState(cloudDomain);
  const [isSavingDomain, setIsSavingDomain] = useState(false);
  const [domainWarning, setDomainWarning] = useState<string | null>(null);

  // LAN IP management
  const [lanIp, setLanIp] = useState<string>(() => localMeshServer.getSavedLanIp());
  const [isEditingIp, setIsEditingIp] = useState(false);
  const [tempIp, setTempIp] = useState(lanIp);

  // Promotions Management Modal State
  const [isPromotionsOpen, setIsPromotionsOpen] = useState(false);

  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [availableCategories, setAvailableCategories] = useState<string[]>([
    'هواتف ذكية', 
    'شواحن وكيابل', 
    'شاشات وقطع غيار', 
    'سماعات وصوتيات', 
    'كفرات وحمايات', 
    'بطاريات', 
    'إلكترونيات عامة'
  ]);
  const [isSavingCategories, setIsSavingCategories] = useState(false);

  // 🔐 Self-Order Customer Approval Mode (direct vs require_approval)
  const [approvalMode, setApprovalMode] = useState<'direct' | 'require_approval'>(() => {
    return shopSettings?.selfOrderApprovalMode || (shopSettings?.selfOrderApprovalRequired ? 'require_approval' : 'direct');
  });
  const [isSavingApprovalMode, setIsSavingApprovalMode] = useState(false);

  useEffect(() => {
    if (shopSettings?.selfOrderApprovalMode) {
      setApprovalMode(shopSettings.selfOrderApprovalMode);
    } else if (shopSettings?.selfOrderApprovalRequired !== undefined) {
      setApprovalMode(shopSettings.selfOrderApprovalRequired ? 'require_approval' : 'direct');
    }
  }, [shopSettings?.selfOrderApprovalMode, shopSettings?.selfOrderApprovalRequired]);

  const handleUpdateApprovalMode = async (mode: 'direct' | 'require_approval') => {
    setApprovalMode(mode);
    setIsSavingApprovalMode(true);
    try {
      const payload = {
        selfOrderApprovalMode: mode,
        selfOrderApprovalRequired: mode === 'require_approval',
        updatedAt: new Date().toISOString()
      };
      const targets = [cleanShopId, `master-${cleanShopId}`, profile?.ownerId, profile?.uid].filter(Boolean) as string[];
      for (const tid of Array.from(new Set(targets))) {
        await updateDoc(doc(db, 'settings', tid), payload).catch(async () => {
          await setDoc(doc(db, 'settings', tid), payload, { merge: true });
        });
        await updateDoc(doc(db, 'stores', tid), payload).catch(() => {});
      }
      if (onSettingsUpdated) onSettingsUpdated();
    } catch (e) {
      console.warn('Notice saving approval mode:', e);
    } finally {
      setIsSavingApprovalMode(false);
    }
  };

  // Sync cloud domain from shopSettings if updated remotely (ignoring sandbox run.app domains)
  useEffect(() => {
    if (shopSettings?.productionCloudDomain && !storeLinkService.isDevOrSandboxUrl(shopSettings.productionCloudDomain)) {
      const normalized = storeLinkService.normalizeDomain(shopSettings.productionCloudDomain);
      setCloudDomain(normalized);
      setTempCloudDomain(normalized);
      storeLinkService.setCustomCloudDomain(normalized);
    }
  }, [shopSettings?.productionCloudDomain]);

  // 1. Generate Permanent Cloud Online Link (Protected from sandbox run.app / aistudio.google.com 404s)
  const cloudOrderUrl = useMemo(() => {
    return storeLinkService.generateCloudOrderUrl(cleanShopId, cloudDomain);
  }, [cleanShopId, cloudDomain]);

  // 2. Generate Local Wi-Fi Router Offline Link: http://${localServerIp}:8765/order/${shopId}
  const lanOrderUrl = useMemo(() => {
    return storeLinkService.generateLanOrderUrl(cleanShopId, lanIp);
  }, [lanIp, cleanShopId]);

  const currentActiveUrl = activeQrMode === 'cloud' ? (cloudOrderUrl || orderUrl) : lanOrderUrl;

  const handleOpenInternalPortal = () => {
    storeLinkService.openInternalQuickOrderPortal(cleanShopId, navigate);
  };

  // Load existing enabled categories from settings
  useEffect(() => {
    if (shopSettings?.enabledSelfOrderCategories && Array.isArray(shopSettings.enabledSelfOrderCategories)) {
      setSelectedCategories(shopSettings.enabledSelfOrderCategories);
    } else {
      setSelectedCategories(availableCategories);
    }
  }, [shopSettings]);

  const handleCopy = () => {
    navigator.clipboard.writeText(currentActiveUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveLanIp = () => {
    const clean = tempIp.trim().replace(/^https?:\/\//i, '').replace(/:\d+.*$/, '').replace(/\/.*$/, '').trim();
    if (clean) {
      setLanIp(clean);
      localMeshServer.setSavedLanIp(clean);
      storeLinkService.setSavedLanIp(clean);
      setIsEditingIp(false);
    }
  };

  const handleSaveCloudDomain = async () => {
    const rawInput = tempCloudDomain.trim();
    if (rawInput && storeLinkService.isDevOrSandboxUrl(rawInput)) {
      setDomainWarning('⚠️ لا يمكن استخدام نطاقات المعاينة المؤقتة (run.app أو aistudio.google.com). تم تعيين الدومين السحابي الرسمي الافتراضي للإنتاج.');
      setTimeout(() => setDomainWarning(null), 5000);
    } else {
      setDomainWarning(null);
    }

    const clean = rawInput && !storeLinkService.isDevOrSandboxUrl(rawInput)
      ? storeLinkService.normalizeDomain(rawInput)
      : DEFAULT_PRODUCTION_DOMAIN;

    setCloudDomain(clean);
    setTempCloudDomain(clean);
    storeLinkService.setCustomCloudDomain(clean);
    setIsEditingCloudDomain(false);

    // Save to Firestore settings & store doc
    const docId = profile?.shopId || profile?.ownerId || profile?.uid || cleanShopId;
    if (docId) {
      setIsSavingDomain(true);
      try {
        await updateDoc(doc(db, 'settings', docId), {
          productionCloudDomain: clean
        }).catch(async () => {
          await setDoc(doc(db, 'settings', docId), { productionCloudDomain: clean }, { merge: true });
        });
        await updateDoc(doc(db, 'stores', cleanShopId), {
          productionCloudDomain: clean
        }).catch(() => {});
        if (onSettingsUpdated) onSettingsUpdated();
      } catch (err) {
        console.warn('Error saving production cloud domain:', err);
      } finally {
        setIsSavingDomain(false);
      }
    }
  };

  const handleResetDefaultDomain = async () => {
    setDomainWarning(null);
    setCloudDomain(DEFAULT_PRODUCTION_DOMAIN);
    setTempCloudDomain(DEFAULT_PRODUCTION_DOMAIN);
    storeLinkService.clearCustomCloudDomain();
    setIsEditingCloudDomain(false);

    const docId = profile?.shopId || profile?.ownerId || profile?.uid || cleanShopId;
    if (docId) {
      try {
        await updateDoc(doc(db, 'settings', docId), {
          productionCloudDomain: DEFAULT_PRODUCTION_DOMAIN
        }).catch(async () => {
          await setDoc(doc(db, 'settings', docId), { productionCloudDomain: DEFAULT_PRODUCTION_DOMAIN }, { merge: true });
        });
        if (onSettingsUpdated) onSettingsUpdated();
      } catch (err) {}
    }
  };

  const handleShareWhatsApp = () => {
    const isCloud = activeQrMode === 'cloud';
    const message = isCloud
      ? `مرحباً بك! يمكنك الآن تصفح قائمة منتجات وأسعار [${shopName}] والطلب المباشر من خلال رابط متجرنا المعتمد عبر نظام JAM System Pro:\n\n${cloudOrderUrl}\n\nنسعد بخدمتكم دائماً!`
      : `خدمة زوار وصالة [${shopName}]: اتصل بشبكة واي فاي المحل مجاناً وامسح الرابط لتصفح المنتجات والطلب المباشر بدون الحاجة لرصيد إنترنت:\n\n${lanOrderUrl}\n\nنظام الشبكة المحلية السريعة • JAM System Pro`;

    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
  };

  const handleSaveCategories = async () => {
    if (!profile?.ownerId) return;
    setIsSavingCategories(true);
    try {
      const docId = profile.shopId || profile.ownerId;
      await updateDoc(doc(db, 'settings', docId), {
        enabledSelfOrderCategories: selectedCategories
      });
      if (onSettingsUpdated) onSettingsUpdated();
    } catch (err) {
      console.warn('Error saving categories:', err);
    } finally {
      setIsSavingCategories(false);
    }
  };

  const toggleCategory = (cat: string) => {
    setSelectedCategories(prev => 
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
    );
  };

  // 🖨️ Print Wall Mounting Poster for Shop Customers
  const handlePrintPoster = (mode: 'cloud' | 'lan' | 'dual' = activeQrMode) => {
    const printWindow = window.open('', '_blank', 'width=750,height=900');
    if (!printWindow) return;

    const isDual = mode === 'dual';
    const isLan = mode === 'lan';

    printWindow.document.write(`
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="utf-8" />
        <title>ملصق جداري للطلب الذاتي - ${shopName}</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap');
          @page { size: A4 portrait; margin: 10mm; }
          body {
            font-family: 'Cairo', sans-serif;
            text-align: center;
            padding: 15px;
            margin: 0;
            color: #0f172a;
            background: #fff;
          }
          .poster {
            border: 4px solid #d97706;
            border-radius: 28px;
            padding: 30px 25px;
            max-width: 520px;
            margin: 0 auto;
            box-shadow: 0 10px 25px rgba(0,0,0,0.05);
          }
          .logo {
            width: 75px;
            height: 75px;
            object-fit: contain;
            margin-bottom: 12px;
            border-radius: 16px;
          }
          .shop-title {
            font-size: 26px;
            font-weight: 900;
            margin: 5px 0;
            color: #1e293b;
          }
          .badge {
            display: inline-block;
            background: #fef3c7;
            color: #b45309;
            border: 1px solid #fde68a;
            padding: 4px 14px;
            border-radius: 20px;
            font-size: 13px;
            font-weight: 800;
            margin-bottom: 18px;
          }
          .headline {
            font-size: 18px;
            font-weight: 900;
            color: #b45309;
            margin: 10px 0 6px 0;
          }
          .wifi-instructions {
            background: #f1f5f9;
            border: 2px dashed #94a3b8;
            border-radius: 18px;
            padding: 12px 18px;
            margin: 15px 0;
            font-size: 14px;
            font-weight: 800;
            color: #0f172a;
            line-height: 1.6;
          }
          .qr-container {
            display: flex;
            justify-content: center;
            gap: 20px;
            margin: 20px 0;
          }
          .qr-box {
            background: #fff;
            padding: 12px;
            border: 2px solid #cbd5e1;
            border-radius: 18px;
            display: inline-block;
          }
          .qr-label {
            font-size: 12px;
            font-weight: 800;
            margin-top: 8px;
            color: #475569;
          }
          .url-text {
            font-family: monospace;
            font-size: 12px;
            font-weight: bold;
            color: #64748b;
            word-break: break-all;
            direction: ltr;
            margin-top: 8px;
          }
          .features {
            display: flex;
            justify-content: space-around;
            margin: 20px 0 10px 0;
            font-size: 12px;
            font-weight: bold;
            color: #334155;
            border-top: 1px solid #e2e8f0;
            padding-top: 15px;
          }
          .footer {
            font-size: 11px;
            color: #94a3b8;
            margin-top: 18px;
            border-top: 1px dashed #cbd5e1;
            padding-top: 10px;
          }
        </style>
      </head>
      <body>
        <div class="poster">
          ${shopLogo ? `<img src="${shopLogo}" class="logo" />` : ''}
          <div class="shop-title">${shopName}</div>
          <div class="badge">بوابة الطلب الذاتي المعتمدة</div>

          ${isLan ? `
            <div class="headline">📶 اطلب بدون إنترنت عبر شبكة المحل الداخلية</div>
            <div class="wifi-instructions">
              ✨ اتصل بشبكة واي فاي المحل مجاناً (بدون كلمة سر)<br />
              وامسح الكود لتصفح المنتجات والطلب فورياً بدون الحاجة لرصيد إنترنت!
            </div>
            <div class="qr-box">
              <img src="https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(lanOrderUrl)}" width="230" height="230" />
              <div class="qr-label">كود شبكة المحل المحلية (Local Offline)</div>
            </div>
            <div class="url-text">${lanOrderUrl}</div>
          ` : isDual ? `
            <div class="headline">📱 تصفح المنتجات والأسعار واطلب مباشرة</div>
            <div class="wifi-instructions">
              يمكنك الطلب عبر الإنترنت من أي مكان، أو الاتصال بواي فاي المحل والطلب مجاناً بدون رصيد نت!
            </div>
            <div class="qr-container">
              <div>
                <div class="qr-box">
                  <img src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(cloudOrderUrl)}" width="160" height="160" />
                </div>
                <div class="qr-label">🌐 رابط الإنترنت السحابي</div>
              </div>
              <div>
                <div class="qr-box">
                  <img src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(lanOrderUrl)}" width="160" height="160" />
                </div>
                <div class="qr-label">📶 شبكة المحل (أوفلاين)</div>
              </div>
            </div>
          ` : `
            <div class="headline">🌐 امسح الكود بالهاتف للتصفح والطلب المباشر</div>
            <div class="qr-box">
              <img src="https://api.qrserver.com/v1/create-qr-code/?size=260x260&data=${encodeURIComponent(cloudOrderUrl)}" width="230" height="230" />
              <div class="qr-label">باركود الطلب السحابي المعتمد</div>
            </div>
            <div class="url-text">${cloudOrderUrl}</div>
            <div class="wifi-instructions">
              📱 وجّه كاميرا هاتفك نحو الباركود لفتح القائمة والأسعار المعتمدة فورياً
            </div>
          `}

          <div class="features">
            <span>⚡ سرعة استجابة 0ms</span>
            <span>🛒 سلة فورية لدى الكاشير</span>
            <span>🛡️ أسعار معتمدة رسمياً</span>
          </div>

          <div class="footer">
            مدعوم بنظام JAM System Pro لإدارة المبيعات والتجارة الذكية والشبكات المعزولة
          </div>
        </div>
        <script>
          window.onload = function() {
            setTimeout(function() { window.print(); }, 400);
          }
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 border border-amber-500/30 rounded-3xl p-6 sm:p-8 text-slate-100 shadow-2xl space-y-6" dir="rtl">
      
      {/* Title & Mode Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
            <QrCode size={28} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg sm:text-xl font-black text-white">
                منظومة باركود الطلب الذاتي المزدوج (Cloud & Local Wi-Fi)
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Hub 8765
              </span>
            </div>
            <p className="text-xs text-slate-400 font-medium mt-0.5">
              توليد باركود سحابي أونلاين، وباركود شبكة واي فاي محلية بدون إنترنت
            </p>
          </div>
        </div>

        {/* Print & Promo Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPromotionsOpen(true)}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-500/20 via-yellow-500/20 to-amber-500/20 hover:from-amber-500 hover:to-yellow-500 text-amber-300 hover:text-slate-950 font-black rounded-xl text-xs border border-amber-500/40 shadow-md active:scale-95 transition-all"
          >
            <Flame size={16} className="text-amber-400" />
            <span>🔥 إدارة العروض والخصومات الترويجية</span>
          </button>

          <button
            onClick={() => handlePrintPoster('dual')}
            className="flex items-center justify-center gap-2 px-3.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-bold rounded-xl text-xs border border-slate-700 active:scale-95 transition-all"
            title="طباعة ملصق يدمج الباركود السحابي والباركود المحلي معاً"
          >
            <Printer size={15} />
            <span>طباعة ملصق مزدوج</span>
          </button>

          <button
            onClick={() => handlePrintPoster(activeQrMode)}
            className="flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-amber-500/20 active:scale-95 transition-all"
          >
            <Printer size={16} />
            <span>طباعة الملصق المحدد</span>
          </button>
        </div>
      </div>

      {/* 🏬 Real Store Dedicated Portal Banner */}
      <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-slate-950 border border-amber-500/40 rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-lg shadow-amber-950/20">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-400 text-slate-950 flex items-center justify-center shrink-0 shadow-md">
            <Store size={22} className="stroke-[2.5]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-black text-white">
                بوابة المتجر والطلب الذاتي: {shopName}
              </h4>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                معرف المتجر: {cleanShopId}
              </span>
            </div>
            <p className="text-xs text-slate-300 font-medium mt-0.5">
              باركود ورابط مخصص ومعزول تماماً لمؤسستك يربط زبائنك مباشرة بمنتجاتك وسلتك الخاصة
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
          <button
            type="button"
            onClick={handleOpenInternalPortal}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-xl text-xs shadow-md shadow-amber-500/20 transition-all cursor-pointer"
          >
            <ExternalLink size={14} />
            <span>📱 فتح بوابة المتجر كزبون</span>
          </button>
        </div>
      </div>

      {/* QR Mode Switcher Tabs */}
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
          <span>🌐 باركود الرابط السحابي (Cloud Online QR)</span>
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
          <span>📶 باركود شبكة المحل المحلية (Zero-Internet LAN QR)</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        
        {/* Left / QR Column */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center bg-slate-950/60 p-6 rounded-3xl border border-slate-800/80 space-y-4">
          <div className="p-4 bg-white rounded-2xl shadow-xl border-4 border-amber-500/30">
            <QRCodeSVG
              value={currentActiveUrl}
              size={190}
              level="H"
              includeMargin={true}
              imageSettings={shopLogo ? {
                src: shopLogo,
                x: undefined,
                y: undefined,
                height: 38,
                width: 38,
                excavate: true
              } : undefined}
            />
          </div>
          <div className="text-center space-y-1">
            <h4 className="text-sm font-black text-white">{shopName}</h4>
            <p className="text-[11px] text-slate-400 font-medium">
              {activeQrMode === 'cloud' 
                ? 'يعمل عبر الإنترنت من أي مكان' 
                : 'يعمل عبر راوتر المحل بدون إنترنت على المنفذ 8765'}
            </p>
          </div>
        </div>

        {/* Right / Share & Link Details */}
        <div className="lg:col-span-7 space-y-5">
          
          {/* 🌐 Production Cloud Domain Editor if in Cloud Mode */}
          {activeQrMode === 'cloud' && (
            <div className="p-3.5 bg-amber-950/25 border border-amber-500/30 rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-amber-300">
                <span className="flex items-center gap-1.5">
                  <Globe size={14} className="text-amber-400" />
                  <span>الدومين السحابي الرسمي / Production URL:</span>
                </span>
                <div className="flex items-center gap-2">
                  {!isEditingCloudDomain ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setTempCloudDomain(cloudDomain);
                          setIsEditingCloudDomain(true);
                        }}
                        className="text-[11px] text-amber-400 hover:text-white flex items-center gap-1 underline cursor-pointer"
                      >
                        <Edit2 size={12} />
                        <span>تعيين / تعديل الدومين</span>
                      </button>
                      {cloudDomain !== DEFAULT_PRODUCTION_DOMAIN && (
                        <button
                          type="button"
                          onClick={handleResetDefaultDomain}
                          className="text-[11px] text-slate-400 hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                          title="استعادة رابط Firebase Hosting الافتراضي"
                        >
                          <RotateCcw size={11} />
                          <span>افتراضي</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={handleSaveCloudDomain}
                      disabled={isSavingDomain}
                      className="text-[11px] text-emerald-400 font-bold hover:text-white flex items-center gap-1 cursor-pointer"
                    >
                      {isSavingDomain ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                      <span>حفظ الدومين</span>
                    </button>
                  )}
                </div>
              </div>

              {isEditingCloudDomain ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={tempCloudDomain}
                      onChange={(e) => setTempCloudDomain(e.target.value)}
                      placeholder={DEFAULT_PRODUCTION_DOMAIN}
                      className="flex-1 bg-slate-900 border border-amber-500/60 rounded-xl px-3 py-2 text-xs font-mono text-amber-300 outline-none text-left"
                      dir="ltr"
                    />
                    <button
                      type="button"
                      onClick={handleSaveCloudDomain}
                      disabled={isSavingDomain}
                      className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black cursor-pointer"
                    >
                      تطبيق
                    </button>
                    <button
                      type="button"
                      onClick={handleResetDefaultDomain}
                      className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold border border-slate-700 cursor-pointer"
                      title="استعادة رابط الإنتاج الافتراضي"
                    >
                      الافتراضي
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    الرابط الافتراضي الثابت للنظام: <span className="font-mono text-amber-400">{DEFAULT_PRODUCTION_DOMAIN}</span> (يتم حظر روابط المعاينة المؤقتة <span className="font-mono text-rose-400">run.app</span> تلقائياً لمنع خطأ 404 لدى الزبائن).
                  </p>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span className="truncate">
                    النطاق المعتمد: <span className="font-mono text-amber-400 font-bold" dir="ltr">{cloudDomain}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
                    محمي ضد أخطاء 404
                  </span>
                </div>
              )}

              {domainWarning && (
                <p className="text-[11px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-1.5">
                  {domainWarning}
                </p>
              )}
            </div>
          )}

          {/* LAN IP Editor if in LAN Mode */}
          {activeQrMode === 'lan' && (
            <div className="p-3.5 bg-blue-950/30 border border-blue-500/30 rounded-2xl space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-blue-300">
                <span className="flex items-center gap-1.5">
                  <Radio size={14} className="text-cyan-400 animate-pulse" />
                  <span>عنوان IP لجهاز الكاشير على راوتر المحل:</span>
                </span>
                {!isEditingIp ? (
                  <button
                    onClick={() => {
                      setTempIp(lanIp);
                      setIsEditingIp(true);
                    }}
                    className="text-[11px] text-blue-400 hover:text-white flex items-center gap-1 underline"
                  >
                    <Edit2 size={12} />
                    <span>تعديل الـ IP</span>
                  </button>
                ) : (
                  <button
                    onClick={handleSaveLanIp}
                    className="text-[11px] text-emerald-400 font-bold hover:text-white flex items-center gap-1"
                  >
                    <Check size={12} />
                    <span>حفظ التعديل</span>
                  </button>
                )}
              </div>

              {isEditingIp ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={tempIp}
                    onChange={(e) => setTempIp(e.target.value)}
                    placeholder="192.168.1.50"
                    className="flex-1 bg-slate-900 border border-blue-500/60 rounded-xl px-3 py-2 text-xs font-mono text-cyan-300 outline-none"
                    dir="ltr"
                  />
                  <button
                    onClick={handleSaveLanIp}
                    className="px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold"
                  >
                    تطبيق
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  الجهاز يعمل كخادم محلي على المنفذ <span className="font-mono text-amber-400 font-bold">8765</span> بالصيغة <span className="font-mono text-cyan-300" dir="ltr">http://{lanIp}:8765/order/{cleanShopId}</span> ليفتح مباشرة من أي هاتف متصل بنفس الراوتر دون الحاجة للإنترنت.
                </p>
              )}
            </div>
          )}

          {/* Permanent Link Input Box */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-slate-300">
              {activeQrMode === 'cloud' ? 'الرابط السحابي الثابت للطلب الذاتي:' : 'رابط شبكة الواي فاي المحلية (Local Wi-Fi QR):'}
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={currentActiveUrl}
                className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-xs font-mono text-amber-400 outline-none text-left"
                dir="ltr"
              />
              <button
                onClick={handleCopy}
                className="px-4 py-3 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold border border-slate-700 flex items-center gap-1.5 transition-all shrink-0"
              >
                {copied ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
                <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
              </button>
            </div>
          </div>

          {/* Quick Share Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={handleShareWhatsApp}
              className="flex items-center justify-center gap-2 py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs shadow-lg shadow-emerald-600/20 active:scale-95 transition-all"
            >
              <MessageCircle size={16} />
              <span>مشاركة عبر الواتساب</span>
            </button>
            <button
              type="button"
              onClick={handleOpenInternalPortal}
              className="flex items-center justify-center gap-2 py-3 px-4 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white font-bold rounded-xl text-xs transition-all cursor-pointer"
            >
              <ExternalLink size={16} className="text-amber-400" />
              <span>معاينة الرابط كزبون</span>
            </button>
          </div>

          {/* 🔐 Self-Order Customer Entry & Approval Control (Requested by user) */}
          <div className="pt-4 border-t border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <h5 className="text-xs font-black text-white flex items-center gap-1.5">
                  <ShieldCheck size={15} className="text-emerald-400" />
                  <span>آلية دخول عميل الطلب الذاتي عبر الباركود:</span>
                </h5>
                <p className="text-[10px] text-slate-400">تحكم فيما إذا كان الزبون يدخل للمتجر مباشرة أو يتطلب موافقة الكاشير أولاً</p>
              </div>
              {isSavingApprovalMode && (
                <span className="text-[10px] text-amber-300 flex items-center gap-1">
                  <Loader2 size={12} className="animate-spin" />
                  جاري الحفظ...
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleUpdateApprovalMode('direct')}
                className={`p-3 rounded-2xl border text-right transition-all flex flex-col gap-1.5 cursor-pointer ${
                  approvalMode === 'direct'
                    ? 'bg-emerald-500/15 border-emerald-500/60 shadow-md shadow-emerald-500/10 ring-1 ring-emerald-500/30'
                    : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 opacity-70'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-black ${approvalMode === 'direct' ? 'text-emerald-300' : 'text-slate-300'}`}>
                    🟢 دخول مباشر وتصفح فوري (بدون موافقة)
                  </span>
                  {approvalMode === 'direct' && <Check size={14} className="text-emerald-400 stroke-[3]" />}
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  العميل يدخل للمتجر فوراً ويتصفح الأصناف والأسعار بدون انتظار. يسجل اسمه ورقمه فقط عند تأكيد إرسال الطلب.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleUpdateApprovalMode('require_approval')}
                className={`p-3 rounded-2xl border text-right transition-all flex flex-col gap-1.5 cursor-pointer ${
                  approvalMode === 'require_approval'
                    ? 'bg-amber-500/15 border-amber-500/60 shadow-md shadow-amber-500/10 ring-1 ring-amber-500/30'
                    : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 opacity-70'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-black ${approvalMode === 'require_approval' ? 'text-amber-300' : 'text-slate-300'}`}>
                    🟡 يتطلب موافقة التاجر قبل الدخول
                  </span>
                  {approvalMode === 'require_approval' && <Check size={14} className="text-amber-400 stroke-[3]" />}
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  العميل يرسل طلب دخول وتحديد صنف (مواطن/تاجر) وينتظر موافقة الكاشير أو التاجر أولاً قبل تصفح الأسعار.
                </p>
              </button>
            </div>
          </div>

          {/* Categories Filter Selection for Self-Order */}
          <div className="pt-4 border-t border-slate-800 space-y-3">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <h5 className="text-xs font-black text-white flex items-center gap-1.5">
                  <Layers size={14} className="text-amber-400" />
                  <span>الأقسام المتاحة للطلب الذاتي:</span>
                </h5>
                <p className="text-[10px] text-slate-400">حدد الأقسام التي ترغب بظهورها للزبائن في صفحة الطلب</p>
              </div>
              <button
                onClick={handleSaveCategories}
                disabled={isSavingCategories}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg text-[11px] font-bold transition-all disabled:opacity-50"
              >
                {isSavingCategories ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                <span>حفظ الأقسام</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {availableCategories.map(cat => {
                const isSelected = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-bold transition-all text-right ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                        : 'bg-slate-950/40 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {isSelected ? (
                      <CheckSquare size={14} className="text-amber-400 shrink-0" />
                    ) : (
                      <Square size={14} className="text-slate-600 shrink-0" />
                    )}
                    <span className="truncate">{cat}</span>
                  </button>
                );
              })}
            </div>
          </div>

        </div>

      </div>

      {/* 🔥 Merchant Promotions Management Modal */}
      {isPromotionsOpen && (
        <PromotionsManagerModal
          isOpen={isPromotionsOpen}
          onClose={() => setIsPromotionsOpen(false)}
          shopId={shopId}
          shopCurrency={shopSettings?.currency || profile?.currency || 'ريال'}
        />
      )}

    </div>
  );
};

export default ShopQrShareCard;

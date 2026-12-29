import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  Printer, 
  Share2, 
  Copy, 
  Check, 
  Sparkles, 
  Store, 
  User, 
  Phone, 
  MapPin, 
  Calendar, 
  ShieldCheck, 
  Crown, 
  Smartphone, 
  Monitor, 
  KeyRound, 
  Mail, 
  Eye, 
  EyeOff, 
  QrCode, 
  ExternalLink, 
  Download, 
  Gift, 
  MessageCircle, 
  Send,
  Layers,
  Award,
  Lock,
  CheckCircle2,
  Barcode,
  FileText,
  Loader2
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import confetti from 'canvas-confetti';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { useAppLinks, OFFICIAL_PROJECT_LINKS } from '../services/appLinksService';

export interface CreatedShopDetails {
  uid: string;
  shopName: string;
  ownerName: string;
  phone: string;
  shopPhone?: string;
  address?: string;
  googleMapsUrl?: string;
  shopLogo?: string;
  barcodePrefix?: string;
  barcodeStrategy?: 'international' | 'custom_prefix';
  businessType: 'importer' | 'mega_wholesale' | 'wholesale' | 'retailer';
  businessTypeLabel: string;
  email: string;
  password: string;
  subscriptionDurationLabel: string;
  subscriptionExpiryDate: string;
  planTierLabel: string;
  customerAppLicenseActive: boolean;
  customerAppDurationLabel: string;
  customerAppMaxClients: number;
  allowedPlatformsLabel: string;
  maxDevicesCount: number;
  supportPhone: string;
  customerPortalUrl: string;
  apkDownloadUrl: string;
  customerApkDownloadUrl?: string;
  exeDownloadUrl: string;
  webAppUrl: string;
  prefixedUsername?: string;
  referralOfferText?: string;
  createdAtText?: string;
}

interface CreatedShopTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  shopData: CreatedShopDetails | null;
}

export default function CreatedShopTicketModal({
  isOpen,
  onClose,
  shopData
}: CreatedShopTicketModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(true);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);
  const ticketRef = useRef<HTMLDivElement>(null);

  const { links: universalLinks } = useAppLinks();

  useEffect(() => {
    if (isOpen && shopData) {
      // Fire festive confetti animation
      try {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#d4af37', '#10b981', '#3b82f6', '#f59e0b', '#ffffff']
        });
      } catch (e) {
        console.log('Confetti effect skipped:', e);
      }
    }
  }, [isOpen, shopData]);

  if (!isOpen || !shopData) return null;

  const cleanUsername = shopData.prefixedUsername || (shopData.email.includes('@') ? shopData.email.split('@')[0] : shopData.email);
  const defaultSupportPhone = universalLinks.ownerPhone || '772315106';
  const cleanPhoneDigits = defaultSupportPhone.replace(/[^0-9]/g, '');
  const cleanSupportPhoneForWa = cleanPhoneDigits.startsWith('967') ? cleanPhoneDigits : `967${cleanPhoneDigits}`;
  const cleanRecipientPhoneForWa = shopData.phone ? shopData.phone.replace(/[^0-9]/g, '') : '';
  
  const cleanDownload = (candidate?: string, fallback?: string) => {
    const val = (candidate || '').trim();
    if (!val || val.includes('/downloads/') || val.includes('jam_pro.') || val.includes('customer_portal.apk') || val.includes('localhost')) {
      return fallback || '';
    }
    return val;
  };

  const resolvedApkUrl = cleanDownload(universalLinks.apkDownloadUrl, cleanDownload(shopData.apkDownloadUrl, OFFICIAL_PROJECT_LINKS.merchantApkDirectUrl));
  const resolvedCustomerApkUrl = cleanDownload(universalLinks.customerApkDownloadUrl, cleanDownload(shopData.customerApkDownloadUrl, OFFICIAL_PROJECT_LINKS.customerApkDirectUrl));
  const resolvedExeUrl = cleanDownload(universalLinks.exeDownloadUrl, cleanDownload(shopData.exeDownloadUrl, OFFICIAL_PROJECT_LINKS.desktopExeDirectUrl));
  const resolvedWebUrl = cleanDownload(universalLinks.webAppUrl, cleanDownload(shopData.webAppUrl, OFFICIAL_PROJECT_LINKS.websiteUrl));
  const resolvedPortalUrl = shopData.uid
    ? `${OFFICIAL_PROJECT_LINKS.websiteUrl.replace(/\/$/, '')}/#/portal?store=${shopData.uid}`
    : cleanDownload(universalLinks.customerPortalUrl, cleanDownload(shopData.customerPortalUrl, `${OFFICIAL_PROJECT_LINKS.websiteUrl.replace(/\/$/, '')}/#/portal`));
  const resolvedReleasesUrl = OFFICIAL_PROJECT_LINKS.githubReleasesUrl;
  
  const portalOrAppUrl = resolvedPortalUrl || resolvedWebUrl || OFFICIAL_PROJECT_LINKS.websiteUrl;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=400x400&data=${encodeURIComponent(portalOrAppUrl)}`;
  const youtubeTutorialsUrl = universalLinks.youtubeTutorialsUrl || 'https://www.youtube.com/@jamstore-h1c';
  const telegramChannelUrl = universalLinks.telegramChannelUrl || 'https://t.me/jampronet';
  const whatsappChannelUrl = universalLinks.whatsappChannelUrl || 'https://whatsapp.com/channel/0029VbE4Jzk8KMqgIy0UdM3B';
  const facebookPageUrl = universalLinks.facebookPageUrl || 'https://www.facebook.com/share/1A56EEyqL6/';

  const referralOffer = universalLinks.referralOfferText || shopData.referralOfferText || 
    'عند دعوة 5 من أصحاب المحلات للاشتراك في المنظومة، تحصل فوراً على اشتراك مجاني لمدة 6 شهور بكافة مميزات وخدمات النظام!';

  // Format full WhatsApp & Share text with comprehensive accounting ERP & Merchant Linking description
  const fullShareText = `🎉 *تهانينا! تم إنشاء وتفعيل حساب متجركم بنجاح في منظومة JAM System Pro الذكية*

👑 *بيانات المتجر والمالك:*
• اسم المحل: ${shopData.shopName}
• اسم المالك: ${shopData.ownerName}
• رقم هاتف المالك: ${shopData.phone}${shopData.shopPhone ? `\n• رقم هاتف المحل: ${shopData.shopPhone}` : ''}
• العنوان والموقع: ${shopData.address || 'اليمن'}
• تصنيف المتجر: ${shopData.businessTypeLabel}

💼 *عن منظومة JAM System Pro المحاسبية:*
برنامج محاسبي وإداري متكامل وشامل لإدارة المبيعات، المخازن، الصناديق، والفواتير، مزود بنظام محادثة تجارية ذكية وارتباط إلكتروني مباشر بين التجار والعملاء، يتيح لك عرض وتسويق منتجاتك لعملائك المرتبطين بك عبر الباركود المباشر، نظام الطلبات الإلكترونية، أو مفاتيح الارتباط الآمنة (Linkage Keys)، مع عزل سحابي تام للبيانات وخصوصية مطلقة للأسعار (بحيث لا يشاهد أسعارك الخاصة إلا العميل المرتبط بك والمصرح له بمشاهدة سعر البيع المخصص له).

💳 *تفاصيل الاشتراك والتراخيص:*
• باقة المنظومة: ${shopData.planTierLabel}
• مدة الاشتراك: ${shopData.subscriptionDurationLabel} (ينتهي في: ${shopData.subscriptionExpiryDate})
• رخصة تطبيق الزبائن VIP: ${shopData.customerAppLicenseActive ? `مفعلة بنجاح ✅ (سعة: ${shopData.customerAppMaxClients} زبون - مدة: ${shopData.customerAppDurationLabel})` : 'غير مفعلة'}
• صلاحيات الأجهزة: ${shopData.allowedPlatformsLabel} (بحد أقصى ${shopData.maxDevicesCount} أجهزة)

🔐 *بيانات تسجيل الدخول:*
• اسم المستخدم للدخول: ${cleanUsername}
• كلمة المرور: ${shopData.password}

📷 *رابط صورة باركود المحل المولد للمسح المباشر (QR Code):*
${qrImageUrl}

📲 *روابط تحميل أحدث إصدارات المنظومة (تحديث تلقائي لآخر نسخة):*
• 📱 تحميل تطبيق التجار والمتاجر (Jam Store - Android APK):
${resolvedApkUrl}
• 💻 تحميل برنامج الكمبيوتر (Jam Store - Windows EXE):
${resolvedExeUrl}
• 🛍️ تحميل تطبيق الزبائن (Store Pro - Android APK):
${resolvedCustomerApkUrl}
• 🌐 رابط تسجيل الدخول السحابي والموقع الرسمي (Web):
${resolvedWebUrl}
• 👑 رابط بوابة الزبائن والارتباط المباشر:
${resolvedPortalUrl}
• 📦 صفحة جميع الإصدارات المباشرة (بديل احتياطي):
${resolvedReleasesUrl}

📺 *قنوات الشروحات والمتابعة الرسمية:*
• قناة اليوتيوب لمشاهدة الشروحات: ${youtubeTutorialsUrl}
• قناة التلجرام الرسمية: ${telegramChannelUrl}
• قناة الواتساب الرسمية: ${whatsappChannelUrl}
• صفحة الفيسبوك الرسمية: ${facebookPageUrl}

🛡️ *ملاحظة هامة:*
يلزم توفر اتصال بالإنترنت عند تسجيل الدخول لأول مرة فقط لتوثيق وتنشيط الحساب، ويعمل البرنامج بعدها بكامل مميزاته وقدراته التشغيلية دون الحاجة للإنترنت (أوفلاين).

🎁 *عرض حصري خاص:*
${referralOffer}

📞 *للتواصل المباشر مع مالك المنظومة والدعم الفني المعتمد:*
هاتف / واتساب: ${defaultSupportPhone} (+967 ${defaultSupportPhone})
رابط المحادثة المباشر: https://wa.me/${cleanSupportPhoneForWa}

🌟 نتمنى لكم تجارة رابحة ومبيعات مباركة!`;

  const fallbackCopyText = (text: string) => {
    try {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.top = '-9999px';
      textArea.style.left = '-9999px';
      textArea.setAttribute('readonly', '');
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
    } catch {}
  };

  const copyToClipboard = (text: string, keyName: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && document.hasFocus()) {
        navigator.clipboard.writeText(text).catch(() => {
          fallbackCopyText(text);
        });
      } else {
        fallbackCopyText(text);
      }
    } catch {
      fallbackCopyText(text);
    }
    setCopiedKey(keyName);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handlePrint = () => {
    try {
      const existingFrame = document.getElementById('jam-voucher-print-iframe');
      if (existingFrame) existingFrame.remove();

      const iframe = document.createElement('iframe');
      iframe.id = 'jam-voucher-print-iframe';
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (!doc) {
        window.print();
        return;
      }

      doc.open();
      doc.write(`
        <!DOCTYPE html>
        <html dir="rtl" lang="ar">
        <head>
          <meta charset="UTF-8" />
          <title>سند اشتراك وتفعيل متجر - ${shopData.shopName}</title>
          <style>
            @page { size: A4; margin: 12mm; }
            body {
              font-family: 'Cairo', 'Tajawal', 'Segoe UI', Tahoma, sans-serif;
              direction: rtl;
              background: #ffffff;
              color: #0f172a;
              margin: 0;
              padding: 16px;
            }
            .voucher-card {
              border: 3px solid #d4af37;
              border-radius: 18px;
              padding: 24px;
              max-width: 740px;
              margin: 0 auto;
              background: #ffffff;
            }
            .header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              border-bottom: 2px dashed #d4af37;
              padding-bottom: 16px;
              margin-bottom: 18px;
            }
            .title {
              font-size: 22px;
              font-weight: 900;
              color: #0f172a;
              margin: 0 0 6px 0;
            }
            .subtitle {
              font-size: 13px;
              font-weight: 700;
              color: #b45309;
            }
            .grid {
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 10px;
              margin-bottom: 16px;
            }
            .box {
              border: 1px solid #cbd5e1;
              border-radius: 10px;
              padding: 10px 14px;
              background: #f8fafc;
            }
            .label {
              font-size: 11px;
              color: #64748b;
              font-weight: 700;
              display: block;
              margin-bottom: 3px;
            }
            .val {
              font-size: 14px;
              color: #0f172a;
              font-weight: 900;
            }
            .creds {
              border: 2px solid #10b981;
              border-radius: 12px;
              padding: 14px;
              background: #ecfdf5;
              margin-bottom: 16px;
            }
            .creds-title {
              font-size: 14px;
              font-weight: 900;
              color: #065f46;
              margin-bottom: 10px;
            }
            .mono {
              font-family: monospace;
              font-size: 17px;
              font-weight: 900;
              direction: ltr;
              display: inline-block;
            }
            .footer {
              margin-top: 16px;
              padding-top: 12px;
              border-top: 1px solid #e2e8f0;
              font-size: 12px;
              color: #475569;
              text-align: center;
              font-weight: 700;
            }
          </style>
        </head>
        <body>
          <div class="voucher-card">
            <div class="header">
              <div>
                <div class="subtitle">JAM SYSTEM PRO • وثيقة وسند اشتراك رسمي معتمد ✅</div>
                <h1 class="title">${shopData.shopName}</h1>
                <div style="font-size:13px;color:#334155;font-weight:700;">
                  المالك: ${shopData.ownerName} • الجوال: ${shopData.phone} • العنوان: ${shopData.address || 'اليمن'}
                </div>
              </div>
              <div style="text-align:center;">
                <img src="${qrImageUrl}" width="95" height="95" style="border:1px solid #d4af37;border-radius:10px;padding:4px;" />
              </div>
            </div>

            <div class="creds">
              <div class="creds-title">🔐 بيانات تسجيل الدخول الرسمية للنظام:</div>
              <div class="grid" style="margin-bottom:0;">
                <div class="box" style="background:#ffffff;">
                  <span class="label">اسم المستخدم الموحد للدخول:</span>
                  <span class="val mono" style="color:#047857;">${cleanUsername}</span>
                </div>
                <div class="box" style="background:#ffffff;">
                  <span class="label">كلمة المرور السرية:</span>
                  <span class="val mono" style="color:#b45309;">${shopData.password}</span>
                </div>
              </div>
            </div>

            <div class="grid">
              <div class="box">
                <span class="label">تصنيف المتجر:</span>
                <span class="val">${shopData.businessTypeLabel}</span>
              </div>
              <div class="box">
                <span class="label">باقة المنظومة:</span>
                <span class="val">${shopData.planTierLabel}</span>
              </div>
              <div class="box">
                <span class="label">مدة الاشتراك:</span>
                <span class="val">${shopData.subscriptionDurationLabel}</span>
              </div>
              <div class="box">
                <span class="label">تاريخ الانتهاء:</span>
                <span class="val">${shopData.subscriptionExpiryDate}</span>
              </div>
            </div>

            <div class="box" style="margin-bottom:12px;">
              <span class="label">روابط الدخول وتحميل أحدث الإصدارات:</span>
              <div style="font-size:12px;font-family:monospace;direction:ltr;text-align:left;line-height:1.7;">
                <div>Web ERP: ${resolvedWebUrl}</div>
                <div>Customer VIP Portal: ${resolvedPortalUrl}</div>
                <div>Jam Store APK: ${resolvedApkUrl}</div>
                <div>Store Pro Customer APK: ${resolvedCustomerApkUrl}</div>
                <div>Windows EXE: ${resolvedExeUrl}</div>
              </div>
            </div>

            <div class="footer">
              تم إصدار هذا السند إلكترونياً من منظومة JAM System Pro • للدعم الفني واتساب: ${defaultSupportPhone}
            </div>
          </div>
        </body>
        </html>
      `);
      doc.close();

      setTimeout(() => {
        try {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
        } catch {
          window.print();
        }
      }, 350);
    } catch {
      window.print();
    }
  };

  const handleSaveAsPDF = async () => {
    if (isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    try {
      const targetEl = document.getElementById('printable-shop-license-ticket') || ticketRef.current;
      if (targetEl) {
        const canvas = await html2canvas(targetEl, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          backgroundColor: '#0f172a'
        });
        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a4'
        });
        const pageWidth = pdf.internal.pageSize.getWidth();
        const pageHeight = pdf.internal.pageSize.getHeight();
        const margin = 10;
        const maxW = pageWidth - margin * 2;
        const imgH = (canvas.height * maxW) / canvas.width;
        const finalH = Math.min(imgH, pageHeight - margin * 2);

        pdf.addImage(imgData, 'PNG', margin, margin, maxW, finalH);
        const safeName = (shopData.shopName || cleanUsername || 'shop').replace(/\s+/g, '_');
        pdf.save(`سند_اشتراك_${safeName}.pdf`);
      } else {
        handlePrint();
      }
    } catch (err) {
      console.warn('PDF generation fallback to print:', err);
      handlePrint();
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleSendWhatsApp = () => {
    const encodedText = encodeURIComponent(fullShareText);
    const targetPhone = cleanRecipientPhoneForWa || cleanSupportPhoneForWa;
    const whatsappUrl = `https://wa.me/${targetPhone}?text=${encodedText}`;
    const a = document.createElement('a');
    a.href = whatsappUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDownloadQrImage = async () => {
    try {
      const res = await fetch(qrImageUrl);
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `QR_${shopData.shopName.replace(/\s+/g, '_')}.png`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (e) {
      const a = document.createElement('a');
      a.href = qrImageUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    }
  };

  const handleSendSMS = () => {
    const shortText = `تم تفعيل حساب متجركم (${shopData.shopName}) في JAM System Pro. المستخدم: ${cleanUsername} | كلمة السر: ${shopData.password} | تطبيق الجوال (أحدث نسخة): ${resolvedApkUrl} | الموقع: ${resolvedWebUrl} | للدعم: ${defaultSupportPhone}`;
    const smsUrl = `sms:${shopData.phone}?body=${encodeURIComponent(shortText)}`;
    const a = document.createElement('a');
    a.href = smsUrl;
    a.click();
  };

  const handleGenericShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `سند اشتراك وتفعيل متجر ${shopData.shopName} - JAM Pro`,
          text: fullShareText,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          return;
        }
      }
    }
    copyToClipboard(fullShareText, 'all');
  };

  return (
    <div 
      id="created-shop-ticket-modal-overlay"
      dir="rtl"
      className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-6 bg-slate-950/85 backdrop-blur-md overflow-y-auto animate-in fade-in duration-200"
    >
      <div 
        id="created-shop-ticket-modal-container"
        className="relative w-full max-w-3xl my-auto bg-gradient-to-b from-[#0e1726] via-[#090d16] to-[#04060a] border-2 border-[#d4af37]/60 rounded-3xl shadow-[0_0_50px_rgba(212,175,55,0.25)] overflow-hidden text-slate-100 flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Top Header */}
        <div className="px-5 py-3.5 bg-gradient-to-r from-emerald-500/25 via-amber-500/15 to-transparent border-b border-amber-500/30 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-emerald-500 to-amber-400 p-0.5 shadow-lg flex items-center justify-center">
              <div className="w-full h-full rounded-2xl bg-slate-950 flex items-center justify-center text-emerald-400">
                <CheckCircle2 size={22} />
              </div>
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                <span>تم إنشاء الحساب وإصدار سند الاشتراك بنجاح ✅</span>
              </h2>
              <p className="text-xs text-amber-300 font-bold">
                اسم الدخول الموحد: <span className="font-mono text-emerald-300">{cleanUsername}</span> • كلمة المرور: <span className="font-mono text-white">{shopData.password}</span>
              </p>
            </div>
          </div>

          <button 
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition cursor-pointer"
            title="إغلاق النافذة"
          >
            <X size={20} />
          </button>
        </div>

        {/* Immediate Top Action Bar: Print, Save PDF, Share, WhatsApp */}
        <div className="px-5 py-3 bg-slate-900/95 border-b border-amber-500/25 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-black text-amber-300">خيارات السند الفورية:</span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-md transition active:scale-95 cursor-pointer"
            >
              <Printer size={15} />
              <span>طباعة السند 🖨️</span>
            </button>

            <button
              type="button"
              disabled={isGeneratingPdf}
              onClick={handleSaveAsPDF}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md transition active:scale-95 cursor-pointer"
            >
              {isGeneratingPdf ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}
              <span>{isGeneratingPdf ? 'جاري حفظ PDF...' : 'حفظ كملف PDF 📄'}</span>
            </button>

            <button
              type="button"
              onClick={handleGenericShare}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md transition active:scale-95 cursor-pointer"
            >
              <Share2 size={15} />
              <span>مشاركة السند 📤</span>
            </button>

            <button
              type="button"
              onClick={handleSendWhatsApp}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md transition active:scale-95 cursor-pointer"
            >
              <MessageCircle size={15} />
              <span>إرسال واتساب 💬</span>
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-4 sm:p-6 space-y-6 max-h-[68vh] overflow-y-auto" ref={ticketRef}>
          
          {/* Welcoming Greeting Card */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-500/15 via-teal-500/10 to-amber-500/10 border border-emerald-500/30 text-emerald-200 space-y-2">
            <div className="flex items-center gap-2 font-black text-sm sm:text-base text-emerald-300">
              <Sparkles className="text-amber-400 animate-spin" style={{ animationDuration: '6s' }} size={20} />
              <span>مرحباً بكم في منظومة JAM System Pro الذكية! 🎉</span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              يسعدنا انضمام متجر <strong>({shopData.shopName})</strong> إلى شبكة المنظومة. تم تأمين قاعدة بيانات Firestore سحابية مستقلة، وتجهيز كافة الصلاحيات والأدوات التجارية واللوجستية وفق الخيارات المحددة أدناه.
            </p>
          </div>

          {/* Printable Luxury Certificate Ticket */}
          <div 
            id="printable-shop-license-ticket"
            className="printableArea printable p-5 sm:p-6 rounded-3xl bg-slate-900/90 border-2 border-amber-500/40 shadow-inner relative overflow-hidden space-y-5"
          >
            {/* Watermark Logo / Decoration */}
            <div className="absolute top-2 left-4 opacity-5 pointer-events-none text-amber-400">
              <Crown size={220} />
            </div>

            {/* Ticket Header & QR */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-amber-500/20 pb-4">
              <div className="flex items-center gap-3.5 text-center sm:text-right">
                {shopData.shopLogo && (
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white/5 border border-amber-500/30 p-1 flex items-center justify-center shrink-0">
                    <img src={shopData.shopLogo} alt={shopData.shopName} className="max-w-full max-h-full object-contain" />
                  </div>
                )}
                <div className="space-y-1 text-center sm:text-right">
                  <span className="text-[10px] font-black text-amber-400 tracking-wider uppercase block">
                    JAM SYSTEM PRO • OFFICIAL COMMERCIAL LICENSE
                  </span>
                  <h3 className="text-xl sm:text-2xl font-black text-white">
                    {shopData.shopName}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="flex items-center gap-1"><User size={13} className="text-amber-400" /> {shopData.ownerName}</span>
                    <span>•</span>
                    <span className="flex items-center gap-1"><Phone size={13} className="text-emerald-400" /> جوال: {shopData.phone}</span>
                    {shopData.shopPhone && (
                      <>
                        <span>•</span>
                        <span className="flex items-center gap-1"><Phone size={13} className="text-teal-400" /> هاتف: {shopData.shopPhone}</span>
                      </>
                    )}
                    {shopData.address && (
                      <>
                        <span>•</span>
                        <span className="flex items-center gap-1"><MapPin size={13} className="text-sky-400" /> {shopData.address}</span>
                      </>
                    )}
                    {shopData.googleMapsUrl && (
                      <>
                        <span>•</span>
                        <a 
                          href={shopData.googleMapsUrl} 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          className="text-amber-300 hover:underline flex items-center gap-1 font-bold"
                        >
                          <MapPin size={13} className="text-rose-400" /> موقع الخريطة ↗
                        </a>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* QR Code Container */}
              <div className="p-2.5 rounded-2xl bg-white shadow-xl flex flex-col items-center shrink-0 border border-amber-300">
                <QRCodeSVG 
                  value={resolvedWebUrl || OFFICIAL_PROJECT_LINKS.websiteUrl} 
                  size={84}
                  level="H"
                />
                <span className="text-[9px] font-black text-slate-900 mt-1">امسح للدخول 📲</span>
              </div>
            </div>

            {/* Grid 1: Subscription & Package Details */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                <span className="text-[10px] text-slate-400 block font-bold">تصنيف المتجر</span>
                <span className="text-xs font-black text-amber-300 block">{shopData.businessTypeLabel}</span>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                <span className="text-[10px] text-slate-400 block font-bold">باقة المنظومة</span>
                <span className="text-xs font-black text-yellow-300 block">{shopData.planTierLabel}</span>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                <span className="text-[10px] text-slate-400 block font-bold">مدة الاشتراك</span>
                <span className="text-xs font-black text-emerald-300 block">{shopData.subscriptionDurationLabel}</span>
              </div>

              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                <span className="text-[10px] text-slate-400 block font-bold">تاريخ الانتهاء</span>
                <span className="text-xs font-mono font-black text-rose-300 block">{shopData.subscriptionExpiryDate}</span>
              </div>
            </div>

            {/* Grid 2: Licenses & Device Quotas */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold">رخصة تطبيق وبوابة الزبائن VIP</span>
                  <span className="text-xs font-black text-amber-300">
                    {shopData.customerAppLicenseActive ? `مفعلة (${shopData.customerAppMaxClients} زبون)` : 'غير مفعلة'}
                  </span>
                </div>
                <div className={`p-2 rounded-lg ${shopData.customerAppLicenseActive ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-800 text-slate-500'}`}>
                  <Crown size={16} />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-sky-500/5 border border-sky-500/20 flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 block font-bold">صلاحيات الأجهزة والمنصات</span>
                  <span className="text-xs font-black text-sky-300">
                    {shopData.allowedPlatformsLabel} (حد {shopData.maxDevicesCount} أجهزة)
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-sky-500/20 text-sky-400">
                  <Monitor size={16} />
                </div>
              </div>
            </div>

            {/* Barcode System Policy Badge */}
            {(shopData.barcodePrefix || shopData.barcodeStrategy) && (
              <div className="p-3 rounded-xl bg-teal-500/5 border border-teal-500/20 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-teal-500/20 text-teal-400">
                    <Barcode size={16} />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block font-bold">بادئة وآلية الباركود المعتمدة</span>
                    <span className="text-xs font-black text-teal-300">
                      {shopData.barcodeStrategy === 'custom_prefix' 
                        ? `توليد باركود المحل المدمج [${shopData.barcodePrefix || 'مخصص'}-تسلسلي]` 
                        : 'الباركود الموحد الدولي للمنتجات'}
                    </span>
                  </div>
                </div>
                {shopData.barcodePrefix && (
                  <span className="px-2.5 py-1 rounded-lg bg-teal-950 border border-teal-500/40 font-mono text-xs font-black text-amber-300">
                    رمز المحل: {shopData.barcodePrefix}
                  </span>
                )}
              </div>
            )}

            {/* Credentials Box */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-950 to-slate-900 border border-amber-500/30 space-y-3">
              <div className="flex items-center justify-between text-xs font-black text-amber-400">
                <span className="flex items-center gap-1.5"><KeyRound size={15} /> بيانات تسجيل الدخول الرسمية للنظام</span>
                <span className="text-[10px] text-slate-400 font-normal">احتفظ بها في مكان آمن</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Username / Email */}
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
                  <div className="space-y-0.5 overflow-hidden">
                    <span className="text-[10px] text-slate-400 block font-bold">اسم المستخدم للدخول (بدون @)</span>
                    <span className="text-xs font-mono font-black text-emerald-300 block truncate" dir="ltr">
                      {cleanUsername}
                    </span>
                  </div>
                  <button 
                    onClick={() => copyToClipboard(cleanUsername, 'email')}
                    className="p-1.5 rounded-lg bg-white/5 hover:bg-emerald-500/20 text-slate-400 hover:text-emerald-300 transition cursor-pointer"
                    title="نسخ اسم المستخدم"
                  >
                    {copiedKey === 'email' ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                  </button>
                </div>

                {/* Password */}
                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between">
                  <div className="space-y-0.5 overflow-hidden">
                    <span className="text-[10px] text-slate-400 block font-bold">كلمة المرور</span>
                    <span className="text-xs font-mono font-black text-amber-300 block truncate" dir="ltr">
                      {showPassword ? shopData.password : '••••••••••'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button 
                      onClick={() => setShowPassword(!showPassword)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-amber-500/20 text-slate-400 hover:text-amber-300 transition cursor-pointer"
                      title={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
                    >
                      {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                    <button 
                      onClick={() => copyToClipboard(shopData.password, 'pass')}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-amber-500/20 text-slate-400 hover:text-amber-300 transition cursor-pointer"
                      title="نسخ كلمة المرور"
                    >
                      {copiedKey === 'pass' ? <Check size={14} className="text-amber-400" /> : <Copy size={14} />}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Official Channels Box (قنوات الشروحات والدعم) */}
            <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-amber-500/25 space-y-2">
              <span className="text-xs font-black text-amber-400 block">
                📺 قنوات الشروحات والمتابعة والتواصل المباشر مع المالك:
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <a 
                  href={youtubeTutorialsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 font-bold flex items-center justify-between transition"
                >
                  <span>قناة اليوتيوب</span>
                  <ExternalLink size={13} />
                </a>

                <a 
                  href={telegramChannelUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-300 font-bold flex items-center justify-between transition"
                >
                  <span>قناة التلجرام</span>
                  <ExternalLink size={13} />
                </a>

                <a 
                  href={whatsappChannelUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-bold flex items-center justify-between transition"
                >
                  <span>قناة الواتساب</span>
                  <ExternalLink size={13} />
                </a>

                <a 
                  href={facebookPageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2.5 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-300 font-bold flex items-center justify-between transition"
                >
                  <span>صفحة الفيسبوك</span>
                  <ExternalLink size={13} />
                </a>
              </div>
            </div>

            {/* Support Phone Section */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent border border-emerald-500/25 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-right">
              <div className="space-y-0.5">
                <span className="text-xs font-black text-emerald-300 block">
                  للحصول على كافة مميزات وتحديثات البرنامج والدعم الفني المباشر
                </span>
                <span className="text-[11px] text-slate-400 block">
                  يرجى التواصل عبر الواتساب على الرقم المعتمد:
                </span>
              </div>
              <a 
                href={`https://wa.me/${cleanSupportPhoneForWa}`} 
                target="_blank" 
                rel="noreferrer"
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-2 shadow-lg shadow-emerald-500/20 transition active:scale-95"
              >
                <MessageCircle size={15} />
                <span dir="ltr">{defaultSupportPhone}</span>
              </a>
            </div>

            {/* Download Links Accordion / Badges */}
            <div className="space-y-2 pt-1">
              <span className="text-[11px] font-black text-slate-400 block">
                روابط تحميل وتثبيت التطبيقات لكافة المنصات:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <a 
                  href={resolvedApkUrl} 
                  target="_blank" 
                  rel="noreferrer"
                  className="p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-emerald-500/20 flex items-center justify-between text-xs transition"
                >
                  <span className="text-emerald-300 font-bold flex items-center gap-1.5"><Smartphone size={14} /> Jam Store (APK)</span>
                  <Download size={13} className="text-slate-400" />
                </a>

                <a 
                  href={resolvedExeUrl} 
                  target="_blank" 
                  rel="noreferrer"
                  className="p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-sky-500/20 flex items-center justify-between text-xs transition"
                >
                  <span className="text-sky-300 font-bold flex items-center gap-1.5"><Monitor size={14} /> الكمبيوتر (EXE)</span>
                  <Download size={13} className="text-slate-400" />
                </a>

                <a 
                  href={resolvedCustomerApkUrl} 
                  target="_blank" 
                  rel="noreferrer"
                  className="p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-purple-500/20 flex items-center justify-between text-xs transition"
                >
                  <span className="text-purple-300 font-bold flex items-center gap-1.5"><Smartphone size={14} /> Store Pro (APK)</span>
                  <Download size={13} className="text-slate-400" />
                </a>

                <a 
                  href={resolvedPortalUrl} 
                  target="_blank" 
                  rel="noreferrer"
                  className="p-2.5 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-amber-500/20 flex items-center justify-between text-xs transition"
                >
                  <span className="text-amber-300 font-bold flex items-center gap-1.5"><Crown size={14} /> بوابة الزبائن VIP</span>
                  <ExternalLink size={13} className="text-slate-400" />
                </a>
              </div>
            </div>

            {/* Official Certification & Verification Footer */}
            <div className="pt-4 border-t border-amber-500/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-right">
              <div className="flex items-center gap-2 text-xs text-amber-300 font-bold">
                <CheckCircle2 size={16} className="text-emerald-400" />
                <span>وثيقة ترخيص رقمية معتمدة ومسجلة في السجل السحابي العام</span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                الدعم الفني المباشر: <span className="text-amber-400 font-bold">{defaultSupportPhone}</span>
              </div>
            </div>

          </div>

        </div>

        {/* Modal Action Bar (Buttons: Print, Save PDF, Share, WhatsApp, SMS, Copy, Close) */}
        <div className="p-4 sm:p-5 bg-slate-950 border-t border-white/10 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Print Button */}
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-2 shadow-lg shadow-amber-500/20 transition active:scale-95 cursor-pointer"
            >
              <Printer size={15} />
              <span>طباعة السند 🖨️</span>
            </button>

            {/* Save as PDF Button */}
            <button
              type="button"
              disabled={isGeneratingPdf}
              onClick={handleSaveAsPDF}
              className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center gap-2 shadow-lg shadow-rose-600/20 transition active:scale-95 cursor-pointer"
            >
              {isGeneratingPdf ? <Loader2 size={15} className="animate-spin" /> : <FileText size={15} />}
              <span>{isGeneratingPdf ? 'جاري حفظ PDF...' : 'حفظ كملف PDF 📄'}</span>
            </button>

            {/* Share Button */}
            <button
              type="button"
              onClick={handleGenericShare}
              className="px-3.5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-black text-xs flex items-center gap-2 shadow-lg shadow-sky-600/20 transition active:scale-95 cursor-pointer"
            >
              <Share2 size={15} />
              <span>مشاركة السند 📤</span>
            </button>

            {/* WhatsApp Button */}
            <button
              type="button"
              onClick={handleSendWhatsApp}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-2 shadow-lg shadow-emerald-600/20 transition active:scale-95 cursor-pointer"
            >
              <MessageCircle size={16} />
              <span>إرسال عبر الواتساب</span>
            </button>

            {/* Download QR Code Barcode Image */}
            <button
              type="button"
              onClick={handleDownloadQrImage}
              className="px-3.5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs flex items-center gap-2 shadow-lg shadow-purple-600/20 transition active:scale-95 cursor-pointer"
              title="تحميل صورة باركود المحل لإرسالها بالواتساب مباشرة"
            >
              <QrCode size={15} />
              <span>تحميل الباركود 🖼️</span>
            </button>

            <button
              type="button"
              onClick={() => copyToClipboard(fullShareText, 'all')}
              className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center gap-2 border border-white/10 transition active:scale-95 cursor-pointer"
            >
              {copiedKey === 'all' ? <Check size={15} className="text-emerald-400" /> : <Copy size={15} />}
              <span>{copiedKey === 'all' ? 'تم نسخ كامل البيانات!' : 'نسخ كامل النص'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 font-bold text-xs transition active:scale-95 cursor-pointer"
          >
            إغلاق ومتابعة
          </button>
        </div>

      </div>
    </div>
  );
}

import { Customer, UserProfile } from '../types';
import { sendSMS, sendWhatsApp } from './smsService';
import { appLinksService, OFFICIAL_PROJECT_LINKS } from './appLinksService';

export interface B2BInviteOptions {
  portalUrl?: string;
  supportPhone?: string;
  customNote?: string;
}

export const b2bOnboardingService = {
  /**
   * الفحص الذكي لأهلية إرسال دعوة الانضمام التجاري (B2B):
   * - متاح لتجار الجملة والمستوردين عند التعامل مع العملاء التجاريين (تجزئة، جملة، مستورد، محلات).
   * - يتم إيقاف وتجاوز الدعوات التلقائية لزبائن التجزئة الأفراد والمواطنين لمنع الإزعاج.
   */
  isEligibleForB2BInvite: (
    merchantProfile: UserProfile | null, 
    customer: Partial<Customer> | null
  ): { isEligible: boolean; reason: string; isIndividual: boolean } => {
    if (!customer) {
      return { isEligible: false, reason: 'لم يتم تحديد عميل', isIndividual: false };
    }

    const tier = customer.businessTier || (customer.tier as any);
    const isIndividual = tier === 'individual' || tier === 'زبون عادي 👤' || (!customer.shopName && tier === undefined && !customer.isB2BClient);

    // إذا كان العميل مواطناً / زبون أفراد صريحاً في كاشير التجزئة
    if (isIndividual) {
      return {
        isEligible: false,
        reason: 'تم إيقاف الدعوة الذكية تلقائياً: العميل زبون تجزئة/أفراد لعدم إزعاجه.',
        isIndividual: true
      };
    }

    // إذا كان التاجر تاجر جملة أو مستورد أو كان العميل مسجلاً كنشاط تجاري
    const merchantIsWholesale = 
      merchantProfile?.role === 'wholesaler' || 
      merchantProfile?.role === 'master_wholesale' ||
      merchantProfile?.role === 'importer' || 
      merchantProfile?.role === 'mega_wholesale' ||
      merchantProfile?.businessType === 'wholesale' ||
      merchantProfile?.businessType === 'master_wholesale' ||
      merchantProfile?.networkRole === 'wholesaler' ||
      merchantProfile?.networkRole === 'master_wholesale';

    const customerIsB2B = 
      customer.isB2BClient === true ||
      !!customer.shopName ||
      tier === 'retail' ||
      tier === 'wholesale' ||
      tier === 'mega_wholesale' ||
      tier === 'importer' ||
      (typeof customer.tier === 'string' && customer.tier.includes('مستورد'));

    if (merchantIsWholesale || customerIsB2B) {
      return {
        isEligible: true,
        reason: 'العميل مؤهل لاستلام دعوة الشراكة التجارية والربط عبر منظومة JAM Pro B2B.',
        isIndividual: false
      };
    }

    return {
      isEligible: false,
      reason: 'العميل غير مصنف كنشاط تجاري B2B.',
      isIndividual: false
    };
  },

  /**
   * صياغة نص رسالة الدعوة الاحترافية لربط العميل بمنظومة B2B
   */
  generateInvitationText: (
    merchantProfile: UserProfile | null,
    customer: Partial<Customer>,
    options?: B2BInviteOptions
  ): string => {
    const shopName = merchantProfile?.shopName || merchantProfile?.name || 'المتجر المعتمد';
    const partnerName = customer.shopName || customer.name || 'شريك النجاح';
    const voucherNum = customer.code || `VIP-${Math.floor(100000 + Math.random() * 900000)}`;
    const cleanPhone = (customer.phone || '').replace(/\D/g, '');
    const prefixMap: Record<string, string> = {
      retail: 't',
      wholesale: 'g',
      mega_wholesale: 'j',
      importer: 'm'
    };
    const pfx = customer.businessTier ? (prefixMap[customer.businessTier] || 't') : 't';
    const username = (customer as any).username || `${pfx}${cleanPhone}`;
    const password = (customer as any).portalPassword || (customer as any).password || '123456';

    const tierLabels: Record<string, string> = {
      retail: 'تاجر تجزئة',
      wholesale: 'تاجر جملة',
      mega_wholesale: 'جملة الجملة',
      importer: 'مستورد كبار',
      individual: 'عميل VIP'
    };
    const tierName = customer.businessTier ? (tierLabels[customer.businessTier] || customer.businessTier) : 'تاجر تجزئة';

    const links = appLinksService.getLinks();
    const merchantApkUrl = links.apkDownloadUrl || OFFICIAL_PROJECT_LINKS.merchantApkDirectUrl;
    const customerApkUrl = links.customerApkDownloadUrl || OFFICIAL_PROJECT_LINKS.customerApkDirectUrl;
    const desktopExeUrl = links.exeDownloadUrl || OFFICIAL_PROJECT_LINKS.desktopExeDirectUrl;
    const releasesHubUrl = OFFICIAL_PROJECT_LINKS.githubReleasesUrl;
    const facebookUrl = links.facebookPageUrl || OFFICIAL_PROJECT_LINKS.facebook;
    const websiteUrl = links.officialWebsiteUrl || links.webAppUrl || OFFICIAL_PROJECT_LINKS.websiteUrl;

    let msg =
`🤝 *أهلاً وسهلاً بشريك النجاح (${partnerName})* 🤝
تم تفعيل حسابكم التجاري وربطه بنجاح للعمل المشترك مع *(${shopName})*.

✅ *سند اعتماد وتفعيل حساب تجاري (B2B)*
• *رقم السند:* ${voucherNum}
• *اسم المستخدم:* ${username}
• *كلمة المرور:* ${password}
• *نوع الحساب:* ${tierName}

🚀 *ابدأ العمل الآن:*
يمكنكم عبر منظومة **JAM System Pro** إدارة مبيعاتكم ومخزونكم بالكامل، واستلام فواتيرنا ومطابقة كشوفات الحساب تلقائياً بضغطة زر ومن أي جهاز:

📱 *تحميل أحدث نسخة للجوال - التجار (Jam Store APK):*
${merchantApkUrl}

💻 *تحميل أحدث نسخة للكمبيوتر (Jam Store EXE):*
${desktopExeUrl}

🛍️ *تحميل أحدث نسخة لتطبيق الزبائن (Store Pro APK):*
${customerApkUrl}

📦 *صفحة جميع الإصدارات المباشرة (بديل احتياطي):*
${releasesHubUrl}`;

    if (options?.customNote) {
      msg += `\n\n📌 *ملاحظة خاصة:* ${options.customNote}`;
    }

    msg += `

━━━━━━━━━━━━━━━
🏢 *منظومة JAM System Pro (نمبر ون)*
تطوير: شركة العصر الحديث للأنظمة المحاسبية والتقنية
• 💬 *تواصل مع مالك المشروع (للاستفسار والشكاوى):* https://wa.me/967777652705
• 📘 *فيسبوك:* ${facebookUrl}
• 🌐 *الموقع الرسمي:* ${websiteUrl}`;

    return msg;
  },

  /**
   * إرسال الدعوة عبر واتساب
   */
  sendWhatsAppInvite: (phone: string, message: string) => {
    sendWhatsApp(phone, message);
  },

  /**
   * إرسال الدعوة عبر SMS
   */
  sendSMSInvite: async (phone: string, message: string) => {
    return sendSMS(phone, message);
  }
};

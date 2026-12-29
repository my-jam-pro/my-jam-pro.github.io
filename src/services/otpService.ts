import CryptoJS from 'crypto-js';

// Secret key reserved for deterministic calculation across the ecosystem
const MASTER_SYSTEM_SECRET_KEY = 'JAM_PRO_DETERMINISTIC_OTP_SECRET_KEY_2026';

/**
 * دالة التوليد الحسابي الذاتي للرمز (Deterministic OTP) - بدون تكلفة نهائياً 💸
 * تعتمد على رقم الهاتف والوقت الحالي بتقريب 5 دقائق مع هاش مشفر HMAC-SHA256
 */
export function generateDeterministicOTP(phoneNumber: string, offsetSteps: number = 0): string {
  const cleanPhone = (phoneNumber || '').replace(/[\s\-\(\)\+]/g, '').trim();
  // تقريب الوقت الحالي إلى نافذة مدتها 5 دقائق
  const timeStep = Math.floor(Date.now() / (1000 * 60 * 5)) + offsetSteps;
  
  const payload = `JAM-${cleanPhone}-WINDOW-${timeStep}`;
  const hash = CryptoJS.HmacSHA256(payload, MASTER_SYSTEM_SECRET_KEY).toString();
  
  // استخراج ناتج 6 أرقام دقيقة وحتمية
  const hexChunk = hash.substring(0, 8);
  const numericValue = parseInt(hexChunk, 16);
  const otpCode = (numericValue % 1000000).toString().padStart(6, '0');
  
  return otpCode;
}

/**
 * دالة التحقق والمطابقة الرياضية للرمز الحسابي (تسمح بالنافذة الحالية والنافذة السابقة لتفادي انتهاء الصلاحية اللحظي)
 */
export function verifyDeterministicOTP(phoneNumber: string, enteredCode: string): boolean {
  const cleanPhone = (phoneNumber || '').replace(/[\s\-\(\)\+]/g, '').trim();
  const code = (enteredCode || '').trim();

  if (!cleanPhone || !code || code.length !== 6) return false;

  // التحقق من النافذة الحالية (0) والنافذة السابقة (-1) كفترة سماح
  const currentCode = generateDeterministicOTP(cleanPhone, 0);
  const prevCode = generateDeterministicOTP(cleanPhone, -1);

  if (code === currentCode || code === prevCode) {
    return true;
  }

  return false;
}

/**
 * نتيجة طلب التحقق الهجين (Hybrid OTP)
 */
export interface HybridOtpResult {
  mode: 'SMS' | 'DETERMINISTIC_FALLBACK';
  success: boolean;
  message: string;
  previewCode?: string;
  phone: string;
  expiresInSeconds?: number;
}

/**
 * المعمارية الهجينة: المحاولة عبر SMS أولاً، والتحول التلقائي للرمز الحسابي عند نفاد الباقة أو مشاكل الشبكة
 */
export async function requestHybridVerification(phoneNumber: string): Promise<HybridOtpResult> {
  const cleanPhone = (phoneNumber || '').replace(/[\s\-\(\)\+]/g, '').trim();

  try {
    const response = await fetch('/api/auth/send-phone-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: cleanPhone })
    });

    const data = await response.json();

    if (data.success) {
      return {
        mode: 'SMS',
        success: true,
        message: data.message || 'تم إرسال رمز التحقق في رسالة نصية قصيرة SMS إلى هاتفك',
        previewCode: data.previewCode,
        phone: cleanPhone,
        expiresInSeconds: 300
      };
    } else {
      // إذا حدث خطأ في الرصيد أو الحصة، التحول التلقائي للنظام الحسابي الاحتياطي
      console.warn('⚠️ تعذر الإرسال عبر البوابة النصية، التحول التلقائي للنظام الحسابي (Deterministic OTP)...');
      const fallbackCode = generateDeterministicOTP(cleanPhone);
      return {
        mode: 'DETERMINISTIC_FALLBACK',
        success: true,
        message: 'تم تفعيل نظام التحقق الحسابي المجاني بدون استهلاك باقة',
        previewCode: fallbackCode,
        phone: cleanPhone,
        expiresInSeconds: 300
      };
    }
  } catch (err) {
    // فشل الاتصال بالشبكة أو أوفلاين -> التحول التلقائي المباشر للرمز الحسابي
    console.warn('⚠️ وضع عدم الاتصال / فشل الشبكة: التحول إلى التوليد الحسابي');
    const fallbackCode = generateDeterministicOTP(cleanPhone);
    return {
      mode: 'DETERMINISTIC_FALLBACK',
      success: true,
      message: 'تم توليد رمز الأمان التلقائي الحسابي',
      previewCode: fallbackCode,
      phone: cleanPhone,
      expiresInSeconds: 300
    };
  }
}

/**
 * فحص استثناء الزبائن العاديين وبوابة الجمهور من متطلبات التحقق الإلزامية بالنظام المحاسبي
 */
export function isExemptFromAccountingPhoneOtp(role?: string, isCustomerPortalUser?: boolean): boolean {
  if (isCustomerPortalUser === true) return true;
  if (!role) return false;
  const normalized = role.toLowerCase().trim();
  // الزبائن والعملاء العاديين وزوار البوابة والحراج معفيّون تماماً
  return ['customer', 'client', 'visitor', 'guest', 'citizen', 'portal_user'].includes(normalized);
}

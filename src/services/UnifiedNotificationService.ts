/**
 * 🔔 UnifiedNotificationService.ts
 * =========================================================================
 * JAM System Pro (Jam store) & Store pro — Enterprise Notification Hub
 * =========================================================================
 * - 18 structured Android Notification Channels across 3 strict audiences:
 *   1. Shared (All Apps): Updates, General Ads/Offers, Prayer Times, Media Player
 *   2. Customer (Store pro / Last Logged-In App): Maintenance (+delay alerts),
 *      Debt & Payments (strictly last active login app/session), Orders/Returns/Delivery,
 *      New Haraj & Linked Store Products, Store Linkages
 *   3. Merchant & Staff (Jam store ONLY — blocked in Store pro): Subscriptions,
 *      Commercial Linkages, Chats, Currencies, Prep Orders, Attendance/Absence,
 *      Owner Daily Closing Detailed Report, Security/Anti-Tamper, Supplier Prices
 * - Tracks customer last logged-in app & session in Firestore `user_index`
 *   so debt/payment & customer alerts route strictly to the last active session.
 * - Includes offline astronomical Prayer Times scheduler (customizable & toggleable).
 */

import {
  collection,
  addDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  Unsubscribe
} from 'firebase/firestore';
import { db } from '../firebase';
import { getCurrentVariant } from './variantEngine';
import { DevicePermissionsService } from './DevicePermissionsService';
import { notificationAudioEngine, NotificationCategory, RingtoneId } from './notificationAudioEngine';
import { normalizePhoneNumber } from '../utils/phoneNormalizer';

export type NotificationAudience = 'all' | 'customer' | 'merchant';
export type AppTargetId = 'jam_store' | 'store_pro';

export type UnifiedNotificationChannelId =
  // 1. Shared (Both Jam store & Store pro)
  | 'ch_updates'
  | 'ch_ads_offers'
  | 'ch_prayer_times'
  | 'media_playback_channel'
  // 2. Customer (Store pro / Customer's Last Logged-In App)
  | 'ch_customer_sales_vouchers'
  | 'ch_customer_maintenance'
  | 'ch_customer_debt_payment'
  | 'ch_customer_orders_delivery'
  | 'ch_customer_haraj_products'
  | 'ch_customer_linkages'
  | 'ch_customer_islamic_dhikr'
  | 'ch_customer_private_chat'
  // 3. Merchant & Staff (Jam store ONLY — never delivered to Store pro)
  | 'ch_merchant_subscriptions'
  | 'ch_merchant_linkages'
  | 'ch_merchant_chats'
  | 'ch_merchant_currencies'
  | 'ch_merchant_prep_orders'
  | 'ch_merchant_attendance'
  | 'ch_merchant_daily_closing'
  | 'ch_merchant_security'
  | 'ch_merchant_supplier_prices';

export interface UnifiedNotificationChannelSpec {
  id: UnifiedNotificationChannelId;
  nameAr: string;
  descriptionAr: string;
  audience: NotificationAudience;
  importance: 'high' | 'default' | 'low';
  defaultEnabled: boolean;
  icon: string;
  accentColor: string;
  audioCategory: NotificationCategory;
  defaultRingtone?: RingtoneId;
  strictLastSession?: boolean;
}

export const UNIFIED_NOTIFICATION_CHANNELS: Record<
  UnifiedNotificationChannelId,
  UnifiedNotificationChannelSpec
> = {
  // ===== 1. SHARED (ALL APPS) =====
  ch_updates: {
    id: 'ch_updates',
    nameAr: 'التحديثات والإصدارات',
    descriptionAr: 'تنبيهات توفر تحديث هوائي جديد أو إصدار كامل للتطبيق',
    audience: 'all',
    importance: 'high',
    defaultEnabled: true,
    icon: '🚀',
    accentColor: '#3b82f6',
    audioCategory: 'orders',
  },
  ch_ads_offers: {
    id: 'ch_ads_offers',
    nameAr: 'الإعلانات والعروض العامة',
    descriptionAr: 'الإعلانات الرسمية والعروض والتخفيضات العامة داخل التطبيق',
    audience: 'all',
    importance: 'default',
    defaultEnabled: true,
    icon: '📢',
    accentColor: '#f59e0b',
    audioCategory: 'orders',
  },
  ch_prayer_times: {
    id: 'ch_prayer_times',
    nameAr: 'مواقيت الصلاة والأذان',
    descriptionAr: 'تنبيهات أوقات الصلاة اليومية بشكل منظم وقابل للتخصيص أو الإيقاف',
    audience: 'all',
    importance: 'high',
    defaultEnabled: true,
    icon: '🕌',
    accentColor: '#10b981',
    audioCategory: 'receipts',
  },
  media_playback_channel: {
    id: 'media_playback_channel',
    nameAr: 'مشغل الوسائط والتحكم بالستارة',
    descriptionAr: 'حالة التشغيل في الخلفية وأزرار التحكم من ستارة الإشعارات وشاشة القفل',
    audience: 'all',
    importance: 'low',
    defaultEnabled: true,
    icon: '🎵',
    accentColor: '#a855f7',
    audioCategory: 'chats',
  },

  // ===== 2. CUSTOMER ONLY =====
  ch_customer_sales_vouchers: {
    id: 'ch_customer_sales_vouchers',
    nameAr: 'الفواتير والمبيعات والسندات',
    descriptionAr: 'إشعارات الفواتير الإلكترونية وسندات الشراء والبيع الموثقة المرسلة لحسابك',
    audience: 'customer',
    importance: 'high',
    defaultEnabled: true,
    icon: '🧾',
    accentColor: '#10b981',
    audioCategory: 'receipts',
    defaultRingtone: 'elegant_ding',
  },
  ch_customer_maintenance: {
    id: 'ch_customer_maintenance',
    nameAr: 'إشعارات الصيانة والأجهزة',
    descriptionAr: 'استلام جهاز للصيانة، جاهزية الفحص، جاهزية التسليم، التسليم، وتنبيه تأخر الجهاز',
    audience: 'customer',
    importance: 'high',
    defaultEnabled: true,
    icon: '🛠️',
    accentColor: '#06b6d4',
    audioCategory: 'receipts',
    defaultRingtone: 'chime',
  },
  ch_customer_debt_payment: {
    id: 'ch_customer_debt_payment',
    nameAr: 'الديون والسداد والمدفوعات',
    descriptionAr: 'تسجيل دين أو دفعة سداد أو تسوية — تُوجّه حصراً لآخر تطبيق سجل منه العميل دخولاً',
    audience: 'customer',
    importance: 'high',
    defaultEnabled: true,
    icon: '💳',
    accentColor: '#ef4444',
    audioCategory: 'transfers',
    defaultRingtone: 'cash_register',
    strictLastSession: true,
  },
  ch_customer_orders_delivery: {
    id: 'ch_customer_orders_delivery',
    nameAr: 'الطلبات والمرتجع والتوصيل',
    descriptionAr: 'حالة الطلب، جاهزية الطلب للتسوية، وصول الطلب، طلبات التوصيل، وتسجيل المرتجع',
    audience: 'customer',
    importance: 'high',
    defaultEnabled: true,
    icon: '🚚',
    accentColor: '#eab308',
    audioCategory: 'delivery',
    defaultRingtone: 'bell',
  },
  ch_customer_haraj_products: {
    id: 'ch_customer_haraj_products',
    nameAr: 'منتجات جديدة والحراج العام',
    descriptionAr: 'إشعارات نشر منتجات جديدة في الحراج العام أو متجر المحل المرتبط به العميل',
    audience: 'customer',
    importance: 'default',
    defaultEnabled: true,
    icon: '🛍️',
    accentColor: '#22c55e',
    audioCategory: 'orders',
    defaultRingtone: 'chime',
  },
  ch_customer_linkages: {
    id: 'ch_customer_linkages',
    nameAr: 'الارتباطات بالمتاجر',
    descriptionAr: 'طلبات الارتباط وقبول طلب الارتباط مع محل أو تاجر',
    audience: 'customer',
    importance: 'high',
    defaultEnabled: true,
    icon: '🔗',
    accentColor: '#f97316',
    audioCategory: 'merchant_links',
    defaultRingtone: 'radar',
  },
  ch_customer_islamic_dhikr: {
    id: 'ch_customer_islamic_dhikr',
    nameAr: 'الأذكار والتذكيرات الصوتية',
    descriptionAr: 'تذكيرات الاستغفار والحوقلة وأذكار الصباح والمساء بالصوت الهادئ',
    audience: 'customer',
    importance: 'default',
    defaultEnabled: true,
    icon: '📿',
    accentColor: '#14b8a6',
    audioCategory: 'receipts',
    defaultRingtone: 'dhikr_chime',
  },
  ch_customer_private_chat: {
    id: 'ch_customer_private_chat',
    nameAr: 'الدردشة المشفرة مع جهات الاتصال',
    descriptionAr: 'رسائل فورية مشفرة ومعزولة بين جهات اتصالك المسجلين في تطبيق Store pro',
    audience: 'customer',
    importance: 'high',
    defaultEnabled: true,
    icon: '🔐',
    accentColor: '#8b5cf6',
    audioCategory: 'chats',
    defaultRingtone: 'chat_pop',
  },

  // ===== 3. MERCHANT & STAFF ONLY (BLOCKED IN STORE PRO) =====
  ch_merchant_subscriptions: {
    id: 'ch_merchant_subscriptions',
    nameAr: 'اشتراكات النظام والتجديد',
    descriptionAr: 'إشعارات حالة الاشتراك، تنبيهات الصلاحية، وقرب موعد التجديد',
    audience: 'merchant',
    importance: 'high',
    defaultEnabled: true,
    icon: '👑',
    accentColor: '#eab308',
    audioCategory: 'security',
  },
  ch_merchant_linkages: {
    id: 'ch_merchant_linkages',
    nameAr: 'طلبات الارتباط التجاري',
    descriptionAr: 'طلبات الارتباط الواردة من التجار أو العملاء وقبولها',
    audience: 'merchant',
    importance: 'high',
    defaultEnabled: true,
    icon: '🤝',
    accentColor: '#f59e0b',
    audioCategory: 'merchant_links',
  },
  ch_merchant_chats: {
    id: 'ch_merchant_chats',
    nameAr: 'الدردشات والمراسلات',
    descriptionAr: 'الرسائل الواردة من الموظفين والعملاء والتجار المرتبطين',
    audience: 'merchant',
    importance: 'high',
    defaultEnabled: true,
    icon: '💬',
    accentColor: '#ec4899',
    audioCategory: 'chats',
  },
  ch_merchant_currencies: {
    id: 'ch_merchant_currencies',
    nameAr: 'أسعار الصرف والعملات',
    descriptionAr: 'تنبيهات تحديث أو تغيير أسعار الصرف والعملات',
    audience: 'merchant',
    importance: 'high',
    defaultEnabled: true,
    icon: '💱',
    accentColor: '#14b8a6',
    audioCategory: 'transfers',
  },
  ch_merchant_prep_orders: {
    id: 'ch_merchant_prep_orders',
    nameAr: 'طلبات التجهيز والتنفيذ',
    descriptionAr: 'الطلبات الموجهة لعمال التجهيز والمستودع والتنفيذ المباشر',
    audience: 'merchant',
    importance: 'high',
    defaultEnabled: true,
    icon: '📦',
    accentColor: '#8b5cf6',
    audioCategory: 'preparation',
  },
  ch_merchant_attendance: {
    id: 'ch_merchant_attendance',
    nameAr: 'حضور وغياب الموظفين',
    descriptionAr: 'تنبيهات تسجيل الحضور، التأخر، الانصراف، أو الغياب للموظفين',
    audience: 'merchant',
    importance: 'default',
    defaultEnabled: true,
    icon: '🕒',
    accentColor: '#0ea5e9',
    audioCategory: 'receipts',
  },
  ch_merchant_daily_closing: {
    id: 'ch_merchant_daily_closing',
    nameAr: 'الكشف التفصيلي لإغلاق اليومية',
    descriptionAr: 'إشعار المالك بالكشف التفصيلي عند إغلاق اليومية لكل مستخدم أو موظف',
    audience: 'merchant',
    importance: 'high',
    defaultEnabled: true,
    icon: '📊',
    accentColor: '#10b981',
    audioCategory: 'transfers',
  },
  ch_merchant_security: {
    id: 'ch_merchant_security',
    nameAr: 'الأمان والحماية ومكافحة الاختراق',
    descriptionAr: 'تنبيهات محاولات الاختراق أو الالتفاف أو أي نشاط غير مصرح به من خارج المسار المعتمد',
    audience: 'merchant',
    importance: 'high',
    defaultEnabled: true,
    icon: '🛡️',
    accentColor: '#ef4444',
    audioCategory: 'security',
  },
  ch_merchant_supplier_prices: {
    id: 'ch_merchant_supplier_prices',
    nameAr: 'أسعار المزودين المرتبطين',
    descriptionAr: 'تنبيهات ارتفاع أو انخفاض الأسعار لدى المزودين والموردين المرتبطين',
    audience: 'merchant',
    importance: 'high',
    defaultEnabled: true,
    icon: '📈',
    accentColor: '#f97316',
    audioCategory: 'low_stock',
  },
};

export interface PrayerCityPreset {
  id: string;
  nameAr: string;
  region: 'yemen' | 'arab';
  lat: number;
  lng: number;
  tzOffset: number; // hours from UTC
}

export const PRAYER_CITY_PRESETS: PrayerCityPreset[] = [
  // جميع المحافظات اليمنية (22 محافظة ومدنها الرئيسية - التوقيت الرسمي اليمني UTC+3)
  { id: 'sanaa', nameAr: 'أمانة العاصمة صنعاء', region: 'yemen', lat: 15.3694, lng: 44.1910, tzOffset: 3 },
  { id: 'aden', nameAr: 'عدن', region: 'yemen', lat: 12.7855, lng: 45.0187, tzOffset: 3 },
  { id: 'taiz', nameAr: 'تعز', region: 'yemen', lat: 13.5795, lng: 44.0209, tzOffset: 3 },
  { id: 'ibb', nameAr: 'إب', region: 'yemen', lat: 13.9667, lng: 44.1833, tzOffset: 3 },
  { id: 'hodeidah', nameAr: 'الحديدة', region: 'yemen', lat: 14.7979, lng: 42.9530, tzOffset: 3 },
  { id: 'dhamar', nameAr: 'ذمار', region: 'yemen', lat: 14.5426, lng: 44.4051, tzOffset: 3 },
  { id: 'mukalla', nameAr: 'حضرموت (المكلا)', region: 'yemen', lat: 14.5425, lng: 49.1242, tzOffset: 3 },
  { id: 'seiyun', nameAr: 'حضرموت (سيئون - الوادي)', region: 'yemen', lat: 15.9432, lng: 48.7873, tzOffset: 3 },
  { id: 'marib', nameAr: 'مأرب', region: 'yemen', lat: 15.4622, lng: 45.3258, tzOffset: 3 },
  { id: 'shabwah', nameAr: 'شبوة (عتق)', region: 'yemen', lat: 14.5377, lng: 46.8319, tzOffset: 3 },
  { id: 'lahij', nameAr: 'لحج (الحوطة)', region: 'yemen', lat: 13.0578, lng: 44.8831, tzOffset: 3 },
  { id: 'abyan', nameAr: 'أبين (زنجبار)', region: 'yemen', lat: 13.1287, lng: 45.3807, tzOffset: 3 },
  { id: 'dhale', nameAr: 'الضالع', region: 'yemen', lat: 13.6957, lng: 44.7314, tzOffset: 3 },
  { id: 'bayda', nameAr: 'البيضاء', region: 'yemen', lat: 13.9852, lng: 45.5727, tzOffset: 3 },
  { id: 'amran', nameAr: 'عمران', region: 'yemen', lat: 15.6594, lng: 43.9439, tzOffset: 3 },
  { id: 'saada', nameAr: 'صعدة', region: 'yemen', lat: 16.9402, lng: 43.7639, tzOffset: 3 },
  { id: 'hajjah', nameAr: 'حجة', region: 'yemen', lat: 15.6918, lng: 43.6028, tzOffset: 3 },
  { id: 'mahwit', nameAr: 'المحويت', region: 'yemen', lat: 15.4701, lng: 43.5448, tzOffset: 3 },
  { id: 'raymah', nameAr: 'ريمة (الجبين)', region: 'yemen', lat: 14.6820, lng: 43.6190, tzOffset: 3 },
  { id: 'jawf', nameAr: 'الجوف (الحزم)', region: 'yemen', lat: 16.1641, lng: 44.7769, tzOffset: 3 },
  { id: 'mahrah', nameAr: 'المهرة (الغيضة)', region: 'yemen', lat: 16.2079, lng: 52.1760, tzOffset: 3 },
  { id: 'socotra', nameAr: 'أرخبيل سقطرى (حديبو)', region: 'yemen', lat: 12.6488, lng: 54.0189, tzOffset: 3 },
  // مدن عربية إضافية
  { id: 'makkah', nameAr: 'مكة المكرمة - السعودية', region: 'arab', lat: 21.3891, lng: 39.8579, tzOffset: 3 },
  { id: 'madinah', nameAr: 'المدينة المنورة - السعودية', region: 'arab', lat: 24.4672, lng: 39.6111, tzOffset: 3 },
  { id: 'riyadh', nameAr: 'الرياض - السعودية', region: 'arab', lat: 24.7136, lng: 46.6753, tzOffset: 3 },
  { id: 'cairo', nameAr: 'القاهرة - مصر', region: 'arab', lat: 30.0444, lng: 31.2357, tzOffset: 2 },
  { id: 'dubai', nameAr: 'دبي - الإمارات', region: 'arab', lat: 25.2048, lng: 55.2708, tzOffset: 4 },
];

export type PrayerNameKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface PrayerTimesConfig {
  enabled: boolean;
  cityId: string;
  adhanTone: RingtoneId;
  preAlertMinutes: number; // 0 = exact time, 5, 10, 15 min before
  minuteOffset: number; // manual fine-tune (-15..+15)
  prayers: Record<PrayerNameKey, boolean>;
}

export interface UnifiedNotificationPrefs {
  channels: Record<UnifiedNotificationChannelId, boolean>;
  channelSounds: Partial<Record<UnifiedNotificationChannelId, RingtoneId>>;
  channelVibration: Partial<Record<UnifiedNotificationChannelId, boolean>>;
  masterSoundEnabled: boolean;
  masterVolume: number;
  prayer: PrayerTimesConfig;
  updatedAt: string;
}

export interface RoutedNotificationPayload {
  id?: string;
  channelId: UnifiedNotificationChannelId;
  audience: NotificationAudience;
  targetApp?: AppTargetId;
  targetSessionId?: string;
  strictLastSession?: boolean;
  ownerId?: string;
  recipientUid?: string;
  userId?: string;
  receiverId?: string;
  customerPhone?: string;
  title: string;
  message: string;
  severity?: 'info' | 'success' | 'warning' | 'error';
  type?: string;
  meta?: Record<string, any>;
  read?: boolean;
  createdAt?: any;
}

const PREFS_STORAGE_KEY = 'jam_unified_notification_prefs_v1';
const SESSION_ID_KEY = 'jam_notif_device_session_id';
const DELIVERED_IDS_KEY = 'jam_unified_delivered_ids_v1';
const PRAYER_SENT_KEY = 'jam_prayer_sent_log_v1';

export const PRAYER_LABELS_AR: Record<PrayerNameKey, string> = {
  fajr: 'صلاة الفجر',
  dhuhr: 'صلاة الظهر',
  asr: 'صلاة العصر',
  maghrib: 'صلاة المغرب',
  isha: 'صلاة العشاء',
};

export function normalizePhoneForRouting(phone?: string | null): string {
  return normalizePhoneNumber(phone);
}

export function detectCurrentAppTarget(explicitOverride?: AppTargetId): AppTargetId {
  if (explicitOverride) return explicitOverride;
  try {
    const variant = getCurrentVariant();
    if (variant === 'JAM_CUSTOMER_VIP' || variant === 'JAM_PORTAL' || variant === 'JAM_CUSTOMER') {
      return 'store_pro';
    }
    if (typeof window !== 'undefined') {
      const hash = (window.location.hash || '').toLowerCase();
      const pathname = (window.location.pathname || '').toLowerCase();
      if (hash.includes('/customer-portal') || pathname.includes('/customer-portal')) {
        return 'store_pro';
      }
    }
  } catch {}
  return 'jam_store';
}

export function getOrCreateDeviceSessionId(): string {
  if (typeof window === 'undefined') return 'server_session';
  try {
    let existing = localStorage.getItem(SESSION_ID_KEY);
    if (!existing) {
      existing = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(SESSION_ID_KEY, existing);
    }
    return existing;
  } catch {
    return `sess_${Date.now()}`;
  }
}

/**
 * Pure offline astronomical prayer time calculator (Umm al-Qura angles: Fajr 18.5°, Isha +90m / 18°)
 */
export function calculatePrayerTimesForDate(
  date: Date,
  cityId: string = 'sanaa',
  minuteOffset: number = 0
): Record<PrayerNameKey, string> {
  const city = PRAYER_CITY_PRESETS.find((c) => c.id === cityId) || PRAYER_CITY_PRESETS[0];
  const rad = (d: number) => (d * Math.PI) / 180;
  const deg = (r: number) => (r * 180) / Math.PI;

  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();

  // Julian date at noon UTC
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  const jd =
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;

  const D = jd - 2451545.0;
  const g = (357.529 + 0.98560028 * D) % 360;
  const q = (280.459 + 0.98564736 * D) % 360;
  const L = (q + 1.915 * Math.sin(rad(g)) + 0.02 * Math.sin(rad(2 * g))) % 360;
  const e = 23.439 - 0.00000036 * D;
  const RA = deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(L)), Math.cos(rad(L)))) / 15;
  const decl = deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(L))));

  let eqT = q / 15 - ((RA % 24) + 24) % 24;
  if (eqT > 12) eqT -= 24;
  if (eqT < -12) eqT += 24;

  const dhuhrHour = 12 + city.tzOffset - city.lng / 15 - eqT;

  const hourAngleForSunAngle = (angleDeg: number): number => {
    const cosH =
      (Math.sin(rad(angleDeg)) - Math.sin(rad(city.lat)) * Math.sin(rad(decl))) /
      (Math.cos(rad(city.lat)) * Math.cos(rad(decl)));
    const clamped = Math.max(-1, Math.min(1, cosH));
    return deg(Math.acos(clamped)) / 15;
  };

  const fajrHour = dhuhrHour - hourAngleForSunAngle(-18.5);
  const maghribHour = dhuhrHour + hourAngleForSunAngle(-0.833);
  const ishaHour = maghribHour + 1.5; // Umm al-Qura 90 min after Maghrib

  // Shafi'i / Standard Asr (shadow factor = 1)
  const asrAngle = deg(Math.atan(1 / (1 + Math.tan(Math.abs(rad(city.lat - decl))))));
  const asrHour = dhuhrHour + hourAngleForSunAngle(asrAngle);

  const formatMinutes = (hoursFloat: number): string => {
    const totalMins = Math.round(hoursFloat * 60) + (minuteOffset || 0);
    const wrapped = ((totalMins % 1440) + 1440) % 1440;
    const hh = Math.floor(wrapped / 60);
    const mm = wrapped % 60;
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  };

  return {
    fajr: formatMinutes(fajrHour),
    dhuhr: formatMinutes(dhuhrHour),
    asr: formatMinutes(asrHour),
    maghrib: formatMinutes(maghribHour),
    isha: formatMinutes(ishaHour),
  };
}

class UnifiedNotificationServiceClass {
  private prefs: UnifiedNotificationPrefs;
  private prayerTimer: ReturnType<typeof setInterval> | null = null;
  private prayerWakeHandler: (() => void) | null = null;
  private deliveredIds: Set<string> = new Set();

  constructor() {
    this.prefs = this.loadPrefs();
    this.loadDeliveredIds();
    if (typeof window !== 'undefined') {
      // Automatically start Yemen Prayer Times & Adhan Scheduler in BOTH Jam store and Store pro
      window.setTimeout(() => {
        if (this.prefs.prayer.enabled && this.prefs.channels.ch_prayer_times) {
          this.startPrayerScheduler();
        }
      }, 1500);
    }
  }

  private createDefaultPrefs(): UnifiedNotificationPrefs {
    const channels = {} as Record<UnifiedNotificationChannelId, boolean>;
    const channelSounds: Partial<Record<UnifiedNotificationChannelId, RingtoneId>> = {};
    const channelVibration: Partial<Record<UnifiedNotificationChannelId, boolean>> = {};
    (Object.keys(UNIFIED_NOTIFICATION_CHANNELS) as UnifiedNotificationChannelId[]).forEach((id) => {
      const spec = UNIFIED_NOTIFICATION_CHANNELS[id];
      channels[id] = spec.defaultEnabled;
      channelSounds[id] =
        id === 'ch_prayer_times'
          ? 'adhan_yemeni'
          : spec.defaultRingtone || (id === 'media_playback_channel' ? 'silent' : 'chime');
      channelVibration[id] = id !== 'media_playback_channel';
    });
    return {
      channels,
      channelSounds,
      channelVibration,
      masterSoundEnabled: true,
      masterVolume: 0.9,
      prayer: {
        enabled: true,
        cityId: 'sanaa',
        adhanTone: 'adhan_yemeni',
        preAlertMinutes: 0,
        minuteOffset: 0,
        prayers: {
          fajr: true,
          dhuhr: true,
          asr: true,
          maghrib: true,
          isha: true,
        },
      },
      updatedAt: new Date().toISOString(),
    };
  }

  private loadPrefs(): UnifiedNotificationPrefs {
    const defaults = this.createDefaultPrefs();
    if (typeof window === 'undefined') return defaults;
    try {
      const raw = localStorage.getItem(PREFS_STORAGE_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      return {
        channels: {
          ...defaults.channels,
          ...(parsed.channels || {}),
        },
        channelSounds: {
          ...defaults.channelSounds,
          ...(parsed.channelSounds || {}),
        },
        channelVibration: {
          ...defaults.channelVibration,
          ...(parsed.channelVibration || {}),
        },
        masterSoundEnabled: parsed.masterSoundEnabled !== false,
        masterVolume: typeof parsed.masterVolume === 'number' ? parsed.masterVolume : defaults.masterVolume,
        prayer: {
          ...defaults.prayer,
          ...(parsed.prayer || {}),
          adhanTone: parsed.prayer?.adhanTone || defaults.prayer.adhanTone,
          prayers: {
            ...defaults.prayer.prayers,
            ...(parsed.prayer?.prayers || {}),
          },
        },
        updatedAt: parsed.updatedAt || defaults.updatedAt,
      };
    } catch {
      return defaults;
    }
  }

  private loadDeliveredIds() {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(DELIVERED_IDS_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          this.deliveredIds = new Set(arr.slice(-150));
        }
      }
    } catch {}
  }

  private markDeliveredId(id: string) {
    this.deliveredIds.add(id);
    if (typeof window === 'undefined') return;
    try {
      const arr = Array.from(this.deliveredIds).slice(-150);
      localStorage.setItem(DELIVERED_IDS_KEY, JSON.stringify(arr));
    } catch {}
  }

  public getPrefs(): UnifiedNotificationPrefs {
    return this.prefs;
  }

  public savePrefs(next: UnifiedNotificationPrefs): void {
    this.prefs = {
      ...next,
      updatedAt: new Date().toISOString(),
    };
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(this.prefs));
        window.dispatchEvent(
          new CustomEvent('jam-notification-prefs-updated', { detail: this.prefs })
        );
      } catch {}
    }
    if (this.prefs.prayer.enabled && this.prefs.channels.ch_prayer_times) {
      this.startPrayerScheduler();
    } else {
      this.stopPrayerScheduler();
    }
  }

  public toggleChannel(channelId: UnifiedNotificationChannelId, enabled?: boolean): boolean {
    const nextVal = enabled !== undefined ? enabled : !this.prefs.channels[channelId];
    this.savePrefs({
      ...this.prefs,
      channels: {
        ...this.prefs.channels,
        [channelId]: nextVal,
      },
    });
    return nextVal;
  }

  public getChannelSound(channelId: UnifiedNotificationChannelId): RingtoneId {
    if (channelId === 'ch_prayer_times') {
      return this.prefs.prayer.adhanTone || this.prefs.channelSounds?.ch_prayer_times || 'adhan_yemeni';
    }
    const spec = UNIFIED_NOTIFICATION_CHANNELS[channelId];
    return this.prefs.channelSounds?.[channelId] || spec?.defaultRingtone || 'chime';
  }

  public setChannelSound(channelId: UnifiedNotificationChannelId, ringtoneId: RingtoneId): void {
    const nextPrayer =
      channelId === 'ch_prayer_times'
        ? { ...this.prefs.prayer, adhanTone: ringtoneId }
        : this.prefs.prayer;
    this.savePrefs({
      ...this.prefs,
      prayer: nextPrayer,
      channelSounds: {
        ...(this.prefs.channelSounds || {}),
        [channelId]: ringtoneId,
      },
    });
  }

  public toggleChannelVibration(channelId: UnifiedNotificationChannelId, enabled?: boolean): boolean {
    const current = this.prefs.channelVibration?.[channelId] !== false;
    const nextVal = enabled !== undefined ? enabled : !current;
    this.savePrefs({
      ...this.prefs,
      channelVibration: {
        ...(this.prefs.channelVibration || {}),
        [channelId]: nextVal,
      },
    });
    return nextVal;
  }

  public setMasterSound(enabled: boolean, volume?: number): void {
    const vol = volume !== undefined ? Math.max(0.1, Math.min(1, volume)) : this.prefs.masterVolume;
    this.savePrefs({
      ...this.prefs,
      masterSoundEnabled: enabled,
      masterVolume: vol,
    });
    const audioSettings = notificationAudioEngine.getSettings();
    notificationAudioEngine.saveSettings({
      ...audioSettings,
      masterEnabled: enabled,
      masterVolume: vol,
    });
  }

  public async previewChannelSound(channelId: UnifiedNotificationChannelId): Promise<void> {
    const ringtone = this.getChannelSound(channelId);
    await notificationAudioEngine.playRingtone(ringtone, this.prefs.masterVolume || 0.9, true);
  }

  public async previewAdhan(): Promise<void> {
    const tone = this.prefs.prayer.adhanTone || 'adhan_yemeni';
    await notificationAudioEngine.playRingtone(tone, this.prefs.masterVolume || 0.95, true);
  }

  public updatePrayerConfig(partial: Partial<PrayerTimesConfig>): PrayerTimesConfig {
    const nextPrayer: PrayerTimesConfig = {
      ...this.prefs.prayer,
      ...partial,
      prayers: {
        ...this.prefs.prayer.prayers,
        ...(partial.prayers || {}),
      },
    };
    const nextSounds = partial.adhanTone
      ? { ...(this.prefs.channelSounds || {}), ch_prayer_times: partial.adhanTone }
      : this.prefs.channelSounds;
    this.savePrefs({
      ...this.prefs,
      channelSounds: nextSounds,
      prayer: nextPrayer,
    });
    return nextPrayer;
  }

  public isChannelEnabled(channelId: UnifiedNotificationChannelId): boolean {
    return this.prefs.channels[channelId] !== false;
  }

  /**
   * Returns channels visible for the given app edition (strictly excludes merchant channels from Store pro)
   */
  public getChannelsForApp(appId?: AppTargetId): UnifiedNotificationChannelSpec[] {
    const currentApp = detectCurrentAppTarget(appId);
    return (Object.values(UNIFIED_NOTIFICATION_CHANNELS) as UnifiedNotificationChannelSpec[]).filter(
      (ch) => {
        if (ch.audience === 'all') return true;
        if (currentApp === 'store_pro') return ch.audience === 'customer';
        return ch.audience === 'merchant';
      }
    );
  }

  /**
   * Hard audience isolation gate: NEVER allow merchant notifications into Store pro!
   */
  public canReceiveChannelOnCurrentApp(
    channelId: UnifiedNotificationChannelId,
    audience?: NotificationAudience,
    targetApp?: AppTargetId,
    explicitApp?: AppTargetId
  ): boolean {
    const currentApp = detectCurrentAppTarget(explicitApp);
    const spec = UNIFIED_NOTIFICATION_CHANNELS[channelId];
    const effectiveAudience = audience || spec?.audience || 'all';

    // HARD ISOLATION: Merchant channels can NEVER appear in Store pro
    if (
      currentApp === 'store_pro' &&
      (effectiveAudience === 'merchant' || channelId.startsWith('ch_merchant_'))
    ) {
      return false;
    }

    // Respect explicit targetApp routing (e.g., debt/payment routed strictly to last logged-in app)
    if (targetApp && targetApp !== currentApp) {
      return false;
    }

    // In Jam store, accept shared + merchant + customer notifications explicitly targeted to jam_store
    if (currentApp === 'jam_store' && effectiveAudience === 'customer') {
      return targetApp === 'jam_store';
    }

    return true;
  }

  /**
   * Records which app (Store pro vs Jam store) & device session a user/customer last logged in from.
   * Used to route debt/payment & customer notifications strictly to the last active app/session.
   */
  public async registerActiveLoginSession(params: {
    uid?: string;
    phone?: string;
    appId: AppTargetId;
    role?: string;
    name?: string;
  }): Promise<string> {
    const sessionId = getOrCreateDeviceSessionId();
    const normPhone = normalizePhoneForRouting(params.phone);
    const payload: Record<string, any> = {
      lastActiveApp: params.appId,
      lastActiveSessionId: sessionId,
      lastLoginAt: serverTimestamp(),
      lastLoginEpoch: Date.now(),
      lastRole: params.role || (params.appId === 'store_pro' ? 'customer' : 'merchant'),
      ...(params.appId === 'store_pro' ? { storeProActive: true } : { jamStoreActive: true }),
      ...(normPhone ? { phone: normPhone } : {}),
      ...(params.uid ? { uid: params.uid } : {}),
      ...(params.name ? { name: params.name } : {}),
    };

    try {
      if (normPhone) {
        await setDoc(doc(db, 'user_index', normPhone), payload, { merge: true }).catch(() => {});
      }
      if (params.uid && params.uid !== normPhone) {
        await setDoc(doc(db, 'user_index', params.uid), payload, { merge: true }).catch(() => {});
      }
    } catch (err) {
      console.warn('[UnifiedNotificationService] registerActiveLoginSession notice:', err);
    }
    return sessionId;
  }

  /**
   * Resolves the customer's last logged-in app & session ID from Firestore user_index/users.
   */
  public async resolveCustomerLastLoginTarget(params: {
    customerUid?: string;
    customerPhone?: string;
  }): Promise<{
    recipientUid?: string;
    customerPhone: string;
    targetApp: AppTargetId;
    targetSessionId?: string;
  }> {
    const normPhone = normalizePhoneForRouting(params.customerPhone);
    let recipientUid = params.customerUid || '';
    let targetApp: AppTargetId = 'store_pro';
    let targetSessionId: string | undefined;
    let latestEpoch = 0;

    const inspectDocData = (data: any) => {
      if (!data) return;
      if (!recipientUid && data.uid) recipientUid = String(data.uid);
      const epoch = Number(data.lastLoginEpoch || 0);
      if (data.lastActiveApp === 'jam_store' || data.lastActiveApp === 'store_pro') {
        if (epoch >= latestEpoch) {
          latestEpoch = epoch;
          targetApp = data.lastActiveApp;
          if (data.lastActiveSessionId) {
            targetSessionId = String(data.lastActiveSessionId);
          }
        }
      }
    };

    try {
      if (normPhone) {
        const idxSnap = await getDoc(doc(db, 'user_index', normPhone));
        if (idxSnap.exists()) inspectDocData(idxSnap.data());
      }
      if (recipientUid) {
        const uidSnap = await getDoc(doc(db, 'user_index', recipientUid));
        if (uidSnap.exists()) inspectDocData(uidSnap.data());
      }
      if (!recipientUid && normPhone) {
        const uQ = query(collection(db, 'users'), where('phone', '==', normPhone), limit(1));
        const uSnap = await getDocs(uQ);
        if (!uSnap.empty) {
          recipientUid = uSnap.docs[0].id;
          inspectDocData(uSnap.docs[0].data());
        }
      }
    } catch (err) {
      console.warn('[UnifiedNotificationService] resolveCustomerLastLoginTarget notice:', err);
    }

    return {
      recipientUid: recipientUid || undefined,
      customerPhone: normPhone,
      targetApp,
      targetSessionId,
    };
  }

  /**
   * Delivers a local notification to Android NotificationChannel (shade), Web Notification API, Audio Engine, & In-App UI
   */
  public async deliverLocalNotification(params: {
    id?: string;
    channelId: UnifiedNotificationChannelId;
    title: string;
    message: string;
    severity?: 'info' | 'success' | 'warning' | 'error';
    audience?: NotificationAudience;
    targetApp?: AppTargetId;
    targetSessionId?: string;
    strictLastSession?: boolean;
    explicitCurrentApp?: AppTargetId;
    forceBypassDedupe?: boolean;
    voucherId?: string;
    voucherKind?: string;
    shadeOnly?: boolean;
    suppressAudio?: boolean;
  }): Promise<boolean> {
    const spec = UNIFIED_NOTIFICATION_CHANNELS[params.channelId];
    if (!spec) return false;

    // 1. Strict audience & app routing isolation
    if (
      !this.canReceiveChannelOnCurrentApp(
        params.channelId,
        params.audience || spec.audience,
        params.targetApp,
        params.explicitCurrentApp
      )
    ) {
      return false;
    }

    // 2. Strict last-login session match (e.g. debt/payment exclusively on last logged-in session)
    if (params.strictLastSession && params.targetSessionId) {
      const mySessionId = getOrCreateDeviceSessionId();
      if (params.targetSessionId !== mySessionId) {
        return false;
      }
    }

    // 3. Respect user's channel preference toggle
    if (!this.isChannelEnabled(params.channelId)) {
      return false;
    }

    // 4. Deduplicate
    const dedupeId = params.id || `${params.channelId}:${params.voucherId || ''}:${params.title}:${params.message}`;
    if (!params.forceBypassDedupe && this.deliveredIds.has(dedupeId)) {
      return false;
    }
    this.markDeliveredId(dedupeId);

    // 5. Play channel-specific sound (including Yemen Adhan tone for ch_prayer_times!) & optional vibration
    try {
      if (!params.suppressAudio && this.prefs.masterSoundEnabled !== false) {
        const chosenTone = this.getChannelSound(params.channelId);
        if (chosenTone && chosenTone !== 'silent') {
          notificationAudioEngine.playRingtone(chosenTone, this.prefs.masterVolume || 0.9, true);
        }
      }
      if (
        this.prefs.channelVibration?.[params.channelId] !== false &&
        typeof navigator !== 'undefined' &&
        typeof navigator.vibrate === 'function'
      ) {
        navigator.vibrate(params.channelId === 'ch_prayer_times' ? [220, 120, 220] : [120]);
      }
    } catch {}

    // 6. Emit in-app toast event ONLY when NOT shadeOnly
    if (!params.shadeOnly && typeof window !== 'undefined') {
      try {
        window.dispatchEvent(
          new CustomEvent('jam-unified-notification', {
            detail: {
              id: dedupeId,
              channelId: params.channelId,
              channelName: spec.nameAr,
              icon: spec.icon,
              accentColor: spec.accentColor,
              title: params.title,
              message: params.message,
              severity: params.severity || 'info',
              voucherId: params.voucherId,
              voucherKind: params.voucherKind,
              createdAt: Date.now(),
            },
          })
        );
      } catch {}
    }

    // 7. Native Android Notification Channel Shade OR Web Notification API (respecting REAL OS permission!)
    try {
      const notifPerm = await DevicePermissionsService.checkRealPermissionStatus('notifications');
      if (notifPerm === 'granted') {
        const bridge = (window as any)?.AndroidNativeBridge;
        if (bridge && typeof bridge.postNotificationWithVoucher === 'function') {
          bridge.postNotificationWithVoucher(
            params.channelId,
            params.title,
            params.message,
            params.voucherId || '',
            params.voucherKind || ''
          );
        } else if (bridge && typeof bridge.postNotification === 'function') {
          bridge.postNotification(params.channelId, params.title, params.message);
        } else if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          const webNotif = new Notification(params.title, {
            body: params.message,
            tag: dedupeId,
          });
          if (params.voucherId) {
            webNotif.onclick = () => {
              try {
                window.focus();
                window.dispatchEvent(
                  new CustomEvent('jam-open-electronic-voucher', {
                    detail: {
                      voucherId: params.voucherId,
                      voucherKind: params.voucherKind || '',
                      channelId: params.channelId,
                    },
                  })
                );
              } catch {}
            };
          }
        }
      }
    } catch (err) {
      console.warn('[UnifiedNotificationService] OS shade dispatch notice:', err);
    }

    return true;
  }

  /**
   * 1. Dispatch a Shared Notification (Both Jam store & Store pro)
   */
  public async dispatchSharedNotification(params: {
    channelId: 'ch_updates' | 'ch_ads_offers' | 'ch_prayer_times' | 'media_playback_channel';
    title: string;
    message: string;
    ownerId?: string;
    severity?: 'info' | 'success' | 'warning' | 'error';
    persistToCloud?: boolean;
  }): Promise<void> {
    await this.deliverLocalNotification({
      channelId: params.channelId,
      audience: 'all',
      title: params.title,
      message: params.message,
      severity: params.severity || 'info',
      forceBypassDedupe: true,
    });

    if (params.persistToCloud) {
      try {
        await addDoc(collection(db, 'notifications'), {
          channelId: params.channelId,
          audience: 'all',
          ownerId: params.ownerId || 'broadcast',
          title: params.title,
          message: params.message,
          type: params.channelId,
          severity: params.severity || 'info',
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('[UnifiedNotificationService] dispatchSharedNotification cloud error:', err);
      }
    }
  }

  /**
   * 2. Dispatch a Customer Notification (routed to the customer's last logged-in app/session)
   */
  public async dispatchCustomerNotification(params: {
    channelId:
      | 'ch_customer_sales_vouchers'
      | 'ch_customer_maintenance'
      | 'ch_customer_debt_payment'
      | 'ch_customer_orders_delivery'
      | 'ch_customer_haraj_products'
      | 'ch_customer_linkages'
      | 'ch_customer_islamic_dhikr'
      | 'ch_customer_private_chat';
    shopOwnerId: string;
    customerUid?: string;
    customerPhone?: string;
    title: string;
    message: string;
    severity?: 'info' | 'success' | 'warning' | 'error';
    meta?: Record<string, any>;
    strictLastSession?: boolean;
  }): Promise<void> {
    try {
      const resolved = await this.resolveCustomerLastLoginTarget({
        customerUid: params.customerUid,
        customerPhone: params.customerPhone,
      });

      const spec = UNIFIED_NOTIFICATION_CHANNELS[params.channelId];
      const strictSession =
        params.strictLastSession !== undefined
          ? params.strictLastSession
          : Boolean(spec?.strictLastSession);

      await addDoc(collection(db, 'notifications'), {
        channelId: params.channelId,
        audience: 'customer',
        targetApp: resolved.targetApp,
        ...(resolved.targetSessionId ? { targetSessionId: resolved.targetSessionId } : {}),
        strictLastSession: strictSession,
        ownerId: params.shopOwnerId,
        ...(resolved.recipientUid
          ? {
              recipientUid: resolved.recipientUid,
              userId: resolved.recipientUid,
              receiverId: resolved.recipientUid,
            }
          : {}),
        ...(resolved.customerPhone ? { customerPhone: resolved.customerPhone } : {}),
        title: params.title,
        message: params.message,
        type: params.channelId,
        severity: params.severity || 'info',
        meta: params.meta || {},
        read: false,
        status: 'unread',
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('[UnifiedNotificationService] dispatchCustomerNotification error:', err);
    }
  }

  /**
   * 3. Dispatch a Merchant/Staff Notification (Jam store ONLY — strictly blocked from Store pro)
   */
  public async dispatchMerchantNotification(params: {
    channelId:
      | 'ch_merchant_subscriptions'
      | 'ch_merchant_linkages'
      | 'ch_merchant_chats'
      | 'ch_merchant_currencies'
      | 'ch_merchant_prep_orders'
      | 'ch_merchant_attendance'
      | 'ch_merchant_daily_closing'
      | 'ch_merchant_security'
      | 'ch_merchant_supplier_prices';
    ownerId: string;
    recipientUid?: string;
    title: string;
    message: string;
    severity?: 'info' | 'success' | 'warning' | 'error';
    meta?: Record<string, any>;
    alsoTriggerLocalIfSameDevice?: boolean;
    voucherId?: string;
    voucherKind?: string;
    shadeOnly?: boolean;
  }): Promise<void> {
    try {
      await addDoc(collection(db, 'notifications'), {
        channelId: params.channelId,
        audience: 'merchant',
        targetApp: 'jam_store',
        ownerId: params.ownerId,
        ...(params.recipientUid
          ? {
              recipientUid: params.recipientUid,
              userId: params.recipientUid,
              receiverId: params.recipientUid,
            }
          : { userId: params.ownerId }),
        ...(params.voucherId ? { voucherId: params.voucherId } : {}),
        ...(params.voucherKind ? { voucherKind: params.voucherKind } : {}),
        ...(params.shadeOnly ? { shadeOnly: true } : {}),
        title: params.title,
        message: params.message,
        type: params.channelId,
        severity: params.severity || 'info',
        meta: params.meta || {},
        read: false,
        status: 'unread',
        createdAt: serverTimestamp(),
      });

      if (params.alsoTriggerLocalIfSameDevice) {
        await this.deliverLocalNotification({
          channelId: params.channelId,
          audience: 'merchant',
          targetApp: 'jam_store',
          title: params.title,
          message: params.message,
          severity: params.severity || 'info',
          voucherId: params.voucherId,
          voucherKind: params.voucherKind,
          shadeOnly: params.shadeOnly,
        });
      }
    } catch (err) {
      console.warn('[UnifiedNotificationService] dispatchMerchantNotification error:', err);
    }
  }

  /**
   * Subscribes to live Firestore `notifications` for the active customer or merchant user
   * and enforces strict audience & last-login-session routing on every received doc.
   */
  public subscribeToLiveRoutedNotifications(params: {
    appId: AppTargetId;
    uid?: string;
    ownerId?: string;
    phone?: string;
    onNotification?: (item: RoutedNotificationPayload) => void;
  }): Unsubscribe {
    const unsubs: Unsubscribe[] = [];
    const normPhone = normalizePhoneForRouting(params.phone);
    const bootTimeMs = Date.now() - 15000;

    const handleSnapshotDocs = (docs: any[]) => {
      docs.forEach((d) => {
        const data = d.data() as any;
        const createdAtMs =
          data.createdAt instanceof Timestamp
            ? data.createdAt.toMillis()
            : typeof data.createdAt === 'number'
            ? data.createdAt
            : Date.now();

        // Only fire OS/toast for recent notifications to prevent flood on boot
        if (createdAtMs < bootTimeMs) return;

        const rawChannel = data.channelId as UnifiedNotificationChannelId | undefined;
        const resolvedChannel: UnifiedNotificationChannelId =
          rawChannel && UNIFIED_NOTIFICATION_CHANNELS[rawChannel]
            ? rawChannel
            : data.type === 'maintenance'
            ? 'ch_customer_maintenance'
            : data.type === 'b2b_linkage_alert'
            ? 'ch_merchant_supplier_prices'
            : params.appId === 'store_pro'
            ? 'ch_customer_orders_delivery'
            : 'ch_merchant_chats';

        const spec = UNIFIED_NOTIFICATION_CHANNELS[resolvedChannel];
        const audience: NotificationAudience = data.audience || spec.audience;

        // Hard isolation check before firing callback or native shade
        if (
          !this.canReceiveChannelOnCurrentApp(
            resolvedChannel,
            audience,
            data.targetApp,
            params.appId
          )
        ) {
          return;
        }

        if (data.strictLastSession && data.targetSessionId) {
          const mySess = getOrCreateDeviceSessionId();
          if (data.targetSessionId !== mySess) return;
        }

        const voucherId = data.voucherId || data.meta?.voucherId || '';
        const voucherKind = data.voucherKind || data.meta?.voucherKind || '';

        const item: RoutedNotificationPayload = {
          id: d.id,
          channelId: resolvedChannel,
          audience,
          targetApp: data.targetApp,
          targetSessionId: data.targetSessionId,
          strictLastSession: data.strictLastSession,
          ownerId: data.ownerId,
          recipientUid: data.recipientUid || data.receiverId || data.userId,
          customerPhone: data.customerPhone,
          title: data.title || spec.nameAr,
          message: data.message || '',
          severity: data.severity || 'info',
          type: data.type,
          meta: {
            ...(data.meta || {}),
            ...(voucherId ? { voucherId, voucherKind } : {}),
          },
          read: Boolean(data.read),
          createdAt: createdAtMs,
        };

        this.deliverLocalNotification({
          id: `cloud_${d.id}`,
          channelId: resolvedChannel,
          audience,
          targetApp: data.targetApp,
          targetSessionId: data.targetSessionId,
          strictLastSession: data.strictLastSession,
          explicitCurrentApp: params.appId,
          title: item.title,
          message: item.message,
          severity: item.severity,
          voucherId: voucherId || undefined,
          voucherKind: voucherKind || undefined,
          shadeOnly: Boolean(data.shadeOnly || voucherId || params.appId === 'store_pro'),
        });

        if (params.onNotification) {
          params.onNotification(item);
        }
      });
    };

    try {
      if (params.appId === 'store_pro') {
        if (normPhone) {
          const qPhone = query(
            collection(db, 'notifications'),
            where('customerPhone', '==', normPhone),
            limit(25)
          );
          unsubs.push(
            onSnapshot(
              qPhone,
              (snap) => handleSnapshotDocs(snap.docChanges().filter((c) => c.type === 'added').map((c) => c.doc)),
              () => {}
            )
          );
        }
        if (params.uid) {
          const qUid = query(
            collection(db, 'notifications'),
            where('receiverId', '==', params.uid),
            limit(25)
          );
          unsubs.push(
            onSnapshot(
              qUid,
              (snap) => handleSnapshotDocs(snap.docChanges().filter((c) => c.type === 'added').map((c) => c.doc)),
              () => {}
            )
          );
        }
      } else {
        const targetOwner = params.ownerId || params.uid;
        if (targetOwner) {
          const qOwner = query(
            collection(db, 'notifications'),
            where('ownerId', '==', targetOwner),
            limit(25)
          );
          unsubs.push(
            onSnapshot(
              qOwner,
              (snap) => handleSnapshotDocs(snap.docChanges().filter((c) => c.type === 'added').map((c) => c.doc)),
              () => {}
            )
          );
        }
        if (normPhone) {
          // Also receive customer debt/payment alerts if this trader/customer last logged into Jam store
          const qPhone = query(
            collection(db, 'notifications'),
            where('customerPhone', '==', normPhone),
            limit(15)
          );
          unsubs.push(
            onSnapshot(
              qPhone,
              (snap) => handleSnapshotDocs(snap.docChanges().filter((c) => c.type === 'added').map((c) => c.doc)),
              () => {}
            )
          );
        }
      }
    } catch (err) {
      console.warn('[UnifiedNotificationService] subscribeToLiveRoutedNotifications notice:', err);
    }

    return () => {
      unsubs.forEach((u) => {
        try {
          u();
        } catch {}
      });
    };
  }

  /**
   * Offline Prayer Times Scheduler (runs automatically in BOTH Jam store & Store pro when enabled).
   * Uses a resilient 4-minute catch-up window, immediate wake checks on focus/visibilitychange,
   * and native Android alarm sync when running inside APK.
   */
  public startPrayerScheduler(): void {
    if (typeof window === 'undefined') return;
    this.stopPrayerScheduler();
    if (!this.prefs.prayer.enabled || !this.prefs.channels.ch_prayer_times) return;

    const syncNativeAlarms = () => {
      try {
        const bridge = (window as any)?.AndroidNativeBridge;
        if (bridge && typeof bridge.schedulePrayerAlarms === 'function') {
          const now = new Date();
          const schedule = calculatePrayerTimesForDate(
            now,
            this.prefs.prayer.cityId,
            this.prefs.prayer.minuteOffset
          );
          const cityObj =
            PRAYER_CITY_PRESETS.find((c) => c.id === this.prefs.prayer.cityId) ||
            PRAYER_CITY_PRESETS[0];
          const payload = (Object.keys(schedule) as PrayerNameKey[])
            .filter((k) => this.prefs.prayer.prayers[k])
            .map((k) => ({
              key: k,
              label: PRAYER_LABELS_AR[k],
              time: schedule[k],
              preAlertMinutes: this.prefs.prayer.preAlertMinutes || 0,
              city: cityObj.nameAr,
              adhanTone: this.prefs.prayer.adhanTone || 'adhan_yemeni',
            }));
          bridge.schedulePrayerAlarms(JSON.stringify(payload));
        }
      } catch {}
    };

    const checkNow = () => {
      if (!this.prefs.prayer.enabled || !this.prefs.channels.ch_prayer_times) return;
      const now = new Date();
      const dateKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
      const schedule = calculatePrayerTimesForDate(
        now,
        this.prefs.prayer.cityId,
        this.prefs.prayer.minuteOffset
      );

      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const preMins = this.prefs.prayer.preAlertMinutes || 0;

      let sentLog: Record<string, boolean> = {};
      try {
        sentLog = JSON.parse(localStorage.getItem(PRAYER_SENT_KEY) || '{}');
      } catch {
        sentLog = {};
      }

      (Object.keys(schedule) as PrayerNameKey[]).forEach((prayerKey) => {
        if (!this.prefs.prayer.prayers[prayerKey]) return;
        const [hh, mm] = schedule[prayerKey].split(':').map((n) => parseInt(n, 10));
        if (Number.isNaN(hh) || Number.isNaN(mm)) return;
        const targetMins = hh * 60 + mm - preMins;
        const logKey = `${dateKey}_${prayerKey}_${preMins}`;

        // Resilient firing window (0 to +3 minutes) so background throttling never skips Adhan
        if (nowMinutes >= targetMins && nowMinutes <= targetMins + 3 && !sentLog[logKey]) {
          sentLog[logKey] = true;
          try {
            // Keep sentLog compact (today's entries only)
            const pruned: Record<string, boolean> = {};
            Object.keys(sentLog).forEach((k) => {
              if (k.startsWith(dateKey)) pruned[k] = true;
            });
            localStorage.setItem(PRAYER_SENT_KEY, JSON.stringify(pruned));
          } catch {}

          const cityObj =
            PRAYER_CITY_PRESETS.find((c) => c.id === this.prefs.prayer.cityId) ||
            PRAYER_CITY_PRESETS[0];

          const title =
            preMins > 0
              ? `🕌 اقترب موعد ${PRAYER_LABELS_AR[prayerKey]} (بعد ${preMins} دقائق)`
              : `🕌 حان الآن موعد ${PRAYER_LABELS_AR[prayerKey]}`;
          const message = `توقيت ${cityObj.nameAr}: الساعة ${schedule[prayerKey]} — تقبل الله طاعتكم.`;

          this.deliverLocalNotification({
            id: `prayer_${logKey}`,
            channelId: 'ch_prayer_times',
            audience: 'all',
            title,
            message,
            severity: 'info',
            forceBypassDedupe: true,
          });
        }
      });
    };

    syncNativeAlarms();
    checkNow();
    this.prayerTimer = setInterval(checkNow, 15000);
    this.prayerWakeHandler = () => {
      if (document.visibilityState === 'visible') {
        checkNow();
      }
    };
    document.addEventListener('visibilitychange', this.prayerWakeHandler);
    window.addEventListener('focus', checkNow);
    (this as any)._prayerFocusHandler = checkNow;
  }

  public stopPrayerScheduler(): void {
    if (this.prayerTimer) {
      clearInterval(this.prayerTimer);
      this.prayerTimer = null;
    }
    if (this.prayerWakeHandler) {
      document.removeEventListener('visibilitychange', this.prayerWakeHandler);
      this.prayerWakeHandler = null;
    }
    if ((this as any)._prayerFocusHandler) {
      window.removeEventListener('focus', (this as any)._prayerFocusHandler);
      (this as any)._prayerFocusHandler = null;
    }
  }
}

export const unifiedNotificationService = new UnifiedNotificationServiceClass();

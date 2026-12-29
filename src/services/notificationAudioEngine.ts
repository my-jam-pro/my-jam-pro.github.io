/**
 * 🔔 Notification Audio Engine (Web AudioContext API)
 * =========================================================================
 * JAM System Pro - Universal Notification Ringtone & Category Audio Engine
 * =========================================================================
 * - Zero external asset downloads (Zero-Byte footprint, 100% offline).
 * - Generates high-fidelity mobile ringtones and chimes programmatically.
 * - Manages category-specific alerts with pre-enabled defaults (True).
 * - Saves preferences locally and synchronizes to Firebase Firestore.
 */

import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { offlineAudioCacheService } from './offlineAudioCacheService';

export type RingtoneId =
  | 'chime'
  | 'radar'
  | 'bell'
  | 'soft_pulse'
  | 'urgent_beep'
  | 'cash_register'
  | 'elegant_ding'
  | 'adhan_makkah'
  | 'adhan_madinah'
  | 'adhan_aqsa'
  | 'adhan_fajr'
  | 'adhan_yemeni'
  | 'adhan_short'
  | 'dhikr_chime'
  | 'chat_pop'
  | 'silent';

export const REAL_HUMAN_ADHAN_URLS: Partial<Record<RingtoneId, { url: string; fallbackUrls?: string[]; shortMaxSec?: number }>> = {
  adhan_yemeni: {
    url: 'https://cdn.aladhan.com/audio/adhans/a9.mp3',
    fallbackUrls: ['https://www.islamcan.com/audio/adhan/azan2.mp3', 'https://cdn.aladhan.com/audio/adhans/a1.mp3'],
  },
  adhan_makkah: {
    url: 'https://cdn.aladhan.com/audio/adhans/a1.mp3',
    fallbackUrls: ['https://www.islamcan.com/audio/adhan/azan1.mp3', 'https://cdn.aladhan.com/audio/adhans/a2.mp3'],
  },
  adhan_madinah: {
    url: 'https://cdn.aladhan.com/audio/adhans/a2.mp3',
    fallbackUrls: ['https://www.islamcan.com/audio/adhan/azan3.mp3', 'https://cdn.aladhan.com/audio/adhans/a1.mp3'],
  },
  adhan_aqsa: {
    url: 'https://cdn.aladhan.com/audio/adhans/a4.mp3',
    fallbackUrls: ['https://www.islamcan.com/audio/adhan/azan15.mp3', 'https://cdn.aladhan.com/audio/adhans/a1.mp3'],
  },
  adhan_fajr: {
    url: 'https://cdn.aladhan.com/audio/adhans/a7.mp3',
    fallbackUrls: ['https://www.islamcan.com/audio/adhan/azan16.mp3', 'https://cdn.aladhan.com/audio/adhans/a1.mp3'],
  },
  adhan_short: {
    url: 'https://cdn.aladhan.com/audio/adhans/a1.mp3',
    fallbackUrls: ['https://www.islamcan.com/audio/adhan/azan1.mp3'],
    shortMaxSec: 18,
  },
};

export interface RingtoneDefinition {
  id: RingtoneId;
  name: string;
  arabicName: string;
  description: string;
  icon: string;
  tag: string;
}

export const AVAILABLE_RINGTONES: RingtoneDefinition[] = [
  {
    id: 'chime',
    name: 'Crystal Chime',
    arabicName: 'رنين بلوري كلاسيكي',
    description: 'نغمة تصاعدية ناعمة متعددة النغمات تشبه إشعارات الهواتف الذكية الحديثة',
    icon: '✨',
    tag: 'كلاسيكي'
  },
  {
    id: 'adhan_yemeni',
    name: 'Spiritual Real Human Adhan',
    arabicName: 'أذان روحاني بصوت بشري عذب (مشاري العفاسي)',
    description: 'أذان بصوت مؤذن حقيقي كامل مع حفظ تلقائي للعمل بدون إنترنت',
    icon: '🕌',
    tag: 'أذان حقيقي'
  },
  {
    id: 'adhan_makkah',
    name: 'Makkah Haram Real Adhan',
    arabicName: 'أذان الحرم المكي الشريف (صوت حقيقي)',
    description: 'تسجيل حقيقي لأذان المسجد الحرام بصوت المؤذن كاملاً',
    icon: '🕋',
    tag: 'أذان حقيقي'
  },
  {
    id: 'adhan_madinah',
    name: 'Madinah Real Adhan',
    arabicName: 'أذان المسجد النبوي الشريف (صوت حقيقي)',
    description: 'تسجيل حقيقي لأذان المسجد النبوي الشريف بصوت عذب وواضح',
    icon: '🟢',
    tag: 'أذان حقيقي'
  },
  {
    id: 'adhan_aqsa',
    name: 'Al-Aqsa Real Adhan',
    arabicName: 'أذان المسجد الأقصى المبارك (صوت حقيقي)',
    description: 'تسجيل حقيقي لأذان المسجد الأقصى بصوت مؤذن خاشع',
    icon: '🌙',
    tag: 'أذان حقيقي'
  },
  {
    id: 'adhan_fajr',
    name: 'Fajr Real Adhan',
    arabicName: 'أذان الفجر — الصلاة خير من النوم (صوت حقيقي)',
    description: 'تسجيل حقيقي كامل لأذان الفجر مع التثويب',
    icon: '🌅',
    tag: 'أذان حقيقي'
  },
  {
    id: 'adhan_short',
    name: 'Short Real Takbir Adhan',
    arabicName: 'تكبيرة الأذان المختصرة (صوت حقيقي)',
    description: 'أول 18 ثانية من أذان الحرم المكي الحقيقي للتنبيه المختصر',
    icon: '🔔',
    tag: 'أذان حقيقي'
  },
  {
    id: 'dhikr_chime',
    name: 'Peaceful Dhikr Chime',
    arabicName: 'نغمة ذكر هادئة',
    description: 'نغمة روحانية لطيفة لتذكيرات الأذكار والاستغفار والقرآن الكريم',
    icon: '📿',
    tag: 'أذكار'
  },
  {
    id: 'chat_pop',
    name: 'Instant Chat Pop',
    arabicName: 'نقرة مراسلة فورية',
    description: 'نغمة مزدوجة سريعة وخفيفة للرسائل الواردة في الدردشة المشفرة',
    icon: '📩',
    tag: 'دردشة'
  },
  {
    id: 'cash_register',
    name: 'Cash Register (Ka-Ching)',
    arabicName: 'صندوق الكاشير (Ka-Ching)',
    description: 'صوت ميكانيكي مميز لرنين صندوق النقود ومبيعات الكاشير الفورية',
    icon: '💰',
    tag: 'مبيعات وأموال'
  },
  {
    id: 'bell',
    name: 'Reception Bell',
    arabicName: 'جرس استقبال ناعم',
    description: 'رنين جرس استقبال راقٍ ولطيف يلفت الانتباه دون إزعاج',
    icon: '🛎️',
    tag: 'طلبيات'
  },
  {
    id: 'radar',
    name: 'Radar Ping',
    arabicName: 'رادار تنبيه متكرر',
    description: 'نبضات رادارية إلكترونية سريعة ومميزة للاتصالات والارتباطات',
    icon: '📡',
    tag: 'شبكة واتصال'
  },
  {
    id: 'soft_pulse',
    name: 'Soft Pulse',
    arabicName: 'نبض هادئ دافئ',
    description: 'نغمة منخفضة التردد وهادئة جداً للمراسلات والدردشات المتكررة',
    icon: '💬',
    tag: 'محادثات'
  },
  {
    id: 'urgent_beep',
    name: 'Urgent Alert',
    arabicName: 'تنبيه عاجل ملفت',
    description: 'نغمة ثنائية متسارعة وقوية لتنبيهات الأمان ونواقص المخزون الحرجة',
    icon: '🚨',
    tag: 'أمان وتحذير'
  },
  {
    id: 'elegant_ding',
    name: 'Elegant Ding',
    arabicName: 'نقرة بلورية فاخرة',
    description: 'نقرة زجاجية عالية الوضوح برنين ممتد للمهام المنجزة وسندات الاستلام',
    icon: '💎',
    tag: 'سندات وإنجاز'
  },
  {
    id: 'silent',
    name: 'Silent',
    arabicName: 'صامت (بدون صوت)',
    description: 'إظهار الإشعار في الستارة فقط دون تشغيل أي نغمة صوتية',
    icon: '🔇',
    tag: 'صامت'
  }
];

export type NotificationCategory =
  | 'orders'
  | 'transfers'
  | 'merchant_links'
  | 'chats'
  | 'preparation'
  | 'delivery'
  | 'returns'
  | 'receipts'
  | 'low_stock'
  | 'security';

export interface CategoryNotificationConfig {
  id: NotificationCategory;
  title: string;
  description: string;
  enabled: boolean;
  ringtone: RingtoneId;
  badgeColor: string;
  icon: string;
}

export interface NotificationAudioSettings {
  masterEnabled: boolean;
  masterVolume: number; // 0 to 1
  defaultRingtone: RingtoneId;
  categories: Record<NotificationCategory, {
    enabled: boolean;
    ringtone: RingtoneId;
  }>;
  lastUpdated?: string;
}

export const DEFAULT_CATEGORY_CONFIGS: Record<NotificationCategory, CategoryNotificationConfig> = {
  orders: {
    id: 'orders',
    title: 'إشعارات الطلبات والمبيعات',
    description: 'تنبيهات فورية عند وصول طلبية جديدة من العملاء أو زبائن VIP أو تسجيل مبيعات شبكية',
    enabled: true,
    ringtone: 'cash_register',
    badgeColor: '#10b981',
    icon: '🛍️'
  },
  transfers: {
    id: 'transfers',
    title: 'إشعارات الحوالات والمدفوعات المالية',
    description: 'تنبيهات الإيداعات البنكية، سداد الديون، وتأكيد وصول المبالغ النقدية للصناديق',
    enabled: true,
    ringtone: 'chime',
    badgeColor: '#3b82f6',
    icon: '💵'
  },
  merchant_links: {
    id: 'merchant_links',
    title: 'إشعارات الارتباط التجاري والعملاء',
    description: 'تنبيهات طلبات الارتباط بين الموردين والتجار (B2B Linkage) ورموز التفعيل',
    enabled: true,
    ringtone: 'radar',
    badgeColor: '#f59e0b',
    icon: '🔗'
  },
  chats: {
    id: 'chats',
    title: 'إشعارات الرسائل والدردشات الفورية',
    description: 'تنبيهات المحادثات المباشرة بين التجار والعملاء وغرف الدعم الفني',
    enabled: true,
    ringtone: 'soft_pulse',
    badgeColor: '#ec4899',
    icon: '💬'
  },
  preparation: {
    id: 'preparation',
    title: 'إشعارات تجهيز الشحنات والطرود',
    description: 'تنبيهات مستودع التجهيز وإشعار البائع بجاهزية البضاعة للتعبئة والتسليم',
    enabled: true,
    ringtone: 'bell',
    badgeColor: '#8b5cf6',
    icon: '📦'
  },
  delivery: {
    id: 'delivery',
    title: 'إشعارات التوصيل وحركة المناديب',
    description: 'تنبيهات خروج السائقين، تسليم الطرود للعميل، وتأكيد تحصيل قيم الشحنات',
    enabled: true,
    ringtone: 'bell',
    badgeColor: '#eab308',
    icon: '🚚'
  },
  returns: {
    id: 'returns',
    title: 'إشعارات المرتجعات واسترداد السلع',
    description: 'تنبيهات طلبات إرجاع البضاعة والضمان الفني (RMA) ومطابقات المخازن',
    enabled: true,
    ringtone: 'urgent_beep',
    badgeColor: '#f97316',
    icon: '🔄'
  },
  receipts: {
    id: 'receipts',
    title: 'إشعارات سندات الاستلام والعهد',
    description: 'تنبيهات سندات القبض والصرف، تسليم عهد الصيانة، وتوثيق استلام الأجهزة',
    enabled: true,
    ringtone: 'elegant_ding',
    badgeColor: '#06b6d4',
    icon: '📋'
  },
  low_stock: {
    id: 'low_stock',
    title: 'إشعارات النواقص وحد إعادة الطلب',
    description: 'تنبيهات وصول كميات الأصناف في المخزن للحد الأدنى الحرج للتوريد',
    enabled: true,
    ringtone: 'urgent_beep',
    badgeColor: '#ef4444',
    icon: '⚠️'
  },
  security: {
    id: 'security',
    title: 'إشعارات أمان النظام ومحاولات التلاعب',
    description: 'تنبيهات محاولات تسجيل الدخول غير المصرح بها، وتعديل الحسابات التاريخية',
    enabled: true,
    ringtone: 'urgent_beep',
    badgeColor: '#dc2626',
    icon: '🛡️'
  }
};

const STORAGE_KEY = 'jam_notification_audio_settings_v1';

class NotificationAudioEngine {
  private static instance: NotificationAudioEngine | null = null;
  private ctx: AudioContext | null = null;
  private settings: NotificationAudioSettings;
  private activeShopId: string = 'master';
  private activeAdhanAudio: HTMLAudioElement | null = null;
  private shortAdhanTimer: ReturnType<typeof setTimeout> | null = null;
  private playingToneId: RingtoneId | null = null;

  private constructor() {
    this.settings = this.loadLocalSettings();
  }

  public static getInstance(): NotificationAudioEngine {
    if (!NotificationAudioEngine.instance) {
      NotificationAudioEngine.instance = new NotificationAudioEngine();
    }
    return NotificationAudioEngine.instance;
  }

  private loadLocalSettings(): NotificationAudioSettings {
    const defaultSettings: NotificationAudioSettings = {
      masterEnabled: true,
      masterVolume: 0.85,
      defaultRingtone: 'chime',
      categories: {
        orders: { enabled: true, ringtone: 'cash_register' },
        transfers: { enabled: true, ringtone: 'chime' },
        merchant_links: { enabled: true, ringtone: 'radar' },
        chats: { enabled: true, ringtone: 'soft_pulse' },
        preparation: { enabled: true, ringtone: 'bell' },
        delivery: { enabled: true, ringtone: 'bell' },
        returns: { enabled: true, ringtone: 'urgent_beep' },
        receipts: { enabled: true, ringtone: 'elegant_ding' },
        low_stock: { enabled: true, ringtone: 'urgent_beep' },
        security: { enabled: true, ringtone: 'urgent_beep' }
      },
      lastUpdated: new Date().toISOString()
    };

    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          ...defaultSettings,
          ...parsed,
          categories: {
            ...defaultSettings.categories,
            ...(parsed.categories || {})
          }
        };
      }
    } catch (e) {
      console.warn('Failed to parse local audio settings, using defaults:', e);
    }

    return defaultSettings;
  }

  private saveLocalSettings(settings: NotificationAudioSettings) {
    this.settings = settings;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (e) {
      console.warn('Failed to save audio settings to localStorage:', e);
    }
  }

  public async initAudioContext(): Promise<AudioContext | null> {
    if (!this.ctx || this.ctx.state === 'closed') {
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      } catch (e) {
        console.warn('AudioContext creation blocked:', e);
        return null;
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch (e) {
        console.warn('Could not resume AudioContext:', e);
      }
    }

    return this.ctx;
  }

  public getSettings(): NotificationAudioSettings {
    return { ...this.settings };
  }

  public setShopId(shopId: string) {
    this.activeShopId = shopId || 'master';
    this.syncFromCloud(this.activeShopId);
  }

  public async syncFromCloud(shopId: string): Promise<void> {
    if (!shopId) return;
    try {
      const docRef = doc(db, 'stores', shopId, 'system_settings', 'notification_audio');
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data() as NotificationAudioSettings;
        this.saveLocalSettings({
          ...this.settings,
          ...data,
          categories: {
            ...this.settings.categories,
            ...(data.categories || {})
          }
        });
      }
    } catch (err) {
      console.warn('Cloud audio settings sync fallback:', err);
    }
  }

  public async saveSettings(newSettings: NotificationAudioSettings, ownerId?: string): Promise<void> {
    const updated = {
      ...newSettings,
      lastUpdated: new Date().toISOString()
    };
    this.saveLocalSettings(updated);

    const targetShopId = ownerId || this.activeShopId;
    if (targetShopId && targetShopId !== 'master') {
      try {
        const docRef = doc(db, 'stores', targetShopId, 'system_settings', 'notification_audio');
        await setDoc(docRef, {
          ...updated,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } catch (err) {
        console.warn('Failed to sync audio settings to Firestore:', err);
      }
    }
  }

  // =========================================================================
  // Real Human Adhan Audio + Offline Cache + Native Arabic Human Voice Engine
  // =========================================================================

  private emitPlaybackChanged(): void {
    try {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('jam-audio-playback-changed', {
            detail: { playing: Boolean(this.playingToneId), toneId: this.playingToneId },
          })
        );
      }
    } catch {}
  }

  public isAdhanPlaying(): boolean {
    return Boolean(this.playingToneId);
  }

  public getPlayingToneId(): RingtoneId | null {
    return this.playingToneId;
  }

  public stopCurrentAudio(): void {
    if (this.shortAdhanTimer) {
      clearTimeout(this.shortAdhanTimer);
      this.shortAdhanTimer = null;
    }
    if (this.activeAdhanAudio) {
      try {
        this.activeAdhanAudio.pause();
        this.activeAdhanAudio.currentTime = 0;
        this.activeAdhanAudio.src = '';
      } catch {}
      this.activeAdhanAudio = null;
    }
    this.playingToneId = null;
    try {
      const bridge = (window as any)?.AndroidNativeBridge;
      if (bridge && typeof bridge.stopArabicSpeechNative === 'function') {
        bridge.stopArabicSpeechNative();
      }
    } catch {}
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {}
    this.emitPlaybackChanged();
  }

  public async isAdhanCachedOffline(toneId: RingtoneId): Promise<boolean> {
    const def = REAL_HUMAN_ADHAN_URLS[toneId];
    if (!def) return false;
    const cacheKey = toneId === 'adhan_short' ? 'adhan_adhan_makkah' : `adhan_${toneId}`;
    return offlineAudioCacheService.hasAudioCached(cacheKey);
  }

  public async downloadAdhanForOffline(
    toneId: RingtoneId,
    onProgress?: (percent: number) => void
  ): Promise<{ ok: boolean; error?: string }> {
    const def = REAL_HUMAN_ADHAN_URLS[toneId];
    if (!def) return { ok: false, error: 'نغمة غير مدعومة للتنزيل' };
    const cacheKey = toneId === 'adhan_short' ? 'adhan_adhan_makkah' : `adhan_${toneId}`;
    const res = await offlineAudioCacheService.downloadAndCacheAudio(cacheKey, def.url, onProgress);
    return { ok: res.ok, error: res.error };
  }

  private async playRealHumanAdhan(toneId: RingtoneId, volume: number): Promise<void> {
    const def = REAL_HUMAN_ADHAN_URLS[toneId];
    if (!def) return;

    this.stopCurrentAudio();
    const cacheKey = toneId === 'adhan_short' ? 'adhan_adhan_makkah' : `adhan_${toneId}`;
    const cachedBlobUrl = await offlineAudioCacheService.getAudioBlobUrl(cacheKey).catch(() => null);

    const candidateUrls: string[] = [];
    if (cachedBlobUrl) candidateUrls.push(cachedBlobUrl);
    candidateUrls.push(def.url);
    if (Array.isArray(def.fallbackUrls)) {
      def.fallbackUrls.forEach((u) => {
        if (u && !candidateUrls.includes(u)) candidateUrls.push(u);
      });
    }

    if (!cachedBlobUrl) {
      // Auto-cache in background so future plays work 100% offline
      offlineAudioCacheService.downloadAndCacheAudio(cacheKey, def.url).catch(() => {});
    }

    const clampedVol = Math.max(0.15, Math.min(1.0, volume));

    const tryPlayUrl = (url: string): Promise<boolean> => {
      return new Promise((resolve) => {
        try {
          const audio = new Audio();
          // Do NOT set crossOrigin='anonymous' on streaming MP3 playback — many CDNs omit CORS headers
          audio.preload = 'auto';
          audio.volume = clampedVol;
          audio.src = url;
          this.activeAdhanAudio = audio;
          this.playingToneId = toneId;
          this.emitPlaybackChanged();

          let settled = false;
          const finish = (ok: boolean) => {
            if (settled) return;
            settled = true;
            resolve(ok);
          };

          audio.onended = () => {
            if (this.activeAdhanAudio === audio) {
              this.activeAdhanAudio = null;
              this.playingToneId = null;
              this.emitPlaybackChanged();
            }
          };

          audio.onerror = () => {
            if (this.activeAdhanAudio === audio) {
              this.activeAdhanAudio = null;
              this.playingToneId = null;
              this.emitPlaybackChanged();
            }
            finish(false);
          };

          const playPromise = audio.play();
          if (playPromise && typeof playPromise.then === 'function') {
            playPromise
              .then(() => {
                if (def.shortMaxSec && def.shortMaxSec > 0) {
                  this.shortAdhanTimer = setTimeout(() => {
                    if (this.activeAdhanAudio === audio) {
                      this.stopCurrentAudio();
                    }
                  }, def.shortMaxSec * 1000);
                }
                finish(true);
              })
              .catch(() => {
                if (this.activeAdhanAudio === audio) {
                  this.activeAdhanAudio = null;
                  this.playingToneId = null;
                  this.emitPlaybackChanged();
                }
                finish(false);
              });
          } else {
            finish(true);
          }
        } catch {
          resolve(false);
        }
      });
    };

    for (const url of candidateUrls) {
      const ok = await tryPlayUrl(url);
      if (ok) return;
    }

    // Guaranteed audible offline fallback: Arabic voice announcement + gentle Hijaz chime
    this.speakArabicPhrase('الله أكبر، الله أكبر، أشهد أن لا إله إلا الله، حان الآن موعد الأذان', clampedVol, 0.86);
    try {
      const ctx = await this.initAudioContext();
      if (ctx) {
        this.synthAdhanMelody(
          ctx,
          ctx.currentTime,
          clampedVol * 0.85,
          toneId === 'adhan_makkah' ? 'makkah' : toneId === 'adhan_short' ? 'short' : 'yemeni'
        );
      }
    } catch {}
  }

  public async playRingtone(ringtoneId: RingtoneId, volumeMultiplier: number = 1.0, forcePreview: boolean = false): Promise<void> {
    if (ringtoneId === 'silent') return;
    if (!forcePreview && !this.settings.masterEnabled) return;

    const baseVolume = Math.max(0.05, Math.min(1.0, (this.settings.masterVolume || 0.85) * volumeMultiplier));

    if (REAL_HUMAN_ADHAN_URLS[ringtoneId]) {
      await this.playRealHumanAdhan(ringtoneId, baseVolume);
      return;
    }

    const ctx = await this.initAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    switch (ringtoneId) {
      case 'chime':
        this.synthChime(ctx, now, baseVolume);
        break;
      case 'cash_register':
        this.synthCashRegister(ctx, now, baseVolume);
        break;
      case 'bell':
        this.synthReceptionBell(ctx, now, baseVolume);
        break;
      case 'radar':
        this.synthRadar(ctx, now, baseVolume);
        break;
      case 'soft_pulse':
        this.synthSoftPulse(ctx, now, baseVolume);
        break;
      case 'urgent_beep':
        this.synthUrgentBeep(ctx, now, baseVolume);
        break;
      case 'elegant_ding':
        this.synthElegantDing(ctx, now, baseVolume);
        break;
      case 'dhikr_chime':
        this.synthDhikrChime(ctx, now, baseVolume);
        break;
      case 'chat_pop':
        this.synthChatPop(ctx, now, baseVolume);
        break;
      default:
        this.synthChime(ctx, now, baseVolume);
        break;
    }
  }

  public async playForCategory(category: NotificationCategory): Promise<void> {
    if (!this.settings.masterEnabled) return;
    const categoryConfig = this.settings.categories[category];
    if (categoryConfig && !categoryConfig.enabled) {
      return; // Category is muted by user choice
    }

    const ringtone = categoryConfig?.ringtone || this.settings.defaultRingtone || 'chime';
    await this.playRingtone(ringtone);
  }

  public async playCategoryAlert(category: NotificationCategory, customRingtone?: RingtoneId): Promise<void> {
    if (customRingtone) {
      await this.playRingtone(customRingtone);
      return;
    }
    await this.playForCategory(category);
  }

  public speakArabicPhrase(text: string, volume: number = 0.9, rate: number = 0.9): void {
    const cleanText = text?.trim();
    if (!cleanText || typeof window === 'undefined') return;

    // 1. Prefer real native Android human Arabic neural TTS voice when running inside Store Pro / Jam Store APK
    try {
      const bridge = (window as any)?.AndroidNativeBridge;
      if (bridge && typeof bridge.speakArabicNative === 'function') {
        const ok = bridge.speakArabicNative(cleanText);
        if (ok) return;
      }
    } catch {}

    // 2. High-quality Web SpeechSynthesis fallback choosing the most natural Arabic human voice
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(cleanText);
      utter.lang = 'ar-SA';
      utter.rate = rate;
      utter.pitch = 1.0;
      utter.volume = Math.max(0.1, Math.min(1.0, volume));
      const voices = window.speechSynthesis.getVoices();
      const preferredVoice =
        voices.find((v) => /ar[-_](sa|ye|eg|ae)/i.test(v.lang) && /natural|neural|google|hamed|zariyah|salma|majed/i.test(v.name)) ||
        voices.find((v) => /ar[-_](sa|ye)/i.test(v.lang)) ||
        voices.find((v) => v.lang?.toLowerCase().startsWith('ar'));
      if (preferredVoice) utter.voice = preferredVoice;
      window.speechSynthesis.speak(utter);
    } catch {}
  }

  public async playSpokenDhikr(phrase: string, playChimeFirst: boolean = false, speakVoice: boolean = true): Promise<void> {
    if (playChimeFirst) {
      await this.playRingtone('dhikr_chime', 0.55, true);
    }
    if (speakVoice && phrase?.trim()) {
      setTimeout(() => {
        this.speakArabicPhrase(phrase, this.settings.masterVolume || 0.95, 0.88);
      }, playChimeFirst ? 420 : 40);
    }
  }

  // 1. Crystal Chime: Classic Arpeggio C5 -> E5 -> G5 -> C6
  private synthChime(ctx: AudioContext, now: number, vol: number) {
    const notes = [523.25, 659.25, 783.99, 1046.50];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startTime = now + idx * 0.08;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.exponentialRampToValueAtTime(0.22 * vol, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + 0.45);
    });
  }

  // 2. Cash Register: Mechanical strike + high metallic coin shimmer
  private synthCashRegister(ctx: AudioContext, now: number, vol: number) {
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(240, now);
    clickOsc.frequency.exponentialRampToValueAtTime(80, now + 0.06);
    clickGain.gain.setValueAtTime(0.28 * vol, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.07);

    [1567.98, 2093.00].forEach((freq, idx) => {
      const bellOsc = ctx.createOscillator();
      const bellGain = ctx.createGain();
      const startTime = now + 0.05 + idx * 0.11;

      bellOsc.type = 'sine';
      bellOsc.frequency.setValueAtTime(freq, startTime);

      bellGain.gain.setValueAtTime(0.001, startTime);
      bellGain.gain.exponentialRampToValueAtTime(0.25 * vol, startTime + 0.01);
      bellGain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.55);

      bellOsc.connect(bellGain);
      bellGain.connect(ctx.destination);

      bellOsc.start(startTime);
      bellOsc.stop(startTime + 0.55);
    });
  }

  // 3. Reception Bell: Clean desk bell ping with rich harmonics
  private synthReceptionBell(ctx: AudioContext, now: number, vol: number) {
    const fundamental = 1318.51; // E6
    const harmonics = [1, 2.76, 5.4];

    harmonics.forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const amp = idx === 0 ? 0.3 * vol : 0.08 * vol;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(fundamental * ratio, now);

      gain.gain.setValueAtTime(amp, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.85);
    });
  }

  // 4. Radar Ping: Two electronic sonar pulses (987Hz -> 1318Hz)
  private synthRadar(ctx: AudioContext, now: number, vol: number) {
    [0, 0.16].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startTime = now + offset;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(987.77, startTime);
      osc.frequency.exponentialRampToValueAtTime(1318.51, startTime + 0.12);

      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.24 * vol, startTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.22);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + 0.22);
    });
  }

  // 5. Soft Pulse: Low-key mellow chat ping (A4 -> C#5)
  private synthSoftPulse(ctx: AudioContext, now: number, vol: number) {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(440, now); // A4
    osc1.frequency.exponentialRampToValueAtTime(554.37, now + 0.08); // C#5

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(880, now + 0.04);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2 * vol, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now + 0.04);
    osc1.stop(now + 0.35);
    osc2.stop(now + 0.35);
  }

  // 6. Urgent Beep: Dual staccato warning burst (784Hz)
  private synthUrgentBeep(ctx: AudioContext, now: number, vol: number) {
    [0, 0.12].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startTime = now + offset;

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(783.99, startTime);

      gain.gain.setValueAtTime(0.22 * vol, startTime);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.09);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + 0.09);
    });
  }

  // 7. Elegant Ding: Single high-clarity crystal ping (1760Hz A6)
  private synthElegantDing(ctx: AudioContext, now: number, vol: number) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1760, now);

    gain.gain.setValueAtTime(0.3 * vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.95);
  }

  // 8. Adhan Maqam Hijaz Spiritual Resonance (Yemeni / Makkah / Short)
  private synthAdhanMelody(ctx: AudioContext, now: number, vol: number, style: 'yemeni' | 'makkah' | 'short') {
    // Maqam Hijaz notes in Hz (D4, Eb4, F#4, G4, A4, Bb4, C5, D5)
    const sequence =
      style === 'makkah'
        ? [
            { f: 293.66, d: 0.45 },
            { f: 369.99, d: 0.55 },
            { f: 392.0, d: 0.65 },
            { f: 440.0, d: 0.85 },
            { f: 392.0, d: 0.45 },
            { f: 369.99, d: 0.5 },
            { f: 311.13, d: 0.45 },
            { f: 293.66, d: 0.95 },
          ]
        : style === 'yemeni'
        ? [
            { f: 293.66, d: 0.5 },
            { f: 311.13, d: 0.4 },
            { f: 369.99, d: 0.65 },
            { f: 392.0, d: 0.75 },
            { f: 369.99, d: 0.5 },
            { f: 311.13, d: 0.45 },
            { f: 293.66, d: 1.0 },
          ]
        : [
            { f: 369.99, d: 0.4 },
            { f: 440.0, d: 0.55 },
            { f: 392.0, d: 0.45 },
            { f: 293.66, d: 0.7 },
          ];

    let cursor = now;
    sequence.forEach((step) => {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(step.f, cursor);
      osc2.frequency.setValueAtTime(step.f * 2, cursor);

      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.18, cursor);

      gain.gain.setValueAtTime(0.001, cursor);
      gain.gain.linearRampToValueAtTime(0.26 * vol, cursor + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, cursor + step.d);

      osc1.connect(gain);
      osc2.connect(subGain);
      subGain.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(cursor);
      osc2.start(cursor);
      osc1.stop(cursor + step.d + 0.04);
      osc2.stop(cursor + step.d + 0.04);

      cursor += step.d * 0.85;
    });
  }

  // 9. Peaceful Dhikr Chime: Soft warm pentatonic triad
  private synthDhikrChime(ctx: AudioContext, now: number, vol: number) {
    const notes = [392.0, 493.88, 587.33];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startTime = now + idx * 0.14;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.18 * vol, startTime + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + 0.68);
    });
  }

  // 10. Instant Chat Pop: Crisp dual pop (587Hz -> 880Hz)
  private synthChatPop(ctx: AudioContext, now: number, vol: number) {
    [
      { f: 587.33, t: 0, d: 0.12 },
      { f: 880.0, t: 0.08, d: 0.22 },
    ].forEach((n) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startTime = now + n.t;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f, startTime);
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.linearRampToValueAtTime(0.24 * vol, startTime + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + n.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startTime);
      osc.stop(startTime + n.d + 0.02);
    });
  }
}

export const notificationAudioEngine = NotificationAudioEngine.getInstance();

// Auto-unlock Web AudioContext on the very first user gesture so scheduled Adhan & alerts play reliably
if (typeof window !== 'undefined' && !(window as any).__jam_audio_gesture_unlocked) {
  (window as any).__jam_audio_gesture_unlocked = true;
  const unlockOnce = () => {
    notificationAudioEngine.initAudioContext().catch(() => {});
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('touchstart', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });
  window.addEventListener('touchstart', unlockOnce, { passive: true });
  window.addEventListener('keydown', unlockOnce, { passive: true });
}

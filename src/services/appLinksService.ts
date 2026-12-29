/**
 * 🔗 appLinksService.ts
 * ----------------------------------------------------
 * خدمة إدارة روابط المنظومة الموحدة (Universal App Links & Channels Hub)
 * 
 * تتيح لمالك المشروع ومدير النظام تحديد وتحديث كافة الروابط مركزياً لمرة واحدة:
 * - روابط تحميل نسخ المنظومة (Android APK, Windows EXE, Web Cloud)
 * - روابط القنوات الرسمية (YouTube للشروحات، Telegram، WhatsApp، رقم المالك 772315106)
 * - رابط بوابة الزبائن VIP
 * - نص العرض الترويجي الحصري للإحالات
 * 
 * يتم الحفظ في Firestore وفي localStorage وتحديثها لحظياً في كامل شاشات وبطاقات المنظومة.
 */

import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { useState, useEffect } from 'react';

export const OFFICIAL_PROJECT_LINKS = {
  websiteUrl: 'https://my-jam-pro.github.io/',
  websiteRegisterUrl: 'https://my-jam-pro.github.io/?portal=website&action=register#register',
  githubRepoUrl: 'https://github.com/a777503191-web/Nambar1-Releases',
  githubReleasesUrl: 'https://github.com/a777503191-web/Nambar1-Releases/releases/latest',
  merchantApkDirectUrl: 'https://github.com/a777503191-web/Nambar1-Releases/releases/latest/download/Jam-Store.apk',
  customerApkDirectUrl: 'https://github.com/a777503191-web/Nambar1-Releases/releases/latest/download/Store-Pro.apk',
  desktopExeDirectUrl: 'https://github.com/a777503191-web/Nambar1-Releases/releases/latest/download/Jam-Store-Setup.exe',
  telegram: 'https://t.me/jampronet',
  whatsapp: 'https://whatsapp.com/channel/0029VbE4Jzk8KMqgIy0UdM3B',
  facebook: 'https://www.facebook.com/share/1A56EEyqL6/',
  youtube: 'https://www.youtube.com/@jamstore-h1c'
} as const;

export interface AppLinksConfig {
  apkDownloadUrl: string;
  customerApkDownloadUrl?: string;
  exeDownloadUrl: string;
  webAppUrl: string;
  officialWebsiteUrl?: string;
  customerPortalUrl: string;
  youtubeTutorialsUrl: string;
  telegramChannelUrl: string;
  whatsappChannelUrl: string;
  facebookPageUrl: string;
  ownerPhone: string;
  referralOfferText: string;
  lastUpdated?: string;
  updatedBy?: string;
}

const STORAGE_KEY = 'jam_system_universal_app_links';

const getCleanOrigin = () => {
  if (typeof window !== 'undefined') {
    let orig = window.location.origin;
    if (orig.includes('ais-dev-')) {
      orig = orig.replace(/ais-dev-/g, 'ais-pre-');
    }
    return orig;
  }
  return 'https://my-jam-pro.github.io';
};

const cleanOrigin = getCleanOrigin();
const publicPortalBase = OFFICIAL_PROJECT_LINKS.websiteUrl.replace(/\/$/, '');

export const DEFAULT_APP_LINKS: AppLinksConfig = {
  apkDownloadUrl: OFFICIAL_PROJECT_LINKS.merchantApkDirectUrl,
  customerApkDownloadUrl: OFFICIAL_PROJECT_LINKS.customerApkDirectUrl,
  exeDownloadUrl: OFFICIAL_PROJECT_LINKS.desktopExeDirectUrl,
  webAppUrl: OFFICIAL_PROJECT_LINKS.websiteUrl,
  officialWebsiteUrl: OFFICIAL_PROJECT_LINKS.websiteUrl,
  customerPortalUrl: `${publicPortalBase}/#/portal`,
  youtubeTutorialsUrl: OFFICIAL_PROJECT_LINKS.youtube,
  telegramChannelUrl: OFFICIAL_PROJECT_LINKS.telegram,
  whatsappChannelUrl: OFFICIAL_PROJECT_LINKS.whatsapp,
  facebookPageUrl: OFFICIAL_PROJECT_LINKS.facebook,
  ownerPhone: '772315106',
  referralOfferText: 'عند دعوة 5 من أصحاب المحلات للاشتراك في المنظومة، تحصل فوراً على اشتراك مجاني لمدة 6 شهور بكافة مميزات وخدمات النظام!'
};

const isStaleOrBrokenDownloadUrl = (url?: string): boolean => {
  if (!url || !url.trim()) return true;
  const u = url.toLowerCase();
  return (
    u.includes('/downloads/') ||
    u.includes('/download/app-release.apk') ||
    u.includes('/download/jam-system-pro-setup.exe') ||
    u.includes('jam_pro.apk') ||
    u.includes('jam_pro.exe') ||
    u.includes('customer_portal.apk') ||
    u.includes('/nambar1/releases/') ||
    /\/releases\/download\/v\d/i.test(u) ||
    u.includes('localhost') ||
    u.includes('127.0.0.1') ||
    u.includes('ais-dev-')
  );
};

const sanitizeConfig = (cfg: Partial<AppLinksConfig>): AppLinksConfig => {
  const merged: AppLinksConfig = { ...DEFAULT_APP_LINKS, ...cfg };
  (Object.keys(merged) as (keyof AppLinksConfig)[]).forEach((key) => {
    const val = merged[key];
    if (typeof val === 'string' && val.includes('ais-dev-')) {
      (merged as any)[key] = val.replace(/ais-dev-/g, 'ais-pre-');
    }
  });

  if (isStaleOrBrokenDownloadUrl(merged.apkDownloadUrl)) {
    merged.apkDownloadUrl = OFFICIAL_PROJECT_LINKS.merchantApkDirectUrl;
  }
  if (isStaleOrBrokenDownloadUrl(merged.customerApkDownloadUrl)) {
    merged.customerApkDownloadUrl = OFFICIAL_PROJECT_LINKS.customerApkDirectUrl;
  }
  if (isStaleOrBrokenDownloadUrl(merged.exeDownloadUrl)) {
    merged.exeDownloadUrl = OFFICIAL_PROJECT_LINKS.desktopExeDirectUrl;
  }
  const isLegacyWebUrl = (u?: string) =>
    !u ||
    u.includes('localhost') ||
    u.includes('ais-dev-') ||
    u.includes('ais-pre-') ||
    u.includes('a777503191-web.github.io') ||
    u.includes('777503191');

  if (isLegacyWebUrl(merged.officialWebsiteUrl)) {
    merged.officialWebsiteUrl = OFFICIAL_PROJECT_LINKS.websiteUrl;
  }
  if (isLegacyWebUrl(merged.webAppUrl)) {
    merged.webAppUrl = OFFICIAL_PROJECT_LINKS.websiteUrl;
  }
  if (isLegacyWebUrl(merged.customerPortalUrl)) {
    merged.customerPortalUrl = `${publicPortalBase}/#/portal`;
  }

  // Auto-upgrade any legacy or placeholder social channel URLs to the official approved URLs
  if (!merged.youtubeTutorialsUrl || merged.youtubeTutorialsUrl.includes('@JAMSystemPro')) {
    merged.youtubeTutorialsUrl = OFFICIAL_PROJECT_LINKS.youtube;
  }
  if (!merged.telegramChannelUrl || merged.telegramChannelUrl.includes('JAM_SYSTEM_PRO') || merged.telegramChannelUrl.includes('your_channel')) {
    merged.telegramChannelUrl = OFFICIAL_PROJECT_LINKS.telegram;
  }
  if (!merged.whatsappChannelUrl || merged.whatsappChannelUrl.includes('0029Vb1JAMSystemPro')) {
    merged.whatsappChannelUrl = OFFICIAL_PROJECT_LINKS.whatsapp;
  }
  if (!merged.facebookPageUrl || merged.facebookPageUrl.includes('your_page')) {
    merged.facebookPageUrl = OFFICIAL_PROJECT_LINKS.facebook;
  }

  return merged;
};

class AppLinksService {
  private cachedLinks: AppLinksConfig = { ...DEFAULT_APP_LINKS };
  private listeners: Set<(links: AppLinksConfig) => void> = new Set();
  private isInitialized = false;

  constructor() {
    this.loadFromLocalStorage();
    this.initFirestoreListener();
  }

  private loadFromLocalStorage(): void {
    if (typeof window === 'undefined') return;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        this.cachedLinks = sanitizeConfig(parsed);
      }
    } catch (e) {
      console.warn('Notice loading app links from localStorage:', e);
    }
  }

  private unsubFirestore: (() => void) | null = null;

  private initFirestoreListener(): void {
    if (typeof window === 'undefined' || this.isInitialized) return;
    this.isInitialized = true;

    try {
      const docRef = doc(db, 'settings', 'app_links');
      this.unsubFirestore = onSnapshot(docRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data() as Partial<AppLinksConfig>;
          this.cachedLinks = sanitizeConfig(data);
          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.cachedLinks));
          } catch (err) {}
          this.notifyListeners();
        }
      }, (err) => {
        console.warn('Notice listening to settings/app_links in Firestore:', err?.message || err);
      });
    } catch (err) {
      console.warn('Error setting up app links listener:', err);
    }
  }

  public destroy(): void {
    if (this.unsubFirestore) {
      this.unsubFirestore();
      this.unsubFirestore = null;
    }
    this.isInitialized = false;
    this.listeners.clear();
  }

  private notifyListeners(): void {
    this.listeners.forEach(fn => {
      try { fn(this.cachedLinks); } catch (e) {}
    });
  }

  public subscribe(fn: (links: AppLinksConfig) => void): () => void {
    this.listeners.add(fn);
    fn(this.cachedLinks);
    return () => {
      this.listeners.delete(fn);
    };
  }

  public getLinks(): AppLinksConfig {
    return { ...this.cachedLinks };
  }

  public async saveLinks(newLinks: Partial<AppLinksConfig>, userEmail?: string): Promise<{ success: boolean; message: string }> {
    try {
      const updated: AppLinksConfig = {
        ...this.cachedLinks,
        ...newLinks,
        lastUpdated: new Date().toISOString(),
        updatedBy: userEmail || 'SuperAdmin'
      };

      this.cachedLinks = updated;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch (e) {}
      this.notifyListeners();

      // Persist to Firestore
      try {
        const docRef = doc(db, 'settings', 'app_links');
        await setDoc(docRef, updated, { merge: true });
      } catch (firestoreErr: any) {
        console.warn('Failed saving to Firestore settings/app_links, saved locally:', firestoreErr?.message || firestoreErr);
      }

      return {
        success: true,
        message: 'تم حفظ وتحديث روابط المنظومة والقنوات بنجاح، وتطبيقها فوراً في كامل النظام!'
      };
    } catch (err: any) {
      console.error('Error saving app links:', err);
      return {
        success: false,
        message: err.message || 'فشل في حفظ الروابط'
      };
    }
  }
}

export const appLinksService = new AppLinksService();

/**
 * React Hook لاستخدام روابط المنظومة الموحدة لحظياً
 */
export function useAppLinks(): {
  links: AppLinksConfig;
  saveLinks: (newLinks: Partial<AppLinksConfig>, userEmail?: string) => Promise<{ success: boolean; message: string }>;
} {
  const [links, setLinks] = useState<AppLinksConfig>(appLinksService.getLinks());

  useEffect(() => {
    const unsubscribe = appLinksService.subscribe((updated) => {
      setLinks(updated);
    });
    return unsubscribe;
  }, []);

  return {
    links,
    saveLinks: (newLinks, userEmail) => appLinksService.saveLinks(newLinks, userEmail)
  };
}

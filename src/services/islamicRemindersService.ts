import { doc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  ALL_SURAHS_META,
  DEFAULT_VOICE_DHIKR_PHRASES,
  OFFLINE_VERIFIED_SURAHS,
  QuranAyah,
  SurahMeta,
  VoiceDhikrPhrase,
} from '../data/islamicContent';
import { notificationAudioEngine } from './notificationAudioEngine';
import { unifiedNotificationService } from './UnifiedNotificationService';
import { offlineAudioCacheService } from './offlineAudioCacheService';
import { normalizePhoneNumber } from '../utils/phoneNormalizer';

export interface QuranReadingBookmark {
  surahNumber: number;
  surahName: string;
  ayahNumber: number;
  ayahTextPreview: string;
  updatedAt: string;
}

export interface VoiceDhikrSettings {
  enabled: boolean;
  intervalMinutes: 15 | 30 | 60 | 120;
  voiceEnabled: boolean;
  chimeEnabled: boolean;
  quietStartHour: number; // 0-23, default 23
  quietEndHour: number; // 0-23, default 6
  phrases: VoiceDhikrPhrase[];
  lastTriggeredAt?: string;
  lastPhraseIndex?: number;
}

export type QuranReciterId =
  | 'ar.alafasy'
  | 'ar.husary'
  | 'ar.minshawi'
  | 'ar.maher'
  | 'ar.ghamdi'
  | 'ar.abdulbasit';

export const QURAN_RECITERS: Array<{ id: QuranReciterId; nameAr: string; baseUrl: string }> = [
  { id: 'ar.alafasy', nameAr: 'مشاري راشد العفاسي', baseUrl: 'https://server8.mp3quran.net/afs' },
  { id: 'ar.husary', nameAr: 'محمود خليل الحصري', baseUrl: 'https://server13.mp3quran.net/husr' },
  { id: 'ar.minshawi', nameAr: 'محمد صديق المنشاوي', baseUrl: 'https://server10.mp3quran.net/minsh' },
  { id: 'ar.maher', nameAr: 'ماهر المعيقلي', baseUrl: 'https://server12.mp3quran.net/maher' },
  { id: 'ar.ghamdi', nameAr: 'سعد الغامدي', baseUrl: 'https://server7.mp3quran.net/s_gmd' },
  { id: 'ar.abdulbasit', nameAr: 'عبدالباسط عبدالصمد', baseUrl: 'https://server7.mp3quran.net/basit' },
];

export interface QuranReaderPrefs {
  fontSize: number; // 18 to 34
  theme: 'mushaf_dark' | 'mushaf_cream';
  readingMode: 'mushaf_page' | 'verse_by_verse';
  reciterId: QuranReciterId;
}

const BOOKMARK_KEY = 'storepro_quran_reading_bookmark_v1';
const SAVED_BOOKMARKS_KEY = 'storepro_quran_saved_bookmarks_v1';
const COMPLETED_SURAHS_KEY = 'storepro_quran_completed_surahs_v1';
const HADITH_BOOKMARKS_KEY = 'storepro_hadith_bookmarks_v1';
const VOICE_DHIKR_KEY = 'storepro_voice_dhikr_settings_v1';
const SURAH_CACHE_PREFIX = 'storepro_quran_uthmani_surah_v1_';
const QURAN_READER_PREFS_KEY = 'storepro_quran_reader_prefs_v1';

const DEFAULT_VOICE_DHIKR_SETTINGS: VoiceDhikrSettings = {
  enabled: true,
  intervalMinutes: 30,
  voiceEnabled: true,
  chimeEnabled: false,
  quietStartHour: 23,
  quietEndHour: 6,
  phrases: DEFAULT_VOICE_DHIKR_PHRASES,
  lastPhraseIndex: 0,
};

async function sha256Hex(input: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const data = new TextEncoder().encode(input);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(hashBuffer))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {}
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fnv_${(hash >>> 0).toString(16)}`;
}

class IslamicRemindersService {
  private static instance: IslamicRemindersService | null = null;
  private schedulerTimer: number | null = null;
  private listeners = new Set<() => void>();

  // Cross-store real-time cloud sync state
  private syncUnsubPersonal: (() => void) | null = null;
  private syncUnsubPhoneMirror: (() => void) | null = null;
  private activeSyncUid: string = '';
  private activeSyncPhoneHash: string = '';
  private cloudSyncActive: boolean = false;
  private pushDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  private applyingRemoteSnapshot: boolean = false;

  private constructor() {}

  public static getInstance(): IslamicRemindersService {
    if (!IslamicRemindersService.instance) {
      IslamicRemindersService.instance = new IslamicRemindersService();
    }
    return IslamicRemindersService.instance;
  }

  public subscribe(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emitChange() {
    this.listeners.forEach((cb) => {
      try {
        cb();
      } catch {}
    });
  }

  // =========================================================================
  // 0. Cross-Store Real-Time Cloud Sync (syncs Quran & Dhikr across ALL stores)
  // =========================================================================
  public isCloudSynced(): boolean {
    return this.cloudSyncActive;
  }

  public async startCloudSync(uid: string, rawPhone?: string): Promise<void> {
    const cleanUid = String(uid || auth.currentUser?.uid || '').trim();
    const normPhone = normalizePhoneNumber(rawPhone || '') || '';
    if (!cleanUid) return;

    const phoneHash = normPhone ? await sha256Hex(`storepro_sync_${normPhone}`) : '';
    if (
      this.cloudSyncActive &&
      this.activeSyncUid === cleanUid &&
      this.activeSyncPhoneHash === phoneHash
    ) {
      return;
    }

    this.stopCloudSync();
    this.activeSyncUid = cleanUid;
    this.activeSyncPhoneHash = phoneHash;
    this.cloudSyncActive = true;

    const mergeRemoteState = (data: any) => {
      if (!data || typeof data !== 'object') return;
      this.applyingRemoteSnapshot = true;
      try {
        // 1. Reading bookmark: keep whichever is newer
        if (data.readingBookmark && typeof data.readingBookmark.surahNumber === 'number') {
          const localBm = this.getReadingBookmark();
          const remoteTs = new Date(data.readingBookmark.updatedAt || 0).getTime();
          const localTs = localBm ? new Date(localBm.updatedAt || 0).getTime() : 0;
          if (!localBm || remoteTs >= localTs) {
            localStorage.setItem(BOOKMARK_KEY, JSON.stringify(data.readingBookmark));
          }
        }

        // 2. Saved bookmarks: union by surahNumber+ayahNumber
        if (Array.isArray(data.savedBookmarks)) {
          const localList = this.getSavedBookmarks();
          const mergedMap = new Map<string, QuranReadingBookmark>();
          [...data.savedBookmarks, ...localList].forEach((b: any) => {
            if (b && typeof b.surahNumber === 'number' && typeof b.ayahNumber === 'number') {
              const k = `${b.surahNumber}:${b.ayahNumber}`;
              if (!mergedMap.has(k)) mergedMap.set(k, b);
            }
          });
          localStorage.setItem(
            SAVED_BOOKMARKS_KEY,
            JSON.stringify(Array.from(mergedMap.values()).slice(0, 40))
          );
        }

        // 3. Completed Surahs: union
        if (Array.isArray(data.completedSurahs)) {
          const merged = Array.from(
            new Set([
              ...this.getCompletedSurahs(),
              ...data.completedSurahs.filter((n: any) => typeof n === 'number'),
            ])
          ).sort((a, b) => a - b);
          localStorage.setItem(COMPLETED_SURAHS_KEY, JSON.stringify(merged));
        }

        // 4. Hadith bookmarks: union
        if (Array.isArray(data.hadithBookmarks)) {
          const merged = Array.from(
            new Set([
              ...this.getHadithBookmarks(),
              ...data.hadithBookmarks.filter((id: any) => typeof id === 'string'),
            ])
          );
          localStorage.setItem(HADITH_BOOKMARKS_KEY, JSON.stringify(merged));
        }

        // 5. Reader prefs
        if (data.readerPrefs && typeof data.readerPrefs === 'object') {
          const mergedPrefs = { ...this.getReaderPrefs(), ...data.readerPrefs };
          localStorage.setItem(QURAN_READER_PREFS_KEY, JSON.stringify(mergedPrefs));
        }

        // 6. Voice Dhikr settings
        if (data.voiceDhikrSettings && typeof data.voiceDhikrSettings === 'object') {
          const mergedVoice = { ...this.getVoiceDhikrSettings(), ...data.voiceDhikrSettings };
          localStorage.setItem(VOICE_DHIKR_KEY, JSON.stringify(mergedVoice));
        }
      } catch {} finally {
        this.applyingRemoteSnapshot = false;
        this.emitChange();
      }
    };

    try {
      const personalRef = doc(db, 'users', cleanUid, 'personal_sync', 'islamic_state');
      this.syncUnsubPersonal = onSnapshot(
        personalRef,
        (snap) => {
          if (snap.exists()) {
            mergeRemoteState(snap.data());
          } else {
            this.scheduleCloudPush();
          }
        },
        () => {}
      );
    } catch {}

    if (phoneHash) {
      try {
        const phoneMirrorRef = doc(db, 'storepro_customer_sync', phoneHash);
        this.syncUnsubPhoneMirror = onSnapshot(
          phoneMirrorRef,
          (snap) => {
            if (snap.exists()) {
              mergeRemoteState(snap.data());
            }
          },
          () => {}
        );
      } catch {}
    }

    this.emitChange();
  }

  public stopCloudSync(): void {
    if (this.syncUnsubPersonal) {
      try { this.syncUnsubPersonal(); } catch {}
      this.syncUnsubPersonal = null;
    }
    if (this.syncUnsubPhoneMirror) {
      try { this.syncUnsubPhoneMirror(); } catch {}
      this.syncUnsubPhoneMirror = null;
    }
    if (this.pushDebounceTimer) {
      clearTimeout(this.pushDebounceTimer);
      this.pushDebounceTimer = null;
    }
    this.activeSyncUid = '';
    this.activeSyncPhoneHash = '';
    this.cloudSyncActive = false;
  }

  private scheduleCloudPush(): void {
    if (this.applyingRemoteSnapshot || !this.cloudSyncActive || !this.activeSyncUid) return;
    if (this.pushDebounceTimer) clearTimeout(this.pushDebounceTimer);
    this.pushDebounceTimer = setTimeout(() => {
      this.pushStateToCloud().catch(() => {});
    }, 650);
  }

  private async pushStateToCloud(): Promise<void> {
    const uid = this.activeSyncUid || auth.currentUser?.uid;
    if (!uid) return;
    const payload = {
      uid,
      readingBookmark: this.getReadingBookmark(),
      savedBookmarks: this.getSavedBookmarks(),
      completedSurahs: this.getCompletedSurahs(),
      hadithBookmarks: this.getHadithBookmarks(),
      readerPrefs: this.getReaderPrefs(),
      voiceDhikrSettings: this.getVoiceDhikrSettings(),
      syncedAt: new Date().toISOString(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'users', uid, 'personal_sync', 'islamic_state'), payload, { merge: true });
    } catch {}

    if (this.activeSyncPhoneHash) {
      try {
        await setDoc(doc(db, 'storepro_customer_sync', this.activeSyncPhoneHash), payload, {
          merge: true,
        });
      } catch {}
    }
  }

  // =========================================================================
  // 1. Verified Uthmani Quran Text + Full 114-Surah Offline Cache (IndexedDB)
  // =========================================================================
  public getSurahMeta(surahNumber: number): SurahMeta {
    return ALL_SURAHS_META.find((s) => s.number === surahNumber) || ALL_SURAHS_META[0];
  }

  public isSurahCachedOffline(surahNumber: number): boolean {
    if (OFFLINE_VERIFIED_SURAHS[surahNumber]) return true;
    try {
      return Boolean(localStorage.getItem(`${SURAH_CACHE_PREFIX}${surahNumber}`));
    } catch {
      return false;
    }
  }

  public async getOfflineCachedSurahNumbers(): Promise<number[]> {
    const idbNums = await offlineAudioCacheService.getCachedSurahNumbers();
    const set = new Set<number>(idbNums);
    Object.keys(OFFLINE_VERIFIED_SURAHS).forEach((k) => set.add(Number(k)));
    for (let i = 1; i <= 114; i++) {
      try {
        if (localStorage.getItem(`${SURAH_CACHE_PREFIX}${i}`)) set.add(i);
      } catch {}
    }
    return Array.from(set).sort((a, b) => a - b);
  }

  public async loadSurahAyahs(
    surahNumber: number
  ): Promise<{ ayahs: QuranAyah[]; source: 'cache' | 'verified_api' | 'offline_bundle' }> {
    const safeNum = Math.max(1, Math.min(114, Math.floor(surahNumber)));
    const cacheKey = `${SURAH_CACHE_PREFIX}${safeNum}`;

    // 1. Check IndexedDB first (zero quota pressure, supports all 114 Surahs offline)
    const idbRecord = await offlineAudioCacheService.getSurahText(safeNum);
    if (idbRecord && Array.isArray(idbRecord.ayahs) && idbRecord.ayahs.length > 0) {
      return { ayahs: idbRecord.ayahs, source: 'cache' };
    }

    // 2. Check localStorage cache
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as QuranAyah[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          offlineAudioCacheService
            .saveSurahText({
              surahNumber: safeNum,
              name: this.getSurahMeta(safeNum).name,
              ayahs: parsed,
              savedAt: Date.now(),
            })
            .catch(() => {});
          return { ayahs: parsed, source: 'cache' };
        }
      }
    } catch {}

    // 3. Fetch exact King Fahd Complex Uthmani Script from verified AlQuran Cloud API
    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 11000);
      const res = await fetch(`https://api.alquran.cloud/v1/surah/${safeNum}/quran-uthmani`, {
        signal: controller.signal,
      });
      window.clearTimeout(timeoutId);

      if (res.ok) {
        const json = await res.json();
        const rawAyahs = json?.data?.ayahs;
        if (Array.isArray(rawAyahs) && rawAyahs.length > 0) {
          const normalized: QuranAyah[] = rawAyahs.map((a: any) => {
            let text = String(a.text || '').trim();
            if (safeNum !== 1 && safeNum !== 9 && Number(a.numberInSurah) === 1) {
              const basmalahVariants = [
                'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ',
                'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ',
                'بِسْمِ ٱللّٰهِ ٱلرَّحْمٰنِ ٱلرَّحِيمِ ',
              ];
              for (const b of basmalahVariants) {
                if (text.startsWith(b) && text.length > b.length + 2) {
                  text = text.slice(b.length).trim();
                  break;
                }
              }
            }
            return {
              numberInSurah: Number(a.numberInSurah),
              text,
              juz: typeof a.juz === 'number' ? a.juz : undefined,
              page: typeof a.page === 'number' ? a.page : undefined,
            };
          });

          await offlineAudioCacheService.saveSurahText({
            surahNumber: safeNum,
            name: this.getSurahMeta(safeNum).name,
            ayahs: normalized,
            savedAt: Date.now(),
          });
          try {
            localStorage.setItem(cacheKey, JSON.stringify(normalized));
          } catch {}

          return { ayahs: normalized, source: 'verified_api' };
        }
      }
    } catch {}

    // 4. Offline verified fallback for bundled core Surahs
    if (OFFLINE_VERIFIED_SURAHS[safeNum]) {
      return { ayahs: OFFLINE_VERIFIED_SURAHS[safeNum], source: 'offline_bundle' };
    }

    throw new Error('تعذر تحميل السورة — يرجى الاتصال بالإنترنت لمرة واحدة لحفظها في ذاكرة المصحف دون نت.');
  }

  public async downloadFullQuranTextOffline(
    onProgress?: (completed: number, total: number) => void
  ): Promise<{ downloaded: number; failed: number }> {
    const alreadyCached = new Set(await this.getOfflineCachedSurahNumbers());
    let completed = alreadyCached.size;
    let failed = 0;
    onProgress?.(completed, 114);

    const missing: number[] = [];
    for (let s = 1; s <= 114; s++) {
      if (!alreadyCached.has(s)) missing.push(s);
    }

    const batchSize = 6;
    for (let i = 0; i < missing.length; i += batchSize) {
      const slice = missing.slice(i, i + batchSize);
      await Promise.all(
        slice.map(async (surahNum) => {
          try {
            await this.loadSurahAyahs(surahNum);
            completed += 1;
          } catch {
            failed += 1;
          }
          onProgress?.(completed, 114);
        })
      );
    }

    this.emitChange();
    return { downloaded: completed, failed };
  }

  // =========================================================================
  // 1B. Real Human Quran Recitation Audio + True Offline IndexedDB Caching
  // =========================================================================
  public getSurahAudioUrl(surahNumber: number, reciterId: QuranReciterId = 'ar.alafasy'): string {
    const padded = String(Math.max(1, Math.min(114, surahNumber))).padStart(3, '0');
    const reciter = QURAN_RECITERS.find((r) => r.id === reciterId) || QURAN_RECITERS[0];
    return `${reciter.baseUrl}/${padded}.mp3`;
  }

  public getSurahAudioCacheKey(surahNumber: number, reciterId: QuranReciterId = 'ar.alafasy'): string {
    const padded = String(Math.max(1, Math.min(114, surahNumber))).padStart(3, '0');
    return `quran_${reciterId}_${padded}`;
  }

  public async isSurahAudioCachedOffline(
    surahNumber: number,
    reciterId: QuranReciterId = 'ar.alafasy'
  ): Promise<boolean> {
    return offlineAudioCacheService.hasAudioCached(this.getSurahAudioCacheKey(surahNumber, reciterId));
  }

  public async getCachedAudioSurahNumbers(reciterId: QuranReciterId = 'ar.alafasy'): Promise<number[]> {
    const prefix = `quran_${reciterId}_`;
    const keys = await offlineAudioCacheService.getCachedAudioKeys(prefix);
    return keys
      .map((k) => parseInt(k.slice(prefix.length), 10))
      .filter((n) => Number.isFinite(n) && n >= 1 && n <= 114)
      .sort((a, b) => a - b);
  }

  public async downloadSurahAudioOffline(
    surahNumber: number,
    reciterId: QuranReciterId = 'ar.alafasy',
    onProgress?: (percent: number) => void
  ): Promise<{ ok: boolean; error?: string }> {
    const key = this.getSurahAudioCacheKey(surahNumber, reciterId);
    const url = this.getSurahAudioUrl(surahNumber, reciterId);
    const res = await offlineAudioCacheService.downloadAndCacheAudio(key, url, onProgress);
    if (res.ok) this.emitChange();
    return { ok: res.ok, error: res.error };
  }

  public async downloadJuzAmmaAudioOffline(
    reciterId: QuranReciterId = 'ar.alafasy',
    onProgress?: (done: number, total: number) => void
  ): Promise<{ done: number; failed: number }> {
    const surahs: number[] = [1];
    for (let s = 78; s <= 114; s++) surahs.push(s);
    let done = 0;
    let failed = 0;
    onProgress?.(0, surahs.length);

    for (const s of surahs) {
      const res = await this.downloadSurahAudioOffline(s, reciterId);
      if (res.ok) done += 1;
      else failed += 1;
      onProgress?.(done + failed, surahs.length);
    }
    this.emitChange();
    return { done, failed };
  }

  public async getPlayableSurahAudioUrl(
    surahNumber: number,
    reciterId: QuranReciterId = 'ar.alafasy'
  ): Promise<{ url: string; offline: boolean }> {
    const key = this.getSurahAudioCacheKey(surahNumber, reciterId);
    const cachedBlobUrl = await offlineAudioCacheService.getAudioBlobUrl(key);
    if (cachedBlobUrl) {
      return { url: cachedBlobUrl, offline: true };
    }
    const remoteUrl = this.getSurahAudioUrl(surahNumber, reciterId);
    // Auto-cache short/medium Surahs in the background when played so next listen is offline!
    offlineAudioCacheService.downloadAndCacheAudio(key, remoteUrl).catch(() => {});
    return { url: remoteUrl, offline: false };
  }

  // =========================================================================
  // 2. Reading Bookmark ("علامة الوقف / أين وصلت") & Khatmah Progress
  // =========================================================================
  public getReadingBookmark(): QuranReadingBookmark | null {
    try {
      const raw = localStorage.getItem(BOOKMARK_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as QuranReadingBookmark;
      if (parsed && typeof parsed.surahNumber === 'number' && typeof parsed.ayahNumber === 'number') {
        return parsed;
      }
    } catch {}
    return null;
  }

  public setReadingBookmark(surahNumber: number, ayahNumber: number, ayahText: string): QuranReadingBookmark {
    const meta = this.getSurahMeta(surahNumber);
    const bookmark: QuranReadingBookmark = {
      surahNumber,
      surahName: meta.name,
      ayahNumber,
      ayahTextPreview: ayahText.slice(0, 90),
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(BOOKMARK_KEY, JSON.stringify(bookmark));
    } catch {}
    this.emitChange();
    this.scheduleCloudPush();
    return bookmark;
  }

  public getSavedBookmarks(): QuranReadingBookmark[] {
    try {
      const raw = localStorage.getItem(SAVED_BOOKMARKS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public toggleSavedBookmark(surahNumber: number, ayahNumber: number, ayahText: string): QuranReadingBookmark[] {
    const current = this.getSavedBookmarks();
    const existsIdx = current.findIndex((b) => b.surahNumber === surahNumber && b.ayahNumber === ayahNumber);
    let next: QuranReadingBookmark[];
    if (existsIdx >= 0) {
      next = current.filter((_, i) => i !== existsIdx);
    } else {
      const meta = this.getSurahMeta(surahNumber);
      next = [
        {
          surahNumber,
          surahName: meta.name,
          ayahNumber,
          ayahTextPreview: ayahText.slice(0, 90),
          updatedAt: new Date().toISOString(),
        },
        ...current,
      ].slice(0, 40);
    }
    try {
      localStorage.setItem(SAVED_BOOKMARKS_KEY, JSON.stringify(next));
    } catch {}
    this.emitChange();
    this.scheduleCloudPush();
    return next;
  }

  public getCompletedSurahs(): number[] {
    try {
      const raw = localStorage.getItem(COMPLETED_SURAHS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
    } catch {
      return [];
    }
  }

  public toggleSurahCompleted(surahNumber: number): number[] {
    const current = this.getCompletedSurahs();
    const next = current.includes(surahNumber)
      ? current.filter((n) => n !== surahNumber)
      : [...current, surahNumber];
    try {
      localStorage.setItem(COMPLETED_SURAHS_KEY, JSON.stringify(next));
    } catch {}
    this.emitChange();
    this.scheduleCloudPush();
    return next;
  }

  public getReaderPrefs(): QuranReaderPrefs {
    const validReciters = new Set<QuranReciterId>(QURAN_RECITERS.map((r) => r.id));
    try {
      const raw = localStorage.getItem(QURAN_READER_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          fontSize: typeof parsed.fontSize === 'number' ? Math.max(18, Math.min(34, parsed.fontSize)) : 24,
          theme: parsed.theme === 'mushaf_cream' ? 'mushaf_cream' : 'mushaf_dark',
          readingMode: parsed.readingMode === 'verse_by_verse' ? 'verse_by_verse' : 'mushaf_page',
          reciterId: validReciters.has(parsed.reciterId) ? parsed.reciterId : 'ar.alafasy',
        };
      }
    } catch {}
    return { fontSize: 24, theme: 'mushaf_dark', readingMode: 'mushaf_page', reciterId: 'ar.alafasy' };
  }

  public saveReaderPrefs(partial: Partial<QuranReaderPrefs>): QuranReaderPrefs {
    const next = { ...this.getReaderPrefs(), ...partial };
    try {
      localStorage.setItem(QURAN_READER_PREFS_KEY, JSON.stringify(next));
    } catch {}
    this.emitChange();
    this.scheduleCloudPush();
    return next;
  }

  public getHadithBookmarks(): string[] {
    try {
      const raw = localStorage.getItem(HADITH_BOOKMARKS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  public toggleHadithBookmark(hadithId: string): string[] {
    const current = this.getHadithBookmarks();
    const next = current.includes(hadithId)
      ? current.filter((id) => id !== hadithId)
      : [...current, hadithId];
    try {
      localStorage.setItem(HADITH_BOOKMARKS_KEY, JSON.stringify(next));
    } catch {}
    this.emitChange();
    this.scheduleCloudPush();
    return next;
  }

  // =========================================================================
  // 3. Periodic Real Human Spoken Voice Dhikr Reminders (استغفار / حوقلة / تسبيح)
  // =========================================================================
  public getVoiceDhikrSettings(): VoiceDhikrSettings {
    try {
      const raw = localStorage.getItem(VOICE_DHIKR_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...DEFAULT_VOICE_DHIKR_SETTINGS,
          ...parsed,
          phrases:
            Array.isArray(parsed.phrases) && parsed.phrases.length > 0
              ? parsed.phrases
              : DEFAULT_VOICE_DHIKR_PHRASES,
        };
      }
    } catch {}
    return { ...DEFAULT_VOICE_DHIKR_SETTINGS };
  }

  public saveVoiceDhikrSettings(partial: Partial<VoiceDhikrSettings>): VoiceDhikrSettings {
    const next = { ...this.getVoiceDhikrSettings(), ...partial };
    try {
      localStorage.setItem(VOICE_DHIKR_KEY, JSON.stringify(next));
    } catch {}
    this.emitChange();
    this.scheduleCloudPush();
    return next;
  }

  public addCustomVoiceDhikr(text: string, shortLabel?: string): VoiceDhikrSettings {
    const clean = text.trim();
    if (!clean) return this.getVoiceDhikrSettings();
    const current = this.getVoiceDhikrSettings();
    const nextPhrase: VoiceDhikrPhrase = {
      id: `vd_custom_${Date.now()}`,
      shortLabel: (shortLabel || clean.slice(0, 22)).trim(),
      text: clean,
      enabled: true,
    };
    return this.saveVoiceDhikrSettings({
      phrases: [...current.phrases, nextPhrase],
    });
  }

  public removeVoiceDhikr(id: string): VoiceDhikrSettings {
    const current = this.getVoiceDhikrSettings();
    const filtered = current.phrases.filter((p) => p.id !== id);
    return this.saveVoiceDhikrSettings({
      phrases: filtered.length > 0 ? filtered : DEFAULT_VOICE_DHIKR_PHRASES,
    });
  }

  public isWithinQuietHours(settings: VoiceDhikrSettings, date: Date = new Date()): boolean {
    const h = date.getHours();
    const { quietStartHour, quietEndHour } = settings;
    if (quietStartHour === quietEndHour) return false;
    if (quietStartHour > quietEndHour) {
      return h >= quietStartHour || h < quietEndHour;
    }
    return h >= quietStartHour && h < quietEndHour;
  }

  public async playDhikrAudioOnly(phraseText?: string): Promise<void> {
    const settings = this.getVoiceDhikrSettings();
    const active = settings.phrases.filter((p) => p.enabled);
    const chosen = phraseText?.trim() || active[0]?.text || DEFAULT_VOICE_DHIKR_PHRASES[0].text;

    await notificationAudioEngine.playSpokenDhikr(
      chosen,
      settings.chimeEnabled,
      settings.voiceEnabled
    );
  }

  public startScheduler(): void {
    if (typeof window === 'undefined') return;
    if (this.schedulerTimer !== null) return;

    const tick = async () => {
      const settings = this.getVoiceDhikrSettings();
      if (!settings.enabled) return;
      if (this.isWithinQuietHours(settings)) return;

      const activePhrases = settings.phrases.filter((p) => p.enabled);
      if (activePhrases.length === 0) return;

      const lastMs = settings.lastTriggeredAt ? new Date(settings.lastTriggeredAt).getTime() : 0;
      const intervalMs = settings.intervalMinutes * 60 * 1000;
      const nowMs = Date.now();

      if (lastMs > 0 && nowMs - lastMs < intervalMs) {
        return;
      }

      if (lastMs === 0) {
        this.saveVoiceDhikrSettings({ lastTriggeredAt: new Date(nowMs).toISOString() });
        return;
      }

      const nextIndex = ((settings.lastPhraseIndex ?? -1) + 1) % activePhrases.length;
      const phrase = activePhrases[nextIndex];

      this.saveVoiceDhikrSettings({
        lastTriggeredAt: new Date(nowMs).toISOString(),
        lastPhraseIndex: nextIndex,
      });

      if (settings.voiceEnabled || settings.chimeEnabled) {
        await notificationAudioEngine.playSpokenDhikr(
          phrase.text,
          settings.chimeEnabled,
          settings.voiceEnabled
        );
      }

      await unifiedNotificationService.deliverLocalNotification({
        channelId: 'ch_customer_islamic_dhikr',
        title: `تذكير بالذكر — ${phrase.shortLabel}`,
        message: phrase.text,
        targetApp: 'store_pro',
        explicitCurrentApp: 'store_pro',
        forceBypassDedupe: true,
        suppressAudio: true,
      });
    };

    this.schedulerTimer = window.setInterval(() => {
      tick().catch(() => {});
    }, 60_000);
  }

  public stopScheduler(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }
}

export const islamicRemindersService = IslamicRemindersService.getInstance();

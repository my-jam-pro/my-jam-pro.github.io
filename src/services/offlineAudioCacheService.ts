/**
 * Offline Audio & Quran Text Cache Service (IndexedDB)
 * Stores real human Adhan MP3s, Quran Surah MP3 recitations, and full 114-Surah Uthmani text
 * permanently in IndexedDB (`jam_offline_audio_v1`) so listening & reading work 100% offline.
 */

export interface CachedAudioMeta {
  key: string;
  sizeBytes: number;
  mimeType: string;
  savedAt: number;
  sourceUrl?: string;
}

export interface OfflineSurahRecord {
  surahNumber: number;
  name: string;
  ayahs: Array<{ numberInSurah: number; text: string; juz?: number; page?: number }>;
  savedAt: number;
}

const DB_NAME = 'jam_offline_audio_v1';
const DB_VERSION = 1;
const STORE_AUDIO = 'audio_blobs';
const STORE_QURAN = 'quran_surahs';

class OfflineAudioCacheService {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private activeObjectUrls = new Map<string, string>();

  private openDb(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB not supported'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_AUDIO)) {
          db.createObjectStore(STORE_AUDIO, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORE_QURAN)) {
          db.createObjectStore(STORE_QURAN, { keyPath: 'surahNumber' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Failed to open offline audio DB'));
    });
    return this.dbPromise;
  }

  public async getAudioBlob(key: string): Promise<Blob | null> {
    try {
      const db = await this.openDb();
      return await new Promise<Blob | null>((resolve) => {
        const tx = db.transaction(STORE_AUDIO, 'readonly');
        const store = tx.objectStore(STORE_AUDIO);
        const req = store.get(key);
        req.onsuccess = () => {
          const rec = req.result;
          resolve(rec?.blob instanceof Blob ? rec.blob : null);
        };
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  public async hasAudioCached(key: string): Promise<boolean> {
    try {
      const db = await this.openDb();
      return await new Promise<boolean>((resolve) => {
        const tx = db.transaction(STORE_AUDIO, 'readonly');
        const store = tx.objectStore(STORE_AUDIO);
        const req = store.getKey(key);
        req.onsuccess = () => resolve(req.result !== undefined);
        req.onerror = () => resolve(false);
      });
    } catch {
      return false;
    }
  }

  public async getAudioBlobUrl(key: string): Promise<string | null> {
    const existing = this.activeObjectUrls.get(key);
    if (existing) return existing;
    const blob = await this.getAudioBlob(key);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    this.activeObjectUrls.set(key, url);
    return url;
  }

  public async saveAudioBlob(key: string, blob: Blob, sourceUrl?: string): Promise<boolean> {
    try {
      const db = await this.openDb();
      return await new Promise<boolean>((resolve) => {
        const tx = db.transaction(STORE_AUDIO, 'readwrite');
        const store = tx.objectStore(STORE_AUDIO);
        store.put({
          key,
          blob,
          sizeBytes: blob.size,
          mimeType: blob.type || 'audio/mpeg',
          savedAt: Date.now(),
          sourceUrl
        });
        tx.oncomplete = () => {
          const prev = this.activeObjectUrls.get(key);
          if (prev) {
            try { URL.revokeObjectURL(prev); } catch {}
          }
          this.activeObjectUrls.set(key, URL.createObjectURL(blob));
          resolve(true);
        };
        tx.onerror = () => resolve(false);
      });
    } catch {
      return false;
    }
  }

  public async downloadAndCacheAudio(
    key: string,
    url: string,
    onProgress?: (percent: number) => void
  ): Promise<{ ok: boolean; blobUrl?: string; sizeBytes?: number; error?: string }> {
    try {
      const existingUrl = await this.getAudioBlobUrl(key);
      if (existingUrl) {
        onProgress?.(100);
        return { ok: true, blobUrl: existingUrl };
      }

      const resp = await fetch(url, { mode: 'cors' });
      if (!resp.ok) {
        return { ok: false, error: `HTTP ${resp.status}` };
      }

      const contentLength = Number(resp.headers.get('content-length') || 0);
      let blob: Blob;

      if (resp.body && contentLength > 0 && onProgress) {
        const reader = resp.body.getReader();
        const chunks: BlobPart[] = [];
        let received = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            onProgress(Math.min(99, Math.round((received / contentLength) * 100)));
          }
        }
        blob = new Blob(chunks, { type: resp.headers.get('content-type') || 'audio/mpeg' });
      } else {
        blob = await resp.blob();
      }

      if (!blob || blob.size < 1024) {
        return { ok: false, error: 'الملف الصوتي غير مكتمل' };
      }

      const saved = await this.saveAudioBlob(key, blob, url);
      onProgress?.(100);
      if (!saved) {
        return { ok: false, error: 'تعذر الحفظ في التخزين المحلي' };
      }
      const blobUrl = await this.getAudioBlobUrl(key);
      return { ok: true, blobUrl: blobUrl || undefined, sizeBytes: blob.size };
    } catch (e: any) {
      return { ok: false, error: e?.message || 'تعذر تنزيل الملف الصوتي' };
    }
  }

  public async deleteAudioCache(key: string): Promise<void> {
    try {
      const prev = this.activeObjectUrls.get(key);
      if (prev) {
        try { URL.revokeObjectURL(prev); } catch {}
        this.activeObjectUrls.delete(key);
      }
      const db = await this.openDb();
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_AUDIO, 'readwrite');
        tx.objectStore(STORE_AUDIO).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {}
  }

  public async getCachedAudioKeys(prefix?: string): Promise<string[]> {
    try {
      const db = await this.openDb();
      return await new Promise<string[]>((resolve) => {
        const tx = db.transaction(STORE_AUDIO, 'readonly');
        const req = tx.objectStore(STORE_AUDIO).getAllKeys();
        req.onsuccess = () => {
          const keys = (req.result || []).map((k) => String(k));
          resolve(prefix ? keys.filter((k) => k.startsWith(prefix)) : keys);
        };
        req.onerror = () => resolve([]);
      });
    } catch {
      return [];
    }
  }

  public async getTotalCacheSizeBytes(): Promise<number> {
    try {
      const db = await this.openDb();
      return await new Promise<number>((resolve) => {
        const tx = db.transaction(STORE_AUDIO, 'readonly');
        const req = tx.objectStore(STORE_AUDIO).openCursor();
        let total = 0;
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) {
            total += Number(cursor.value?.sizeBytes || cursor.value?.blob?.size || 0);
            cursor.continue();
          } else {
            resolve(total);
          }
        };
        req.onerror = () => resolve(0);
      });
    } catch {
      return 0;
    }
  }

  // ==================== OFFLINE QURAN SURAH TEXT ====================

  public async saveSurahText(record: OfflineSurahRecord): Promise<boolean> {
    try {
      const db = await this.openDb();
      return await new Promise<boolean>((resolve) => {
        const tx = db.transaction(STORE_QURAN, 'readwrite');
        tx.objectStore(STORE_QURAN).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      });
    } catch {
      return false;
    }
  }

  public async getSurahText(surahNumber: number): Promise<OfflineSurahRecord | null> {
    try {
      const db = await this.openDb();
      return await new Promise<OfflineSurahRecord | null>((resolve) => {
        const tx = db.transaction(STORE_QURAN, 'readonly');
        const req = tx.objectStore(STORE_QURAN).get(surahNumber);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  public async getCachedSurahNumbers(): Promise<number[]> {
    try {
      const db = await this.openDb();
      return await new Promise<number[]>((resolve) => {
        const tx = db.transaction(STORE_QURAN, 'readonly');
        const req = tx.objectStore(STORE_QURAN).getAllKeys();
        req.onsuccess = () => {
          resolve(
            (req.result || [])
              .map((n) => Number(n))
              .filter((n) => Number.isFinite(n) && n >= 1 && n <= 114)
              .sort((a, b) => a - b)
          );
        };
        req.onerror = () => resolve([]);
      });
    } catch {
      return [];
    }
  }
}

export const offlineAudioCacheService = new OfflineAudioCacheService();

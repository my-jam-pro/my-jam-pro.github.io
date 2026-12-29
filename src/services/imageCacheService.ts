/**
 * 🖼️ imageCacheService.ts
 * --------------------------------------------------------------------------
 * Kuusaa Suuraa Oomishaa Salphaa fi Dhaabbataa (Lightweight Product Image Cache)
 * JAM System Pro - Zero Redownloads & Instant Offline WebP/Base64 Engine
 * --------------------------------------------------------------------------
 * 1. Suuraan oomishaa yeroo duraaf yoo fe'ame, WebP/Base64 salphaa ta'ee IndexedDB keessatti taa'a.
 * 2. Guyyaa guyyaan intarneetii irraa fe'amuu dhowwa; offline ta'us kuusaa keessaa hatattamaan mul'isa.
 * 3. Suuraan kan haaromfamu yoo abbaan suuraa haarawa Firebase irratti jijjiire qofa (updatedAt revalidation).
 */

import { openDB, IDBPDatabase } from 'idb';

const DB_NAME = 'JAM_PRODUCT_IMAGES_CACHE_V1';
const STORE_NAME = 'product_images';
const DB_VERSION = 1;

export interface CachedProductImage {
  id: string; // Product ID or image key
  dataUrl: string; // Compressed WebP / Base64
  cachedAt: number; // Local timestamp
  remoteUpdatedAt?: number | string | null; // Firebase timestamp
  fileSizeBytes: number;
}

class ImageCacheService {
  private dbPromise: Promise<IDBPDatabase> | null = null;
  private inMemoryCache: Map<string, string> = new Map();

  constructor() {
    this.initDB();
  }

  private initDB(): Promise<IDBPDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = openDB(DB_NAME, DB_VERSION, {
        upgrade(db) {
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          }
        }
      });
    }
    return this.dbPromise;
  }

  /**
   * Convert image URL / Blob to lightweight WebP compressed Base64 Data URL
   */
  public async compressToWebP(srcUrl: string, maxWidth = 500, quality = 0.78): Promise<string> {
    return new Promise((resolve, reject) => {
      // If already a small data URL, return directly
      if (srcUrl.startsWith('data:image/webp') && srcUrl.length < 150000) {
        return resolve(srcUrl);
      }

      const img = new Image();
      img.crossOrigin = 'anonymous';

      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;

          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }

          canvas.width = width;
          canvas.height = height;

          const ctx = canvas.getContext('2d');
          if (!ctx) {
            return resolve(srcUrl); // fallback to original
          }

          ctx.drawImage(img, 0, 0, width, height);

          // Convert to WebP format with quality optimization
          let webpDataUrl = canvas.toDataURL('image/webp', quality);
          // If browser doesn't support WebP export, fallback to JPEG
          if (!webpDataUrl.startsWith('data:image/webp')) {
            webpDataUrl = canvas.toDataURL('image/jpeg', quality);
          }

          resolve(webpDataUrl);
        } catch (canvasErr) {
          // Canvas tainted or CORS restriction; fallback gracefully
          resolve(srcUrl);
        }
      };

      img.onerror = () => {
        // Return original if conversion fails
        resolve(srcUrl);
      };

      img.src = srcUrl;
    });
  }

  /**
   * Get cached product image with updatedAt revalidation
   */
  public async getImage(
    productId: string, 
    remoteUrl: string, 
    remoteUpdatedAt?: any
  ): Promise<string> {
    if (!remoteUrl) return '';

    // 1. Fast in-memory check (0ms)
    if (this.inMemoryCache.has(productId)) {
      return this.inMemoryCache.get(productId)!;
    }

    try {
      const db = await this.initDB();
      const cached = await db.get(STORE_NAME, productId) as CachedProductImage | undefined;

      // Convert remoteUpdatedAt to numeric timestamp for comparison
      let remoteTimestamp = 0;
      if (remoteUpdatedAt) {
        if (typeof remoteUpdatedAt === 'number') remoteTimestamp = remoteUpdatedAt;
        else if (remoteUpdatedAt?.seconds) remoteTimestamp = remoteUpdatedAt.seconds * 1000;
        else if (typeof remoteUpdatedAt === 'string') remoteTimestamp = new Date(remoteUpdatedAt).getTime();
      }

      // Check if cache is still valid
      if (cached && cached.dataUrl) {
        const isStillValid = !remoteTimestamp || (cached.cachedAt >= remoteTimestamp);

        if (isStillValid || !navigator.onLine) {
          // Serve instantly from local cache
          this.inMemoryCache.set(productId, cached.dataUrl);
          return cached.dataUrl;
        }
      }

      // 2. Cache miss or remote updatedAt is newer: fetch and compress in background
      if (navigator.onLine && remoteUrl.startsWith('http')) {
        this.fetchAndCacheImage(productId, remoteUrl, remoteTimestamp).catch(e => {
          console.warn('[ImageCache] Background compression note:', e);
        });
      }

      // If cached existed even if older, return cached while updating in background
      if (cached?.dataUrl) {
        return cached.dataUrl;
      }

      return remoteUrl;

    } catch (err) {
      console.warn('⚠️ [ImageCache] Notice retrieving image:', err);
      return remoteUrl;
    }
  }

  /**
   * Fetch, compress and store image in IndexedDB
   */
  public async fetchAndCacheImage(
    productId: string, 
    remoteUrl: string, 
    remoteUpdatedAt?: number
  ): Promise<string> {
    try {
      const compressedDataUrl = await this.compressToWebP(remoteUrl);
      const db = await this.initDB();

      const item: CachedProductImage = {
        id: productId,
        dataUrl: compressedDataUrl,
        cachedAt: Date.now(),
        remoteUpdatedAt: remoteUpdatedAt || Date.now(),
        fileSizeBytes: compressedDataUrl.length
      };

      await db.put(STORE_NAME, item);
      this.inMemoryCache.set(productId, compressedDataUrl);

      return compressedDataUrl;
    } catch (err) {
      console.warn('Could not cache image in IndexedDB:', err);
      return remoteUrl;
    }
  }

  /**
   * Delete cached image for product
   */
  public async deleteImage(productId: string): Promise<void> {
    this.inMemoryCache.delete(productId);
    try {
      const db = await this.initDB();
      await db.delete(STORE_NAME, productId);
    } catch (e) {
      console.warn(e);
    }
  }

  /**
   * Clear all cached images
   */
  public async clearCache(): Promise<void> {
    this.inMemoryCache.clear();
    try {
      const db = await this.initDB();
      await db.clear(STORE_NAME);
    } catch (e) {
      console.warn(e);
    }
  }

  /**
   * Get storage statistics
   */
  public async getCacheStats(): Promise<{ count: number; totalSizeKB: number }> {
    try {
      const db = await this.initDB();
      const all = await db.getAll(STORE_NAME) as CachedProductImage[];
      const totalBytes = all.reduce((sum, item) => sum + (item.fileSizeBytes || 0), 0);
      return {
        count: all.length,
        totalSizeKB: Math.round(totalBytes / 1024)
      };
    } catch {
      return { count: 0, totalSizeKB: 0 };
    }
  }
}

export const imageCacheService = new ImageCacheService();

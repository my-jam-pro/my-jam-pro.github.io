/**
 * 📦 src/services/storagePruningService.ts
 * =========================================================================
 * JAM System Pro - Local Storage Bloat Prevention & Tiered Archiving Engine
 * =========================================================================
 * Responsibilities:
 *  1. 90-Day Active Horizon: Keeps only the most recent 90 days in POS active cache.
 *  2. Tiered Annual Archiving: Automatically moves older operations to annual compressed
 *     archives (`JAM_ARCHIVE_{year}`) using Pako Deflate compression.
 *  3. Transparent Historical Search: Allows the owner to query and inspect any historical
 *     invoice instantly without degrading daily point-of-sale responsiveness.
 */

import { openDB, IDBPDatabase } from 'idb';
import pako from 'pako';

export interface ArchivedYearMeta {
  year: number;
  count: number;
  compressedBytes: number;
  uncompressedBytes: number;
  compressionRatio: string;
  lastArchivedAt: number;
}

export interface HistoricalSearchQuery {
  term?: string;
  year?: number;
  customerName?: string;
  phone?: string;
  fromDate?: string;
  toDate?: string;
  minAmount?: number;
  maxAmount?: number;
}

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;
const ARCHIVE_META_KEY = 'jam_archive_registry_v1';

class StoragePruningService {
  private archiveDbPromises = new Map<number, Promise<IDBPDatabase>>();

  /**
   * 🧹 Run Automated Pruning & Tiered Archiving
   * Moves records older than 90 days into annual compressed vaults
   */
  public async runAutomatedPruning(
    allInvoices: any[],
    shopId: string
  ): Promise<{
    activeInvoices: any[];
    archivedCount: number;
    freedBytes: number;
    summary: ArchivedYearMeta[];
  }> {
    if (!Array.isArray(allInvoices) || allInvoices.length === 0) {
      return { activeInvoices: [], archivedCount: 0, freedBytes: 0, summary: [] };
    }

    const cutoffTimestamp = Date.now() - NINETY_DAYS_MS;
    const activeInvoices: any[] = [];
    const invoicesToArchiveByYear = new Map<number, any[]>();

    // 1. Partition invoices by 90-day horizon
    for (const inv of allInvoices) {
      const invDate = this.extractInvoiceTimestamp(inv);
      if (invDate >= cutoffTimestamp) {
        activeInvoices.push(inv);
      } else {
        const year = new Date(invDate).getFullYear() || new Date().getFullYear();
        const list = invoicesToArchiveByYear.get(year) || [];
        list.push(inv);
        invoicesToArchiveByYear.set(year, list);
      }
    }

    let archivedCount = 0;
    let totalFreedBytes = 0;
    const summary: ArchivedYearMeta[] = [];

    // 2. Compress and save into respective Annual Archive DB
    for (const [year, invoices] of invoicesToArchiveByYear.entries()) {
      const archiveResult = await this.saveToAnnualArchive(year, invoices, shopId);
      archivedCount += invoices.length;
      totalFreedBytes += archiveResult.uncompressedBytes - archiveResult.compressedBytes;
      summary.push(archiveResult);
    }

    // 3. Update Registry
    this.updateArchiveRegistry(summary);

    console.log(`🧹 [StoragePruning] Kept ${activeInvoices.length} active invoices; archived ${archivedCount} historical invoices into compressed storage.`);
    return {
      activeInvoices,
      archivedCount,
      freedBytes: totalFreedBytes,
      summary
    };
  }

  /**
   * 🔍 Transparent Historical Search Across Archives
   * Queries archived years without loading everything into POS memory
   */
  public async searchHistoricalInvoices(query: HistoricalSearchQuery): Promise<any[]> {
    const registry = this.getArchiveRegistry();
    if (registry.length === 0) return [];

    const yearsToSearch = query.year 
      ? registry.filter(m => m.year === query.year)
      : registry.sort((a, b) => b.year - a.year);

    const matches: any[] = [];
    const term = query.term?.toLowerCase().trim();

    for (const meta of yearsToSearch) {
      const annualInvoices = await this.loadFromAnnualArchive(meta.year);
      for (const inv of annualInvoices) {
        let isMatch = true;

        if (term) {
          const invStr = JSON.stringify(inv).toLowerCase();
          if (!invStr.includes(term)) isMatch = false;
        }

        if (isMatch && query.customerName) {
          const cName = (inv.customerName || inv.clientName || '').toLowerCase();
          if (!cName.includes(query.customerName.toLowerCase().trim())) isMatch = false;
        }

        if (isMatch && query.phone) {
          const cPhone = (inv.customerPhone || inv.phone || '').replace(/[^0-9]/g, '');
          if (!cPhone.includes(query.phone.replace(/[^0-9]/g, ''))) isMatch = false;
        }

        if (isMatch && query.fromDate) {
          const invDate = new Date(this.extractInvoiceTimestamp(inv)).toISOString().slice(0, 10);
          if (invDate < query.fromDate) isMatch = false;
        }

        if (isMatch && query.toDate) {
          const invDate = new Date(this.extractInvoiceTimestamp(inv)).toISOString().slice(0, 10);
          if (invDate > query.toDate) isMatch = false;
        }

        if (isMatch) {
          matches.push({ ...inv, isArchived: true, archiveYear: meta.year });
        }

        // Limit results to 200 items for high-performance UI
        if (matches.length >= 200) break;
      }
      if (matches.length >= 200) break;
    }

    return matches;
  }

  /**
   * 📊 Get Global Archive Statistics
   */
  public getArchiveStats(): {
    totalArchived: number;
    totalCompressedMB: number;
    totalSavedMB: number;
    years: ArchivedYearMeta[];
  } {
    const registry = this.getArchiveRegistry();
    const totalArchived = registry.reduce((sum, item) => sum + item.count, 0);
    const totalCompressedBytes = registry.reduce((sum, item) => sum + item.compressedBytes, 0);
    const totalUncompressedBytes = registry.reduce((sum, item) => sum + item.uncompressedBytes, 0);

    return {
      totalArchived,
      totalCompressedMB: Number((totalCompressedBytes / (1024 * 1024)).toFixed(2)),
      totalSavedMB: Number(((totalUncompressedBytes - totalCompressedBytes) / (1024 * 1024)).toFixed(2)),
      years: registry
    };
  }

  // === INTERNAL COMPRESSION & PERSISTENCE ===

  private async saveToAnnualArchive(year: number, newInvoices: any[], shopId: string): Promise<ArchivedYearMeta> {
    const db = await this.getAnnualArchiveDb(year);
    const existing = await this.loadFromAnnualArchive(year);

    // Merge by id/opId to avoid duplicates
    const invoiceMap = new Map<string, any>();
    existing.forEach(inv => invoiceMap.set(inv.id || inv.opId, inv));
    newInvoices.forEach(inv => invoiceMap.set(inv.id || inv.opId, inv));

    const mergedList = Array.from(invoiceMap.values());
    const rawJson = JSON.stringify(mergedList);
    const uncompressedBytes = new TextEncoder().encode(rawJson).length;

    // Compress with Pako Gzip Deflate
    const compressedData = pako.deflate(rawJson);
    const compressedBytes = compressedData.length;
    const compressionRatio = `${((1 - (compressedBytes / uncompressedBytes)) * 100).toFixed(1)}%`;

    await db.put('archive_vault', {
      year,
      shopId,
      compressedBytes,
      uncompressedBytes,
      count: mergedList.length,
      data: compressedData,
      updatedAt: Date.now()
    }, 'annual_package');

    return {
      year,
      count: mergedList.length,
      compressedBytes,
      uncompressedBytes,
      compressionRatio,
      lastArchivedAt: Date.now()
    };
  }

  private async loadFromAnnualArchive(year: number): Promise<any[]> {
    try {
      const db = await this.getAnnualArchiveDb(year);
      const pkg = await db.get('archive_vault', 'annual_package');
      if (!pkg || !pkg.data) return [];

      // Decompress with Pako Inflate
      const decompressedStr = pako.inflate(pkg.data, { to: 'string' });
      return JSON.parse(decompressedStr);
    } catch (e) {
      console.warn(`[StoragePruning] Error loading archive for year ${year}:`, e);
      return [];
    }
  }

  private async getAnnualArchiveDb(year: number): Promise<IDBPDatabase> {
    if (this.archiveDbPromises.has(year)) {
      return this.archiveDbPromises.get(year)!;
    }

    const dbName = `JAM_ARCHIVE_${year}_DB`;
    const promise = openDB(dbName, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('archive_vault')) {
          db.createObjectStore('archive_vault');
        }
      }
    });

    this.archiveDbPromises.set(year, promise);
    return promise;
  }

  private extractInvoiceTimestamp(inv: any): number {
    if (typeof inv.timestamp === 'number') return inv.timestamp;
    if (inv.createdAt?.seconds) return inv.createdAt.seconds * 1000;
    if (typeof inv.createdAt === 'string') return new Date(inv.createdAt).getTime() || Date.now();
    if (inv.date) return new Date(inv.date).getTime() || Date.now();
    return Date.now();
  }

  private getArchiveRegistry(): ArchivedYearMeta[] {
    try {
      const raw = localStorage.getItem(ARCHIVE_META_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  }

  private updateArchiveRegistry(newMetas: ArchivedYearMeta[]) {
    const current = this.getArchiveRegistry();
    const map = new Map<number, ArchivedYearMeta>();
    current.forEach(m => map.set(m.year, m));
    newMetas.forEach(m => map.set(m.year, m));

    try {
      localStorage.setItem(ARCHIVE_META_KEY, JSON.stringify(Array.from(map.values())));
    } catch {}
  }
}

export const storagePruningService = new StoragePruningService();

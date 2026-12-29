/**
 * 🕵️ dailyInactivityAuditService.ts
 * --------------------------------------------------------------------------
 * To'annaa Daldala Dhabamuu fi Dukaana Cufaa (Daily Inactivity & Shop Closure Audit)
 * JAM System Pro - Enterprise Loss Prevention & Store Auditing Engine
 * --------------------------------------------------------------------------
 * 1. Yoo hojjetaan guyyaa guutuu daldala tokkollee galmeessuu baate, dhuma guyyaatti ibsa gaafata.
 * 2. Yeroo abbaan dukaanaa seene, yoo guyyichi daldala malee darbe, hubachiisa to'annaa agarsiisa:
 *    «⚠️ Hubachiisa: Guyyaa [Maqaa Guyyaa] [Guyyaa/Baatii], hojjetaan tokkollee hin gurgurre. Dukaanni cufaa turee?»
 * 3. Abbaan sababa cufiinsaa (boqonnaa, suphaa, daldala dhabuu) akka filatu ykn qorannoo akka banu heyyama.
 */

import { persistentStorageEngine } from './PersistentStorageEngine';

export interface InactivityAuditRecord {
  id: string;
  storeId: string;
  storeName?: string;
  dateString: string; // YYYY-MM-DD
  dayName: string;    // e.g., 'Wiixata', 'Kibxata', 'Isniin', etc.
  cashierId?: string;
  cashierName?: string;
  cashierExplanation?: string;
  status: 'pending_cashier' | 'pending_owner' | 'resolved' | 'investigation_opened';
  ownerResolution?: 'holiday' | 'maintenance' | 'slow_market' | 'other' | 'inquiry_opened';
  ownerNotes?: string;
  createdAt: string;
  resolvedAt?: string;
}

const INACTIVITY_AUDITS_KEY = 'jam_inactivity_audits_v1';

class DailyInactivityAuditService {
  /**
   * Helper to format localized day name
   */
  public getDayName(date: Date = new Date()): string {
    const daysOromo = ['Dilbata', 'Wiixata', 'Kibxata', 'Roobii', 'Kamisa', 'Jimmata', 'Sanbata'];
    return daysOromo[date.getDay()];
  }

  /**
   * Cashier Day-End Inactivity Check
   * If sales count is 0, registers or prompts for justification
   */
  public async checkCashierInactivity(params: {
    storeId: string;
    storeName?: string;
    cashierId: string;
    cashierName: string;
    todaySalesCount: number;
  }): Promise<{ requiresExplanation: boolean; auditRecord?: InactivityAuditRecord }> {
    if (params.todaySalesCount > 0) {
      return { requiresExplanation: false };
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const dayName = this.getDayName();
    const auditId = `audit_inactivity_${params.storeId}_${todayStr}`;

    const existing = await this.getAudits(params.storeId);
    let record = existing.find(a => a.id === auditId);

    if (!record) {
      record = {
        id: auditId,
        storeId: params.storeId,
        storeName: params.storeName || params.storeId,
        dateString: todayStr,
        dayName,
        cashierId: params.cashierId,
        cashierName: params.cashierName,
        status: 'pending_cashier',
        createdAt: new Date().toISOString()
      };
      existing.unshift(record);
      await this.saveAudits(existing, params.storeId);
    }

    return {
      requiresExplanation: !record.cashierExplanation,
      auditRecord: record
    };
  }

  /**
   * Submit cashier explanation for zero sales
   */
  public async submitCashierExplanation(
    auditId: string, 
    explanation: string,
    storeId: string
  ): Promise<void> {
    const audits = await this.getAudits(storeId);
    const target = audits.find(a => a.id === auditId);
    if (target) {
      target.cashierExplanation = explanation;
      target.status = 'pending_owner'; // escalate to store owner review
      await this.saveAudits(audits, storeId);
    }
  }

  /**
   * Check if Store Owner has pending inactivity alerts to review
   */
  public async getOwnerInactivityAlerts(storeId: string): Promise<InactivityAuditRecord[]> {
    const audits = await this.getAudits(storeId);
    return audits.filter(a => a.status === 'pending_owner' || a.status === 'pending_cashier');
  }

  /**
   * Store Owner Action: Resolve closure reason or open formal inquiry
   */
  public async resolveOwnerAudit(params: {
    auditId: string;
    storeId: string;
    resolution: 'holiday' | 'maintenance' | 'slow_market' | 'other' | 'inquiry_opened';
    notes?: string;
  }): Promise<void> {
    const audits = await this.getAudits(params.storeId);
    const target = audits.find(a => a.id === params.auditId);
    if (target) {
      target.ownerResolution = params.resolution;
      target.ownerNotes = params.notes || '';
      target.status = params.resolution === 'inquiry_opened' ? 'investigation_opened' : 'resolved';
      target.resolvedAt = new Date().toISOString();
      await this.saveAudits(audits, params.storeId);
    }
  }

  /**
   * Load audits from Persistent Storage
   */
  public async getAudits(storeId?: string): Promise<InactivityAuditRecord[]> {
    try {
      let raw = localStorage.getItem(INACTIVITY_AUDITS_KEY);
      if (!raw) {
        raw = await persistentStorageEngine.getItem(INACTIVITY_AUDITS_KEY);
      }
      if (!raw) return [];
      const all: InactivityAuditRecord[] = JSON.parse(raw);
      if (storeId && storeId !== 'master') {
        return all.filter(a => a.storeId === storeId);
      }
      return all;
    } catch {
      return [];
    }
  }

  private async saveAudits(audits: InactivityAuditRecord[], storeId: string): Promise<void> {
    try {
      const serialized = JSON.stringify(audits.slice(0, 100));
      localStorage.setItem(INACTIVITY_AUDITS_KEY, serialized);
      await persistentStorageEngine.setItem(INACTIVITY_AUDITS_KEY, serialized, storeId, 'inactivity_audit');
    } catch (e) {
      console.warn(e);
    }
  }
}

export const dailyInactivityAuditService = new DailyInactivityAuditService();

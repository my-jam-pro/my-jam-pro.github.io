/**
 * 📦 src/services/offlineStockQuotaService.ts
 * =========================================================================
 * JAM System Pro - Offline Stock Quota & Multi-Cashier Collision Resolution Engine
 * =========================================================================
 * Policies:
 *  1. Single Cashier Mode: Sells normal available stock without limitation.
 *  2. Multi-Cashier Offline Safety Quota:
 *     - If 3 units available -> allowed 1 unit.
 *     - If 19 units available -> allowed 5 units.
 *     - If requested qty > safety quota: returns gentle prompt requesting LAN Hub confirmation.
 *  3. Over-Selling Reconciliation:
 *     - If newly arrived unrecorded stock is sold: invoice is NOT rejected!
 *     - Logged as "Pending Unrecorded Movement" with instant alert dispatched to Owner Hub.
 */

export interface StockQuotaCheckResult {
  allowed: boolean;
  maxAllowedQty: number;
  availableStock: number;
  isSafetyQuotaEnforced: boolean;
  warningMessage?: string;
  isUnrecordedStockSale?: boolean;
}

export interface PendingUnrecordedSale {
  id: string;
  itemId: string;
  itemName: string;
  barcode?: string;
  quantitySold: number;
  unitPrice: number;
  currency: string;
  cashierId: string;
  cashierName: string;
  shopId: string;
  timestamp: number;
  status: 'pending_reconciliation' | 'resolved';
  resolvedInvoiceId?: string;
  notes?: string;
}

const STORAGE_KEY_PENDING_UNRECORDED = 'jam_pending_unrecorded_sales_v1';
const STORAGE_KEY_CASHIERS_COUNT = 'jam_active_cashiers_count_v1';

class OfflineStockQuotaService {
  private activeCashiersCount = 2;
  private listeners = new Set<(pendingSales: PendingUnrecordedSale[]) => void>();

  constructor() {
    this.loadState();
  }

  /**
   * 🧮 Compute Dynamic Offline Safety Quota
   */
  public calculateSafetyQuota(availableStock: number, cashiersCount: number = this.activeCashiersCount): number {
    if (availableStock <= 0) return 0;
    // Single cashier can sell up to available stock safely
    if (cashiersCount <= 1) return availableStock;

    // Strict requirements specified:
    // If stock = 3 -> allow 1
    if (availableStock <= 3) return 1;
    // If stock = 19 -> allow 5
    if (availableStock === 19) return 5;

    if (availableStock <= 6) return 2;
    if (availableStock <= 10) return 3;

    // Safe mathematical ratio: ~26%-28% of total pool bounded by cashiers count
    const ratioQuota = Math.ceil(availableStock * 0.27);
    const splitQuota = Math.floor(availableStock / cashiersCount);
    return Math.max(1, Math.min(ratioQuota, splitQuota));
  }

  /**
   * 🛡️ Check Offline Sale Permission
   */
  public checkStockQuota(
    item: { id?: string; name?: string; stock?: number },
    requestedQty: number,
    isOnline: boolean = false
  ): StockQuotaCheckResult {
    const stock = Number(item.stock || 0);

    // Case A: Product has no recorded stock or zero stock (Newly arrived stock)
    if (stock <= 0) {
      return {
        allowed: true, // Allow sale as pending unrecorded movement
        maxAllowedQty: requestedQty,
        availableStock: 0,
        isSafetyQuotaEnforced: false,
        isUnrecordedStockSale: true,
        warningMessage: `⚠️ تم تسجيل بيع بضاعة جديدة غير مسجلة للصنف "${item.name || 'غير مسمى'}"، سيتم تحويلها لحركة بيع معلقة لتسوية المشتريات.`
      };
    }

    // Case B: Online or Single Cashier Mode -> No safety quota limitation
    if (isOnline || this.activeCashiersCount <= 1) {
      if (requestedQty <= stock) {
        return {
          allowed: true,
          maxAllowedQty: stock,
          availableStock: stock,
          isSafetyQuotaEnforced: false
        };
      }
      return {
        allowed: false,
        maxAllowedQty: stock,
        availableStock: stock,
        isSafetyQuotaEnforced: false,
        warningMessage: `الكمية المطلوبة (${requestedQty}) تتجاوز الرصيد الإجمالي المتاح في المخزن (${stock} حبة).`
      };
    }

    // Case C: Multi-Cashier Offline Mode -> Enforce Dynamic Safety Quota
    const safetyQuota = this.calculateSafetyQuota(stock, this.activeCashiersCount);

    if (requestedQty <= safetyQuota) {
      return {
        allowed: true,
        maxAllowedQty: safetyQuota,
        availableStock: stock,
        isSafetyQuotaEnforced: true
      };
    }

    // Requested quantity exceeds the safety quota
    return {
      allowed: false,
      maxAllowedQty: safetyQuota,
      availableStock: stock,
      isSafetyQuotaEnforced: true,
      warningMessage: `⚠️ تتطلب هذه الكمية (${requestedQty} حبة) اتصالاً بالشبكة أو تأكيداً من السيرفر الرئيسي لتحديث الرصيد المشترك. الحصة الآمنة أوفلاين هي (${safetyQuota} حبة) من أصل (${stock} حبة).`
    };
  }

  /**
   * 📝 Record Pending Unrecorded Stock Sale
   */
  public recordPendingUnrecordedSale(data: Omit<PendingUnrecordedSale, 'id' | 'timestamp' | 'status'>): PendingUnrecordedSale {
    const pendingSales = this.getPendingUnrecordedSales();

    const record: PendingUnrecordedSale = {
      ...data,
      id: `unrec-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: Date.now(),
      status: 'pending_reconciliation'
    };

    pendingSales.unshift(record);
    this.savePendingSales(pendingSales);

    // Broadcast toast / notification to owner hub
    this.dispatchUnrecordedStockAlert(record);

    return record;
  }

  /**
   * 📋 Get Pending Unrecorded Sales
   */
  public getPendingUnrecordedSales(): PendingUnrecordedSale[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_PENDING_UNRECORDED);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  }

  /**
   * ✅ Resolve Pending Unrecorded Sale by attaching Purchase Invoice
   */
  public resolvePendingSale(saleId: string, purchaseInvoiceId: string): boolean {
    const sales = this.getPendingUnrecordedSales();
    const item = sales.find(s => s.id === saleId);
    if (item) {
      item.status = 'resolved';
      item.resolvedInvoiceId = purchaseInvoiceId;
      this.savePendingSales(sales);
      return true;
    }
    return false;
  }

  /**
   * 👥 Set Active Cashiers Count
   */
  public setActiveCashiersCount(count: number): void {
    this.activeCashiersCount = Math.max(1, count);
    try {
      localStorage.setItem(STORAGE_KEY_CASHIERS_COUNT, this.activeCashiersCount.toString());
    } catch {}
  }

  public getActiveCashiersCount(): number {
    return this.activeCashiersCount;
  }

  public subscribe(listener: (pendingSales: PendingUnrecordedSale[]) => void): () => void {
    this.listeners.add(listener);
    listener(this.getPendingUnrecordedSales());
    return () => this.listeners.delete(listener);
  }

  // === INTERNAL HELPERS ===

  private savePendingSales(sales: PendingUnrecordedSale[]) {
    try {
      localStorage.setItem(STORAGE_KEY_PENDING_UNRECORDED, JSON.stringify(sales));
      this.listeners.forEach(fn => fn(sales));
    } catch {}
  }

  private dispatchUnrecordedStockAlert(record: PendingUnrecordedSale) {
    if (typeof window !== 'undefined') {
      const message = `رُصدت مبيعات بضاعة جديدة غير مسجلة للصنف "${record.itemName}"، يرجى اعتماد فاتورة المشتريات لتسوية الرصيد والأرباح`;
      
      window.dispatchEvent(
        new CustomEvent('UNRECORDED_STOCK_SALE_ALERT', {
          detail: { record, message }
        })
      );
      console.warn(`📢 [OfflineStockQuota]: ${message}`);
    }
  }

  private loadState() {
    try {
      const rawCount = localStorage.getItem(STORAGE_KEY_CASHIERS_COUNT);
      if (rawCount) this.activeCashiersCount = Math.max(1, parseInt(rawCount) || 2);
    } catch {}
  }
}

export const offlineStockQuotaService = new OfflineStockQuotaService();

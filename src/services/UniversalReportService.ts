import * as XLSX from 'xlsx';
import {
  BilingualDocumentColumn,
  BilingualDocumentSummaryRow,
  openUnifiedPrintPreview,
  resolveShopPrintConfig
} from './printTemplatesEngine';

export interface ReportColumn {
  key: string;
  header: string;
  type?: 'text' | 'number' | 'currency' | 'date' | 'badge';
  width?: number;
  formatter?: (value: any, row: any) => string | number;
}

export interface ReportSummaryCard {
  label: string;
  value: string | number;
  currency?: string;
  color?: 'blue' | 'green' | 'amber' | 'purple' | 'red' | 'gray';
}

export interface UniversalReportPayload {
  title: string;
  subtitle?: string;
  storeName?: string;
  currentUser?: string;
  userPhone?: string;
  currency?: string;
  columns: ReportColumn[];
  data: any[];
  summaryCards?: ReportSummaryCard[];
  metadata?: Record<string, any>;
  notes?: string;
}

/**
 * Universal Cross-Platform Report & Export Service
 * Works seamlessly on Web, Android APK (Capacitor), and Windows Desktop (Electron).
 * Uses the unified bilingual printTemplatesEngine for printing & properly sized columns for Excel/CSV.
 */
export class UniversalReportService {
  public static formatNumber(val: any, decimals: number = 2): string {
    if (val === null || val === undefined || isNaN(Number(val))) return '0.00';
    return Number(val).toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  public static getCellValue(row: any, col: ReportColumn): string | number {
    if (!row) return '-';
    const val = row[col.key];

    if (col.formatter) {
      try {
        return col.formatter(val, row);
      } catch {
        return '-';
      }
    }

    if (val === null || val === undefined) {
      return col.type === 'number' || col.type === 'currency' ? 0 : '-';
    }

    if (col.type === 'currency' || col.type === 'number') {
      const num = Number(val);
      return isNaN(num) ? 0 : num;
    }

    if (col.type === 'date') {
      try {
        const d = new Date(val);
        return isNaN(d.getTime()) ? String(val) : d.toLocaleDateString('ar-EG');
      } catch {
        return String(val);
      }
    }

    return String(val);
  }

  /**
   * Export to Microsoft Excel (.xlsx) with bilingual header & content-measured column widths
   */
  public static async exportToExcel(payload: UniversalReportPayload, customFilename?: string): Promise<boolean> {
    try {
      const identity = resolveShopPrintConfig(
        payload.storeName && payload.storeName !== 'منظومة JAM الاحترافية الموحدة'
          ? { shopName: payload.storeName, currency: payload.currency }
          : { currency: payload.currency }
      );
      const storeName = identity.shopName;
      const storeNameEn = identity.shopNameEn;
      const title = payload.title || `تقرير ${storeName}`;
      const currency = payload.currency || identity.currency || 'ر.ي';
      const currentUser =
        payload.currentUser ||
        (typeof window !== 'undefined' ? localStorage.getItem('jam_current_user_name') : '') ||
        'الإدارة';
      const userPhone = payload.userPhone || identity.shopPhone || '';
      const timestamp = new Date().toLocaleString('ar-EG');
      const filename =
        (customFilename || `${title.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}`) + '.xlsx';

      const sheetData: any[][] = [];

      sheetData.push([`${storeName}  |  ${storeNameEn}`]);
      sheetData.push([title]);
      sheetData.push([
        `المستخرج: ${currentUser}${userPhone ? ` (${userPhone})` : ''}`,
        `تاريخ التصدير: ${timestamp}`,
        `العملة: ${currency}`
      ]);

      if (payload.subtitle) {
        sheetData.push([payload.subtitle]);
      }

      if (payload.summaryCards && payload.summaryCards.length > 0) {
        sheetData.push([]);
        sheetData.push(['ملخص المؤشرات المالية']);
        sheetData.push(payload.summaryCards.map((c) => c.label));
        sheetData.push(payload.summaryCards.map((c) => `${c.value} ${c.currency || currency}`.trim()));
      }

      sheetData.push([]);

      const headers = payload.columns.map((c) => c.header);
      sheetData.push(headers);

      const dataRows: any[][] = [];
      if (!payload.data || payload.data.length === 0) {
        const emptyRow = payload.columns.map((_, idx) =>
          idx === 0 ? 'لا توجد بيانات مسجلة حالياً (0.00)' : '-'
        );
        sheetData.push(emptyRow);
        dataRows.push(emptyRow);
      } else {
        payload.data.forEach((row) => {
          const rowData = payload.columns.map((col) => this.getCellValue(row, col));
          sheetData.push(rowData);
          dataRows.push(rowData);
        });

        const totalsRow: any[] = [];
        let hasNumericTotal = false;
        payload.columns.forEach((col, idx) => {
          if (idx === 0) {
            totalsRow.push('المجموع الإجمالي:');
          } else if (col.type === 'number' || col.type === 'currency') {
            const sum = payload.data.reduce((acc, r) => {
              const v = Number(r[col.key]);
              return acc + (isNaN(v) ? 0 : v);
            }, 0);
            totalsRow.push(sum);
            hasNumericTotal = true;
          } else {
            totalsRow.push('');
          }
        });

        if (hasNumericTotal) {
          sheetData.push(totalsRow);
          dataRows.push(totalsRow);
        }
      }

      sheetData.push([]);
      sheetData.push([payload.notes || `${storeName} • ${identity.invoiceFooter}`]);

      const ws = XLSX.utils.aoa_to_sheet(sheetData);

      // Measure actual cell content widths so no column is truncated or cramped
      ws['!cols'] = payload.columns.map((col, colIdx) => {
        const headerLen = String(col.header || '').length;
        const maxCellLen = dataRows.reduce((max, row) => {
          const len = String(row[colIdx] ?? '').length;
          return Math.max(max, len);
        }, headerLen);
        return {
          wch: Math.min(Math.max(col.width || maxCellLen + 6, 16), 46)
        };
      });

      if (!ws['!views']) ws['!views'] = [];
      ws['!views'].push({ RTL: true });

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'التقرير الرسمي');

      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      await this.saveAndDeliverFile(
        wbout,
        filename,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );

      return true;
    } catch (err: any) {
      console.error('UniversalReportService Excel export error:', err);
      return false;
    }
  }

  /**
   * Export to UTF-8 CSV (.csv) with bilingual header
   */
  public static async exportToCSV(payload: UniversalReportPayload, customFilename?: string): Promise<boolean> {
    try {
      const identity = resolveShopPrintConfig(
        payload.storeName && payload.storeName !== 'منظومة JAM الاحترافية الموحدة'
          ? { shopName: payload.storeName, currency: payload.currency }
          : { currency: payload.currency }
      );
      const title = payload.title || `تقرير ${identity.shopName}`;
      const filename =
        (customFilename || `${title.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}`) + '.csv';

      let csvContent = '\uFEFF';
      csvContent += `"${identity.shopName} | ${identity.shopNameEn}"\n`;
      csvContent += `"${title}","${new Date().toLocaleString('ar-EG')}"\n\n`;
      csvContent += payload.columns.map((c) => `"${c.header.replace(/"/g, '""')}"`).join(',') + '\n';

      if (!payload.data || payload.data.length === 0) {
        csvContent += '"لا توجد بيانات مسجلة حالياً","0.00"\n';
      } else {
        payload.data.forEach((row) => {
          const line = payload.columns
            .map((col) => {
              const val = this.getCellValue(row, col);
              return `"${String(val).replace(/"/g, '""')}"`;
            })
            .join(',');
          csvContent += line + '\n';
        });
      }

      const encoder = new TextEncoder();
      const csvArray = encoder.encode(csvContent);
      await this.saveAndDeliverFile(csvArray, filename, 'text/csv;charset=utf-8;');
      return true;
    } catch (err: any) {
      console.error('UniversalReportService CSV export error:', err);
      return false;
    }
  }

  /**
   * Print & Preview structured report using the unified bilingual template engine
   */
  public static printReport(payload: UniversalReportPayload): void {
    const identity = resolveShopPrintConfig(
      payload.storeName && payload.storeName !== 'منظومة JAM الاحترافية الموحدة'
        ? { shopName: payload.storeName, currency: payload.currency }
        : { currency: payload.currency }
    );
    const currency = payload.currency || identity.currency || 'ر.ي';
    const currentUser =
      payload.currentUser ||
      (typeof window !== 'undefined' ? localStorage.getItem('jam_current_user_name') : '') ||
      'الإدارة';

    const columns: BilingualDocumentColumn[] = payload.columns.map((col) => {
      const isNum = col.type === 'number' || col.type === 'currency';
      return {
        key: col.key,
        labelAr: col.header,
        align: isNum ? 'left' : col.type === 'date' || col.type === 'badge' ? 'center' : 'right',
        isNumeric: isNum
      };
    });

    const rows = (payload.data || []).map((row) => {
      const out: Record<string, any> = {};
      payload.columns.forEach((col) => {
        const val = this.getCellValue(row, col);
        out[col.key] =
          col.type === 'currency' && typeof val === 'number'
            ? `${val.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency}`
            : val;
      });
      return out;
    });

    const summaryRows: BilingualDocumentSummaryRow[] = [];
    if (payload.summaryCards && payload.summaryCards.length > 0) {
      payload.summaryCards.forEach((card, idx) => {
        summaryRows.push({
          labelAr: card.label,
          value: `${card.value}${card.currency ? ` ${card.currency}` : ''}`,
          highlight: idx === payload.summaryCards!.length - 1,
          tone:
            card.color === 'green'
              ? 'positive'
              : card.color === 'red'
                ? 'negative'
                : 'default'
        });
      });
    } else if (payload.data && payload.data.length > 0) {
      payload.columns.forEach((col) => {
        if (col.type === 'currency' || col.type === 'number') {
          const sum = payload.data.reduce((acc, r) => acc + (Number(r[col.key]) || 0), 0);
          summaryRows.push({
            labelAr: `إجمالي ${col.header}`,
            value:
              col.type === 'currency'
                ? `${sum.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${currency}`
                : sum.toLocaleString('en-US', { maximumFractionDigits: 2 })
          });
        }
      });
    }

    const meta = [
      ...(payload.subtitle ? [{ labelAr: 'تفاصيل التقرير', labelEn: 'Report Scope', value: payload.subtitle }] : []),
      { labelAr: 'عدد السجلات', labelEn: 'Total Rows', value: String(payload.data?.length || 0) },
      { labelAr: 'العملة المعتمدة', labelEn: 'Currency', value: currency }
    ];

    openUnifiedPrintPreview(
      {
        category: 'reports',
        titleAr: payload.title || `تقرير ${identity.shopName}`,
        titleEn: 'OFFICIAL FINANCIAL & OPERATIONAL REPORT',
        issuerName: currentUser,
        meta,
        columns,
        rows,
        summaryRows: summaryRows.length > 0 ? summaryRows : undefined,
        notes: payload.notes
      },
      { identity }
    );
  }

  /**
   * Cross-platform file delivery (Web Blob, Electron, Capacitor Native Filesystem)
   */
  public static async saveAndDeliverFile(
    data: ArrayBuffer | Uint8Array,
    filename: string,
    mimeType: string
  ): Promise<void> {
    if (typeof window !== 'undefined' && (window as any).Capacitor?.isNativePlatform()) {
      try {
        const { Filesystem, Directory } = await import('@capacitor/filesystem');
        const { Share } = await import('@capacitor/share');

        let binary = '';
        const bytes = new Uint8Array(data);
        const len = bytes.byteLength;
        for (let i = 0; i < len; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        const base64Data = window.btoa(binary);

        const result = await Filesystem.writeFile({
          path: filename,
          data: base64Data,
          directory: Directory.Cache
        });

        if (result?.uri) {
          await Share.share({
            title: `تقرير ${filename}`,
            text: `تم تصدير ملف التقرير بنجاح عبر النظام`,
            url: result.uri,
            dialogTitle: 'فتح أو مشاركة التقرير'
          });
          return;
        }
      } catch (nativeErr) {
        console.warn('Native Capacitor share failed, fallback to web download:', nativeErr);
      }
    }

    const blob = new Blob([data], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();

    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 500);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('jam:export_completed', {
          detail: {
            filename,
            mimeType,
            size: data.byteLength,
            timestamp: Date.now()
          }
        })
      );
    }
  }
}

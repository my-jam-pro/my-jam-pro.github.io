import {
  BilingualDocumentPayload,
  PaperSizeId,
  buildBilingualDocumentHtml,
  openUnifiedPrintPreview,
  resolveShopPrintConfig
} from './printTemplatesEngine';

/**
 * JAM System Pro - Universal Hardware Printing & Device Discovery Engine
 * Handles Bluetooth, Wi-Fi/LAN, USB, and OS Spooler printing across Android & Desktop devices.
 */

export type PrintConnectionType = 'bluetooth' | 'wifi_lan' | 'usb_direct' | 'system_spooler';
export type PaperType = 'thermal_58mm' | 'thermal_80mm' | 'standard_a4' | 'standard_a5';
export type PrinterBrand =
  | 'epson'
  | 'hp'
  | 'xprinter'
  | 'sunmi'
  | 'rongta'
  | 'bixolon'
  | 'star_micronics'
  | 'generic_escpos'
  | 'generic_a4';

export interface DiscoveredPrinter {
  id: string;
  name: string;
  connectionType: PrintConnectionType;
  brand: PrinterBrand;
  address?: string;
  supportedPaper: PaperType[];
  isOnline: boolean;
  isDefault?: boolean;
}

export interface PrintJobPayload {
  receiptId: string;
  dateStr: string;
  customerName?: string;
  customerPhone?: string;
  merchantName: string;
  merchantPhone: string;
  taxNumber?: string;
  items: Array<{
    name: string;
    qty: number;
    unitPrice: number;
    totalPrice: number;
    notes?: string;
  }>;
  subtotal: number;
  discount: number;
  taxAmount: number;
  finalTotal: number;
  currency: string;
  notes?: string;
  qrCodeData?: string;
}

function mapPaperTypeToSizeId(paper: PaperType): PaperSizeId {
  switch (paper) {
    case 'thermal_58mm':
      return '58mm';
    case 'thermal_80mm':
      return '80mm';
    case 'standard_a5':
      return 'A5';
    case 'standard_a4':
    default:
      return 'A4';
  }
}

function buildSalesDocPayload(payload: PrintJobPayload): BilingualDocumentPayload {
  const cur = payload.currency || 'ر.ي';
  return {
    category: 'sales',
    titleAr: 'فاتورة مبيعات',
    titleEn: 'SALES INVOICE',
    documentNumber: payload.receiptId,
    dateText: payload.dateStr,
    partyTitleAr: 'العميل',
    partyName: payload.customerName || 'عميل نقدي',
    partyPhone: payload.customerPhone,
    columns: [
      { key: 'name', labelAr: 'الصنف', labelEn: 'Item', width: '40%', align: 'right' },
      { key: 'qty', labelAr: 'الكمية', labelEn: 'Qty', width: '12%', align: 'center', isNumeric: true },
      { key: 'unitPrice', labelAr: 'السعر', labelEn: 'Price', width: '20%', align: 'center', isNumeric: true },
      { key: 'totalPrice', labelAr: 'الإجمالي', labelEn: 'Total', width: '28%', align: 'left', isNumeric: true }
    ],
    rows: (payload.items || []).map((it) => ({
      name: it.notes ? `${it.name} (${it.notes})` : it.name,
      qty: Number(it.qty || 1),
      unitPrice: Number(it.unitPrice || 0),
      totalPrice: Number(it.totalPrice || 0)
    })),
    summaryRows: [
      { labelAr: 'المجموع الفرعي', labelEn: 'Subtotal', value: `${Number(payload.subtotal || 0).toLocaleString('en-US')} ${cur}` },
      ...(payload.discount > 0
        ? [
            {
              labelAr: 'الخصم',
              labelEn: 'Discount',
              value: `- ${Number(payload.discount).toLocaleString('en-US')} ${cur}`,
              tone: 'negative' as const
            }
          ]
        : []),
      ...(payload.taxAmount > 0
        ? [{ labelAr: 'الضريبة', labelEn: 'Tax', value: `${Number(payload.taxAmount).toLocaleString('en-US')} ${cur}` }]
        : []),
      {
        labelAr: 'الإجمالي النهائي',
        labelEn: 'Grand Total',
        value: `${Number(payload.finalTotal || 0).toLocaleString('en-US')} ${cur}`,
        highlight: true
      }
    ],
    notes: payload.notes
  };
}

class UniversalPrinterEngine {
  private activeConnectionType: PrintConnectionType = 'system_spooler';
  private selectedPaperType: PaperType = 'thermal_80mm';
  private savedPrinters: DiscoveredPrinter[] = [];

  constructor() {
    this.loadHardwareSettings();
  }

  private loadHardwareSettings(): void {
    if (typeof localStorage === 'undefined') return;
    const savedType = localStorage.getItem('JAM_PRINTER_CONN_TYPE') as PrintConnectionType;
    if (savedType) this.activeConnectionType = savedType;

    const savedPaper = localStorage.getItem('JAM_PRINTER_PAPER_TYPE') as PaperType;
    if (savedPaper) this.selectedPaperType = savedPaper;

    const savedPrintersJson = localStorage.getItem('JAM_DISCOVERED_PRINTERS');
    if (savedPrintersJson) {
      try {
        this.savedPrinters = JSON.parse(savedPrintersJson);
      } catch {
        this.savedPrinters = [];
      }
    }
  }

  public getActiveConnectionType(): PrintConnectionType {
    return this.activeConnectionType;
  }

  public setConnectionType(type: PrintConnectionType): void {
    this.activeConnectionType = type;
    localStorage.setItem('JAM_PRINTER_CONN_TYPE', type);
  }

  public getSelectedPaperType(): PaperType {
    return this.selectedPaperType;
  }

  public setSelectedPaperType(paper: PaperType): void {
    this.selectedPaperType = paper;
    localStorage.setItem('JAM_PRINTER_PAPER_TYPE', paper);
  }

  public async discoverConnectedPrinters(): Promise<DiscoveredPrinter[]> {
    const list: DiscoveredPrinter[] = [];

    if (typeof window !== 'undefined' && (window as any).electronAPI?.getPrinters) {
      try {
        const sysPrinters = await (window as any).electronAPI.getPrinters();
        if (Array.isArray(sysPrinters)) {
          sysPrinters.forEach((p: any, idx: number) => {
            list.push({
              id: `sys_p_${idx}`,
              name: p.name || 'طابعة النظام',
              connectionType: 'system_spooler',
              brand: 'generic_escpos',
              supportedPaper: ['thermal_80mm', 'standard_a4'],
              isOnline: true,
              isDefault: !!p.isDefault
            });
          });
        }
      } catch (e) {
        console.warn('System printers scan:', e);
      }
    }

    if (list.length === 0) {
      list.push({
        id: 'os_default_spooler',
        name: 'طابعة النظام/الكمبيوتر الرسمية (System Print Manager)',
        connectionType: 'system_spooler',
        brand: 'generic_escpos',
        supportedPaper: ['thermal_80mm', 'thermal_58mm', 'standard_a4', 'standard_a5'],
        isOnline: true,
        isDefault: true
      });
    }

    this.savedPrinters = list;
    localStorage.setItem('JAM_DISCOVERED_PRINTERS', JSON.stringify(list));
    return list;
  }

  public generateEscPosPayload(payload: PrintJobPayload, paper: PaperType): string {
    const is58mm = paper === 'thermal_58mm';
    const charWidth = is58mm ? 32 : 48;

    const ESC = '\x1B';
    const GS = '\x1D';
    const Init = ESC + '@';
    const AlignCenter = ESC + 'a' + '\x01';
    const AlignRight = ESC + 'a' + '\x02';
    const DoubleSize = ESC + '!' + '\x30';
    const BoldOn = ESC + 'E' + '\x01';
    const BoldOff = ESC + 'E' + '\x00';
    const NormalSize = ESC + '!' + '\x00';
    const CutPaper = GS + 'V' + '\x41' + '\x00';
    const KickDrawer = ESC + 'p' + '\x00' + '\x19' + '\xFA';

    let out = Init + KickDrawer;
    out += AlignCenter + DoubleSize + BoldOn + `${payload.merchantName}\n` + BoldOff + NormalSize;
    out += AlignCenter + `هاتف: ${payload.merchantPhone}\n`;
    if (payload.taxNumber) out += AlignCenter + `الرقم الضريبي: ${payload.taxNumber}\n`;
    out += '='.repeat(charWidth) + '\n';
    out += AlignRight + `فاتورة مبيعات #: ${payload.receiptId}\n`;
    out += AlignRight + `التاريخ: ${payload.dateStr}\n`;
    if (payload.customerName) out += AlignRight + `العميل: ${payload.customerName}\n`;
    out += '-'.repeat(charWidth) + '\n';

    payload.items.forEach((item) => {
      const lineLeft = `${item.name} (${item.qty}x)`;
      const lineRight = `${item.totalPrice.toLocaleString('en-US')} ${payload.currency}`;
      out += AlignRight + `${lineLeft}  ${lineRight}\n`;
    });

    out += '-'.repeat(charWidth) + '\n';
    out += AlignRight + `المجموع الفرعي: ${payload.subtotal.toLocaleString('en-US')} ${payload.currency}\n`;
    if (payload.discount > 0) out += AlignRight + `الخصم: ${payload.discount.toLocaleString('en-US')} ${payload.currency}\n`;
    if (payload.taxAmount > 0) out += AlignRight + `الضريبة: ${payload.taxAmount.toLocaleString('en-US')} ${payload.currency}\n`;
    out += '='.repeat(charWidth) + '\n';
    out += AlignCenter + DoubleSize + BoldOn + `الإجمالي: ${payload.finalTotal.toLocaleString('en-US')} ${payload.currency}\n` + BoldOff + NormalSize;
    out += '='.repeat(charWidth) + '\n';
    out += AlignCenter + `شكراً لتعاملكم معنا!\n\n\n`;
    out += CutPaper;

    return out;
  }

  public generateHtmlPrintDocument(payload: PrintJobPayload, paper: PaperType): string {
    const identity = resolveShopPrintConfig({
      shopName: payload.merchantName,
      shopPhone: payload.merchantPhone,
      taxNumber: payload.taxNumber,
      currency: payload.currency
    });
    return buildBilingualDocumentHtml(buildSalesDocPayload(payload), {
      identity,
      paperSize: mapPaperTypeToSizeId(paper)
    });
  }

  /**
   * Opens unified in-app bilingual print preview (never uses blocked window.open)
   */
  public async printPayload(payload: PrintJobPayload): Promise<boolean> {
    const paper = this.selectedPaperType;
    const identity = resolveShopPrintConfig({
      shopName: payload.merchantName,
      shopPhone: payload.merchantPhone,
      taxNumber: payload.taxNumber,
      currency: payload.currency
    });
    openUnifiedPrintPreview(buildSalesDocPayload(payload), {
      identity,
      paperSize: mapPaperTypeToSizeId(paper)
    });
    return true;
  }
}

export const universalPrinterEngine = new UniversalPrinterEngine();

export const printingService = {
  setPrintMethod: (method: 'bluetooth' | 'wifi') => {
    universalPrinterEngine.setConnectionType(method === 'bluetooth' ? 'bluetooth' : 'wifi_lan');
  },
  getPrintMethod: () => {
    return universalPrinterEngine.getActiveConnectionType() === 'bluetooth' ? 'bluetooth' : 'wifi';
  },
  printReceipt: async (data: any) => {
    return universalPrinterEngine.printPayload({
      receiptId: data.receiptId,
      dateStr: new Date().toLocaleDateString('ar-EG'),
      merchantName: data.shopName,
      merchantPhone: data.phone,
      items: (data.items || []).map((it: any) => ({
        name: it.desc || it.name || 'صنف',
        qty: Number(it.qty || 1),
        unitPrice: Number(it.price || 0),
        totalPrice: Number(it.qty || 1) * Number(it.price || 0)
      })),
      subtotal: Number(data.total || 0),
      discount: 0,
      taxAmount: 0,
      finalTotal: Number(data.total || 0),
      currency: data.currency || 'ر.ي'
    });
  }
};

import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import {
  BilingualDocumentPayload,
  BilingualDocumentSummaryRow,
  DocumentTemplateCategory,
  openUnifiedPrintPreview,
  resolveShopPrintConfig
} from './printTemplatesEngine';

export type PrintReceiptType =
  | 'maintenance'
  | 'sale'
  | 'return'
  | 'receipt_voucher'
  | 'payment_voucher'
  | 'commission_voucher'
  | 'salary_voucher'
  | 'customer_debt'
  | 'transaction_report'
  | 'phone_sticker'
  | 'user_registration';

function escapeHtml(val: any): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateValue(val: any): string {
  if (!val) {
    return new Date().toLocaleString('ar-EG', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }
  if (typeof val === 'object' && typeof val.toDate === 'function') {
    return val.toDate().toLocaleString('ar-EG');
  }
  if (typeof val === 'string') return val;
  try {
    return new Date(val).toLocaleString('ar-EG');
  } catch {
    return String(val);
  }
}

function printPhoneStickerOverlay(data: any, settings: any): void {
  if (typeof document === 'undefined') return;
  const printer = settings?.printer || {
    labelWidth: 50,
    labelHeight: 30,
    labelTemplate: 'standard_barcode',
    showPriceOnBarcode: true
  };
  const labelTemplate = printer.labelTemplate || 'standard_barcode';
  const safeId = String(data?.barcode || data?.id || '000000').slice(-8);
  const shopName = escapeHtml(settings?.shopName || 'المتجر التجاري');
  const currency = escapeHtml(settings?.currency || 'ر.ي');

  let customStyles = '';
  let content = '';

  if (labelTemplate === 'barcode_sheet_a4') {
    customStyles = `
      .barcode-sheet { width: 210mm; min-height: 297mm; padding: 8mm; display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm; box-sizing: border-box; background: #fff; }
      .barcode-cell { border: 1px dashed #94a3b8; height: 26mm; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 2mm; text-align: center; }
      .shop-name { font-size: 8px; font-weight: 800; }
      .item-name { font-size: 10px; font-weight: 900; margin: 1px 0; }
      .barcode-img { font-family: 'Libre Barcode 39', monospace; font-size: 28px; line-height: 1; }
      .price { font-size: 11px; font-weight: 900; }
    `;
    const cells = Array(30)
      .fill(0)
      .map(
        () => `
          <div class="barcode-cell">
            <div class="shop-name">${shopName}</div>
            <div class="item-name">${escapeHtml(data?.name || data?.deviceModel || 'صنف')}</div>
            <div class="barcode-img">*${escapeHtml(safeId)}*</div>
            ${printer.showPriceOnBarcode !== false ? `<div class="price">${escapeHtml(data?.price || data?.cost || '---')} ${currency}</div>` : ''}
          </div>
        `
      )
      .join('');
    content = `<div class="barcode-sheet">${cells}</div>`;
  } else {
    customStyles = `
      .sticker { width: ${Number(printer.labelWidth || 50)}mm; height: ${Number(printer.labelHeight || 30)}mm; padding: 2mm; border: 1px solid #0f172a; display: flex; flex-direction: column; justify-content: space-between; font-size: 9.5px; box-sizing: border-box; margin: 0 auto; }
      .sticker-header { display: flex; justify-content: space-between; border-bottom: 1px solid #0f172a; padding-bottom: 1mm; font-weight: 800; }
      .sticker-body { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 1mm; text-align: center; }
      .sticker-footer { text-align: center; font-family: 'Libre Barcode 39', monospace; font-size: 18px; }
    `;
    content = `
      <div class="sticker">
        <div class="sticker-header">
          <span>${shopName}</span>
          <span>#${escapeHtml(safeId.slice(-6))}</span>
        </div>
        <div class="sticker-body">
          <div style="font-weight:900;">${escapeHtml(data?.deviceModel || data?.name || '')}</div>
          <div>${escapeHtml(data?.customerName || '')}</div>
          ${data?.issue ? `<div style="font-size:8.5px;">${escapeHtml(String(data.issue).slice(0, 32))}</div>` : ''}
        </div>
        <div class="sticker-footer">*${escapeHtml(safeId.slice(-6))}*</div>
      </div>
    `;
  }

  const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="UTF-8"><style>
    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@700;900&family=Libre+Barcode+39&display=swap');
    body { margin: 0; padding: 8px; background: #fff; color: #000; font-family: 'Cairo', sans-serif; }
    ${customStyles}
  </style></head><body>${content}</body></html>`;

  const winAny = window as any;
  if (winAny.AndroidNativeBridge && typeof winAny.AndroidNativeBridge.printHtml === 'function') {
    try {
      winAny.AndroidNativeBridge.printHtml(html, `Sticker #${safeId}`);
      return;
    } catch {}
  }

  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden;';
  document.body.appendChild(iframe);
  const idoc = iframe.contentWindow?.document;
  if (idoc) {
    idoc.open();
    idoc.write(html);
    idoc.close();
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => iframe.remove(), 2000);
      }
    }, 300);
  } else {
    iframe.remove();
  }
}

/**
 * Unified printReceipt service supporting BOTH:
 * 1) Standard signature: printReceipt(type, data, shopSettings?)
 * 2) Backward-compatible 1-arg payload object: printReceipt(receiptPayload)
 */
export const printReceipt = async (
  typeOrPayload: PrintReceiptType | Record<string, any>,
  rawData?: any,
  shopSettings?: any
) => {
  try {
    let type: PrintReceiptType;
    let data: any;
    let passedSettings = shopSettings;

    if (typeof typeOrPayload === 'object' && typeOrPayload !== null) {
      data = typeOrPayload;
      type = (typeOrPayload.type as PrintReceiptType) || 'sale';
      passedSettings = passedSettings || typeOrPayload.shopProfile || typeOrPayload.shopSettings;
    } else {
      type = typeOrPayload;
      data = rawData || {};
    }

    const ownerId = data?.ownerId || data?.storeId || '';
    let settings = passedSettings;

    if (!settings && ownerId) {
      try {
        const settingsSnap = await getDoc(doc(db, 'settings', ownerId));
        if (settingsSnap.exists()) {
          settings = settingsSnap.data();
        }
      } catch {
        // Fallback smoothly to cached active store identity
      }
    }

    const identity = resolveShopPrintConfig(settings || undefined);
    const cur = data?.currency || identity.currency || 'ر.ي';

    // Keep specialized barcode/QR sticker printing intact
    if (type === 'phone_sticker') {
      printPhoneStickerOverlay(data, settings || identity);
      return;
    }

    // Build structured BilingualDocumentPayload per document type
    let payload: BilingualDocumentPayload;

    if (type === 'maintenance') {
      const isSoftware = data?.orderType === 'software';
      const partsList = Array.isArray(data?.sparePartsUsed)
        ? data.sparePartsUsed.map((p: any) => p?.name || String(p)).filter(Boolean).join('، ')
        : '';
      const totalCost = Number(data?.cost ?? data?.estimatedCost ?? data?.totalAmount ?? 0);
      const paid = Number(data?.paidAmount ?? data?.deposit ?? 0);
      const remaining = Math.max(0, totalCost - paid);

      payload = {
        category: 'maintenance',
        titleAr: isSoftware ? 'سند استلام برمجة وسوفتوير' : 'سند استلام وكرت صيانة',
        titleEn: isSoftware ? 'SOFTWARE SERVICE TICKET' : 'MAINTENANCE & REPAIR TICKET',
        documentNumber: String(data?.ticketNumber || data?.id || '').slice(-8) || 'MNT',
        dateText: formatDateValue(data?.createdAt || data?.date),
        statusBadgeAr: data?.status || 'قيد الاستلام',
        partyTitleAr: 'صاحب الجهاز',
        partyName: data?.customerName || 'عميل صيانة',
        partyPhone: data?.customerPhone || data?.phone,
        issuerName: data?.technicianName || data?.cashierName,
        meta: [
          {
            labelAr: 'الجهاز والموديل',
            labelEn: 'Device',
            value: [data?.deviceBrand, data?.deviceModel, data?.deviceType].filter(Boolean).join(' ') || '—'
          },
          { labelAr: 'العطل / الخدمة المطلوبة', labelEn: 'Issue', value: data?.issue || data?.problem || 'فحص وصيانة' },
          ...(data?.imei || data?.serialNumber
            ? [{ labelAr: 'الرقم التسلسلي / IMEI', labelEn: 'IMEI/Serial', value: String(data.imei || data.serialNumber) }]
            : []),
          ...(data?.lockPattern
            ? [{ labelAr: 'رمز / نقش القفل', labelEn: 'Passcode', value: String(data.lockPattern) }]
            : []),
          ...(partsList ? [{ labelAr: 'قطع الغيار', labelEn: 'Spare Parts', value: partsList }] : []),
          ...(data?.warrantyPeriod
            ? [{ labelAr: 'فترة الضمان', labelEn: 'Warranty', value: String(data.warrantyPeriod) }]
            : [])
        ],
        summaryRows: [
          { labelAr: 'التكلفة الإجمالية', labelEn: 'Total Cost', value: `${totalCost.toLocaleString('en-US')} ${cur}` },
          { labelAr: 'المدفوع مقدماً', labelEn: 'Advance Paid', value: `${paid.toLocaleString('en-US')} ${cur}`, tone: 'positive' },
          { labelAr: 'المتبقي عند الاستلام', labelEn: 'Balance Due', value: `${remaining.toLocaleString('en-US')} ${cur}`, highlight: true }
        ],
        notes: data?.notes || 'يرجى إحضار هذا الإيصال عند استلام الجهاز.'
      };
    } else if (type === 'customer_debt') {
      const debtAmt = Number(data?.debt ?? data?.totalDebt ?? data?.balance ?? 0);
      payload = {
        category: 'reports',
        titleAr: 'إشعار رصيد وكشف مديونية عميل',
        titleEn: 'CUSTOMER ACCOUNT & DEBT NOTICE',
        documentNumber: String(data?.id || Date.now()).slice(-6),
        dateText: formatDateValue(data?.date),
        partyTitleAr: 'اسم العميل',
        partyName: data?.name || data?.customerName || 'عميل',
        partyPhone: data?.phone || data?.customerPhone,
        voucherAmount: debtAmt,
        voucherCurrency: cur,
        voucherReason: 'إجمالي الرصيد المستحق وفق السجلات المحاسبية المعتمدة بالمتجر',
        summaryRows: [
          {
            labelAr: 'إجمالي المديونية الحالية',
            labelEn: 'Total Outstanding Balance',
            value: `${debtAmt.toLocaleString('en-US')} ${cur}`,
            highlight: true
          }
        ],
        notes: data?.notes || 'يرجى مراجعة الحساب والتسوية في أقرب وقت ممكن.'
      };
    } else if (type === 'transaction_report') {
      const txs = Array.isArray(data?.transactions) ? data.transactions : [];
      const income = Number(data?.income || 0);
      const expense = Number(data?.expense || 0);
      const balance = Number(data?.balance ?? income - expense);
      payload = {
        category: 'reports',
        titleAr: 'تقرير حركة الصندوق والحسابات',
        titleEn: 'CASHBOX & TRANSACTIONS REPORT',
        dateText: formatDateValue(data?.date),
        columns: [
          { key: 'idx', labelAr: '#', width: '8%', align: 'center', isNumeric: true },
          { key: 'description', labelAr: 'البيان والوصف', labelEn: 'Description', width: '48%', align: 'right' },
          { key: 'kind', labelAr: 'النوع', labelEn: 'Type', width: '18%', align: 'center' },
          { key: 'amount', labelAr: 'المبلغ', labelEn: 'Amount', width: '26%', align: 'left', isNumeric: true }
        ],
        rows: txs.map((t: any, idx: number) => ({
          idx: idx + 1,
          description: t?.description || t?.notes || t?.category || 'حركة مالية',
          kind: t?.type === 'income' || t?.type === 'receipt' ? 'وارد (+)' : 'منصرف (-)',
          amount: `${Number(t?.amount || 0).toLocaleString('en-US')} ${t?.currency || cur}`
        })),
        summaryRows: [
          { labelAr: 'إجمالي الوارد', labelEn: 'Total Income', value: `${income.toLocaleString('en-US')} ${cur}`, tone: 'positive' },
          { labelAr: 'إجمالي المنصرف', labelEn: 'Total Expense', value: `${expense.toLocaleString('en-US')} ${cur}`, tone: 'negative' },
          { labelAr: 'الرصيد النهائي الصافي', labelEn: 'Net Balance', value: `${balance.toLocaleString('en-US')} ${cur}`, highlight: true }
        ]
      };
    } else if (type === 'user_registration') {
      const isUsedContract = data?.type === 'used_device_contract';
      payload = {
        category: isUsedContract ? 'sales' : 'reports',
        titleAr: isUsedContract ? 'عقد بيع / شراء جهاز مستعمل' : 'بطاقة وبيانات تسجيل حساب',
        titleEn: isUsedContract ? 'USED DEVICE CONTRACT' : 'ACCOUNT REGISTRATION CARD',
        documentNumber: String(data?.contractNumber || data?.id || Date.now()).slice(-8),
        dateText: formatDateValue(data?.date || data?.createdAt),
        partyTitleAr: isUsedContract ? 'الطرف الثاني' : 'صاحب الحساب',
        partyName: data?.customerName || data?.name || data?.shopName || 'المستخدم',
        partyPhone: data?.customerPhone || data?.phone,
        meta: Object.entries(data || {})
          .filter(
            ([k, v]) =>
              v !== null &&
              v !== undefined &&
              typeof v !== 'object' &&
              !['type', 'ownerId', 'storeId', 'password', 'id'].includes(k) &&
              String(v).trim() !== ''
          )
          .slice(0, 10)
          .map(([k, v]) => ({ labelAr: k, value: String(v) })),
        notes: data?.notes || data?.terms
      };
    } else if (
      type === 'return' ||
      type === 'receipt_voucher' ||
      type === 'payment_voucher' ||
      type === 'commission_voucher' ||
      type === 'salary_voucher'
    ) {
      const categoryMap: Record<string, { cat: DocumentTemplateCategory; titleAr: string; titleEn: string }> = {
        return: { cat: 'returns', titleAr: 'فاتورة مرتجع واسترداد', titleEn: 'RETURN & REFUND INVOICE' },
        receipt_voucher: { cat: 'receipt_voucher', titleAr: 'سند قبض مالي', titleEn: 'RECEIPT VOUCHER' },
        payment_voucher: { cat: 'payment_voucher', titleAr: 'سند صرف وخرج مالي', titleEn: 'PAYMENT VOUCHER' },
        commission_voucher: { cat: 'commission_voucher', titleAr: 'سند صرف عمولة ونسبة', titleEn: 'COMMISSION VOUCHER' },
        salary_voucher: { cat: 'salary_voucher', titleAr: 'سند صرف راتب ومعاش', titleEn: 'SALARY VOUCHER' }
      };
      const metaInfo = categoryMap[type];
      const items = Array.isArray(data?.items) ? data.items : [];
      const total = Number(data?.totalAmount ?? data?.amount ?? data?.total ?? 0);
      const paid = Number(data?.paidAmount ?? total);
      const remaining = Number(data?.remainingAmount ?? Math.max(0, total - paid));

      payload = {
        category: metaInfo.cat,
        titleAr: data?.title || metaInfo.titleAr,
        titleEn: metaInfo.titleEn,
        documentNumber: String(data?.invoiceNumber || data?.voucherNo || data?.id || '').slice(-10) || 'VCH',
        dateText: formatDateValue(data?.date || data?.createdAt),
        partyTitleAr: 'العميل / المستفيد',
        partyName: data?.customerName || data?.beneficiaryName || data?.employeeName || 'الطرف المستفيد',
        partyPhone: data?.recipientPhone || data?.customerPhone || data?.phone,
        issuerName: data?.cashierName || data?.issuerName,
        voucherAmount: items.length === 0 ? total : undefined,
        voucherCurrency: cur,
        voucherPaymentMethod: data?.paymentMethod,
        voucherReason: data?.notes || data?.reason,
        columns:
          items.length > 0
            ? [
                { key: 'idx', labelAr: '#', width: '8%', align: 'center', isNumeric: true },
                { key: 'name', labelAr: 'الصنف / البيان', labelEn: 'Item', width: '44%', align: 'right' },
                { key: 'qty', labelAr: 'الكمية', labelEn: 'Qty', width: '12%', align: 'center', isNumeric: true },
                { key: 'price', labelAr: 'السعر', labelEn: 'Price', width: '18%', align: 'center', isNumeric: true },
                { key: 'total', labelAr: 'الإجمالي', labelEn: 'Total', width: '18%', align: 'left', isNumeric: true }
              ]
            : undefined,
        rows:
          items.length > 0
            ? items.map((it: any, idx: number) => ({
                idx: idx + 1,
                name: it?.name || it?.itemName || 'صنف',
                qty: Number(it?.quantity ?? it?.qty ?? 1),
                price: Number(it?.price ?? it?.unitPrice ?? 0),
                total: Number(it?.total ?? Number(it?.quantity ?? it?.qty ?? 1) * Number(it?.price ?? it?.unitPrice ?? 0))
              }))
            : undefined,
        summaryRows: [
          { labelAr: 'الإجمالي المعتمد', labelEn: 'Total Amount', value: `${total.toLocaleString('en-US')} ${cur}`, highlight: true },
          ...(paid !== total
            ? [{ labelAr: 'المدفوع', labelEn: 'Paid', value: `${paid.toLocaleString('en-US')} ${cur}`, tone: 'positive' as const }]
            : []),
          ...(remaining > 0
            ? [{ labelAr: 'المتبقي', labelEn: 'Remaining', value: `${remaining.toLocaleString('en-US')} ${cur}`, tone: 'negative' as const }]
            : [])
        ],
        notes: data?.notes
      };
    } else {
      // Default: 'sale'
      const items = Array.isArray(data?.items)
        ? data.items
        : data?.itemName
          ? [{ name: data.itemName, quantity: data.quantity || 1, price: data.unitPrice || data.total || 0, total: data.total || 0 }]
          : [];
      const subtotal = Number(
        data?.subtotal ??
          items.reduce(
            (sum: number, it: any) =>
              sum + Number(it?.total ?? Number(it?.quantity ?? it?.qty ?? 1) * Number(it?.price ?? it?.unitPrice ?? 0)),
            0
          )
      );
      const discount = Number(data?.discount || 0);
      const total = Number(data?.totalAmount ?? data?.total ?? Math.max(0, subtotal - discount));
      const paid = Number(data?.paidAmount ?? (data?.paymentMethod === 'آجل' || data?.paymentMethod === 'credit' ? 0 : total));
      const remaining = Number(data?.remainingAmount ?? Math.max(0, total - paid));

      const summaryRows: BilingualDocumentSummaryRow[] = [];
      if (discount > 0) {
        summaryRows.push({ labelAr: 'المجموع الفرعي', labelEn: 'Subtotal', value: `${subtotal.toLocaleString('en-US')} ${cur}` });
        summaryRows.push({ labelAr: 'الخصم', labelEn: 'Discount', value: `- ${discount.toLocaleString('en-US')} ${cur}`, tone: 'negative' });
      }
      summaryRows.push({
        labelAr: 'الإجمالي النهائي',
        labelEn: 'Grand Total',
        value: `${total.toLocaleString('en-US')} ${cur}`,
        highlight: true
      });
      if (paid !== total || remaining > 0) {
        summaryRows.push({ labelAr: 'المدفوع', labelEn: 'Paid', value: `${paid.toLocaleString('en-US')} ${cur}`, tone: 'positive' });
        if (remaining > 0) {
          summaryRows.push({ labelAr: 'المتبقي (آجل)', labelEn: 'Balance Due', value: `${remaining.toLocaleString('en-US')} ${cur}`, tone: 'negative' });
        }
      }

      payload = {
        category: 'sales',
        titleAr: data?.isWholesale ? 'فاتورة مبيعات جملة' : 'فاتورة مبيعات',
        titleEn: data?.isWholesale ? 'WHOLESALE INVOICE' : 'SALES INVOICE',
        documentNumber: String(data?.invoiceNumber || data?.id || Date.now()).slice(-10),
        dateText: formatDateValue(data?.createdAt || data?.date),
        statusBadgeAr: remaining > 0 ? 'آجل / جزئي' : 'مدفوعة',
        statusBadgeEn: remaining > 0 ? 'CREDIT' : 'PAID',
        partyTitleAr: 'العميل',
        partyName: data?.customerName || 'عميل نقدي',
        partyPhone: data?.customerPhone || data?.phone,
        issuerName: data?.cashierName || data?.sellerName,
        meta: data?.paymentMethod
          ? [{ labelAr: 'طريقة الدفع', labelEn: 'Payment Method', value: String(data.paymentMethod) }]
          : [],
        columns: [
          { key: 'idx', labelAr: '#', width: '8%', align: 'center', isNumeric: true },
          { key: 'name', labelAr: 'الصنف', labelEn: 'Item', width: '44%', align: 'right' },
          { key: 'qty', labelAr: 'الكمية', labelEn: 'Qty', width: '12%', align: 'center', isNumeric: true },
          { key: 'price', labelAr: 'السعر', labelEn: 'Price', width: '18%', align: 'center', isNumeric: true },
          { key: 'total', labelAr: 'الإجمالي', labelEn: 'Total', width: '18%', align: 'left', isNumeric: true }
        ],
        rows: items.map((it: any, idx: number) => ({
          idx: idx + 1,
          name: it?.imei ? `${it?.name || it?.itemName || 'صنف'} (IMEI: ${it.imei})` : it?.name || it?.itemName || 'صنف',
          qty: Number(it?.quantity ?? it?.qty ?? 1),
          price: Number(it?.price ?? it?.unitPrice ?? 0),
          total: Number(it?.total ?? Number(it?.quantity ?? it?.qty ?? 1) * Number(it?.price ?? it?.unitPrice ?? 0))
        })),
        summaryRows,
        notes: data?.notes
      };
    }

    openUnifiedPrintPreview(payload, { identity });
  } catch (error) {
    console.error('Error in printReceipt:', error);
  }
};

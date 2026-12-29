import {
  BilingualDocumentPayload,
  BilingualDocumentSummaryRow,
  DocumentTemplateCategory,
  openUnifiedPrintPreview,
  resolveShopPrintConfig
} from '../services/printTemplatesEngine';

export interface VoucherPrintItem {
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
  imei?: string;
}

export interface VoucherPrintSharePayload {
  voucherNo?: string;
  title: string;
  subtitle?: string;
  voucherType?: string;
  date?: string;
  storeName?: string;
  storePhone?: string;
  storeAddress?: string;
  partyLabel?: string;
  partyName?: string;
  partyPhone?: string;
  items?: VoucherPrintItem[];
  fields?: Array<{ label: string; value: string | number }>;
  subtotal?: number;
  discount?: number;
  totalAmount?: number;
  paidAmount?: number;
  remainingAmount?: number;
  currency?: string;
  paymentMethod?: string;
  notes?: string;
  statusBadge?: string;
  footerNote?: string;
}

function inferCategoryFromVoucher(payload: VoucherPrintSharePayload): {
  category: DocumentTemplateCategory;
  titleEn: string;
} {
  const hint = `${payload.voucherType || ''} ${payload.title || ''}`.toLowerCase();

  if (hint.includes('salary') || hint.includes('payroll') || hint.includes('راتب') || hint.includes('معاش')) {
    return { category: 'salary_voucher', titleEn: 'SALARY & PAYROLL VOUCHER' };
  }
  if (hint.includes('commission') || hint.includes('عمول') || hint.includes('نسب')) {
    return { category: 'commission_voucher', titleEn: 'COMMISSION VOUCHER' };
  }
  if (hint.includes('return') || hint.includes('refund') || hint.includes('مرتجع') || hint.includes('استرجاع')) {
    return { category: 'returns', titleEn: 'RETURN & REFUND INVOICE' };
  }
  if (hint.includes('maint') || hint.includes('repair') || hint.includes('صيان') || hint.includes('ورشة')) {
    return { category: 'maintenance', titleEn: 'MAINTENANCE TICKET' };
  }
  if (
    hint.includes('receipt') ||
    hint.includes('قبض') ||
    hint.includes('تحصيل') ||
    hint.includes('تسديد')
  ) {
    return { category: 'receipt_voucher', titleEn: 'RECEIPT VOUCHER' };
  }
  if (
    hint.includes('payment') ||
    hint.includes('expense') ||
    hint.includes('صرف') ||
    hint.includes('خرج') ||
    hint.includes('مصروف')
  ) {
    return { category: 'payment_voucher', titleEn: 'PAYMENT & EXPENSE VOUCHER' };
  }
  if (hint.includes('report') || hint.includes('statement') || hint.includes('كشف') || hint.includes('تقرير')) {
    return { category: 'reports', titleEn: 'FINANCIAL STATEMENT' };
  }
  return { category: 'sales', titleEn: 'SALES INVOICE / VOUCHER' };
}

/**
 * طباعة أي سند أو فاتورة فورية عبر محرك القوالب الموحد ثنائي اللغة (عربي / إنجليزي + شعار المحل + مقاسات الورق)
 */
export function printVoucherReceipt(payload: VoucherPrintSharePayload): void {
  const voucherNo = payload.voucherNo || `SND-${Math.floor(10000 + Math.random() * 90000)}`;
  const dateStr =
    payload.date ||
    new Date().toLocaleString('ar-EG', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });

  const identity = resolveShopPrintConfig({
    shopName: payload.storeName || undefined,
    shopPhone: payload.storePhone || undefined,
    shopAddress: payload.storeAddress || undefined,
    currency: payload.currency || undefined,
    invoiceFooter: payload.footerNote || undefined
  });

  const currency = payload.currency || identity.currency || 'ر.ي';
  const { category, titleEn } = inferCategoryFromVoucher(payload);

  const meta = (payload.fields || [])
    .filter((f) => f.value !== undefined && f.value !== null && String(f.value).trim() !== '')
    .map((f) => ({
      labelAr: f.label,
      value: String(f.value)
    }));

  if (payload.paymentMethod) {
    meta.push({
      labelAr: 'طريقة الدفع',
      labelEn: 'Payment Method',
      value: payload.paymentMethod
    });
  }

  const hasItems = Boolean(payload.items && payload.items.length > 0);
  const summaryRows: BilingualDocumentSummaryRow[] = [];

  if (payload.subtotal !== undefined && payload.discount && payload.discount > 0) {
    summaryRows.push({
      labelAr: 'المجموع قبل الخصم',
      labelEn: 'Subtotal',
      value: `${Number(payload.subtotal).toLocaleString('en-US')} ${currency}`
    });
    summaryRows.push({
      labelAr: 'الخصم الممنوح',
      labelEn: 'Discount',
      value: `- ${Number(payload.discount).toLocaleString('en-US')} ${currency}`,
      tone: 'negative'
    });
  }

  if (payload.totalAmount !== undefined) {
    summaryRows.push({
      labelAr: 'الإجمالي الصافي المعتمد',
      labelEn: 'Net Total',
      value: `${Number(payload.totalAmount).toLocaleString('en-US')} ${currency}`,
      highlight: true
    });
  }

  if (payload.paidAmount !== undefined) {
    summaryRows.push({
      labelAr: 'المبلغ المدفوع / المستلم',
      labelEn: 'Paid Amount',
      value: `${Number(payload.paidAmount).toLocaleString('en-US')} ${currency}`,
      tone: 'positive'
    });
  }

  if (payload.remainingAmount !== undefined && payload.remainingAmount > 0) {
    summaryRows.push({
      labelAr: 'المتبقي (ذمة / آجل)',
      labelEn: 'Remaining Balance',
      value: `${Number(payload.remainingAmount).toLocaleString('en-US')} ${currency}`,
      tone: 'negative'
    });
  }

  const isPureVoucher =
    !hasItems &&
    typeof payload.totalAmount === 'number' &&
    ['receipt_voucher', 'payment_voucher', 'commission_voucher', 'salary_voucher'].includes(category);

  const docPayload: BilingualDocumentPayload = {
    category,
    titleAr: payload.title,
    titleEn,
    documentNumber: voucherNo,
    dateText: dateStr,
    statusBadgeAr: payload.statusBadge,
    partyTitleAr: payload.partyLabel || 'العميل / المستفيد',
    partyName: payload.partyName,
    partyPhone: payload.partyPhone,
    meta,
    voucherAmount: isPureVoucher ? payload.totalAmount : undefined,
    voucherCurrency: currency,
    voucherPaymentMethod: isPureVoucher ? payload.paymentMethod : undefined,
    voucherReason: isPureVoucher ? payload.notes || payload.subtitle : undefined,
    columns: hasItems
      ? [
          { key: 'idx', labelAr: '#', width: '8%', align: 'center', isNumeric: true },
          { key: 'name', labelAr: 'الصنف / البيان', labelEn: 'Item', width: '44%', align: 'right' },
          { key: 'qty', labelAr: 'الكمية', labelEn: 'Qty', width: '12%', align: 'center', isNumeric: true },
          { key: 'price', labelAr: 'السعر', labelEn: 'Price', width: '18%', align: 'center', isNumeric: true },
          { key: 'total', labelAr: 'الإجمالي', labelEn: 'Total', width: '18%', align: 'left', isNumeric: true }
        ]
      : undefined,
    rows: hasItems
      ? payload.items!.map((it, idx) => ({
          idx: idx + 1,
          name: it.imei ? `${it.name} (IMEI: ${it.imei})` : it.name,
          qty: Number(it.quantity || 1),
          price: Number(it.unitPrice || 0),
          total: Number(it.total || it.quantity * it.unitPrice || 0)
        }))
      : undefined,
    summaryRows: summaryRows.length > 0 ? summaryRows : undefined,
    notes: payload.notes
  };

  openUnifiedPrintPreview(docPayload, { identity });
}

/**
 * بناء نص الفاتورة أو السند للإرسال عبر واتساب أو المشاركة المباشرة (ثنائي الترويسة)
 */
export function formatVoucherShareText(payload: VoucherPrintSharePayload): string {
  const voucherNo = payload.voucherNo || `SND-${Math.floor(10000 + Math.random() * 90000)}`;
  const dateStr =
    payload.date ||
    new Date().toLocaleString('ar-EG', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });

  const identity = resolveShopPrintConfig({
    shopName: payload.storeName || undefined,
    shopPhone: payload.storePhone || undefined,
    currency: payload.currency || undefined
  });

  const currency = payload.currency || identity.currency || 'ر.ي';

  const lines: string[] = [];
  lines.push(`*${identity.shopName}*`);
  if (identity.shopNameEn && identity.shopNameEn !== identity.shopName) {
    lines.push(identity.shopNameEn);
  }
  if (identity.shopPhone) {
    lines.push(`هاتف المتجر: ${identity.shopPhone}`);
  }
  lines.push(`━━━━━━━━━━━━━━━━━━`);
  lines.push(`*${payload.title}* (#${voucherNo})`);
  if (payload.statusBadge) {
    lines.push(`الحالة: *${payload.statusBadge}*`);
  }
  lines.push(`التاريخ: ${dateStr}`);
  lines.push(`──────────────────`);

  if (payload.partyName) {
    lines.push(`${payload.partyLabel || 'العميل / الطرف'}: *${payload.partyName}*`);
    if (payload.partyPhone) {
      lines.push(`الهاتف: ${payload.partyPhone}`);
    }
  }

  if (payload.items && payload.items.length > 0) {
    lines.push(`*الأصناف (${payload.items.length}):*`);
    payload.items.forEach((it, idx) => {
      lines.push(
        `${idx + 1}. *${it.name}* — الكمية: ${it.quantity} × ${Number(it.unitPrice).toLocaleString('en-US')} = *${Number(
          it.total || it.quantity * it.unitPrice
        ).toLocaleString('en-US')} ${currency}*${it.imei ? ` (IMEI: ${it.imei})` : ''}`
      );
    });
    lines.push(`──────────────────`);
  }

  if (payload.fields && payload.fields.length > 0) {
    payload.fields.forEach((f) => {
      if (f.value !== undefined && f.value !== null && String(f.value).trim() !== '') {
        lines.push(`• ${f.label}: *${f.value}*`);
      }
    });
  }

  if (payload.totalAmount !== undefined) {
    if (payload.discount && payload.discount > 0) {
      lines.push(
        `المجموع: ${Number(payload.subtotal || payload.totalAmount + payload.discount).toLocaleString('en-US')} ${currency}`
      );
      lines.push(`الخصم: ${Number(payload.discount).toLocaleString('en-US')} ${currency}`);
    }
    lines.push(`*الإجمالي الصافي: ${Number(payload.totalAmount).toLocaleString('en-US')} ${currency}*`);
    if (payload.paidAmount !== undefined) {
      lines.push(`المدفوع: ${Number(payload.paidAmount).toLocaleString('en-US')} ${currency}`);
    }
    if (payload.remainingAmount !== undefined && payload.remainingAmount > 0) {
      lines.push(`المتبقي: *${Number(payload.remainingAmount).toLocaleString('en-US')} ${currency}*`);
    }
    if (payload.paymentMethod) {
      lines.push(`طريقة الدفع: ${payload.paymentMethod}`);
    }
  }

  if (payload.notes) {
    lines.push(`البيان: ${payload.notes}`);
  }

  lines.push(`──────────────────`);
  lines.push(payload.footerNote || identity.invoiceFooter || 'شكراً لتعاملكم معنا');

  return lines.join('\n');
}

/**
 * إرسال ومشاركة الفاتورة أو السند عبر واتساب أو مشاركة النظام أو النسخ للحافظة (بدون window.open)
 */
export async function shareVoucherReceipt(
  payload: VoucherPrintSharePayload,
  mode: 'whatsapp' | 'native' | 'copy' = 'whatsapp'
): Promise<{ ok: boolean; message: string }> {
  const text = formatVoucherShareText(payload);

  if (mode === 'copy') {
    try {
      await navigator.clipboard.writeText(text);
      return { ok: true, message: 'تم نسخ تفاصيل الفاتورة/السند إلى الحافظة لإرسالها' };
    } catch {
      return { ok: false, message: 'تعذر النسخ التلقائي للحافظة' };
    }
  }

  if (mode === 'native' && typeof navigator !== 'undefined' && (navigator as any).share) {
    try {
      await (navigator as any).share({
        title: payload.title,
        text
      });
      return { ok: true, message: 'تمت مشاركة السند بنجاح' };
    } catch {
      // fallback to whatsapp or copy
    }
  }

  const cleanPhone = (payload.partyPhone || '').replace(/[^\d]/g, '');
  const formattedPhone =
    cleanPhone.length === 9 && cleanPhone.startsWith('7') ? `967${cleanPhone}` : cleanPhone;

  const waUrl = formattedPhone
    ? `https://wa.me/${formattedPhone}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;

  try {
    await navigator.clipboard.writeText(text).catch(() => {});
    const a = document.createElement('a');
    a.href = waUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return { ok: true, message: 'تم تجهيز ونسخ السند وفتح الإرسال الفوري' };
  } catch {
    return { ok: true, message: 'تم نسخ نص السند للحافظة' };
  }
}

/**
 * استخراج بيانات أي سند مفتوح في النافذة الحالية تلقائياً للطباعة أو الإرسال السريع
 */
export function extractVoucherFromContainer(
  container: HTMLElement | null,
  title: string,
  voucherNo?: string
): VoucherPrintSharePayload {
  const fields: Array<{ label: string; value: string }> = [];
  if (container) {
    const labels = container.querySelectorAll('label');
    labels.forEach((lbl) => {
      const labelText = (lbl.textContent || '').replace(/[:*]/g, '').trim();
      if (!labelText) return;
      const parent = lbl.parentElement;
      if (!parent) return;
      const input = parent.querySelector('input, select, textarea') as
        | HTMLInputElement
        | HTMLSelectElement
        | HTMLTextAreaElement
        | null;
      if (input && input.value && input.type !== 'password' && input.type !== 'file') {
        let displayVal = input.value;
        if (input.tagName === 'SELECT') {
          const sel = input as HTMLSelectElement;
          displayVal = sel.options[sel.selectedIndex]?.text || input.value;
        }
        if (displayVal && !displayVal.startsWith('--')) {
          fields.push({ label: labelText, value: displayVal });
        }
      }
    });
  }

  return {
    voucherNo,
    title,
    fields: fields.length > 0 ? fields : [{ label: 'حالة السند', value: 'سند فوري معتمد' }]
  };
}

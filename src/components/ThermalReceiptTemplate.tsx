import React from 'react';
import QRCode from 'qrcode';

export type ReceiptType = 
  | 'sale' 
  | 'maintenance' 
  | 'return' 
  | 'debt' 
  | 'payment_voucher' 
  | 'customer_debt'
  | 'phone_sticker';

export interface ReceiptItem {
  id?: string;
  name: string;
  nameEn?: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  discount?: number;
  category?: string;
  warranty?: string;
  imei?: string;
  notes?: string;
  details?: string;
  color?: string;
}

export interface ShopReceiptProfile {
  shopName: string;
  shopNameEn?: string;
  shopAddress: string;
  shopAddressEn?: string;
  shopPhone: string;
  shopPhone2?: string;
  shopLogo?: string;
  taxNumber?: string;
  commercialRecord?: string;
  currency?: string;
  returnPolicyDays?: number;
  warrantyTerms?: string;
  customFooterNote?: string;
}

export interface ThermalReceiptProps {
  type: ReceiptType;
  invoiceNumber: string;
  date: string;
  time?: string;
  cashierName?: string;
  customerName?: string;
  customerPhone?: string;
  items: ReceiptItem[];
  subtotal: number;
  taxAmount?: number;
  discountAmount?: number;
  totalAmount: number;
  paidAmount?: number;
  remainingAmount?: number;
  paymentMethod?: 'cash' | 'card' | 'transfer' | 'debt' | 'mixed';
  paperSize?: '80mm' | '58mm';
  notes?: string;
  qrPayload?: string;
  shopProfile?: Partial<ShopReceiptProfile>;
  // Maintenance specific
  deviceModel?: string;
  deviceImei?: string;
  deviceFault?: string;
  deviceCost?: number;
  isDelivered?: boolean;
}

const DEFAULT_SHOP_PROFILE: ShopReceiptProfile = {
  shopName: 'JAM System Pro - المتجر المعتمد',
  shopNameEn: 'JAM System Pro Authorized Store',
  shopAddress: 'صنعاء - الجمهورية اليمنية',
  shopAddressEn: 'Sanaa - Republic of Yemen',
  shopPhone: '772315106',
  shopLogo: '/assets/icons/merchant-icon.svg',
  taxNumber: '1004829104',
  commercialRecord: 'CR-920184',
  currency: 'ريال',
  returnPolicyDays: 3,
  warrantyTerms: 'الضمان يسري فقط ضد العيوب المصنعية بشرط سلامة الملصق الأمني وعدم تعرض الجهاز للسوائل أو الكسر.',
  customFooterNote: 'شكراً لتعاملكم معنا | Thank you for your business'
};

export const getReceiptTypeBilingual = (type: ReceiptType): { ar: string; en: string; code: string } => {
  switch (type) {
    case 'sale':
      return { ar: 'فاتورة مبيعات ضريبية', en: 'TAX SALES INVOICE', code: 'INV' };
    case 'maintenance':
      return { ar: 'سند استلام وصيانة جهاز', en: 'MAINTENANCE RECEIPT & VOUCHER', code: 'MNT' };
    case 'return':
      return { ar: 'إشعار مرتجع واسترداد مالي', en: 'CREDIT NOTE / RETURN VOUCHER', code: 'RTN' };
    case 'debt':
    case 'customer_debt':
      return { ar: 'سند قيد ذمة وحساب آجل', en: 'CREDIT ACCOUNT VOUCHER', code: 'DBT' };
    case 'payment_voucher':
      return { ar: 'سند قبض ودفع مالي', en: 'PAYMENT RECEIPT', code: 'PAY' };
    case 'phone_sticker':
      return { ar: 'ملصق فحص وتعريف الجهاز', en: 'DEVICE INSPECTION TAG', code: 'TAG' };
    default:
      return { ar: 'فاتورة رسمية', en: 'OFFICIAL RECEIPT', code: 'DOC' };
  }
};

/**
 * Generate a complete, self-contained HTML document for 80mm or 58mm thermal receipts
 * Used by printService for silent background print, ESC/POS, and WebView print
 */
export function generateThermalReceiptHtml(props: ThermalReceiptProps): string {
  const shop = { ...DEFAULT_SHOP_PROFILE, ...(props.shopProfile || {}) };
  const size = props.paperSize || '80mm';
  const widthMm = size === '58mm' ? 48 : 72; // Printable width
  const { ar: typeAr, en: typeEn } = getReceiptTypeBilingual(props.type);
  const currency = shop.currency || 'ريال';
  const paid = props.paidAmount !== undefined ? props.paidAmount : props.totalAmount;
  const remaining = props.remainingAmount !== undefined ? props.remainingAmount : Math.max(0, props.totalAmount - paid);

  // ZATCA / Quick Scan data
  const qrData = props.qrPayload || `JAM|${shop.shopName}|INV:${props.invoiceNumber}|DATE:${props.date}|TOT:${props.totalAmount}|TAX:${props.taxAmount || 0}`;
  
  // Format numbers nicely
  const fmt = (n?: number) => (n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  return `
<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8" />
  <title>${typeAr} - ${props.invoiceNumber}</title>
  <style>
    @page {
      margin: 0;
      size: ${size} auto;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    body {
      margin: 0;
      padding: ${size === '58mm' ? '3mm 2mm' : '4mm 3mm'};
      background: #ffffff;
      color: #000000;
      font-family: 'Courier New', Courier, monospace, 'Tajawal', sans-serif;
      font-size: ${size === '58mm' ? '10px' : '11.5px'};
      line-height: 1.25;
      width: ${widthMm}mm;
      max-width: 100%;
      margin: 0 auto;
    }
    .header {
      text-align: center;
      margin-bottom: 6px;
      border-bottom: 1.5px dashed #000;
      padding-bottom: 6px;
    }
    .logo {
      max-width: ${size === '58mm' ? '32mm' : '42mm'};
      max-height: 20mm;
      object-fit: contain;
      margin: 0 auto 4px auto;
      display: block;
      filter: grayscale(100%) contrast(150%);
    }
    .shop-title {
      font-size: ${size === '58mm' ? '13px' : '15px'};
      font-weight: 900;
      margin: 2px 0;
      letter-spacing: -0.3px;
    }
    .shop-title-en {
      font-size: ${size === '58mm' ? '9px' : '10.5px'};
      font-weight: bold;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin: 0 0 3px 0;
    }
    .shop-meta {
      font-size: ${size === '58mm' ? '8.5px' : '9.5px'};
      margin: 1px 0;
    }
    .badge-type {
      display: block;
      margin: 6px auto;
      padding: 3px 0;
      border-top: 1px solid #000;
      border-bottom: 1px solid #000;
      text-align: center;
      font-weight: 900;
      font-size: ${size === '58mm' ? '11px' : '12.5px'};
    }
    .badge-type-en {
      font-size: 8px;
      letter-spacing: 1px;
      font-weight: bold;
      display: block;
    }
    .meta-table {
      width: 100%;
      margin: 4px 0 6px 0;
      border-collapse: collapse;
      font-size: ${size === '58mm' ? '9px' : '10px'};
    }
    .meta-table td {
      padding: 1.5px 0;
      vertical-align: top;
    }
    .meta-label {
      color: #000;
      font-weight: bold;
      width: 42%;
    }
    .meta-value {
      text-align: left;
      direction: ltr;
      font-weight: 800;
    }
    /* Items Table */
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin: 6px 0;
      border-top: 1px solid #000;
      border-bottom: 1px solid #000;
      font-size: ${size === '58mm' ? '9px' : '10.5px'};
    }
    .items-table th {
      border-bottom: 1px dashed #000;
      padding: 3px 1px;
      font-weight: 900;
      text-align: right;
    }
    .items-table th.center { text-align: center; }
    .items-table th.left { text-align: left; }
    .items-table td {
      padding: 3px 1px;
      vertical-align: top;
      border-bottom: 0.5px dotted #ccc;
    }
    .item-name {
      font-weight: bold;
      word-break: break-word;
    }
    .item-sub {
      font-size: 8px;
      color: #333;
      display: block;
    }
    /* Totals Summary */
    .totals-area {
      width: 100%;
      margin-top: 4px;
      font-size: ${size === '58mm' ? '9.5px' : '11px'};
    }
    .total-row {
      display: flex;
      justify-content: space-between;
      padding: 1.5px 0;
    }
    .total-row.grand {
      font-size: ${size === '58mm' ? '13px' : '14.5px'};
      font-weight: 900;
      border-top: 1.5px double #000;
      border-bottom: 1.5px double #000;
      padding: 4px 0;
      margin: 3px 0;
    }
    .total-row.highlight {
      font-weight: bold;
      background: #f0f0f0;
      padding: 2px 4px;
      border-radius: 2px;
    }
    /* QR and Barcode */
    .qr-section {
      text-align: center;
      margin: 8px 0 4px 0;
      padding-top: 6px;
      border-top: 1px dashed #000;
    }
    .qr-img {
      width: ${size === '58mm' ? '28mm' : '34mm'};
      height: ${size === '58mm' ? '28mm' : '34mm'};
      margin: 0 auto;
      display: block;
    }
    .barcode-display {
      font-family: 'Libre Barcode 39', monospace, 'Courier New';
      font-size: 22px;
      letter-spacing: 2px;
      margin: 3px 0;
      text-align: center;
    }
    .policy-box {
      font-size: ${size === '58mm' ? '7.5px' : '8.5px'};
      text-align: center;
      line-height: 1.3;
      margin-top: 6px;
      padding: 4px;
      border: 1px dashed #666;
    }
    .footer-stamp {
      text-align: center;
      font-size: ${size === '58mm' ? '8px' : '9px'};
      margin-top: 6px;
      font-weight: bold;
    }
    @media print {
      body { width: ${widthMm}mm; padding: 0; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <!-- Header -->
  <div class="header">
    ${shop.shopLogo ? `<img src="${shop.shopLogo}" class="logo" alt="Logo" onerror="this.style.display='none'" />` : ''}
    <div class="shop-title">${shop.shopName}</div>
    ${shop.shopNameEn ? `<div class="shop-title-en">${shop.shopNameEn}</div>` : ''}
    <div class="shop-meta">${shop.shopAddress}</div>
    <div class="shop-meta">هاتف / Tel: <span dir="ltr">${shop.shopPhone}${shop.shopPhone2 ? ' - ' + shop.shopPhone2 : ''}</span></div>
    ${shop.taxNumber ? `<div class="shop-meta">الرقم الضريبي / Tax No: <span dir="ltr">${shop.taxNumber}</span></div>` : ''}
    ${shop.commercialRecord ? `<div class="shop-meta">السجل التجاري / CR: <span dir="ltr">${shop.commercialRecord}</span></div>` : ''}

    <div class="badge-type">
      ${typeAr}
      <span class="badge-type-en">${typeEn}</span>
    </div>
  </div>

  <!-- Meta details -->
  <table class="meta-table">
    <tr>
      <td class="meta-label">رقم الفاتورة / No:</td>
      <td class="meta-value">${props.invoiceNumber}</td>
    </tr>
    <tr>
      <td class="meta-label">التاريخ / Date:</td>
      <td class="meta-value">${props.date} ${props.time || ''}</td>
    </tr>
    ${props.cashierName ? `
    <tr>
      <td class="meta-label">الموظف / Cashier:</td>
      <td class="meta-value">${props.cashierName}</td>
    </tr>
    ` : ''}
    ${props.customerName ? `
    <tr>
      <td class="meta-label">العميل / Client:</td>
      <td class="meta-value">${props.customerName}</td>
    </tr>
    ` : ''}
    ${props.customerPhone ? `
    <tr>
      <td class="meta-label">الهاتف / Phone:</td>
      <td class="meta-value">${props.customerPhone}</td>
    </tr>
    ` : ''}
    ${props.paymentMethod ? `
    <tr>
      <td class="meta-label">طريقة الدفع / Method:</td>
      <td class="meta-value">${props.paymentMethod === 'cash' ? 'نقداً / Cash' : props.paymentMethod === 'card' ? 'شبكة / Card' : props.paymentMethod === 'transfer' ? 'حوالة / Transfer' : 'آجل / Debt'}</td>
    </tr>
    ` : ''}
  </table>

  <!-- Maintenance specifics if applicable -->
  ${props.type === 'maintenance' && props.deviceModel ? `
  <div style="border: 1px solid #000; padding: 4px; margin: 4px 0; font-size: 9.5px; background: #fafafa;">
    <div><strong>الجهاز / Model:</strong> ${props.deviceModel}</div>
    ${props.deviceImei ? `<div><strong>IMEI / S.N:</strong> <span dir="ltr">${props.deviceImei}</span></div>` : ''}
    ${props.deviceFault ? `<div><strong>العطل / Fault:</strong> ${props.deviceFault}</div>` : ''}
    <div><strong>الحالة / Status:</strong> ${props.isDelivered ? 'تم التسليم / Delivered' : 'تحت الصيانة / Under Service'}</div>
  </div>
  ` : ''}

  <!-- Items Table (Unified 5-Column Standard) -->
  ${props.items && props.items.length > 0 ? `
  <table class="items-table">
    <thead>
      <tr>
        <th style="width: ${size === '58mm' ? '32%' : '34%'};">اسم الصنف</th>
        <th class="center" style="width: 11%;">الكمية</th>
        <th class="center" style="width: 18%;">سعر الحبة</th>
        <th class="center" style="width: 19%;">السعر الإجمالي</th>
        <th class="left" style="width: ${size === '58mm' ? '20%' : '18%'};">ملاحظات</th>
      </tr>
    </thead>
    <tbody>
      ${props.items.map(item => {
        const itemRemark = [item.notes, item.details, item.color, item.warranty ? `ضمان: ${item.warranty}` : '', item.imei ? `IMEI: ${item.imei}` : ''].filter(Boolean).join(' | ') || '-';
        return `
        <tr>
          <td>
            <span class="item-name">${item.name}</span>
          </td>
          <td class="center" style="font-weight: bold;">${item.quantity}</td>
          <td class="center">${fmt(item.unitPrice)}</td>
          <td class="center" style="font-weight: bold;">${fmt(item.totalPrice)}</td>
          <td class="left" style="font-size: 8.5px; color: #222; word-break: break-word;">${itemRemark}</td>
        </tr>
      `;
      }).join('')}
    </tbody>
  </table>
  ` : ''}

  <!-- Totals Summary -->
  <div class="totals-area">
    <div class="total-row">
      <span>المجموع قبل الضريبة / Subtotal:</span>
      <span dir="ltr"><strong>${fmt(props.subtotal)}</strong> ${currency}</span>
    </div>
    ${props.discountAmount && props.discountAmount > 0 ? `
    <div class="total-row" style="color: #b91c1c;">
      <span>الخصم الممنوح / Discount:</span>
      <span dir="ltr"><strong>-${fmt(props.discountAmount)}</strong> ${currency}</span>
    </div>
    ` : ''}
    ${props.taxAmount && props.taxAmount > 0 ? `
    <div class="total-row">
      <span>ضريبة القيمة المضافة / VAT:</span>
      <span dir="ltr"><strong>+${fmt(props.taxAmount)}</strong> ${currency}</span>
    </div>
    ` : ''}
    <div class="total-row grand">
      <span>الإجمالي الكلي / NET TOTAL:</span>
      <span dir="ltr">${fmt(props.totalAmount)} ${currency}</span>
    </div>
    <div class="total-row highlight">
      <span>المدفوع / Paid:</span>
      <span dir="ltr"><strong>${fmt(paid)}</strong> ${currency}</span>
    </div>
    ${remaining > 0 ? `
    <div class="total-row" style="color: #c2410c; font-weight: bold;">
      <span>المتبقي آجل / Balance Due:</span>
      <span dir="ltr"><strong>${fmt(remaining)}</strong> ${currency}</span>
    </div>
    ` : ''}
  </div>

  <!-- Notes if available -->
  ${props.notes ? `
  <div style="font-size: 8.5px; margin: 4px 0; padding: 2px 0; border-top: 0.5px dashed #666;">
    <strong>ملاحظات / Notes:</strong> ${props.notes}
  </div>
  ` : ''}

  <!-- QR Code & Barcode Section -->
  <div class="qr-section">
    <img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(qrData)}" class="qr-img" alt="QR Code" />
    <div class="barcode-display">*${props.invoiceNumber}*</div>
    <div style="font-size: 8px; color: #555;">امسح للتحقق الرقمي من صحة الفاتورة</div>
  </div>

  <!-- Policy Box -->
  <div class="policy-box">
    ${shop.warrantyTerms ? `<div>${shop.warrantyTerms}</div>` : ''}
    <div style="margin-top: 2px; font-weight: bold;">
      فترة الاستبدال والاسترجاع: ${shop.returnPolicyDays} أيام من تاريخ الفاتورة مع إحضار هذا السند الأصلي.
    </div>
  </div>

  <!-- Footer -->
  <div class="footer-stamp">
    <div>${shop.customFooterNote || 'شكراً لتعاملكم معنا | Thank you'}</div>
    <div style="font-size: 7.5px; color: #444; margin-top: 3px;">
      نظام JAM System Pro لإدارة المبيعات والورشات | 772315106
    </div>
  </div>
</body>
</html>
  `.trim();
}

/**
 * Interactive React Component for live on-screen thermal receipt preview & print
 */
export const ThermalReceiptTemplate: React.FC<ThermalReceiptProps> = (props) => {
  const shop = { ...DEFAULT_SHOP_PROFILE, ...(props.shopProfile || {}) };
  const size = props.paperSize || '80mm';
  const { ar: typeAr, en: typeEn } = getReceiptTypeBilingual(props.type);
  const currency = shop.currency || 'ريال';
  const paid = props.paidAmount !== undefined ? props.paidAmount : props.totalAmount;
  const remaining = props.remainingAmount !== undefined ? props.remainingAmount : Math.max(0, props.totalAmount - paid);
  const qrData = props.qrPayload || `JAM|${shop.shopName}|INV:${props.invoiceNumber}|DATE:${props.date}|TOT:${props.totalAmount}`;
  const fmt = (n?: number) => (n || 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

  return (
    <div 
      className={`bg-white text-black font-mono shadow-xl border border-slate-300 rounded-sm mx-auto p-4 select-none ${
        size === '58mm' ? 'max-w-[280px] text-xs' : 'max-w-[360px] text-sm'
      }`}
      dir="rtl"
    >
      {/* Header */}
      <div className="text-center border-b-2 border-dashed border-black pb-3 mb-3">
        {shop.shopLogo && (
          <img 
            src={shop.shopLogo} 
            alt="Logo" 
            className="h-12 max-w-[120px] object-contain mx-auto mb-1 filter grayscale contrast-150"
            onError={(e) => { (e.target as HTMLElement).style.display = 'none'; }}
          />
        )}
        <h2 className="text-base font-black tracking-tight leading-tight">{shop.shopName}</h2>
        {shop.shopNameEn && (
          <p className="text-[10px] uppercase font-bold text-slate-700 tracking-wider mb-1">{shop.shopNameEn}</p>
        )}
        <p className="text-[11px] leading-tight text-slate-800">{shop.shopAddress}</p>
        <p className="text-[11px] font-bold text-black dir-ltr">
          هاتف: <span className="font-mono">{shop.shopPhone}</span>
        </p>
        {shop.taxNumber && (
          <p className="text-[10px] text-slate-700 font-mono">الرقم الضريبي: {shop.taxNumber}</p>
        )}

        <div className="mt-2.5 py-1 border-y border-black font-black text-center text-xs">
          {typeAr}
          <div className="text-[9px] uppercase tracking-wider font-bold text-slate-600 block">{typeEn}</div>
        </div>
      </div>

      {/* Meta Info */}
      <div className="space-y-1 text-xs border-b border-dashed border-slate-400 pb-2 mb-2">
        <div className="flex justify-between">
          <span className="font-bold text-slate-700">رقم السند:</span>
          <span className="font-mono font-bold">{props.invoiceNumber}</span>
        </div>
        <div className="flex justify-between">
          <span className="font-bold text-slate-700">التاريخ:</span>
          <span className="font-mono">{props.date} {props.time}</span>
        </div>
        {props.cashierName && (
          <div className="flex justify-between">
            <span className="font-bold text-slate-700">الكاشير:</span>
            <span>{props.cashierName}</span>
          </div>
        )}
        {props.customerName && (
          <div className="flex justify-between">
            <span className="font-bold text-slate-700">العميل:</span>
            <span className="font-bold">{props.customerName}</span>
          </div>
        )}
        {props.customerPhone && (
          <div className="flex justify-between">
            <span className="font-bold text-slate-700">الهاتف:</span>
            <span className="font-mono">{props.customerPhone}</span>
          </div>
        )}
      </div>

      {/* Items Table (Unified 5-Column Standard) */}
      {props.items && props.items.length > 0 && (
        <div className="border-b border-black mb-3 pb-2">
          <div className="grid grid-cols-12 font-black text-[10px] border-b border-black pb-1 mb-1 gap-0.5">
            <div className="col-span-4 text-right">اسم الصنف</div>
            <div className="col-span-1 text-center">الكمية</div>
            <div className="col-span-2 text-center">سعر الحبة</div>
            <div className="col-span-2 text-center">السعر الإجمالي</div>
            <div className="col-span-3 text-left">ملاحظات</div>
          </div>
          <div className="divide-y divide-dotted divide-slate-300">
            {props.items.map((item, idx) => {
              const itemRemark = [item.notes, item.details, item.color, item.warranty ? `ضمان: ${item.warranty}` : '', item.imei ? `IMEI: ${item.imei}` : ''].filter(Boolean).join(' | ') || '-';
              return (
                <div key={idx} className="grid grid-cols-12 py-1 text-[11px] items-center gap-0.5">
                  <div className="col-span-4 text-right pr-0.5">
                    <div className="font-bold leading-snug break-words">{item.name}</div>
                  </div>
                  <div className="col-span-1 text-center font-bold font-mono">{item.quantity}</div>
                  <div className="col-span-2 text-center font-mono">{fmt(item.unitPrice)}</div>
                  <div className="col-span-2 text-center font-black font-mono">{fmt(item.totalPrice)}</div>
                  <div className="col-span-3 text-left text-[9.5px] text-slate-600 break-words leading-tight">{itemRemark}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Totals Summary */}
      <div className="space-y-1 text-xs mb-3">
        <div className="flex justify-between">
          <span>المجموع:</span>
          <span className="font-mono font-bold">{fmt(props.subtotal)} {currency}</span>
        </div>
        {props.discountAmount && props.discountAmount > 0 && (
          <div className="flex justify-between text-red-600 font-bold">
            <span>الخصم:</span>
            <span className="font-mono">-{fmt(props.discountAmount)} {currency}</span>
          </div>
        )}
        {props.taxAmount && props.taxAmount > 0 && (
          <div className="flex justify-between">
            <span>الضريبة:</span>
            <span className="font-mono">+{fmt(props.taxAmount)} {currency}</span>
          </div>
        )}
        <div className="flex justify-between text-base font-black border-y-2 border-black py-1 my-1">
          <span>الإجمالي النهائي:</span>
          <span className="font-mono">{fmt(props.totalAmount)} {currency}</span>
        </div>
        <div className="flex justify-between font-bold bg-slate-100 p-1 rounded">
          <span>المدفوع:</span>
          <span className="font-mono">{fmt(paid)} {currency}</span>
        </div>
        {remaining > 0 && (
          <div className="flex justify-between font-bold text-amber-700">
            <span>المتبقي:</span>
            <span className="font-mono">{fmt(remaining)} {currency}</span>
          </div>
        )}
      </div>

      {/* QR Code */}
      <div className="text-center pt-2 border-t border-dashed border-black mb-2">
        <img 
          src={`https://api.qrserver.com/v1/create-qr-code/?size=130x130&data=${encodeURIComponent(qrData)}`}
          alt="QR Code" 
          className="w-24 h-24 mx-auto mb-1 border border-slate-200 p-1 rounded" 
        />
        <div className="text-[10px] text-slate-500">امسح للتحقق السريع</div>
      </div>

      {/* Terms & Footer */}
      <div className="text-center text-[9px] text-slate-600 border border-slate-300 p-2 rounded mb-2">
        {shop.warrantyTerms}
        <div className="font-bold text-slate-800 mt-1">
          فترة الاستبدال: {shop.returnPolicyDays} أيام من تاريخ الشراء.
        </div>
      </div>

      <div className="text-center text-[10px] font-bold text-slate-700">
        <div>{shop.customFooterNote}</div>
        <div className="text-[8px] text-slate-400 mt-1">JAM System Pro • 772315106</div>
      </div>
    </div>
  );
};

export default ThermalReceiptTemplate;

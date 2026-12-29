export type DocumentTemplateCategory =
  | 'sales'
  | 'returns'
  | 'maintenance'
  | 'receipt_voucher'
  | 'payment_voucher'
  | 'commission_voucher'
  | 'salary_voucher'
  | 'reports';

export type TemplateDesignId = 'classic_official' | 'modern_executive' | 'compact_clean';
export type PaperSizeId = 'A4' | 'A5' | '80mm' | '58mm';

export interface CategoryTemplatePreference {
  templateId: TemplateDesignId;
  paperSize: PaperSizeId;
  showEnglishHeader: boolean;
  showLogo: boolean;
  showStamp: boolean;
  showSignatures: boolean;
  showQrCode: boolean;
}

export interface ShopDocumentTemplatesConfig {
  updatedAt?: number;
  updatedBy?: string;
  categories: Record<DocumentTemplateCategory, CategoryTemplatePreference>;
}

export interface ShopPrintIdentity {
  storeId?: string;
  shopName: string;
  shopNameEn: string;
  shopAddress: string;
  shopAddressEn: string;
  shopPhone: string;
  shopLogo: string;
  shopStamp: string;
  taxNumber: string;
  commercialRecord: string;
  currency: string;
  invoiceHeader: string;
  invoiceFooter: string;
  termsAndConditions: string;
  documentTemplates: ShopDocumentTemplatesConfig;
}

export interface BilingualDocumentMetaItem {
  labelAr: string;
  labelEn?: string;
  value: string;
}

export interface BilingualDocumentColumn {
  key: string;
  labelAr: string;
  labelEn?: string;
  width?: string;
  align?: 'right' | 'left' | 'center';
  isNumeric?: boolean;
}

export interface BilingualDocumentSummaryRow {
  labelAr: string;
  labelEn?: string;
  value: string;
  highlight?: boolean;
  tone?: 'default' | 'positive' | 'negative' | 'accent';
}

export interface BilingualDocumentPayload {
  category: DocumentTemplateCategory;
  titleAr: string;
  titleEn: string;
  documentNumber?: string;
  dateText?: string;
  statusBadgeAr?: string;
  statusBadgeEn?: string;
  partyTitleAr?: string;
  partyName?: string;
  partyPhone?: string;
  partyAddress?: string;
  issuerName?: string;
  meta?: BilingualDocumentMetaItem[];
  columns?: BilingualDocumentColumn[];
  rows?: Array<Record<string, any>>;
  voucherAmount?: number;
  voucherCurrency?: string;
  voucherReason?: string;
  voucherPaymentMethod?: string;
  summaryRows?: BilingualDocumentSummaryRow[];
  notes?: string;
  customBodyHtml?: string;
  signatureLabels?: { rightAr: string; rightEn: string; leftAr: string; leftEn: string };
}

export interface DocumentCategoryMeta {
  id: DocumentTemplateCategory;
  labelAr: string;
  labelEn: string;
  descriptionAr: string;
  defaultPaperSize: PaperSizeId;
  defaultTemplateId: TemplateDesignId;
}

export const DOCUMENT_CATEGORIES_META: DocumentCategoryMeta[] = [
  {
    id: 'sales',
    labelAr: 'فواتير المبيعات',
    labelEn: 'Sales Invoices',
    descriptionAr: 'فواتير الكاشير ومبيعات التجزئة والجملة بجدول أصناف متوازن',
    defaultPaperSize: '80mm',
    defaultTemplateId: 'modern_executive'
  },
  {
    id: 'returns',
    labelAr: 'فواتير المرتجع والاسترداد',
    labelEn: 'Return & Refund Invoices',
    descriptionAr: 'فواتير استرجاع البضائع والمبالغ المستردة وتحديث الذمم',
    defaultPaperSize: '80mm',
    defaultTemplateId: 'classic_official'
  },
  {
    id: 'maintenance',
    labelAr: 'كروت واستلام الصيانة',
    labelEn: 'Maintenance & Warranty',
    descriptionAr: 'إيصالات استلام الأجهزة، الأعطال، الضمان وتكلفة الصيانة',
    defaultPaperSize: '80mm',
    defaultTemplateId: 'modern_executive'
  },
  {
    id: 'receipt_voucher',
    labelAr: 'سندات القبض',
    labelEn: 'Receipt Vouchers',
    descriptionAr: 'سندات استلام النقد والتحويلات وسداد الديون من الزبائن',
    defaultPaperSize: 'A5',
    defaultTemplateId: 'classic_official'
  },
  {
    id: 'payment_voucher',
    labelAr: 'سندات الصرف والخرج',
    labelEn: 'Payment & Expense Vouchers',
    descriptionAr: 'سندات الصرف للموردين والمصروفات التشغيلية والخرج اليومي',
    defaultPaperSize: 'A5',
    defaultTemplateId: 'classic_official'
  },
  {
    id: 'commission_voucher',
    labelAr: 'سندات النسبة والعمولات',
    labelEn: 'Commission Vouchers',
    descriptionAr: 'سندات صرف عمولات الموظفين والفنيين ونسب المبيعات والصيانة',
    defaultPaperSize: 'A5',
    defaultTemplateId: 'modern_executive'
  },
  {
    id: 'salary_voucher',
    labelAr: 'سندات المعاش والراتب',
    labelEn: 'Salary & Payroll Vouchers',
    descriptionAr: 'كشوف وسندات تسليم الرواتب الشهرية والبدلات والخصومات والسلف',
    defaultPaperSize: 'A5',
    defaultTemplateId: 'classic_official'
  },
  {
    id: 'reports',
    labelAr: 'التقارير وكشوفات الحسابات',
    labelEn: 'Reports & Account Statements',
    descriptionAr: 'التقارير المالية والمبيعات وكشوفات الحسابات والمخزون والجرد',
    defaultPaperSize: 'A4',
    defaultTemplateId: 'modern_executive'
  }
];

export const TEMPLATE_DESIGNS_META: Array<{
  id: TemplateDesignId;
  nameAr: string;
  nameEn: string;
  summaryAr: string;
  accentHex: string;
}> = [
  {
    id: 'classic_official',
    nameAr: 'كلاسيكي رسمي',
    nameEn: 'Classic Official',
    summaryAr: 'إطار محاسبي رسمي متكامل بحدود واضحة ومربعات توقيع وختم',
    accentHex: '#0f172a'
  },
  {
    id: 'modern_executive',
    nameAr: 'عصري تنفيذي',
    nameEn: 'Modern Executive',
    summaryAr: 'شريط ترويسة احترافي بجدول مخطط ومؤشرات مالية بارزة',
    accentHex: '#047857'
  },
  {
    id: 'compact_clean',
    nameAr: 'مضغوط وعملي',
    nameEn: 'Compact Clean',
    summaryAr: 'تصميم اقتصادي عالي الوضوح ومثالي للورق الحراري والطباعة السريعة',
    accentHex: '#334155'
  }
];

export const PAPER_SIZES_META: Array<{ id: PaperSizeId; labelAr: string; dimText: string }> = [
  { id: 'A4', labelAr: 'ورق A4 رسمي', dimText: '210×297mm' },
  { id: 'A5', labelAr: 'ورق A5 نصف صفحة', dimText: '148×210mm' },
  { id: '80mm', labelAr: 'حراري 80mm', dimText: '80mm Roll' },
  { id: '58mm', labelAr: 'حراري 58mm', dimText: '58mm Roll' }
];

export function createDefaultDocumentTemplatesConfig(): ShopDocumentTemplatesConfig {
  const categories = {} as Record<DocumentTemplateCategory, CategoryTemplatePreference>;
  for (const meta of DOCUMENT_CATEGORIES_META) {
    categories[meta.id] = {
      templateId: meta.defaultTemplateId,
      paperSize: meta.defaultPaperSize,
      showEnglishHeader: true,
      showLogo: true,
      showStamp: true,
      showSignatures: meta.defaultPaperSize === 'A4' || meta.defaultPaperSize === 'A5',
      showQrCode: meta.id === 'sales' || meta.id === 'maintenance'
    };
  }
  return { categories };
}

export function normalizeDocumentTemplatesConfig(raw: any): ShopDocumentTemplatesConfig {
  const base = createDefaultDocumentTemplatesConfig();
  if (!raw || typeof raw !== 'object') return base;
  const rawCats = raw.categories || raw;
  for (const meta of DOCUMENT_CATEGORIES_META) {
    const incoming = rawCats?.[meta.id];
    if (incoming && typeof incoming === 'object') {
      const tpl = ['classic_official', 'modern_executive', 'compact_clean'].includes(incoming.templateId)
        ? (incoming.templateId as TemplateDesignId)
        : base.categories[meta.id].templateId;
      const paper = ['A4', 'A5', '80mm', '58mm'].includes(incoming.paperSize)
        ? (incoming.paperSize as PaperSizeId)
        : base.categories[meta.id].paperSize;
      base.categories[meta.id] = {
        templateId: tpl,
        paperSize: paper,
        showEnglishHeader: incoming.showEnglishHeader !== false,
        showLogo: incoming.showLogo !== false,
        showStamp: incoming.showStamp !== false,
        showSignatures:
          typeof incoming.showSignatures === 'boolean'
            ? incoming.showSignatures
            : base.categories[meta.id].showSignatures,
        showQrCode:
          typeof incoming.showQrCode === 'boolean'
            ? incoming.showQrCode
            : base.categories[meta.id].showQrCode
      };
    }
  }
  return {
    updatedAt: raw.updatedAt,
    updatedBy: raw.updatedBy,
    categories: base.categories
  };
}

function escapeHtml(value: any): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildFallbackShopLogoSvg(shopName: string): string {
  const initials = (shopName || 'JS')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || '')
    .join('')
    .toUpperCase() || 'JS';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
    <rect width="96" height="96" rx="18" fill="#0f172a"/>
    <rect x="6" y="6" width="84" height="84" rx="14" fill="none" stroke="#f59e0b" stroke-width="2.5"/>
    <text x="48" y="57" text-anchor="middle" fill="#ffffff" font-family="Arial, sans-serif" font-size="30" font-weight="900">${escapeHtml(initials)}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function inferEnglishShopName(arName: string): string {
  const trimmed = String(arName || '').trim();
  if (!trimmed) return 'Commercial Store';
  if (/^[A-Za-z0-9\s&.,'-]+$/.test(trimmed)) return trimmed;
  return 'Authorized Commercial Center';
}

export function resolveShopPrintConfig(override?: Partial<Record<string, any>>): ShopPrintIdentity {
  let cached: Record<string, any> = {};
  let cachedProfile: Record<string, any> = {};

  if (typeof window !== 'undefined') {
    try {
      const rawProfile = localStorage.getItem('jam_cached_user_profile') || localStorage.getItem('jam_fast_auth_profile');
      if (rawProfile) cachedProfile = JSON.parse(rawProfile);
    } catch {}

    const activeStoreId =
      override?.storeId ||
      override?.ownerId ||
      cachedProfile?.ownerId ||
      cachedProfile?.shopId ||
      cachedProfile?.uid ||
      localStorage.getItem('jam_active_print_store_id') ||
      '';

    try {
      const storeSpecific = activeStoreId ? localStorage.getItem(`jam_shop_settings_${activeStoreId}`) : null;
      const activePrintProfile = localStorage.getItem('jam_active_print_shop_profile');
      const raw = storeSpecific || activePrintProfile;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (!activeStoreId || !parsed.storeId || parsed.storeId === activeStoreId || parsed.ownerId === activeStoreId) {
          cached = parsed;
        }
      }
    } catch {}
  }

  const merged: Record<string, any> = {
    ...cached,
    ...(override || {})
  };

  const shopName = String(
    merged.shopName ||
      merged.storeName ||
      cachedProfile?.shopName ||
      cachedProfile?.name ||
      'المتجر التجاري'
  ).trim();

  const shopNameEn = String(
    merged.shopNameEn ||
      merged.storeNameEn ||
      merged.englishShopName ||
      inferEnglishShopName(shopName)
  ).trim();

  const shopAddress = String(merged.shopAddress || merged.address || '').trim();
  const shopAddressEn = String(merged.shopAddressEn || merged.addressEn || '').trim();
  const shopPhone = String(merged.shopPhone || merged.phone || cachedProfile?.phone || '').trim();
  const shopLogo = String(merged.shopLogo || merged.logoUrl || merged.logo || '').trim();
  const shopStamp = String(merged.shopStamp || merged.stampUrl || '').trim();
  const taxNumber = String(merged.taxNumber || '').trim();
  const commercialRecord = String(merged.commercialRecord || merged.crNumber || '').trim();
  const currency = String(merged.currency || cachedProfile?.currency || 'ر.ي').trim();

  const documentTemplates = normalizeDocumentTemplatesConfig(merged.documentTemplates);

  // Respect legacy printerWidth if category wasn't explicitly overridden
  const legacyWidth = String(merged.printerWidth || '').trim();
  if (!merged.documentTemplates && (legacyWidth === '58mm' || legacyWidth === '80mm' || legacyWidth === 'A4' || legacyWidth === 'A5')) {
    documentTemplates.categories.sales.paperSize = legacyWidth as PaperSizeId;
    documentTemplates.categories.returns.paperSize = legacyWidth as PaperSizeId;
    documentTemplates.categories.maintenance.paperSize = legacyWidth as PaperSizeId;
  }

  return {
    storeId: merged.storeId || merged.ownerId || cachedProfile?.ownerId || cachedProfile?.uid || '',
    shopName,
    shopNameEn,
    shopAddress,
    shopAddressEn,
    shopPhone,
    shopLogo,
    shopStamp,
    taxNumber,
    commercialRecord,
    currency,
    invoiceHeader: String(merged.invoiceHeader || '').trim(),
    invoiceFooter: String(merged.invoiceFooter || 'شكراً لتعاملكم معنا • Thank you for your business').trim(),
    termsAndConditions: String(merged.termsAndConditions || '').trim(),
    documentTemplates
  };
}

export interface BuildDocumentOptions {
  identity?: Partial<ShopPrintIdentity>;
  templateId?: TemplateDesignId;
  paperSize?: PaperSizeId;
}

export function buildBilingualDocumentHtml(
  payload: BilingualDocumentPayload,
  options: BuildDocumentOptions = {}
): string {
  const identity = resolveShopPrintConfig(options.identity);
  const categoryPref =
    identity.documentTemplates.categories[payload.category] ||
    createDefaultDocumentTemplatesConfig().categories[payload.category];

  const templateId: TemplateDesignId = options.templateId || categoryPref.templateId;
  const paperSize: PaperSizeId = options.paperSize || categoryPref.paperSize;
  const isThermal = paperSize === '80mm' || paperSize === '58mm';
  const is58 = paperSize === '58mm';
  const isA5 = paperSize === 'A5';

  const logoSrc = identity.shopLogo || buildFallbackShopLogoSvg(identity.shopName);
  const dateText =
    payload.dateText ||
    new Date().toLocaleString('ar-EG', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });

  const categoryAccentMap: Record<DocumentTemplateCategory, string> = {
    sales: '#047857',
    returns: '#b91c1c',
    maintenance: '#c2410c',
    receipt_voucher: '#0369a1',
    payment_voucher: '#be123c',
    commission_voucher: '#7c2d12',
    salary_voucher: '#1d4ed8',
    reports: '#0f172a'
  };

  const accentColor =
    templateId === 'classic_official'
      ? '#0f172a'
      : templateId === 'compact_clean'
        ? '#1e293b'
        : categoryAccentMap[payload.category] || '#047857';

  const pageWidthCss =
    paperSize === '58mm'
      ? '54mm'
      : paperSize === '80mm'
        ? '76mm'
        : paperSize === 'A5'
          ? '148mm'
          : '210mm';

  const pageRuleCss =
    paperSize === '58mm'
      ? '@page { size: 58mm auto; margin: 2mm; }'
      : paperSize === '80mm'
        ? '@page { size: 80mm auto; margin: 2.5mm; }'
        : paperSize === 'A5'
          ? '@page { size: A5 portrait; margin: 8mm; }'
          : '@page { size: A4 portrait; margin: 10mm; }';

  const baseFontSize = is58 ? '9.5px' : isThermal ? '11px' : isA5 ? '11.5px' : '12.5px';

  // Build Bilingual Header
  const headerHtml = isThermal
    ? `
      <header class="doc-header thermal-header tpl-${templateId}">
        ${
          categoryPref.showLogo
            ? `<div class="logo-wrap-center"><img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(identity.shopName)}" class="shop-logo-thermal" /></div>`
            : ''
        }
        <div class="shop-name-ar">${escapeHtml(identity.shopName)}</div>
        ${categoryPref.showEnglishHeader ? `<div class="shop-name-en" dir="ltr">${escapeHtml(identity.shopNameEn)}</div>` : ''}
        ${identity.shopAddress ? `<div class="shop-meta-line">${escapeHtml(identity.shopAddress)}</div>` : ''}
        ${categoryPref.showEnglishHeader && identity.shopAddressEn ? `<div class="shop-meta-line" dir="ltr">${escapeHtml(identity.shopAddressEn)}</div>` : ''}
        <div class="shop-meta-line tabular-nums" dir="ltr">
          ${identity.shopPhone ? `Tel: ${escapeHtml(identity.shopPhone)}` : ''}
          ${identity.taxNumber ? ` | Tax: ${escapeHtml(identity.taxNumber)}` : ''}
        </div>
        ${identity.invoiceHeader ? `<div class="custom-header-note">${escapeHtml(identity.invoiceHeader)}</div>` : ''}
      </header>
    `
    : `
      <header class="doc-header sheet-header tpl-${templateId}">
        <div class="header-col-ar" dir="rtl">
          <div class="shop-name-ar">${escapeHtml(identity.shopName)}</div>
          ${identity.shopAddress ? `<div class="shop-meta-line">${escapeHtml(identity.shopAddress)}</div>` : ''}
          ${identity.shopPhone ? `<div class="shop-meta-line tabular-nums">هاتف: <span dir="ltr">${escapeHtml(identity.shopPhone)}</span></div>` : ''}
          ${identity.commercialRecord ? `<div class="shop-meta-line tabular-nums">س.ت: ${escapeHtml(identity.commercialRecord)}</div>` : ''}
          ${identity.taxNumber ? `<div class="shop-meta-line tabular-nums">الرقم الضريبي: ${escapeHtml(identity.taxNumber)}</div>` : ''}
        </div>
        <div class="header-col-logo">
          ${
            categoryPref.showLogo
              ? `<img src="${escapeHtml(logoSrc)}" alt="${escapeHtml(identity.shopName)}" class="shop-logo-sheet" />`
              : `<div class="logo-monogram">${escapeHtml(identity.shopName.slice(0, 2))}</div>`
          }
        </div>
        <div class="header-col-en" dir="ltr">
          ${
            categoryPref.showEnglishHeader
              ? `
                <div class="shop-name-en">${escapeHtml(identity.shopNameEn)}</div>
                ${identity.shopAddressEn ? `<div class="shop-meta-line">${escapeHtml(identity.shopAddressEn)}</div>` : ''}
                ${identity.shopPhone ? `<div class="shop-meta-line tabular-nums">Tel: ${escapeHtml(identity.shopPhone)}</div>` : ''}
                ${identity.commercialRecord ? `<div class="shop-meta-line tabular-nums">C.R: ${escapeHtml(identity.commercialRecord)}</div>` : ''}
                ${identity.taxNumber ? `<div class="shop-meta-line tabular-nums">VAT/Tax: ${escapeHtml(identity.taxNumber)}</div>` : ''}
              `
              : ''
          }
        </div>
      </header>
      ${identity.invoiceHeader ? `<div class="custom-header-note">${escapeHtml(identity.invoiceHeader)}</div>` : ''}
    `;

  // Title Banner
  const titleBannerHtml = `
    <section class="doc-title-band tpl-${templateId}">
      <div class="doc-title-ar">${escapeHtml(payload.titleAr)}</div>
      ${categoryPref.showEnglishHeader ? `<div class="doc-title-en" dir="ltr">${escapeHtml(payload.titleEn)}</div>` : ''}
      <div class="doc-number-row tabular-nums">
        ${payload.documentNumber ? `<span>رقم المستند / No: <strong>#${escapeHtml(payload.documentNumber)}</strong></span>` : ''}
        <span>التاريخ / Date: <strong>${escapeHtml(dateText)}</strong></span>
        ${payload.statusBadgeAr ? `<span class="status-tag">${escapeHtml(payload.statusBadgeAr)}${payload.statusBadgeEn ? ` / ${escapeHtml(payload.statusBadgeEn)}` : ''}</span>` : ''}
      </div>
    </section>
  `;

  // Party + Metadata grid
  const metaList: BilingualDocumentMetaItem[] = [...(payload.meta || [])];
  if (payload.partyName) {
    metaList.unshift({
      labelAr: payload.partyTitleAr || 'العميل / الطرف',
      labelEn: 'Party',
      value: payload.partyPhone ? `${payload.partyName} — ${payload.partyPhone}` : payload.partyName
    });
  }
  if (payload.partyAddress) {
    metaList.push({ labelAr: 'العنوان', labelEn: 'Address', value: payload.partyAddress });
  }
  if (payload.issuerName) {
    metaList.push({ labelAr: 'المُصدر / الموظف', labelEn: 'Issued By', value: payload.issuerName });
  }

  const metaHtml =
    metaList.length > 0
      ? `
        <section class="meta-grid ${isThermal ? 'meta-thermal' : 'meta-sheet'}">
          ${metaList
            .map(
              (m) => `
                <div class="meta-cell">
                  <div class="meta-label">
                    <span>${escapeHtml(m.labelAr)}</span>
                    ${!is58 && categoryPref.showEnglishHeader && m.labelEn ? `<span class="meta-label-en" dir="ltr">${escapeHtml(m.labelEn)}</span>` : ''}
                  </div>
                  <div class="meta-value">${escapeHtml(m.value)}</div>
                </div>
              `
            )
            .join('')}
        </section>
      `
      : '';

  // Voucher Highlight Box (for Receipt, Payment, Commission, Salary vouchers)
  const voucherBoxHtml =
    typeof payload.voucherAmount === 'number'
      ? `
        <section class="voucher-amount-card tpl-${templateId}">
          <div class="voucher-amount-label">
            <span>المبلغ الإجمالي</span>
            ${categoryPref.showEnglishHeader ? '<span dir="ltr">TOTAL AMOUNT</span>' : ''}
          </div>
          <div class="voucher-amount-value tabular-nums">
            ${Number(payload.voucherAmount || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}
            <span class="voucher-currency">${escapeHtml(payload.voucherCurrency || identity.currency)}</span>
          </div>
          ${
            payload.voucherPaymentMethod
              ? `<div class="voucher-subline">طريقة الدفع / Method: <strong>${escapeHtml(payload.voucherPaymentMethod)}</strong></div>`
              : ''
          }
          ${
            payload.voucherReason
              ? `<div class="voucher-reason">وذلك مقابل / For: <strong>${escapeHtml(payload.voucherReason)}</strong></div>`
              : ''
          }
        </section>
      `
      : '';

  // Structured Data Table (with guaranteed non-overlapping columns & clean empty state)
  let tableHtml = '';
  if (payload.columns && payload.columns.length > 0) {
    const cols = payload.columns;
    const rows = payload.rows || [];
    const headerCells = cols
      .map((col) => {
        const alignClass =
          col.align === 'left'
            ? 'text-left'
            : col.align === 'center'
              ? 'text-center'
              : 'text-right';
        const widthAttr = col.width ? ` style="width:${escapeHtml(col.width)}"` : '';
        return `
          <th class="${alignClass}"${widthAttr}>
            <div>${escapeHtml(col.labelAr)}</div>
            ${!isThermal && categoryPref.showEnglishHeader && col.labelEn ? `<div class="th-en" dir="ltr">${escapeHtml(col.labelEn)}</div>` : ''}
          </th>
        `;
      })
      .join('');

    const bodyRowsHtml =
      rows.length > 0
        ? rows
            .map((row, idx) => {
              const cells = cols
                .map((col) => {
                  const alignClass =
                    col.align === 'left'
                      ? 'text-left'
                      : col.align === 'center'
                        ? 'text-center'
                        : 'text-right';
                  const rawVal = row[col.key];
                  const formatted =
                    rawVal === null || rawVal === undefined || rawVal === ''
                      ? '—'
                      : typeof rawVal === 'number'
                        ? rawVal.toLocaleString('en-US', { maximumFractionDigits: 2 })
                        : String(rawVal);
                  return `<td class="${alignClass} ${col.isNumeric ? 'tabular-nums font-bold' : ''}">${escapeHtml(formatted)}</td>`;
                })
                .join('');
              return `<tr class="${idx % 2 === 1 ? 'row-alt' : ''}">${cells}</tr>`;
            })
            .join('')
        : `
          <tr>
            <td colspan="${cols.length}" class="empty-table-cell">
              لا توجد بنود مسجلة في هذا المستند / No records to display
            </td>
          </tr>
        `;

    tableHtml = `
      <section class="table-section">
        <table class="doc-table tpl-${templateId}">
          <thead>
            <tr>${headerCells}</tr>
          </thead>
          <tbody>
            ${bodyRowsHtml}
          </tbody>
        </table>
      </section>
    `;
  }

  // Summary Totals Box
  const summaryHtml =
    payload.summaryRows && payload.summaryRows.length > 0
      ? `
        <section class="summary-section ${isThermal ? 'summary-thermal' : 'summary-sheet'}">
          <div class="summary-box tpl-${templateId}">
            ${payload.summaryRows
              .map(
                (row) => `
                  <div class="summary-row ${row.highlight ? 'summary-highlight' : ''} tone-${row.tone || 'default'}">
                    <div class="summary-label">
                      <span>${escapeHtml(row.labelAr)}</span>
                      ${!is58 && categoryPref.showEnglishHeader && row.labelEn ? `<span class="summary-label-en" dir="ltr">${escapeHtml(row.labelEn)}</span>` : ''}
                    </div>
                    <div class="summary-val tabular-nums">${escapeHtml(row.value)}</div>
                  </div>
                `
              )
              .join('')}
          </div>
        </section>
      `
      : '';

  // Custom Body HTML (used by handlePrintSection when printing rich dashboard reports with forced light-paper styling)
  const customHtmlSection = payload.customBodyHtml
    ? `<section class="custom-print-body">${payload.customBodyHtml}</section>`
    : '';

  // Notes & Terms
  const notesHtml =
    payload.notes || identity.termsAndConditions
      ? `
        <section class="notes-section">
          ${payload.notes ? `<div class="note-box"><strong>ملاحظات / Notes:</strong> ${escapeHtml(payload.notes)}</div>` : ''}
          ${identity.termsAndConditions ? `<div class="terms-box">${escapeHtml(identity.termsAndConditions)}</div>` : ''}
        </section>
      `
      : '';

  // Signatures & Official Stamp (A4 & A5 or explicitly enabled)
  const sigLabels = payload.signatureLabels || {
    rightAr: 'توقيع المستلم',
    rightEn: 'Receiver Signature',
    leftAr: 'المحاسب / الإدارة والختم',
    leftEn: 'Accountant / Authorized Stamp'
  };

  const signaturesHtml =
    categoryPref.showSignatures && !is58
      ? `
        <section class="signatures-row ${isThermal ? 'sig-thermal' : ''}">
          <div class="sig-box">
            <div class="sig-title">${escapeHtml(sigLabels.rightAr)}</div>
            ${categoryPref.showEnglishHeader ? `<div class="sig-title-en" dir="ltr">${escapeHtml(sigLabels.rightEn)}</div>` : ''}
            <div class="sig-line"></div>
          </div>
          ${
            categoryPref.showStamp && identity.shopStamp
              ? `<div class="stamp-box"><img src="${escapeHtml(identity.shopStamp)}" alt="Stamp" class="shop-stamp-img" /></div>`
              : ''
          }
          <div class="sig-box">
            <div class="sig-title">${escapeHtml(sigLabels.leftAr)}</div>
            ${categoryPref.showEnglishHeader ? `<div class="sig-title-en" dir="ltr">${escapeHtml(sigLabels.leftEn)}</div>` : ''}
            <div class="sig-line"></div>
          </div>
        </section>
      `
      : '';

  // Footer
  const footerHtml = `
    <footer class="doc-footer">
      <div class="footer-note">${escapeHtml(identity.invoiceFooter)}</div>
      <div class="footer-meta tabular-nums" dir="ltr">
        ${escapeHtml(identity.shopName)} • Printed: ${escapeHtml(new Date().toLocaleDateString('en-GB'))}
      </div>
    </footer>
  `;

  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(payload.titleAr)} - ${escapeHtml(identity.shopName)}</title>
  <style>
    ${pageRuleCss}
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff !important;
      color: #0f172a !important;
      font-family: 'Cairo', 'Tajawal', 'Segoe UI', Tahoma, Arial, sans-serif;
      font-size: ${baseFontSize};
      line-height: 1.45;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .page-root {
      width: 100%;
      max-width: ${pageWidthCss};
      margin: 0 auto;
      background: #ffffff;
      color: #0f172a;
      padding: ${isThermal ? '4px' : isA5 ? '10px' : '14px'};
    }
    .page-root.tpl-classic_official {
      border: ${isThermal ? '1px solid #0f172a' : '2px solid #0f172a'};
      border-radius: ${isThermal ? '4px' : '8px'};
      padding: ${isThermal ? '6px' : isA5 ? '14px' : '18px'};
    }
    .tabular-nums { font-variant-numeric: tabular-nums; }
    .font-bold { font-weight: 700; }
    .text-right { text-align: right; }
    .text-left { text-align: left; }
    .text-center { text-align: center; }

    /* Sheet Bilingual Header (AR Right | Logo Center | EN Left) */
    .sheet-header {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: center;
      gap: 12px;
      padding-bottom: 10px;
      margin-bottom: 10px;
      border-bottom: 2px solid ${accentColor};
    }
    .sheet-header.tpl-classic_official {
      border-bottom: 3px double #0f172a;
    }
    .sheet-header.tpl-modern_executive {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-top: 4px solid ${accentColor};
      border-radius: 8px;
      padding: 12px 14px;
    }
    .header-col-ar { text-align: right; min-width: 0; }
    .header-col-en { text-align: left; min-width: 0; }
    .header-col-logo { display: flex; align-items: center; justify-content: center; }
    .shop-logo-sheet {
      width: ${isA5 ? '58px' : '72px'};
      height: ${isA5 ? '58px' : '72px'};
      object-fit: contain;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      background: #ffffff;
      padding: 3px;
    }
    .logo-monogram {
      width: 54px;
      height: 54px;
      border-radius: 10px;
      background: ${accentColor};
      color: #ffffff;
      font-weight: 900;
      font-size: 20px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .shop-name-ar {
      font-size: ${is58 ? '12.5px' : isThermal ? '14px' : isA5 ? '15.5px' : '18px'};
      font-weight: 900;
      color: #0f172a;
      line-height: 1.25;
      margin-bottom: 2px;
      word-break: break-word;
    }
    .shop-name-en {
      font-size: ${is58 ? '10px' : isThermal ? '11.5px' : isA5 ? '13px' : '15px'};
      font-weight: 800;
      color: #334155;
      line-height: 1.25;
      margin-bottom: 2px;
      word-break: break-word;
    }
    .shop-meta-line {
      font-size: ${is58 ? '8.5px' : isThermal ? '9.5px' : '10.5px'};
      color: #475569;
      line-height: 1.35;
      word-break: break-word;
    }

    /* Thermal Header */
    .thermal-header {
      text-align: center;
      padding-bottom: 6px;
      margin-bottom: 6px;
      border-bottom: 1.5px dashed #334155;
    }
    .logo-wrap-center {
      display: flex;
      justify-content: center;
      margin-bottom: 4px;
    }
    .shop-logo-thermal {
      width: ${is58 ? '38px' : '48px'};
      height: ${is58 ? '38px' : '48px'};
      object-fit: contain;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      padding: 2px;
    }
    .custom-header-note {
      text-align: center;
      font-size: ${isThermal ? '9.5px' : '11px'};
      font-weight: 700;
      color: #334155;
      margin: 4px 0 8px;
    }

    /* Document Title Band */
    .doc-title-band {
      text-align: center;
      padding: ${isThermal ? '5px 4px' : '8px 12px'};
      margin-bottom: ${isThermal ? '6px' : '10px'};
      border-radius: 6px;
      border: 1px solid #cbd5e1;
      background: #f8fafc;
    }
    .doc-title-band.tpl-modern_executive {
      background: ${accentColor};
      color: #ffffff;
      border-color: ${accentColor};
    }
    .doc-title-band.tpl-modern_executive .doc-title-ar,
    .doc-title-band.tpl-modern_executive .doc-title-en,
    .doc-title-band.tpl-modern_executive .doc-number-row {
      color: #ffffff;
    }
    .doc-title-band.tpl-compact_clean {
      background: #ffffff;
      border: none;
      border-top: 1px solid #cbd5e1;
      border-bottom: 1px solid #cbd5e1;
      border-radius: 0;
    }
    .doc-title-ar {
      font-size: ${is58 ? '11.5px' : isThermal ? '13px' : '15.5px'};
      font-weight: 900;
      color: #0f172a;
    }
    .doc-title-en {
      font-size: ${is58 ? '8.5px' : isThermal ? '9.5px' : '10.5px'};
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #475569;
      margin-top: 1px;
    }
    .doc-number-row {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: ${isThermal ? '4px 10px' : '6px 16px'};
      margin-top: 4px;
      font-size: ${is58 ? '8.5px' : isThermal ? '9.5px' : '11px'};
      color: #334155;
    }
    .status-tag {
      border: 1px solid currentColor;
      border-radius: 4px;
      padding: 0 6px;
      font-weight: 800;
    }

    /* Meta Grid */
    .meta-grid.meta-sheet {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 6px 10px;
      margin-bottom: 10px;
    }
    .meta-grid.meta-thermal {
      display: flex;
      flex-direction: column;
      gap: 3px;
      margin-bottom: 7px;
      border-bottom: 1px dashed #cbd5e1;
      padding-bottom: 6px;
    }
    .meta-cell {
      border: ${isThermal ? 'none' : '1px solid #e2e8f0'};
      background: ${isThermal ? 'transparent' : '#f8fafc'};
      border-radius: 6px;
      padding: ${isThermal ? '1px 0' : '5px 8px'};
      display: ${isThermal ? 'flex' : 'block'};
      justify-content: space-between;
      align-items: baseline;
      gap: 6px;
      min-width: 0;
    }
    .meta-label {
      display: flex;
      justify-content: space-between;
      gap: 6px;
      font-size: ${is58 ? '8.5px' : isThermal ? '9.5px' : '10px'};
      font-weight: 700;
      color: #64748b;
    }
    .meta-label-en { font-weight: 600; font-size: 9px; color: #94a3b8; }
    .meta-value {
      font-size: ${is58 ? '9px' : isThermal ? '10.5px' : '11.5px'};
      font-weight: 800;
      color: #0f172a;
      word-break: break-word;
      margin-top: ${isThermal ? '0' : '2px'};
    }

    /* Voucher Card */
    .voucher-amount-card {
      border: 2px solid ${accentColor};
      background: #f8fafc;
      border-radius: 8px;
      padding: ${isThermal ? '8px 6px' : '12px 16px'};
      text-align: center;
      margin: 8px 0 10px;
    }
    .voucher-amount-label {
      display: flex;
      justify-content: center;
      gap: 8px;
      font-size: ${isThermal ? '9.5px' : '11px'};
      font-weight: 800;
      color: #475569;
    }
    .voucher-amount-value {
      font-size: ${is58 ? '17px' : isThermal ? '20px' : '26px'};
      font-weight: 900;
      color: ${accentColor};
      margin: 4px 0;
    }
    .voucher-currency {
      font-size: 0.6em;
      font-weight: 800;
      color: #334155;
      margin-right: 4px;
    }
    .voucher-subline, .voucher-reason {
      font-size: ${isThermal ? '9.5px' : '11.5px'};
      color: #1e293b;
      margin-top: 4px;
      word-break: break-word;
    }

    /* Rock-Solid Non-Overlapping Tables */
    .table-section {
      width: 100%;
      margin: ${isThermal ? '6px 0' : '8px 0 12px'};
    }
    .doc-table {
      width: 100%;
      table-layout: fixed;
      border-collapse: collapse;
      border: 1px solid #cbd5e1;
      font-size: ${is58 ? '8.5px' : isThermal ? '10px' : isA5 ? '10.5px' : '11.5px'};
    }
    .doc-table thead { display: table-header-group; }
    .doc-table tr { page-break-inside: avoid; break-inside: avoid; }
    .doc-table th {
      background: ${templateId === 'compact_clean' ? '#f1f5f9' : accentColor};
      color: ${templateId === 'compact_clean' ? '#0f172a' : '#ffffff'};
      font-weight: 800;
      padding: ${is58 ? '4px 2px' : isThermal ? '5px 3px' : '7px 6px'};
      border: 1px solid ${templateId === 'compact_clean' ? '#cbd5e1' : accentColor};
      vertical-align: middle;
      word-break: break-word;
    }
    .doc-table th .th-en {
      font-size: 9px;
      font-weight: 600;
      opacity: 0.85;
      margin-top: 1px;
    }
    .doc-table td {
      padding: ${is58 ? '4px 2px' : isThermal ? '5px 3px' : '6.5px 6px'};
      border: 1px solid #cbd5e1;
      color: #0f172a;
      vertical-align: middle;
      word-wrap: break-word;
      overflow-wrap: anywhere;
    }
    .doc-table tbody tr.row-alt td {
      background: ${templateId === 'compact_clean' ? '#ffffff' : '#f8fafc'};
    }
    .empty-table-cell {
      text-align: center !important;
      padding: 14px 8px !important;
      color: #64748b !important;
      font-weight: 700;
    }

    /* Summary Box */
    .summary-section.summary-sheet {
      display: flex;
      justify-content: flex-end;
      margin: 8px 0 12px;
    }
    .summary-section.summary-thermal {
      width: 100%;
      margin: 6px 0 8px;
    }
    .summary-box {
      width: ${isThermal ? '100%' : isA5 ? '68%' : '52%'};
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      overflow: hidden;
      background: #ffffff;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: ${isThermal ? '4px 6px' : '6px 10px'};
      border-bottom: 1px solid #e2e8f0;
      font-size: ${is58 ? '9px' : isThermal ? '10.5px' : '11.5px'};
    }
    .summary-row:last-child { border-bottom: none; }
    .summary-row.summary-highlight {
      background: ${templateId === 'compact_clean' ? '#f1f5f9' : accentColor};
      color: ${templateId === 'compact_clean' ? '#0f172a' : '#ffffff'};
      font-weight: 900;
      font-size: ${is58 ? '10px' : isThermal ? '12px' : '13px'};
    }
    .summary-row.summary-highlight .summary-label-en { color: inherit; opacity: 0.85; }
    .summary-row.tone-positive .summary-val { color: #047857; }
    .summary-row.tone-negative .summary-val { color: #b91c1c; }
    .summary-row.summary-highlight .summary-val { color: inherit; }
    .summary-label { display: flex; flex-direction: column; }
    .summary-label-en { font-size: 9px; color: #64748b; }
    .summary-val { font-weight: 900; white-space: nowrap; }

    /* Custom Print Body (Force crisp black-on-white even if cloned from dark UI) */
    .custom-print-body {
      margin: 8px 0 12px;
      color: #0f172a !important;
      background: #ffffff !important;
    }
    .custom-print-body * {
      color: #0f172a !important;
      background-color: transparent !important;
      box-shadow: none !important;
    }
    .custom-print-body table {
      width: 100% !important;
      table-layout: auto !important;
      border-collapse: collapse !important;
      margin: 8px 0 !important;
      font-size: ${isA5 ? '10px' : '11px'} !important;
    }
    .custom-print-body th,
    .custom-print-body td {
      border: 1px solid #cbd5e1 !important;
      padding: 6px !important;
      text-align: right !important;
      word-break: break-word !important;
    }
    .custom-print-body th {
      background-color: #f1f5f9 !important;
      font-weight: 800 !important;
    }
    .custom-print-body button,
    .custom-print-body .no-print,
    .custom-print-body .print\\:hidden {
      display: none !important;
    }

    /* Notes & Terms */
    .notes-section { margin: 8px 0; }
    .note-box {
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 6px 8px;
      font-size: ${isThermal ? '9.5px' : '11px'};
      color: #1e293b;
      margin-bottom: 5px;
    }
    .terms-box {
      font-size: ${isThermal ? '8.5px' : '10px'};
      color: #475569;
      text-align: center;
      line-height: 1.4;
    }

    /* Signatures & Stamp */
    .signatures-row {
      display: grid;
      grid-template-columns: 1fr auto 1fr;
      align-items: end;
      gap: 16px;
      margin-top: 18px;
      padding-top: 10px;
      border-top: 1px dashed #cbd5e1;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .signatures-row.sig-thermal {
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-top: 10px;
    }
    .sig-box { text-align: center; }
    .sig-title { font-size: 11px; font-weight: 800; color: #0f172a; }
    .sig-title-en { font-size: 9px; color: #64748b; }
    .sig-line {
      margin-top: 26px;
      border-bottom: 1px solid #475569;
      width: 85%;
      margin-left: auto;
      margin-right: auto;
    }
    .stamp-box { display: flex; justify-content: center; align-items: center; }
    .shop-stamp-img {
      max-width: 78px;
      max-height: 78px;
      object-fit: contain;
      opacity: 0.9;
    }

    /* Footer */
    .doc-footer {
      margin-top: ${isThermal ? '8px' : '14px'};
      padding-top: 6px;
      border-top: 1px solid #e2e8f0;
      text-align: center;
    }
    .footer-note {
      font-size: ${is58 ? '8.5px' : isThermal ? '9.5px' : '11px'};
      font-weight: 700;
      color: #334155;
    }
    .footer-meta {
      font-size: 8.5px;
      color: #94a3b8;
      margin-top: 2px;
    }

    @media print {
      html, body { background: #ffffff !important; }
      .page-root { max-width: 100% !important; margin: 0 !important; }
    }
  </style>
</head>
<body>
  <div class="page-root tpl-${templateId}">
    ${headerHtml}
    ${titleBannerHtml}
    ${metaHtml}
    ${voucherBoxHtml}
    ${tableHtml}
    ${customHtmlSection}
    ${summaryHtml}
    ${notesHtml}
    ${signaturesHtml}
    ${footerHtml}
  </div>
</body>
</html>`;
}

export function buildDocumentShareText(
  payload: BilingualDocumentPayload,
  identityOverride?: Partial<ShopPrintIdentity>
): string {
  const identity = resolveShopPrintConfig(identityOverride);
  const lines: string[] = [
    `*${identity.shopName}*`,
    identity.shopNameEn && identity.shopNameEn !== identity.shopName ? identity.shopNameEn : '',
    identity.shopPhone ? `الهاتف: ${identity.shopPhone}` : '',
    '━━━━━━━━━━━━━━━━━━━━',
    `*${payload.titleAr}* (${payload.titleEn})`,
    payload.documentNumber ? `رقم المستند: #${payload.documentNumber}` : '',
    payload.dateText ? `التاريخ: ${payload.dateText}` : '',
    payload.partyName ? `${payload.partyTitleAr || 'العميل'}: ${payload.partyName}${payload.partyPhone ? ` (${payload.partyPhone})` : ''}` : ''
  ].filter(Boolean);

  if (typeof payload.voucherAmount === 'number') {
    lines.push(
      `المبلغ: *${Number(payload.voucherAmount).toLocaleString('en-US')} ${payload.voucherCurrency || identity.currency}*`
    );
    if (payload.voucherReason) lines.push(`البيان: ${payload.voucherReason}`);
  }

  if (payload.rows && payload.rows.length > 0 && payload.columns && payload.columns.length > 0) {
    lines.push('────────────────────');
    const maxPreviewRows = 12;
    payload.rows.slice(0, maxPreviewRows).forEach((row, i) => {
      const summaryLine = payload.columns!
        .map((c) => `${c.labelAr}: ${row[c.key] ?? '—'}`)
        .join(' | ');
      lines.push(`${i + 1}. ${summaryLine}`);
    });
    if (payload.rows.length > maxPreviewRows) {
      lines.push(`... (+${payload.rows.length - maxPreviewRows} بنود أخرى)`);
    }
  }

  if (payload.summaryRows && payload.summaryRows.length > 0) {
    lines.push('────────────────────');
    payload.summaryRows.forEach((s) => {
      lines.push(`${s.labelAr}: *${s.value}*`);
    });
  }

  if (payload.notes) {
    lines.push(`ملاحظات: ${payload.notes}`);
  }

  lines.push('━━━━━━━━━━━━━━━━━━━━');
  if (identity.invoiceFooter) lines.push(identity.invoiceFooter);
  return lines.join('\n');
}

function triggerIframeOrNativePrint(html: string, title: string): void {
  if (typeof window === 'undefined') return;

  const winAny = window as any;
  if (winAny.AndroidNativeBridge && typeof winAny.AndroidNativeBridge.printHtml === 'function') {
    try {
      winAny.AndroidNativeBridge.printHtml(html, title || 'JAM Document');
      return;
    } catch (e) {
      console.warn('[PrintTemplatesEngine] AndroidNativeBridge.printHtml failed, falling back to iframe print:', e);
    }
  }

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentWindow?.document;
  if (!iframeDoc) {
    document.body.removeChild(iframe);
    return;
  }

  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  const runPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (e) {
      console.warn('[PrintTemplatesEngine] iframe.print failed:', e);
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 2500);
    }
  };

  setTimeout(runPrint, 320);
}

/**
 * فتح نافذة معاينة وطباعة ومشاركة موحدة داخل التطبيق (بدون window.open وبدون window.alert)
 * تدعم التبديل اللحظي بين مقاسات الورق (A4 / A5 / 80mm / 58mm) والتصاميم الـ 3 والطباعة المباشرة
 */
export function openUnifiedPrintPreview(
  payload: BilingualDocumentPayload,
  options: BuildDocumentOptions & { autoPrint?: boolean } = {}
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const identity = resolveShopPrintConfig(options.identity);
  const categoryPref =
    identity.documentTemplates.categories[payload.category] ||
    createDefaultDocumentTemplatesConfig().categories[payload.category];

  let activeTemplate: TemplateDesignId = options.templateId || categoryPref.templateId;
  let activePaper: PaperSizeId = options.paperSize || categoryPref.paperSize;

  if (options.autoPrint) {
    const html = buildBilingualDocumentHtml(payload, {
      identity,
      templateId: activeTemplate,
      paperSize: activePaper
    });
    triggerIframeOrNativePrint(html, payload.titleAr);
    return;
  }

  // Remove any previously open preview overlay
  const existing = document.getElementById('jam-unified-print-preview-modal');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'jam-unified-print-preview-modal';
  overlay.dir = 'rtl';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:999999;background:rgba(2,6,23,0.82);backdrop-filter:blur(4px);display:flex;flex-direction:column;font-family:Cairo,Tajawal,Segoe UI,sans-serif;';

  const toolbar = document.createElement('div');
  toolbar.style.cssText =
    'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;background:#0f172a;color:#f8fafc;border-bottom:1px solid #334155;';

  const titleArea = document.createElement('div');
  titleArea.style.cssText = 'display:flex;flex-direction:column;gap:2px;min-width:160px;';
  titleArea.innerHTML = `
    <div style="font-weight:900;font-size:14px;color:#ffffff;">${escapeHtml(payload.titleAr)}</div>
    <div style="font-size:11px;color:#94a3b8;">${escapeHtml(identity.shopName)} • معاينة قبل الطباعة والتصدير</div>
  `;

  const controlsArea = document.createElement('div');
  controlsArea.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:8px;';

  // Paper size select
  const paperSelect = document.createElement('select');
  paperSelect.style.cssText =
    'background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:8px;padding:7px 10px;font-size:12px;font-weight:700;cursor:pointer;';
  PAPER_SIZES_META.forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `${p.labelAr} (${p.id})`;
    if (p.id === activePaper) opt.selected = true;
    paperSelect.appendChild(opt);
  });

  // Template select
  const templateSelect = document.createElement('select');
  templateSelect.style.cssText =
    'background:#1e293b;color:#f8fafc;border:1px solid #475569;border-radius:8px;padding:7px 10px;font-size:12px;font-weight:700;cursor:pointer;';
  TEMPLATE_DESIGNS_META.forEach((t) => {
    const opt = document.createElement('option');
    opt.value = t.id;
    opt.textContent = `تصميم: ${t.nameAr}`;
    if (t.id === activeTemplate) opt.selected = true;
    templateSelect.appendChild(opt);
  });

  const feedbackSpan = document.createElement('span');
  feedbackSpan.style.cssText = 'font-size:11px;font-weight:800;color:#34d399;display:none;';

  const showToast = (msg: string) => {
    feedbackSpan.textContent = msg;
    feedbackSpan.style.display = 'inline';
    setTimeout(() => {
      feedbackSpan.style.display = 'none';
    }, 2800);
  };

  // Print button
  const printBtn = document.createElement('button');
  printBtn.type = 'button';
  printBtn.textContent = 'طباعة الآن';
  printBtn.style.cssText =
    'background:#059669;color:#ffffff;border:none;border-radius:8px;padding:8px 16px;font-size:12px;font-weight:900;cursor:pointer;';

  // Share button
  const shareBtn = document.createElement('button');
  shareBtn.type = 'button';
  shareBtn.textContent = 'مشاركة / نسخ';
  shareBtn.style.cssText =
    'background:#0284c7;color:#ffffff;border:none;border-radius:8px;padding:8px 14px;font-size:12px;font-weight:900;cursor:pointer;';

  // Download HTML button
  const downloadBtn = document.createElement('button');
  downloadBtn.type = 'button';
  downloadBtn.textContent = 'حفظ نسخة';
  downloadBtn.style.cssText =
    'background:#334155;color:#f8fafc;border:1px solid #475569;border-radius:8px;padding:8px 12px;font-size:12px;font-weight:800;cursor:pointer;';

  // Close button
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.textContent = 'إغلاق ✕';
  closeBtn.style.cssText =
    'background:#dc2626;color:#ffffff;border:none;border-radius:8px;padding:8px 14px;font-size:12px;font-weight:900;cursor:pointer;';

  controlsArea.append(feedbackSpan, paperSelect, templateSelect, printBtn, shareBtn, downloadBtn, closeBtn);
  toolbar.append(titleArea, controlsArea);

  const stage = document.createElement('div');
  stage.style.cssText =
    'flex:1;overflow:auto;display:flex;justify-content:center;align-items:flex-start;padding:18px;background:#1e293b;';

  const iframe = document.createElement('iframe');
  iframe.title = payload.titleAr;
  iframe.style.cssText =
    'background:#ffffff;border:none;border-radius:10px;box-shadow:0 20px 50px rgba(0,0,0,0.45);min-height:76vh;transition:width 0.2s ease;';

  stage.appendChild(iframe);
  overlay.append(toolbar, stage);
  document.body.appendChild(overlay);

  let currentHtml = '';

  const renderPreview = () => {
    currentHtml = buildBilingualDocumentHtml(payload, {
      identity,
      templateId: activeTemplate,
      paperSize: activePaper
    });
    iframe.style.width =
      activePaper === '58mm'
        ? '250px'
        : activePaper === '80mm'
          ? '340px'
          : activePaper === 'A5'
            ? '600px'
            : 'min(860px, 96vw)';
    iframe.srcdoc = currentHtml;
  };

  renderPreview();

  paperSelect.addEventListener('change', () => {
    activePaper = paperSelect.value as PaperSizeId;
    renderPreview();
  });

  templateSelect.addEventListener('change', () => {
    activeTemplate = templateSelect.value as TemplateDesignId;
    renderPreview();
  });

  printBtn.addEventListener('click', () => {
    triggerIframeOrNativePrint(currentHtml, payload.titleAr);
  });

  shareBtn.addEventListener('click', async () => {
    const shareText = buildDocumentShareText(payload, identity);
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${payload.titleAr} - ${identity.shopName}`,
          text: shareText
        });
        showToast('تمت المشاركة بنجاح');
        return;
      }
    } catch {}

    try {
      await navigator.clipboard.writeText(shareText);
      showToast('تم نسخ ملخص المستند للمشاركة');
    } catch {
      showToast('تعذر النسخ التلقائي');
    }
  });

  downloadBtn.addEventListener('click', () => {
    try {
      const blob = new Blob([currentHtml], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${payload.category}_${payload.documentNumber || Date.now()}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('تم حفظ نسخة المستند');
    } catch {
      showToast('تعذر حفظ النسخة');
    }
  });

  const closeOverlay = () => {
    window.removeEventListener('keydown', onEsc);
    overlay.remove();
  };

  const onEsc = (e: KeyboardEvent) => {
    if (e.key === 'Escape') closeOverlay();
  };
  window.addEventListener('keydown', onEsc);
  closeBtn.addEventListener('click', closeOverlay);
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay || e.target === stage) closeOverlay();
  });
}

export function buildSampleDocumentForCategory(
  category: DocumentTemplateCategory,
  identityOverride?: Partial<ShopPrintIdentity>
): BilingualDocumentPayload {
  const id = resolveShopPrintConfig(identityOverride);
  const cur = id.currency || 'ر.ي';
  const nowStr = new Date().toLocaleDateString('ar-EG');

  switch (category) {
    case 'sales':
      return {
        category: 'sales',
        titleAr: 'فاتورة مبيعات ضريبية مبسطة',
        titleEn: 'SALES INVOICE',
        documentNumber: 'INV-2026-0412',
        dateText: nowStr,
        statusBadgeAr: 'مدفوعة',
        statusBadgeEn: 'PAID',
        partyTitleAr: 'العميل',
        partyName: 'محمد عبدالله الصنعاني',
        partyPhone: '777123456',
        issuerName: 'كاشير الفرع الرئيسي',
        meta: [{ labelAr: 'طريقة الدفع', labelEn: 'Payment', value: 'نقدي / Cash' }],
        columns: [
          { key: 'idx', labelAr: '#', width: '8%', align: 'center', isNumeric: true },
          { key: 'name', labelAr: 'الصنف', labelEn: 'Item', width: '44%', align: 'right' },
          { key: 'qty', labelAr: 'الكمية', labelEn: 'Qty', width: '12%', align: 'center', isNumeric: true },
          { key: 'price', labelAr: 'السعر', labelEn: 'Price', width: '18%', align: 'center', isNumeric: true },
          { key: 'total', labelAr: 'الإجمالي', labelEn: 'Total', width: '18%', align: 'left', isNumeric: true }
        ],
        rows: [
          { idx: 1, name: 'شاشة أصلية Samsung A54 OLED', qty: 1, price: 28000, total: 28000 },
          { idx: 2, name: 'شاحن سريع أصلي 45W Type-C', qty: 2, price: 4500, total: 9000 },
          { idx: 3, name: 'حماية زجاجية نانو مقوى', qty: 1, price: 1500, total: 1500 }
        ],
        summaryRows: [
          { labelAr: 'المجموع الفرعي', labelEn: 'Subtotal', value: `38,500 ${cur}` },
          { labelAr: 'الخصم', labelEn: 'Discount', value: `500 ${cur}` },
          { labelAr: 'الإجمالي النهائي', labelEn: 'Grand Total', value: `38,000 ${cur}`, highlight: true }
        ],
        notes: 'البضاعة المباعة ترد وتستبدل خلال 3 أيام وفق شروط الفاتورة الأصلية.'
      };

    case 'returns':
      return {
        category: 'returns',
        titleAr: 'فاتورة مرتجع واسترداد مبيعات',
        titleEn: 'SALES RETURN & REFUND',
        documentNumber: 'RET-2026-0084',
        dateText: nowStr,
        statusBadgeAr: 'مرتجع معتمد',
        statusBadgeEn: 'REFUNDED',
        partyTitleAr: 'العميل',
        partyName: 'أحمد يحيى المتوكل',
        partyPhone: '771234567',
        issuerName: 'مدير المبيعات',
        meta: [{ labelAr: 'رقم الفاتورة الأصلية', labelEn: 'Original Inv', value: '#INV-2026-0398' }],
        columns: [
          { key: 'name', labelAr: 'الصنف المرتجع', labelEn: 'Returned Item', width: '50%', align: 'right' },
          { key: 'qty', labelAr: 'الكمية', labelEn: 'Qty', width: '14%', align: 'center', isNumeric: true },
          { key: 'reason', labelAr: 'السبب', labelEn: 'Reason', width: '18%', align: 'center' },
          { key: 'total', labelAr: 'المبلغ المسترد', labelEn: 'Refund', width: '18%', align: 'left', isNumeric: true }
        ],
        rows: [
          { name: 'بطارية أصلية iPhone 13 Pro', qty: 1, reason: 'استبدال', total: 12500 }
        ],
        summaryRows: [
          { labelAr: 'إجمالي المبلغ المسترد للعميل', labelEn: 'Total Refunded', value: `12,500 ${cur}`, highlight: true }
        ]
      };

    case 'maintenance':
      return {
        category: 'maintenance',
        titleAr: 'إيصال استلام وكرت صيانة',
        titleEn: 'MAINTENANCE & WARRANTY TICKET',
        documentNumber: 'MNT-2026-1029',
        dateText: nowStr,
        statusBadgeAr: 'قيد الفحص',
        statusBadgeEn: 'IN SERVICE',
        partyTitleAr: 'صاحب الجهاز',
        partyName: 'علي حسين القباطي',
        partyPhone: '770998877',
        issuerName: 'قسم الصيانة الفنية',
        meta: [
          { labelAr: 'نوع الجهاز والموديل', labelEn: 'Device', value: 'iPhone 14 Pro Max — 256GB' },
          { labelAr: 'العطل المبلغ عنه', labelEn: 'Reported Issue', value: 'تغيير شاشة + فحص منفذ الشحن' },
          { labelAr: 'الرقم التسلسلي / IMEI', labelEn: 'Serial/IMEI', value: '356890112233445' },
          { labelAr: 'مدة الضمان', labelEn: 'Warranty', value: '14 يوماً على قطعة الغيار' }
        ],
        summaryRows: [
          { labelAr: 'التكلفة التقديرية', labelEn: 'Estimated Cost', value: `45,000 ${cur}` },
          { labelAr: 'المدفوع مقدماً', labelEn: 'Advance Paid', value: `15,000 ${cur}`, tone: 'positive' },
          { labelAr: 'المتبقي عند الاستلام', labelEn: 'Balance Due', value: `30,000 ${cur}`, highlight: true }
        ],
        notes: 'يرجى إبراز هذا الإيصال عند استلام الجهاز. المحل غير مسؤول عن الأجهزة المتروكة لأكثر من 30 يوماً.'
      };

    case 'receipt_voucher':
      return {
        category: 'receipt_voucher',
        titleAr: 'سند قبض نقدي / تحويلي',
        titleEn: 'RECEIPT VOUCHER',
        documentNumber: 'RV-2026-0519',
        dateText: nowStr,
        statusBadgeAr: 'مقبوض',
        statusBadgeEn: 'RECEIVED',
        partyTitleAr: 'استلمنا من السيد / السادة',
        partyName: 'مؤسسة الأفق للتجارة والاتصالات',
        partyPhone: '777445566',
        issuerName: 'أمين الصندوق',
        voucherAmount: 150000,
        voucherCurrency: cur,
        voucherPaymentMethod: 'تحويل بنكي — الكريمي',
        voucherReason: 'دفعة من حساب المشتريات الآجلة وتصفية رصيد الفاتورة #310',
        summaryRows: [
          { labelAr: 'الرصيد السابق', labelEn: 'Previous Balance', value: `220,000 ${cur}` },
          { labelAr: 'المبلغ المقبوض', labelEn: 'Received Amount', value: `150,000 ${cur}`, tone: 'positive' },
          { labelAr: 'الرصيد المتبقي', labelEn: 'Remaining Balance', value: `70,000 ${cur}`, highlight: true }
        ]
      };

    case 'payment_voucher':
      return {
        category: 'payment_voucher',
        titleAr: 'سند صرف وخرج مالي',
        titleEn: 'PAYMENT & EXPENSE VOUCHER',
        documentNumber: 'PV-2026-0211',
        dateText: nowStr,
        statusBadgeAr: 'مصروف',
        statusBadgeEn: 'PAID OUT',
        partyTitleAr: 'يصرف لأمر السيد / الجهة',
        partyName: 'شركة النخبة لتوريد قطع الغيار',
        partyPhone: '775332211',
        issuerName: 'المحاسب المالي',
        voucherAmount: 85000,
        voucherCurrency: cur,
        voucherPaymentMethod: 'نقدي من الصندوق الرئيسي',
        voucherReason: 'سداد دفعة توريد شحنة إكسسوارات وشاشات شهرية'
      };

    case 'commission_voucher':
      return {
        category: 'commission_voucher',
        titleAr: 'سند صرف نسبة وعمولات',
        titleEn: 'COMMISSION PAYOUT VOUCHER',
        documentNumber: 'COM-2026-0092',
        dateText: nowStr,
        statusBadgeAr: 'معتمد للصرف',
        statusBadgeEn: 'APPROVED',
        partyTitleAr: 'المستفيد (الموظف / الفني)',
        partyName: 'م. طارق صالح — فني صيانة أول',
        partyPhone: '773112233',
        issuerName: 'إدارة الموارد والمحاسبة',
        voucherAmount: 42500,
        voucherCurrency: cur,
        voucherPaymentMethod: 'نقدي — تسوية عمولات شهرية',
        voucherReason: 'عمولة صيانة 18 جهازاً + نسبة مبيعات قطع غيار للفترة الحالية',
        columns: [
          { key: 'desc', labelAr: 'البيان', labelEn: 'Description', width: '50%', align: 'right' },
          { key: 'rate', labelAr: 'النسبة', labelEn: 'Rate', width: '20%', align: 'center', isNumeric: true },
          { key: 'amount', labelAr: 'العمولة المستحقة', labelEn: 'Commission', width: '30%', align: 'left', isNumeric: true }
        ],
        rows: [
          { desc: 'عمولة أعمال الصيانة المكتملة', rate: '15%', amount: 34500 },
          { desc: 'حافز مبيعات الإكسسوارات', rate: '5%', amount: 8000 }
        ],
        summaryRows: [
          { labelAr: 'صافي العمولة المصروفة', labelEn: 'Net Commission Paid', value: `42,500 ${cur}`, highlight: true }
        ]
      };

    case 'salary_voucher':
      return {
        category: 'salary_voucher',
        titleAr: 'سند صرف معاش وراتب شهري',
        titleEn: 'MONTHLY SALARY VOUCHER',
        documentNumber: 'SAL-2026-0301',
        dateText: nowStr,
        statusBadgeAr: 'تم التسليم',
        statusBadgeEn: 'DISBURSED',
        partyTitleAr: 'اسم الموظف',
        partyName: 'خالد محمد الحميري',
        partyPhone: '774556677',
        issuerName: 'إدارة المتجر',
        meta: [
          { labelAr: 'المسمى الوظيفي', labelEn: 'Role', value: 'محاسب وكاشير رئيسي' },
          { labelAr: 'عن شهر', labelEn: 'Period', value: 'الشهر المالي الحالي' }
        ],
        voucherAmount: 135000,
        voucherCurrency: cur,
        voucherPaymentMethod: 'نقدي من الصندوق',
        voucherReason: 'صافي راتب الشهر بعد إضافة البدلات وخصم السلف',
        columns: [
          { key: 'item', labelAr: 'البند المالي', labelEn: 'Payroll Component', width: '65%', align: 'right' },
          { key: 'val', labelAr: 'المبلغ', labelEn: 'Amount', width: '35%', align: 'left', isNumeric: true }
        ],
        rows: [
          { item: 'الراتب الأساسي (Base Salary)', val: 130000 },
          { item: 'بدل مواصلات ومكافآت (Allowances)', val: 20000 },
          { item: 'استقطاع سلف مسحوبة (Advances)', val: -15000 }
        ],
        summaryRows: [
          { labelAr: 'صافي المعاش المستلم', labelEn: 'Net Salary Paid', value: `135,000 ${cur}`, highlight: true }
        ]
      };

    case 'reports':
    default:
      return {
        category: 'reports',
        titleAr: 'كشف حساب وتقرير مالي تفصيلي',
        titleEn: 'FINANCIAL STATEMENT & REPORT',
        documentNumber: 'RPT-2026-0045',
        dateText: nowStr,
        issuerName: 'إدارة النظام المحاسبي',
        meta: [
          { labelAr: 'الفترة الزمنية', labelEn: 'Period', value: 'من بداية الشهر حتى تاريخه' },
          { labelAr: 'العملة الأساسية', labelEn: 'Currency', value: cur }
        ],
        columns: [
          { key: 'date', labelAr: 'التاريخ', labelEn: 'Date', width: '18%', align: 'center', isNumeric: true },
          { key: 'ref', labelAr: 'المرجع', labelEn: 'Ref', width: '16%', align: 'center' },
          { key: 'desc', labelAr: 'البيان والحركة', labelEn: 'Description', width: '34%', align: 'right' },
          { key: 'debit', labelAr: 'مدين / عليه', labelEn: 'Debit', width: '16%', align: 'center', isNumeric: true },
          { key: 'credit', labelAr: 'دائن / له', labelEn: 'Credit', width: '16%', align: 'left', isNumeric: true }
        ],
        rows: [
          { date: nowStr, ref: 'INV-412', desc: 'مبيعات فواتير تجزئة وجملة', debit: 0, credit: 245000 },
          { date: nowStr, ref: 'MNT-109', desc: 'إيرادات مركز الصيانة', debit: 0, credit: 68000 },
          { date: nowStr, ref: 'PV-211', desc: 'مصروفات تشغيلية وتوريد قطع', debit: 85000, credit: 0 }
        ],
        summaryRows: [
          { labelAr: 'إجمالي الإيرادات (الدائن)', labelEn: 'Total Credits', value: `313,000 ${cur}`, tone: 'positive' },
          { labelAr: 'إجمالي المصروفات (المدين)', labelEn: 'Total Debits', value: `85,000 ${cur}`, tone: 'negative' },
          { labelAr: 'صافي الرصيد النهائي', labelEn: 'Net Balance', value: `228,000 ${cur}`, highlight: true }
        ]
      };
  }
}

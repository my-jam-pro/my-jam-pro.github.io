import {
  DocumentTemplateCategory,
  PaperSizeId,
  openUnifiedPrintPreview,
  resolveShopPrintConfig
} from '../services/printTemplatesEngine';

/**
 * Custom Print Utility for Smart POS & ERP System
 * Routes any printed DOM section through the unified bilingual template engine
 * with shop AR/EN header, logo, dark-mode stripping, and paper-size switcher.
 */
export function handlePrintSection(
  elementId: string,
  title?: string,
  storeCustomName?: string,
  options?: { category?: DocumentTemplateCategory; paperSize?: PaperSizeId; titleEn?: string }
): void {
  const element = document.getElementById(elementId);
  if (!element) {
    console.warn(`[Print] Printable section not found: ${elementId}`);
    return;
  }

  const identity = resolveShopPrintConfig(
    storeCustomName && storeCustomName !== 'Jam system pro' && storeCustomName !== 'JAM System Pro'
      ? { shopName: storeCustomName }
      : undefined
  );

  const documentTitle = title || `تقرير ${identity.shopName}`;
  const clone = element.cloneNode(true) as HTMLElement;

  // Strip interactive controls, hidden badges, and dark-mode utility classes that hurt paper contrast
  clone.querySelectorAll('button, .no-print, .print\\:hidden, script, style').forEach((el) => el.remove());

  openUnifiedPrintPreview(
    {
      category: options?.category || 'reports',
      titleAr: documentTitle,
      titleEn: options?.titleEn || 'OFFICIAL REPORT & STATEMENT',
      customBodyHtml: clone.innerHTML
    },
    {
      identity,
      paperSize: options?.paperSize
    }
  );
}

/**
 * 👑 Dynamic Royal System Assets & App Icon Resolver
 */

export const MERCHANT_LOGO = "/assets/icons/merchant-app-icon.png?v=royal104";
export const CUSTOMER_LOGO = "/assets/icons/customer-vip-icon.png?v=royal104";

export function getActiveAppLogo(): string {
  if (typeof window !== 'undefined') {
    const path = window.location.pathname || '';
    const search = window.location.search || '';
    const activeVar = localStorage.getItem('JAM_APP_VARIANT') || (window as any).JAM_APP_VARIANT || '';
    if (
      path.startsWith('/portal') ||
      path.startsWith('/cp') ||
      path.startsWith('/customer') ||
      search.includes('JAM_PORTAL') ||
      search.includes('CUSTOMER') ||
      activeVar.includes('CUSTOMER') ||
      activeVar.includes('PORTAL') ||
      activeVar === 'store_pro'
    ) {
      return CUSTOMER_LOGO;
    }
  }
  return MERCHANT_LOGO;
}

export const SYSTEM_LOGO = getActiveAppLogo();

/**
 * 🔗 storeLinkService.ts
 * =========================================================================
 * JAM System Pro - Resilient Store Link & Domain Routing Engine
 * =========================================================================
 * Manages production cloud domains, local Wi-Fi LAN mesh links, and strictly
 * prevents sandbox/preview dev domains (e.g. europe-west1.run.app, run.app,
 * aistudio.google.com) from being encoded into customer QR codes and causing
 * 404 Page Not Found or Connection Timed Out errors on external devices.
 */

export const DEFAULT_PRODUCTION_DOMAIN = 'https://gen-lang-client-0254582746.web.app';
export const LIVE_FALLBACK_DOMAIN = DEFAULT_PRODUCTION_DOMAIN;
export const OFFICIAL_BRAND_DOMAIN = 'https://jam-pro.net';
export const LAN_DEFAULT_PORT = 8765;

export interface StoreLinkConfig {
  shopId: string;
  customCloudDomain?: string;
  lanIp?: string;
  useHashRouting?: boolean;
}

class StoreLinkService {
  private STORAGE_KEY_CUSTOM_DOMAIN = 'jam_shop_production_cloud_domain';
  private STORAGE_KEY_LAN_IP = 'jam_cashier_lan_ip';

  /**
   * Check if an origin or URL belongs to a temporary preview sandbox (run.app,
   * aistudio.google.com) or local dev machine. These domains must NEVER be used
   * as final cloud QR URLs.
   */
  public isDevOrSandboxUrl(urlOrOrigin: string): boolean {
    if (!urlOrOrigin) return true;
    const lower = urlOrOrigin.toLowerCase().trim();
    return (
      lower.includes('run.app') ||
      lower.includes('aistudio.google.com') ||
      lower.includes('googleusercontent.com') ||
      lower.includes('localhost') ||
      lower.includes('127.0.0.1') ||
      lower.includes('0.0.0.0') ||
      lower.includes('capacitor://') ||
      lower.startsWith('file:')
    );
  }

  /**
   * Check if an origin or hostname is a private local Wi-Fi IPv4 address
   */
  public isPrivateLanAddress(urlOrHost: string): boolean {
    if (!urlOrHost) return false;
    return (
      /(^|\/\/)(192\.168\.\d{1,3}\.\d{1,3})(:\d+)?(\/|$)/.test(urlOrHost) ||
      /(^|\/\/)(10\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d+)?(\/|$)/.test(urlOrHost) ||
      /(^|\/\/)(172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?(\/|$)/.test(urlOrHost)
    );
  }

  /**
   * Resolves the official cloud production domain:
   * 1. Explicit custom domain passed by the merchant (if not a sandbox/run.app URL)
   * 2. Saved merchant custom domain in localStorage (if not a sandbox/run.app URL)
   * 3. Current window.location.origin ONLY if it is a real public production domain
   *    (strictly blocks run.app, aistudio.google.com, localhost, and private LAN IPs)
   * 4. Fixed default Firebase Hosting production URL (DEFAULT_PRODUCTION_DOMAIN)
   */
  public getProductionCloudDomain(customDomain?: string): string {
    // 1. Explicit domain passed
    if (customDomain && customDomain.trim()) {
      const clean = customDomain.trim();
      if (!this.isDevOrSandboxUrl(clean) && !this.isPrivateLanAddress(clean)) {
        return this.normalizeDomain(clean);
      }
    }

    // 2. Saved merchant custom domain in localStorage
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(this.STORAGE_KEY_CUSTOM_DOMAIN);
        if (saved && saved.trim()) {
          const clean = saved.trim();
          if (!this.isDevOrSandboxUrl(clean) && !this.isPrivateLanAddress(clean)) {
            return this.normalizeDomain(clean);
          } else {
            // Purge stale run.app or sandbox domain from localStorage
            localStorage.removeItem(this.STORAGE_KEY_CUSTOM_DOMAIN);
          }
        }
      } catch (e) {}

      // 3. Current window.location.origin ONLY if it is a genuine public cloud domain
      const origin = window.location.origin;
      if (origin && !this.isDevOrSandboxUrl(origin) && !this.isPrivateLanAddress(origin)) {
        return this.normalizeDomain(origin);
      }
    }

    // 4. Default Official Firebase Hosting Production Domain
    return DEFAULT_PRODUCTION_DOMAIN;
  }

  /**
   * Persist custom production domain configured by merchant
   */
  public setCustomCloudDomain(domain: string): void {
    if (typeof window === 'undefined') return;
    try {
      const trimmed = domain.trim();
      if (!trimmed || this.isDevOrSandboxUrl(trimmed)) {
        localStorage.setItem(this.STORAGE_KEY_CUSTOM_DOMAIN, DEFAULT_PRODUCTION_DOMAIN);
        return;
      }
      const clean = this.normalizeDomain(trimmed);
      localStorage.setItem(this.STORAGE_KEY_CUSTOM_DOMAIN, clean);
    } catch (e) {
      console.warn('Could not save custom cloud domain:', e);
    }
  }

  /**
   * Remove custom cloud domain to restore system default
   */
  public clearCustomCloudDomain(): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(this.STORAGE_KEY_CUSTOM_DOMAIN);
    } catch (e) {}
  }

  /**
   * Normalize domain string (ensures https:// and removes trailing slash,
   * and rejects run.app / aistudio.google.com preview origins)
   */
  public normalizeDomain(domain: string): string {
    let clean = (domain || '').trim();
    if (!clean || this.isDevOrSandboxUrl(clean)) {
      return DEFAULT_PRODUCTION_DOMAIN;
    }

    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
      clean = `https://${clean}`;
    }
    // Remove trailing slash and any path suffix if someone pasted a full URL
    try {
      const parsed = new URL(clean);
      if (this.isDevOrSandboxUrl(parsed.origin)) {
        return DEFAULT_PRODUCTION_DOMAIN;
      }
      return parsed.origin.replace(/\/+$/, '');
    } catch {
      return clean.replace(/\/+$/, '');
    }
  }

  /**
   * Cleans store ID removing master- prefix, whitespace, and URI artifacts
   */
  public cleanStoreId(shopId?: string): string {
    if (!shopId || !shopId.trim()) {
      if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('last_visited_shop_id') ||
                       localStorage.getItem('jam_admin_store_id') ||
                       localStorage.getItem('jam_shop_owner_id') ||
                       localStorage.getItem('jam_linked_store_id');
        if (stored && stored.trim()) {
          return decodeURIComponent(stored).replace(/^master-/, '').trim();
        }
      }
      return 'main_store';
    }
    return decodeURIComponent(shopId).replace(/^master-/, '').trim() || 'main_store';
  }

  /**
   * 🌐 Generate Production Cloud Self-Order URL
   * Always uses the official production domain (never run.app or aistudio.google.com)
   * Format: `${productionDomain}/order/${shopId}`
   */
  public generateCloudOrderUrl(shopId: string, customDomain?: string, _useHash = false): string {
    const baseDomain = this.getProductionCloudDomain(customDomain);
    const cleanShopId = encodeURIComponent(this.cleanStoreId(shopId));
    return `${baseDomain}/portal?shop=${cleanShopId}`;
  }

  /**
   * 📶 Generate Local Wi-Fi Router Hub Link (Zero-Internet LAN QR)
   * Format: `http://${localServerIp}:8765/portal?shop=${shopId}`
   * Opens directly from any phone connected to the same Wi-Fi router without internet.
   */
  public generateLanOrderUrl(shopId: string, customLanIp?: string): string {
    let ip = customLanIp;
    if (!ip && typeof window !== 'undefined') {
      try {
        ip = localStorage.getItem(this.STORAGE_KEY_LAN_IP) || '';
      } catch (e) {}
    }

    if (!ip || ip.trim() === '' || ip === '127.0.0.1' || ip === 'localhost') {
      // Check current hostname if private IPv4
      if (typeof window !== 'undefined') {
        const host = window.location.hostname;
        if (
          /^192\.168\.\d{1,3}\.\d{1,3}$/.test(host) ||
          /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host) ||
          /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(host)
        ) {
          ip = host;
        }
      }
    }

    // Strip any accidental http:// or port from ip input
    let cleanIp = (ip && ip.trim()) ? ip.trim() : '192.168.1.50';
    cleanIp = cleanIp.replace(/^https?:\/\//i, '').replace(/:\d+.*$/, '').replace(/\/.*$/, '').trim() || '192.168.1.50';

    const cleanShopId = encodeURIComponent(this.cleanStoreId(shopId));

    return `http://${cleanIp}:${LAN_DEFAULT_PORT}/portal?shop=${cleanShopId}`;
  }

  /**
   * Extract internal client-side route path (e.g. `/portal?shop=${shopId}`)
   * so internal navigation opens CustomerPortal immediately without server round-trips.
   */
  public getInternalOrderRoute(shopId: string): string {
    const cleanShopId = encodeURIComponent(this.cleanStoreId(shopId));
    return `/portal?shop=${cleanShopId}`;
  }

  /**
   * Navigate internally to QuickOrderPortal via Client-Side Routing (0ms, no server round-trip)
   */
  public openInternalQuickOrderPortal(shopId: string, navigateFn?: (path: string) => void): void {
    const internalRoute = this.getInternalOrderRoute(shopId);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('last_visited_shop_id', this.cleanStoreId(shopId));
      } catch (e) {}
    }
    if (navigateFn) {
      navigateFn(internalRoute);
    } else if (typeof window !== 'undefined') {
      window.history.pushState({}, '', internalRoute);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  }

  /**
   * Get saved LAN IP
   */
  public getSavedLanIp(): string {
    if (typeof window === 'undefined') return '192.168.1.50';
    try {
      return localStorage.getItem(this.STORAGE_KEY_LAN_IP) || '192.168.1.50';
    } catch {
      return '192.168.1.50';
    }
  }

  /**
   * Save LAN IP
   */
  public setSavedLanIp(ip: string): void {
    if (typeof window === 'undefined') return;
    try {
      const cleanIp = ip.trim().replace(/^https?:\/\//i, '').replace(/:\d+.*$/, '').replace(/\/.*$/, '').trim();
      if (cleanIp) {
        localStorage.setItem(this.STORAGE_KEY_LAN_IP, cleanIp);
      }
    } catch (e) {}
  }
}

export const storeLinkService = new StoreLinkService();

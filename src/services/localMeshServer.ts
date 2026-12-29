/**
 * 🌐 JAM SYSTEM PRO - Zero-Internet Local Mesh Hub (Port 8765)
 * -------------------------------------------------------------
 * Powers offline self-orders & catalog dispatch via local Wi-Fi router.
 * Allows store customers to browse products and place orders with 0ms latency
 * even when the store's broadband or cloud internet is completely down.
 */

export const LAN_DEFAULT_PORT = 8765;

export interface LanCatalogResponse {
  success: boolean;
  shopId: string;
  shopName?: string;
  currency?: string;
  currencyRates?: Record<string, { buy: number; sell: number }>;
  products: any[];
  cachedAt: number;
  source: 'local_mesh_hub' | 'cache';
}

export interface LanOrderPayload {
  orderNumber?: string;
  shopId: string;
  customerName: string;
  customerPhone: string;
  customerType: string;
  merchantShopName?: string;
  merchantArea?: string;
  items: Array<{
    id: string;
    n: string;
    p: number;
    q: number;
  }>;
  subtotal: number;
  totalAmount: number;
  paymentMethod: 'cash' | 'transfer' | 'debt';
  notes?: string;
  fulfillmentType?: 'pickup' | 'delivery';
  workshopName?: string;
  deliveryAddress?: string;
  deliveryPhone?: string;
  driverNotes?: string;
  currencySnapshot?: any;
  timestamp: number;
}

export interface LanOrderResponse {
  success: boolean;
  orderNumber: string;
  orderId?: string;
  message?: string;
  error?: string;
}

class LocalMeshServerService {
  private cachedLanIp: string = '';
  private isCheckingHealth = false;
  private wsConnection: WebSocket | null = null;
  private subscribers: Set<(order: LanOrderPayload) => void> = new Set();

  constructor() {
    this.initLanIpDetection();
  }

  /**
   * Determine if the current client is executing in a local network / LAN IP context
   */
  public isLocalNetworkContext(): boolean {
    if (typeof window === 'undefined') return false;
    const hostname = window.location.hostname;
    const port = window.location.port;

    if (port === String(LAN_DEFAULT_PORT)) return true;

    // Detect private IPv4 subnets (192.168.x.x, 10.x.x.x, 172.16-31.x.x, 127.0.0.1, localhost)
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      /^192\.168\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
      /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}$/.test(hostname)
    ) {
      return true;
    }

    return false;
  }

  /**
   * Get target LAN Hub Base URL (defaults to detected cashier IP or window location)
   */
  public getLanBaseUrl(customIp?: string): string {
    if (typeof window === 'undefined') return `http://127.0.0.1:${LAN_DEFAULT_PORT}`;

    const host = customIp || this.getSavedLanIp() || window.location.hostname || '192.168.1.50';
    return `http://${host}:${LAN_DEFAULT_PORT}`;
  }

  /**
   * Get or load saved cashier LAN IP from localStorage
   */
  public getSavedLanIp(): string {
    if (typeof window === 'undefined') return '192.168.1.50';
    try {
      return localStorage.getItem('jam_cashier_lan_ip') || this.cachedLanIp || '192.168.1.50';
    } catch {
      return '192.168.1.50';
    }
  }

  public setSavedLanIp(ip: string): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem('jam_cashier_lan_ip', ip.trim());
      this.cachedLanIp = ip.trim();
    } catch (e) {
      console.warn('Could not persist LAN IP:', e);
    }
  }

  /**
   * Attempt to auto-detect local network IP using WebRTC IP leak (client-side)
   */
  private initLanIpDetection(): void {
    if (typeof window === 'undefined') return;

    // If currently running from a private IP, set it immediately
    const currentHost = window.location.hostname;
    if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(currentHost) || /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(currentHost)) {
      this.cachedLanIp = currentHost;
      this.setSavedLanIp(currentHost);
      return;
    }

    try {
      const RTCPeerConnectionClass = window.RTCPeerConnection || (window as any).webkitRTCPeerConnection;
      if (!RTCPeerConnectionClass) return;

      const pc = new RTCPeerConnectionClass({ iceServers: [] });
      pc.createDataChannel('');
      pc.createOffer().then(offer => pc.setLocalDescription(offer)).catch(() => {});

      pc.onicecandidate = (ice) => {
        if (!ice || !ice.candidate || !ice.candidate.candidate) return;
        const candidate = ice.candidate.candidate;
        const ipMatch = candidate.match(/([0-9]{1,3}(\.[0-9]{1,3}){3})/);
        if (ipMatch) {
          const detectedIp = ipMatch[1];
          if (
            /^192\.168\.\d{1,3}\.\d{1,3}$/.test(detectedIp) ||
            /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(detectedIp)
          ) {
            this.cachedLanIp = detectedIp;
            this.setSavedLanIp(detectedIp);
            pc.close();
          }
        }
      };
    } catch {
      // Ignore WebRTC errors gracefully
    }
  }

  /**
   * Check if the Local Mesh Hub on port 8765 is reachable
   */
  public async checkLanServerHealth(targetIp?: string): Promise<boolean> {
    const baseUrl = this.getLanBaseUrl(targetIp);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1800);

    try {
      const response = await fetch(`${baseUrl}/api/health`, {
        method: 'GET',
        signal: controller.signal,
        headers: { 'Accept': 'application/json' }
      });
      clearTimeout(timeout);
      return response.ok;
    } catch {
      clearTimeout(timeout);
      return false;
    }
  }

  /**
   * 📡 Fetch live public catalog directly from the local cashier device
   * Endpoint: GET /api/lan-catalog/:shopId
   */
  public async fetchLanCatalog(shopId: string, customIp?: string): Promise<LanCatalogResponse | null> {
    const baseUrl = this.getLanBaseUrl(customIp);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2500);

    try {
      const response = await fetch(`${baseUrl}/api/lan-catalog/${shopId}`, {
        method: 'GET',
        signal: controller.signal,
        headers: { 'Accept': 'application/json' }
      });
      clearTimeout(timeout);

      if (response.ok) {
        const data = await response.json();
        // Also cache locally for seamless fallback
        this.cacheLocalCatalog(shopId, data);
        return data;
      }
    } catch (err) {
      clearTimeout(timeout);
      console.warn(`[LocalMesh] LAN fetch from ${baseUrl} failed, trying local storage cache:`, err);
    }

    // Fallback: check device local storage cache
    return this.getCachedLocalCatalog(shopId);
  }

  /**
   * 🚀 Submit customer self-order directly to cashier's local machine with instant push
   * Endpoint: POST /api/lan-order
   */
  public async submitLanOrder(order: LanOrderPayload, customIp?: string): Promise<LanOrderResponse> {
    const baseUrl = this.getLanBaseUrl(customIp);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);

    try {
      const response = await fetch(`${baseUrl}/api/lan-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(order),
        signal: controller.signal
      });
      clearTimeout(timeout);

      if (response.ok) {
        const resData = await response.json();
        return {
          success: true,
          orderNumber: resData.orderNumber || order.orderNumber || `JAM-${Math.floor(100000 + Math.random() * 900000)}`,
          orderId: resData.orderId,
          message: 'تم إرسال الطلب لكاشير المتجر بنجاح عبر شبكة الواي فاي المحلية'
        };
      }
    } catch (err: any) {
      clearTimeout(timeout);
      console.warn(`[LocalMesh] POST to ${baseUrl}/api/lan-order failed:`, err?.message || err);
    }

    // Save into device pending LAN orders queue for background re-sync
    try {
      const queueKey = `jam_pending_lan_orders_${order.shopId}`;
      const existing = JSON.parse(localStorage.getItem(queueKey) || '[]');
      existing.push({ ...order, queuedAt: Date.now() });
      localStorage.setItem(queueKey, JSON.stringify(existing));
    } catch (e) {}

    return {
      success: false,
      orderNumber: order.orderNumber || `JAM-${Math.floor(100000 + Math.random() * 900000)}`,
      error: 'تعذر الاتصال بسيرفر المحل المحلي. يرجى مسح باركود السلة في شاشة الكاشير.'
    };
  }

  /**
   * Cache catalog locally on client device
   */
  public cacheLocalCatalog(shopId: string, catalogData: any): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(`jam_lan_catalog_cache_${shopId}`, JSON.stringify({
        ...catalogData,
        cachedAt: Date.now()
      }));
    } catch (e) {}
  }

  public getCachedLocalCatalog(shopId: string): LanCatalogResponse | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem(`jam_lan_catalog_cache_${shopId}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...parsed,
          source: 'cache'
        };
      }
    } catch (e) {}
    return null;
  }

  /**
   * Generate Full LAN QR URL for the shop
   */
  public generateLanShopUrl(shopId: string, customIp?: string): string {
    const ip = customIp || this.getSavedLanIp() || '192.168.1.50';
    return `http://${ip}:${LAN_DEFAULT_PORT}/order/${shopId}`;
  }

  /**
   * 📲 Get direct APK download URL based on network context (Local Wi-Fi Hub vs Cloud)
   */
  public getApkDownloadUrl(customIp?: string, isLan?: boolean): string {
    const isLocal = isLan !== undefined ? isLan : this.isLocalNetworkContext();

    if (isLocal) {
      const baseUrl = this.getLanBaseUrl(customIp);
      return `${baseUrl}/download/jam-pro.apk`;
    }

    // When on standard cloud origin
    if (typeof window !== 'undefined') {
      return `${window.location.origin}/download/jam-pro.apk`;
    }

    return '/download/jam-pro.apk';
  }

  /**
   * 🔍 Probe APK status on local machine or server
   */
  public async checkLocalApkAvailability(customIp?: string): Promise<{
    available: boolean;
    filename?: string;
    sizeBytes?: number;
    sizeMb?: string;
    modifiedAt?: number;
    downloadUrl?: string;
  }> {
    const isHttpsBrowser = typeof window !== 'undefined' && window.location.protocol === 'https:';
    const useLan = !isHttpsBrowser && (Boolean(customIp) || this.isLocalNetworkContext());
    const endpoint = useLan
      ? `${this.getLanBaseUrl(customIp)}/api/apk-status`
      : '/api/apk-status';
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);

    try {
      const res = await fetch(endpoint, {
        method: 'GET',
        signal: controller.signal,
        headers: { 'Accept': 'application/json' }
      });
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json();
        return data;
      }
    } catch {
      clearTimeout(timeout);
    }

    return { available: false };
  }
}

export const localMeshServer = new LocalMeshServerService();

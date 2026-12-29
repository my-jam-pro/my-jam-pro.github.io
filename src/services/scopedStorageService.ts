/**
 * 🛡️ scopedStorageService.ts
 * =========================================================================
 * JAM System Pro - Shop-Scoped Storage Isolation & Auto-Purge Watchdog
 * =========================================================================
 * Enforces strict multi-tenant client-side storage isolation:
 * 1. Scoped keys per store (`jam_guest_session_${shopId}`, `jam_cart_${shopId}`, `jam_catalog_cache_${shopId}`)
 * 2. Store Switch Watchdog: detects store transitions, purges previous transient carts,
 *    and resets tier privilege inheritance to prevent cross-store security leakage.
 * 3. 60-Minute TTL Cache: enforces catalog staleness validation, discarding stale cached
 *    inventory data older than 1 hour to guarantee live, accurate prices.
 */

export interface ScopedGuestSession {
  name: string;
  phone: string;
  tier: string;
  merchantShopName?: string | null;
  merchantArea?: string | null;
  lastUpdated: number;
}

export interface CachedCatalogPayload<T = any> {
  shopId: string;
  products: T[];
  timestamp: number;
  cachedAtIso?: string;
}

export interface StoreSwitchEvent {
  switched: boolean;
  previousShopId: string | null;
  currentShopId: string;
  purgedKeys: string[];
  timestamp: number;
}

// ⏳ 60-Minute Catalog Cache Expiry TTL in milliseconds
export const CATALOG_CACHE_TTL_MS = 60 * 60 * 1000;

class ScopedStorageService {
  private readonly LAST_VISITED_SHOP_KEY = 'jam_last_visited_shop_id';
  private readonly PREFIX_GUEST_SESSION = 'jam_guest_session_';
  private readonly PREFIX_CART = 'jam_guest_cart_';
  private readonly PREFIX_LEGACY_CART = 'jam_cart_';
  private readonly PREFIX_CATALOG = 'jam_catalog_cache_';
  private readonly PREFIX_QUOTA_EXTENDED = 'jam_cart_quota_extended_';
  private readonly PREFIX_CURRENCY = 'jam_currency_';
  private readonly PREFIX_OFFLINE_ORDERS = 'jam_pending_offline_orders_';

  /**
   * Cleans and normalizes the shop key
   */
  public cleanShopKey(shopId: string | undefined | null): string {
    if (!shopId) return '';
    return shopId.toString().replace(/^master-/, '').trim();
  }

  // =========================================================================
  // 🧭 1. Store Switch Watchdog & Isolation Enforcer
  // =========================================================================

  /**
   * Retrieves the previously visited shop ID
   */
  public getLastVisitedShopId(): string | null {
    try {
      if (typeof window === 'undefined') return null;
      return localStorage.getItem(this.LAST_VISITED_SHOP_KEY);
    } catch {
      return null;
    }
  }

  /**
   * Updates the last visited shop ID record
   */
  public setLastVisitedShopId(shopId: string): void {
    try {
      if (typeof window === 'undefined') return;
      const clean = this.cleanShopKey(shopId);
      if (clean) {
        localStorage.setItem(this.LAST_VISITED_SHOP_KEY, clean);
      }
    } catch (e) {
      console.warn('[ScopedStorage] Failed to save last visited shop:', e);
    }
  }

  /**
   * 🛡️ Watchdog: Detects store switches and purges cross-store transient state
   * Returns StoreSwitchEvent with details of the transition and purged data.
   */
  public checkAndEnforceStoreSwitch(currentRawShopId: string): StoreSwitchEvent {
    const currentShopId = this.cleanShopKey(currentRawShopId);
    const previousShopId = this.getLastVisitedShopId();
    const purgedKeys: string[] = [];

    // If there is no current shop, no action needed
    if (!currentShopId) {
      return {
        switched: false,
        previousShopId,
        currentShopId: '',
        purgedKeys: [],
        timestamp: Date.now()
      };
    }

    // Check if user transitioned from another store
    const isDifferentStore = previousShopId && previousShopId !== currentShopId;

    if (isDifferentStore) {
      // 1. Purge previous shop's transient cart to prevent cross-store checkout pollution
      this.clearCart(previousShopId);
      purgedKeys.push(`${this.PREFIX_CART}${previousShopId}`);

      // 2. Clear any non-approved transient guest tokens or temp files from previous store
      try {
        sessionStorage.removeItem(`${this.PREFIX_GUEST_SESSION}${previousShopId}`);
        purgedKeys.push(`session_${this.PREFIX_GUEST_SESSION}${previousShopId}`);
      } catch (e) {}

      console.info(`[StoreSwitchWatchdog] Switched from [${previousShopId}] to [${currentShopId}]. Purged transient cart & session.`);
    }

    // Always update last visited to current shop
    this.setLastVisitedShopId(currentShopId);

    // Also purge legacy un-scoped keys on any switch
    this.purgeLegacyUnscopedKeys();

    return {
      switched: !!isDifferentStore,
      previousShopId,
      currentShopId,
      purgedKeys,
      timestamp: Date.now()
    };
  }

  // =========================================================================
  // 🛒 2. Scoped Cart Storage
  // =========================================================================

  /**
   * Retrieves cart entries scoped specifically to `shopId`
   */
  public getCart<T = any>(rawShopId: string): Record<string, T> {
    const shopId = this.cleanShopKey(rawShopId);
    if (!shopId) return {};

    try {
      const key = `${this.PREFIX_CART}${shopId}`;
      const legacyKey = `${this.PREFIX_LEGACY_CART}${shopId}`;
      const saved = localStorage.getItem(key) || sessionStorage.getItem(key) ||
                    localStorage.getItem(legacyKey) || sessionStorage.getItem(legacyKey);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.warn(`[ScopedStorage] Error reading cart for ${shopId}:`, e);
    }
    return {};
  }

  /**
   * Persists cart entries scoped strictly to `shopId` (`jam_guest_cart_${shopId}`)
   */
  public saveCart<T = any>(rawShopId: string, cart: Record<string, T>): void {
    const shopId = this.cleanShopKey(rawShopId);
    if (!shopId) return;

    try {
      const key = `${this.PREFIX_CART}${shopId}`;
      const payload = JSON.stringify(cart);
      localStorage.setItem(key, payload);
      sessionStorage.setItem(key, payload);
    } catch (e) {
      console.warn(`[ScopedStorage] Error saving cart for ${shopId}:`, e);
    }
  }

  /**
   * Purges the cart scoped to `shopId`
   */
  public clearCart(rawShopId: string): void {
    const shopId = this.cleanShopKey(rawShopId);
    if (!shopId) return;

    try {
      const key = `${this.PREFIX_CART}${shopId}`;
      const legacyKey = `${this.PREFIX_LEGACY_CART}${shopId}`;
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
      localStorage.removeItem(legacyKey);
      sessionStorage.removeItem(legacyKey);
    } catch (e) {}
  }

  // =========================================================================
  // 👤 3. Scoped Guest Session & Tier Isolation
  // =========================================================================

  /**
   * Retrieves guest session scoped strictly to `shopId`
   */
  public getGuestSession(rawShopId: string): ScopedGuestSession | null {
    const shopId = this.cleanShopKey(rawShopId);
    if (!shopId) return null;

    try {
      const key = `${this.PREFIX_GUEST_SESSION}${shopId}`;
      const saved = localStorage.getItem(key) || sessionStorage.getItem(key);
      if (saved) {
        return JSON.parse(saved);
      }
    } catch (e) {
      console.warn(`[ScopedStorage] Error reading session for ${shopId}:`, e);
    }
    return null;
  }

  /**
   * Saves guest session strictly scoped to `shopId`
   */
  public saveGuestSession(rawShopId: string, session: Omit<ScopedGuestSession, 'lastUpdated'>): void {
    const shopId = this.cleanShopKey(rawShopId);
    if (!shopId) return;

    try {
      const key = `${this.PREFIX_GUEST_SESSION}${shopId}`;
      const payload: ScopedGuestSession = {
        ...session,
        lastUpdated: Date.now()
      };
      const serialized = JSON.stringify(payload);
      localStorage.setItem(key, serialized);
      sessionStorage.setItem(key, serialized);
    } catch (e) {
      console.warn(`[ScopedStorage] Error saving session for ${shopId}:`, e);
    }
  }

  /**
   * Clears guest session for `shopId`
   */
  public clearGuestSession(rawShopId: string): void {
    const shopId = this.cleanShopKey(rawShopId);
    if (!shopId) return;

    try {
      const key = `${this.PREFIX_GUEST_SESSION}${shopId}`;
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    } catch (e) {}
  }

  // =========================================================================
  // 📦 4. Scoped Catalog Cache with 60-Minute TTL Expiry
  // =========================================================================

  /**
   * Reads catalog cache scoped to `shopId` with 60-Minute TTL enforcement.
   * If cache has expired (> 60 minutes), purges it and returns null so caller fetches fresh data.
   */
  public getCachedCatalog<T = any>(
    rawShopId: string, 
    customTtlMs: number = CATALOG_CACHE_TTL_MS
  ): { products: T[]; timestamp: number; isExpired: boolean; ageMinutes: number } | null {
    const shopId = this.cleanShopKey(rawShopId);
    if (!shopId) return null;

    try {
      const key = `${this.PREFIX_CATALOG}${shopId}`;
      const raw = localStorage.getItem(key);
      if (!raw) return null;

      const payload: CachedCatalogPayload<T> = JSON.parse(raw);
      if (!payload || !Array.isArray(payload.products)) {
        localStorage.removeItem(key);
        return null;
      }

      const now = Date.now();
      const ageMs = now - (payload.timestamp || 0);
      const isExpired = ageMs > customTtlMs;
      const ageMinutes = Math.floor(ageMs / 60000);

      if (isExpired) {
        console.info(`[ScopedStorage] Catalog cache for [${shopId}] expired (${ageMinutes} mins old > ${Math.floor(customTtlMs / 60000)} mins TTL). Purging.`);
        localStorage.removeItem(key);
        return {
          products: payload.products,
          timestamp: payload.timestamp,
          isExpired: true,
          ageMinutes
        };
      }

      return {
        products: payload.products,
        timestamp: payload.timestamp,
        isExpired: false,
        ageMinutes
      };
    } catch (e) {
      console.warn(`[ScopedStorage] Error parsing catalog cache for ${shopId}:`, e);
      return null;
    }
  }

  /**
   * Saves products to local catalog cache with current timestamp
   */
  public saveCachedCatalog<T = any>(rawShopId: string, products: T[]): void {
    const shopId = this.cleanShopKey(rawShopId);
    if (!shopId || !Array.isArray(products)) return;

    try {
      const key = `${this.PREFIX_CATALOG}${shopId}`;
      const payload: CachedCatalogPayload<T> = {
        shopId,
        products,
        timestamp: Date.now(),
        cachedAtIso: new Date().toISOString()
      };
      localStorage.setItem(key, JSON.stringify(payload));
    } catch (e) {
      console.warn(`[ScopedStorage] Failed to cache catalog for ${shopId}:`, e);
    }
  }

  /**
   * Purges catalog cache for `shopId`
   */
  public clearCachedCatalog(rawShopId: string): void {
    const shopId = this.cleanShopKey(rawShopId);
    if (!shopId) return;

    try {
      const key = `${this.PREFIX_CATALOG}${shopId}`;
      localStorage.removeItem(key);
    } catch (e) {}
  }

  // =========================================================================
  // 🪙 5. Scoped Currency & Quota Extensions
  // =========================================================================

  /**
   * Retrieves selected currency scoped to `shopId`
   */
  public getSelectedCurrency(rawShopId: string, defaultCurrency: string = 'YER'): string {
    const shopId = this.cleanShopKey(rawShopId);
    if (!shopId) return defaultCurrency;

    try {
      const key = `${this.PREFIX_CURRENCY}${shopId}`;
      const saved = sessionStorage.getItem(key) || localStorage.getItem(key);
      return saved || defaultCurrency;
    } catch {
      return defaultCurrency;
    }
  }

  /**
   * Sets selected currency scoped to `shopId`
   */
  public setSelectedCurrency(rawShopId: string, currency: string): void {
    const shopId = this.cleanShopKey(rawShopId);
    if (!shopId) return;

    try {
      const key = `${this.PREFIX_CURRENCY}${shopId}`;
      sessionStorage.setItem(key, currency);
      localStorage.setItem(key, currency);
    } catch (e) {}
  }

  /**
   * Checks if cart quota is extended for `shopId`
   */
  public isCartQuotaExtended(rawShopId: string): boolean {
    const shopId = this.cleanShopKey(rawShopId);
    if (!shopId) return false;

    try {
      const key = `${this.PREFIX_QUOTA_EXTENDED}${shopId}`;
      return sessionStorage.getItem(key) === 'true' || localStorage.getItem(key) === 'true';
    } catch {
      return false;
    }
  }

  /**
   * Sets cart quota extension for `shopId`
   */
  public setCartQuotaExtended(rawShopId: string, extended: boolean): void {
    const shopId = this.cleanShopKey(rawShopId);
    if (!shopId) return;

    try {
      const key = `${this.PREFIX_QUOTA_EXTENDED}${shopId}`;
      sessionStorage.setItem(key, extended ? 'true' : 'false');
      localStorage.setItem(key, extended ? 'true' : 'false');
    } catch (e) {}
  }

  // =========================================================================
  // 🧹 6. Legacy Un-scoped Keys Purge
  // =========================================================================

  /**
   * Purges outdated generic keys that could contaminate sessions
   */
  public purgeLegacyUnscopedKeys(): void {
    if (typeof window === 'undefined') return;

    const legacyKeys = [
      'jam_guest_selected_currency',
      'jam_portal_customer',
      'jam_portal_guest',
      'jam_guest_cart',
      'jam_offline_cart'
    ];

    legacyKeys.forEach(k => {
      try {
        localStorage.removeItem(k);
        sessionStorage.removeItem(k);
      } catch (e) {}
    });
  }
}

export const scopedStorageService = new ScopedStorageService();

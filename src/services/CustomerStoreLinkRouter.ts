import { scopedStorageService } from './scopedStorageService';
import { normalizePhoneNumber } from '../utils/phoneNormalizer';

export interface LinkedStoreProfile {
  id: string;
  storeId: string;
  shopName: string;
  logoUrl?: string;
  phone?: string;
  address?: string;
  ownerId?: string;
  primaryColor?: string;
  currency?: string;
  debtBalance?: number;
  linkedAt: string;
}

export class CustomerStoreLinkRouterEngine {
  private STORAGE_KEY_STORE_ID = 'current_shop_id';
  private STORAGE_KEY_STORE_PROFILE = 'jam_linked_store_info';
  private STORAGE_KEY_CUSTOMER_STORES = 'jam_customer_linked_stores_list';

  constructor() {
    if (typeof window !== 'undefined') {
      this.cleanupStaleDemoStoreLinks();
      this.initStoreLinkFromURL();
    }
  }

  public isPlaceholderStoreId(storeId?: string | null): boolean {
    if (!storeId) return true;
    const clean = String(storeId).trim();
    return !clean || ['demo', 'demo_store', 'main_store', 'main_hub_store', 'unselected_store', 'real_store_clean'].includes(clean);
  }

  public cleanupStaleDemoStoreLinks(): void {
    if (typeof window === 'undefined') return;
    try {
      const currentId = localStorage.getItem(this.STORAGE_KEY_STORE_ID);
      if (this.isPlaceholderStoreId(currentId)) {
        localStorage.removeItem(this.STORAGE_KEY_STORE_ID);
      }
      const linkedId = localStorage.getItem('jam_linked_store_id');
      if (this.isPlaceholderStoreId(linkedId)) {
        localStorage.removeItem('jam_linked_store_id');
      }
      const sessionId = sessionStorage.getItem('current_shop_id');
      if (this.isPlaceholderStoreId(sessionId)) {
        sessionStorage.removeItem('current_shop_id');
      }
      const lastShopName = localStorage.getItem('jam_last_logged_in_shop_name') || '';
      if (lastShopName.includes('متجر الفخامة التجريبي') || lastShopName === 'demo') {
        localStorage.removeItem('jam_last_logged_in_shop_name');
      }
      const cachedProfileStr = localStorage.getItem('jam_portal_shop_profile');
      if (cachedProfileStr) {
        const parsed = JSON.parse(cachedProfileStr);
        if (this.isPlaceholderStoreId(parsed?.id) || String(parsed?.shopName || '').includes('متجر الفخامة التجريبي')) {
          localStorage.removeItem('jam_portal_shop_profile');
        }
      }
      const linkedInfoStr = localStorage.getItem(this.STORAGE_KEY_STORE_PROFILE);
      if (linkedInfoStr) {
        const parsed = JSON.parse(linkedInfoStr);
        if (this.isPlaceholderStoreId(parsed?.id) || String(parsed?.shopName || '').includes('متجر الفخامة التجريبي')) {
          localStorage.removeItem(this.STORAGE_KEY_STORE_PROFILE);
          sessionStorage.removeItem(this.STORAGE_KEY_STORE_PROFILE);
        }
      }
    } catch {}
  }

  /**
   * Automatically parses URL query strings & hash params for store links (e.g. ?shop=al_mashraqi or ?storeId=xyz)
   * Saves detected link into localStorage & sessionStorage immediately (0ms routing)
   */
  public initStoreLinkFromURL(): string | null {
    if (typeof window === 'undefined') return null;

    try {
      const urlParams = new URLSearchParams(window.location.search);
      const hashString = window.location.hash.includes('?') 
        ? window.location.hash.substring(window.location.hash.indexOf('?')) 
        : '';
      const hashParams = new URLSearchParams(hashString);

      const storeIdParam = urlParams.get('store') || 
                           urlParams.get('shop') || 
                           urlParams.get('storeId') || 
                           urlParams.get('merchant') || 
                           urlParams.get('s') ||
                           hashParams.get('store') || 
                           hashParams.get('shop') || 
                           hashParams.get('storeId') ||
                           hashParams.get('merchant');

      if (storeIdParam) {
        const cleanStoreId = storeIdParam.trim();
        if (!this.isPlaceholderStoreId(cleanStoreId)) {
          this.saveStoreLink(cleanStoreId);
          return cleanStoreId;
        }
      }
    } catch (err) {
      console.warn('⚠️ [CustomerStoreLinkRouter] URL parse warning:', err);
    }

    return this.getLinkedStoreId();
  }

  /**
   * Saves linked store ID and initializes fast-track customer routing context
   */
  public saveStoreLink(storeId: string, storeName?: string, logoUrl?: string): void {
    if (!storeId || this.isPlaceholderStoreId(storeId)) return;
    if (storeName && storeName.includes('متجر الفخامة التجريبي')) return;

    try {
      // 🛡️ Watchdog: Enforce strict multi-tenant isolation and detect store switches
      scopedStorageService.checkAndEnforceStoreSwitch(storeId);

      localStorage.setItem(this.STORAGE_KEY_STORE_ID, storeId);
      localStorage.setItem('jam_linked_store_id', storeId);
      localStorage.setItem('jam_persisted_selected_store_id', storeId);
      sessionStorage.setItem('current_shop_id', storeId);

      if (storeName) {
        localStorage.setItem('jam_last_logged_in_shop_name', storeName);
      }

      const existingProfile = this.getLinkedStoreProfile();
      const updatedProfile: LinkedStoreProfile = {
        id: storeId,
        storeId: storeId,
        shopName: storeName || (existingProfile?.id === storeId ? existingProfile?.shopName : '') || storeId,
        logoUrl: logoUrl || (existingProfile?.id === storeId ? existingProfile?.logoUrl : '') || '',
        phone: existingProfile?.id === storeId ? (existingProfile?.phone || '') : '',
        address: existingProfile?.id === storeId ? (existingProfile?.address || '') : '',
        ownerId: storeId,
        linkedAt: new Date().toISOString()
      };

      localStorage.setItem(this.STORAGE_KEY_STORE_PROFILE, JSON.stringify(updatedProfile));
      sessionStorage.setItem(this.STORAGE_KEY_STORE_PROFILE, JSON.stringify(updatedProfile));

      // Append to list of stores linked to this customer
      this.appendCustomerStoreOption(updatedProfile);
    } catch (e) {
      console.warn('⚠️ Failed to save store link:', e);
    }
  }

  /**
   * Returns current linked store ID or empty string if no real store selected yet
   */
  public getLinkedStoreId(): string {
    if (typeof window === 'undefined') return '';
    const rawPhone = (localStorage.getItem('customerPhone') || '').replace(/[\s\-\(\)]/g, '').trim();
    const normPhone = normalizePhoneNumber(rawPhone);
    const customerSpecificStoreId =
      (normPhone ? localStorage.getItem(`jam_customer_store_id_${normPhone}`) : null) ||
      (rawPhone ? localStorage.getItem(`jam_customer_store_id_${rawPhone}`) : null);
    const candidates = [
      customerSpecificStoreId,
      localStorage.getItem('jam_persisted_selected_store_id'),
      localStorage.getItem(this.STORAGE_KEY_STORE_ID),
      localStorage.getItem('jam_linked_store_id'),
      sessionStorage.getItem('current_shop_id')
    ];
    for (const c of candidates) {
      if (c && !this.isPlaceholderStoreId(c)) {
        return c.trim();
      }
    }
    return '';
  }

  /**
   * Returns active linked store profile metadata (0ms speed)
   */
  public getLinkedStoreProfile(): LinkedStoreProfile | null {
    if (typeof window === 'undefined') return null;
    try {
      const cached = sessionStorage.getItem(this.STORAGE_KEY_STORE_PROFILE) || 
                     localStorage.getItem(this.STORAGE_KEY_STORE_PROFILE);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && !this.isPlaceholderStoreId(parsed.id) && !String(parsed.shopName || '').includes('متجر الفخامة التجريبي')) {
          return parsed;
        }
      }
    } catch (e) {}
    
    const storeId = this.getLinkedStoreId();
    if (storeId && !this.isPlaceholderStoreId(storeId)) {
      const savedName = localStorage.getItem('jam_last_logged_in_shop_name') || '';
      return {
        id: storeId,
        storeId: storeId,
        shopName: (savedName && !savedName.includes('متجر الفخامة التجريبي')) ? savedName : storeId,
        linkedAt: new Date().toISOString()
      };
    }
    return null;
  }

  /**
   * Fast Customer Portal Route Guard
   * Directs user immediately to portal with store context
   */
  public getFastCustomerRoutePath(storeId?: string): string {
    const activeStoreId = storeId || this.getLinkedStoreId();
    if (!activeStoreId || this.isPlaceholderStoreId(activeStoreId)) {
      return '/portal';
    }
    return `/portal?shop=${encodeURIComponent(activeStoreId)}`;
  }

  /**
   * Stores list of linked stores for customer store-switching menu
   */
  private appendCustomerStoreOption(profile: LinkedStoreProfile): void {
    if (!profile || this.isPlaceholderStoreId(profile.storeId)) return;
    try {
      const existingStr = localStorage.getItem(this.STORAGE_KEY_CUSTOMER_STORES);
      let list: LinkedStoreProfile[] = existingStr ? JSON.parse(existingStr) : [];
      list = list.filter(s => !this.isPlaceholderStoreId(s.storeId) && !String(s.shopName || '').includes('متجر الفخامة التجريبي'));
      
      const index = list.findIndex(s => s.storeId === profile.storeId);
      if (index >= 0) {
        list[index] = { ...list[index], ...profile };
      } else {
        list.push(profile);
      }
      localStorage.setItem(this.STORAGE_KEY_CUSTOMER_STORES, JSON.stringify(list));
    } catch (e) {}
  }

  /**
   * Retrieves list of all stores linked to this customer account
   */
  public getCustomerLinkedStores(): LinkedStoreProfile[] {
    if (typeof window === 'undefined') return [];
    try {
      const cached = localStorage.getItem(this.STORAGE_KEY_CUSTOMER_STORES);
      if (cached) {
        const list: LinkedStoreProfile[] = JSON.parse(cached);
        return list.filter(s => !this.isPlaceholderStoreId(s.storeId) && !String(s.shopName || '').includes('متجر الفخامة التجريبي'));
      }
    } catch (e) {}
    
    const active = this.getLinkedStoreProfile();
    return active ? [active] : [];
  }
}

export const CustomerStoreLinkRouter = new CustomerStoreLinkRouterEngine();

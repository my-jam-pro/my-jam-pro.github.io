/**
 * 🏪 JAM System Pro - Unified Multi-Tenant Store Scope Resolver
 * Ensures every operation, document, and query is attributed to the parent store ID
 * regardless of whether the actor is the Owner, Manager, Cashier, Warehouse, or Delivery Agent.
 */
import { isMasterProjectOwner } from '../services/accountPrefixService';

export function getEffectiveStoreId(profile?: any): string {
  if (!profile) {
    if (typeof window !== 'undefined' && (window as any).__user_profile) {
      const wp = (window as any).__user_profile;
      return wp.ownerId || wp.shopId || wp.primaryStoreId || wp.storeId || wp.uid || 'default-store';
    }
    return 'default-store';
  }

  if (isMasterProjectOwner(profile)) {
    return profile.ownerId || profile.shopId || profile.storeId || profile.uid || 'system';
  }

  return (
    profile.ownerId ||
    profile.shopId ||
    profile.primaryStoreId ||
    profile.storeId ||
    profile.uid ||
    'default-store'
  );
}

export function getEffectiveOwnerId(profile?: any): string {
  return getEffectiveStoreId(profile);
}

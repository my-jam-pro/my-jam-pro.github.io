import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate, useParams } from 'react-router-dom';
import { useLoading } from '../context/LoadingContext';
import { motion, AnimatePresence } from 'motion/react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { SYSTEM_LOGO } from '../constants/assets';
import { WalletDepositCard } from './WalletDepositCard';
import { UnifiedNotificationChannelsPanel } from './settings/UnifiedNotificationChannelsPanel';
import {
  unifiedNotificationService,
  UnifiedNotificationChannelId,
  getOrCreateDeviceSessionId,
} from '../services/UnifiedNotificationService';
import ElectronicVoucherViewerModal from './ElectronicVoucherViewerModal';
import FilterableNotificationCenter from './FilterableNotificationCenter';
import ElectronicVoucherArchiveVault from './ElectronicVoucherArchiveVault';
import { IslamicHubPanel } from './customer/IslamicHubPanel';
import { EncryptedContactsChatPanel } from './customer/EncryptedContactsChatPanel';
import { islamicRemindersService } from '../services/islamicRemindersService';
import { encryptedContactsChatService } from '../services/EncryptedContactsChatService';
import { normalizePhoneNumber, buildPhoneLookupVariants } from '../utils/phoneNormalizer';
import {
  subscribeCustomerPortalSummary,
  fetchCustomerPortalSummaryOnce,
  CustomerPortalSummaryDoc
} from '../services/storeProSummaryService';
import { 
  BookOpen,
  MessageSquareLock,
  Zap, 
  Crown,
  Smartphone, 
  Trophy, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Gift, 
  ShoppingBasket, 
  Clock, 
  ArrowRight,
  Phone,
  PhoneCall,
  Banknote,
  Send,
  Share2,
  X,
  Plus,
  Stethoscope,
  Gavel,
  MessageSquare,
  Award,
  Eye,
  EyeOff,
  ShieldCheck,
  Wrench,
  AlertTriangle,
  Package,
  Cpu,
  Search,
  FileText,
  Store,
  Printer,
  Lock,
  Sparkles,
  Bell,
  BellRing,
  Gamepad2,
  Video,
  Tv,
  Heart,
  Volume2,
  VolumeX,
  PlaySquare,
  LogOut,
  Check,
  UserPlus,
  ExternalLink,
  Globe,
  Music,
  Play,
  Pause,
  Menu,
  PanelRightOpen,
  PanelRightClose,
  Calendar
} from 'lucide-react';
import { SmartDualAccountModal } from './SmartDualAccountModal';
import { TermsAndPrivacyConsentModal } from './TermsAndPrivacyConsentModal';
import { AppExitConfirmModal } from './MediaPlayerSettingsAndExitModal';
import { globalAudioEngine } from '../services/GlobalAudioEngine';
import { AccountPrefixService } from '../services/accountPrefixService';
import { isMasterOwnerIdentity } from '../services/variantEngine';

/**
 * Strips legacy auto-generated prefixes like "زبون JAM 777..." or "زبون VIP معتمد"
 * so ONLY the customer's actual clean name is displayed across the app.
 */
function formatCleanCustomerName(rawName?: string | null, fallback: string = 'العميل'): string {
  const cleaned = String(rawName || '').trim();
  if (!cleaned) return fallback;
  // Strip legacy "زبون JAM <phone>" / "زبون <phone>" / "زبون VIP معتمد" / "زبون معتمد"
  if (/^زبون\s*(?:JAM|جام|VIP)?\s*(?:معتمد)?\s*[\d+\-\s]*$/i.test(cleaned)) {
    return fallback;
  }
  const stripped = cleaned
    .replace(/^زبون\s+(?:JAM|جام)\s+/i, '')
    .replace(/\s*\bJAM\b\s*/gi, ' ')
    .trim();
  if (!stripped || /^\d{6,}$/.test(stripped)) {
    return fallback;
  }
  return stripped;
}
import { useAppLinks } from '../services/appLinksService';
import { auth, db, ensureAuth, handleFirestoreError, OperationType, handleUnifiedPhoneLoginInBackground } from '../firebase';
import { JamFastProductImage } from './JamFastProductImage';
const clientLoginMockup = "https://images.unsplash.com/photo-1542751371-adc38448a05e?auto=format&fit=crop&w=600&q=80";
import { onAuthStateChanged } from 'firebase/auth';
import { CustomerStoreLinkRouter } from '../services/CustomerStoreLinkRouter';
import { scopedStorageService } from '../services/scopedStorageService';
import { MultiTenantService } from '../services/multiTenantService';
import { evaluateCustomerPortalShopLock } from '../services/realtimeShopSensors';
import { 
  collection, 
  query, 
  where, 
  getDocs, 
  doc, 
  getDoc,
  getDocFromServer,
  setDoc,
  deleteDoc,
  Timestamp,
  orderBy,
  onSnapshot,
  limit,
  updateDoc,
  increment,
  serverTimestamp,
  addDoc
} from 'firebase/firestore';
import { adService } from '../services/adService';
import { subscribeToCitizenTargetedAds } from '../services/b2bAdsService';
import { verifySecretAgainstRecord, recordHasCredential } from '../utils/passwordHashUtil';
import AdOverlay from './AdOverlay';
import { smartCommerceService } from '../services/smartCommerceService';
import { liveHotFixEngine } from '../services/LiveHotFixEngine';
import { Lead, Quiz, PromoOffer, InventoryItem, UserProfile } from '../types';
import confetti from 'canvas-confetti';

// Import New Components
import PhoneDoctor from './PhoneDoctor';
import LiveAuction from './LiveAuction';
import ReferralSystem from './ReferralSystem';
import ComplaintsCenter from './ComplaintsCenter';
import CustomerChat from './CustomerChat';
import TheGoldenVault from './TheGoldenVault';
import CircuitGame from './CircuitGame';
import { LocalMediaPlayer } from './LocalMediaPlayer';
import { printingService, PrintMethod } from '../services/printingService';
import { DevicePermissionsService } from '../services/DevicePermissionsService';
import DailyFortuneGame from './DailyFortuneGame';
import MXLocalPlayer from './MXLocalPlayer';
import PhoneSecurityReportsHub from './PhoneSecurityReportsHub';
import APP_ICONS from '../constants/appIcons';
import citizenHeroBanner from '../assets/images/citizen_portal_hero_banner_1796683331181.jpg';
import { MEAS_LEGAL_CONFIG, navigateToLegalPage } from '../config/measLegalConfig';

const PLACEHOLDER_STORE_IDS = new Set([
  'demo',
  'demo_store',
  'main_store',
  'main_hub_store',
  'unselected_store',
  'real_store_clean'
]);

export function isRealSelectedStore(shop: any): boolean {
  if (!shop || !shop.id) return false;
  const idStr = String(shop.id).trim();
  if (!idStr || PLACEHOLDER_STORE_IDS.has(idStr)) return false;
  const rawName = String(shop.shopName || shop.name || '').trim();
  if (!rawName || rawName === 'demo' || rawName.includes('متجر الفخامة التجريبي')) return false;
  return true;
}

export function formatStoreBaseName(shop: any): string {
  if (!isRealSelectedStore(shop)) return '';
  const raw = String(shop.shopName || shop.name || '')
    .trim()
    .replace(/^عملاء\s+/, '')
    .trim();
  if (!raw) return '';
  if (/^(متجر|محل|مركز|شركة|مؤسسة)\s/.test(raw)) {
    return raw;
  }
  return `متجر ${raw}`;
}

export function formatCustomerStoreAppTitle(shop: any): string {
  const baseName = formatStoreBaseName(shop);
  return baseName ? `عملاء ${baseName}` : 'بوابة عملاء المتاجر المعتمدة';
}

export function persistSelectedStoreProfile(storeData: any, customerPhone?: string | null): void {
  if (!isRealSelectedStore(storeData)) return;
  try {
    const storeId = String(storeData.id).trim();
    const serialized = JSON.stringify(storeData);
    localStorage.setItem('jam_persisted_selected_store_id', storeId);
    localStorage.setItem('jam_persisted_selected_store_profile', serialized);
    localStorage.setItem('jam_portal_shop_profile', serialized);
    localStorage.setItem('current_shop_id', storeId);
    const rawPhone = (customerPhone || localStorage.getItem('customerPhone') || '').replace(/[\s\-\(\)]/g, '').trim();
    const normPhone = normalizePhoneNumber(rawPhone);
    if (rawPhone) {
      localStorage.setItem(`jam_customer_store_id_${rawPhone}`, storeId);
      localStorage.setItem(`jam_customer_store_profile_${rawPhone}`, serialized);
    }
    if (normPhone && normPhone !== rawPhone) {
      localStorage.setItem(`jam_customer_store_id_${normPhone}`, storeId);
      localStorage.setItem(`jam_customer_store_profile_${normPhone}`, serialized);
    }
    CustomerStoreLinkRouter.saveStoreLink(storeId, storeData.shopName || storeData.name, storeData.logoUrl);
  } catch (e) {
    console.warn('⚠️ Failed persisting selected store profile:', e);
  }
}

function parseFlexibleDate(value: any): Date | null {
  if (!value) return null;
  if (value?.toDate && typeof value.toDate === 'function') {
    const d = value.toDate();
    return isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'object' && typeof value.seconds === 'number') {
    const d = new Date(value.seconds * 1000);
    return isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

export function checkShopExpired(shop: any): boolean {
  if (!shop) return false;
  if (!isRealSelectedStore(shop)) return false;
  if (shop.status === 'deleted' || shop.isDeleted === true) return true;
  if (shop.isLifetime === true) return false;

  const emailLower = String(shop.email || '').toLowerCase();
  if (emailLower.includes('a777503191') || shop.role === 'superadmin') return false;

  if (
    shop.status === 'suspended' ||
    shop.status === 'blocked' ||
    shop.status === 'rejected' ||
    shop.status === 'disabled'
  ) {
    return true;
  }
  if (shop.isExpired === true || shop.customer_app_license === 'expired') return true;
  if (shop.isCustomerPortalActive === false && shop.customer_app_license !== 'active') return true;

  const subDate = shop.subscriptionEndDate || shop.subscriptionExpiry || shop.vipExpiry;
  const endDate = parseFlexibleDate(subDate);
  if (endDate && endDate.getTime() < Date.now()) {
    return true;
  }
  return false;
}

/**
 * Deduplicates store records that belong to the same physical merchant/owner
 * (for example, a project owner who has both a `master-a777503191` record and a Firebase Auth UID record,
 * or a merchant referenced once by `shopId` and once by `ownerId`).
 */
function deduplicateCanonicalStores(stores: any[]): any[] {
  const valid = (stores || []).filter((s) => s && isRealSelectedStore(s));
  if (valid.length <= 1) return valid;

  const isGenericName = (name?: string) => {
    const n = String(name || '').trim().toLowerCase();
    return (
      !n ||
      n === 'jam system pro' ||
      n === 'jam store' ||
      n === 'store pro' ||
      n === 'متجر غير معروف' ||
      n === 'المتجر' ||
      n === 'النظام'
    );
  };

  const isMasterProjectOwner = (s: any): boolean => {
    const id = String(s?.id || '').toLowerCase();
    const ownerId = String(s?.ownerId || '').toLowerCase();
    const email = String(s?.email || '').toLowerCase();
    const phone = normalizePhoneNumber(s?.phone || '');
    return (
      id === 'master-a777503191' ||
      ownerId === 'master-a777503191' ||
      id.includes('a777503191') ||
      email.includes('a777503191') ||
      phone === '777503191'
    );
  };

  const getStoreKeys = (s: any): string[] => {
    const keys: string[] = [];
    const ids = [s.id, s.uid, s.ownerId, s.shopId, s.storeId]
      .map((v) => String(v || '').trim())
      .filter((v) => v && !PLACEHOLDER_STORE_IDS.has(v));
    ids.forEach((v) => keys.push(`id:${v}`));

    const normPhone = normalizePhoneNumber(s.phone || '');
    if (normPhone.length >= 7) keys.push(`phone:${normPhone}`);

    const email = String(s.email || '').trim().toLowerCase();
    if (email && email.includes('@')) keys.push(`email:${email}`);

    if (isMasterProjectOwner(s)) keys.push('canonical:master_project_owner');
    return keys;
  };

  const scoreStore = (s: any): number => {
    let score = 0;
    const name = String(s.shopName || '').trim();
    if (name && !isGenericName(name)) score += 20;
    if (s.logoUrl) score += 5;
    if (s.address) score += 3;
    if (s.phone) score += 3;
    if (!String(s.id || '').startsWith('master-')) score += 6;
    if (s.customer_app_license === 'active' || s.isCustomerPortalActive === true || s.isLifetime === true) score += 4;
    return score;
  };

  const groups: any[][] = [];
  const groupKeySets: Set<string>[] = [];

  for (const store of valid) {
    const keys = getStoreKeys(store);
    let matchedIdx = -1;
    for (let i = 0; i < groupKeySets.length; i++) {
      if (keys.some((k) => groupKeySets[i].has(k))) {
        matchedIdx = i;
        break;
      }
    }
    if (matchedIdx === -1) {
      groups.push([store]);
      groupKeySets.push(new Set(keys));
    } else {
      groups[matchedIdx].push(store);
      keys.forEach((k) => groupKeySets[matchedIdx].add(k));
    }
  }

  return groups.map((group) => {
    if (group.length === 1) return group[0];
    const sorted = [...group].sort((a, b) => scoreStore(b) - scoreStore(a));
    const primary = sorted[0];
    const aliasIds = Array.from(
      new Set(
        sorted
          .flatMap((g) => [g.id, g.ownerId, g.shopId, g.storeId, ...(Array.isArray(g.aliasIds) ? g.aliasIds : [])])
          .map((v) => String(v || '').trim())
          .filter(Boolean)
      )
    );

    const bestShopName =
      sorted.map((g) => String(g.shopName || '').trim()).find((n) => n && !isGenericName(n)) ||
      primary.shopName ||
      '';

    return {
      ...sorted.reduce((acc, item) => ({ ...item, ...acc }), {}),
      ...primary,
      id: primary.id,
      shopName: bestShopName,
      logoUrl: sorted.map((g) => g.logoUrl).find(Boolean) || '',
      address: sorted.map((g) => g.address).find(Boolean) || '',
      phone: sorted.map((g) => g.phone).find(Boolean) || '',
      isLifetime: sorted.some((g) => g.isLifetime === true),
      aliasIds,
    };
  });
}

/**
 * Loads and merges authoritative shop metadata from users/{id}, shops/{id}, and stores/{id}
 * while filtering out deleted shops, customer-only accounts, and the customer's own UID/phone.
 */
async function fetchMergedStoreProfile(
  storeId: string,
  options?: { excludeUids?: Set<string>; excludeNormalizedPhone?: string }
): Promise<any | null> {
  const cleanId = String(storeId || '').trim();
  if (!cleanId || PLACEHOLDER_STORE_IDS.has(cleanId)) return null;
  if (options?.excludeUids?.has(cleanId)) return null;
  if (options?.excludeNormalizedPhone && normalizePhoneNumber(cleanId) === options.excludeNormalizedPhone) {
    return null;
  }

  const [deletedRes, userRes, shopRes, storeRes] = await Promise.allSettled([
    withTimeout(getDoc(doc(db, 'deleted_shops', cleanId)), 2000),
    withTimeout(getDoc(doc(db, 'users', cleanId)), 2500),
    withTimeout(getDoc(doc(db, 'shops', cleanId)), 2500),
    withTimeout(getDoc(doc(db, 'stores', cleanId)), 2500),
  ]);

  if (deletedRes.status === 'fulfilled' && deletedRes.value?.exists()) {
    return null;
  }

  const userData = userRes.status === 'fulfilled' && userRes.value?.exists() ? userRes.value.data() : null;
  const shopData = shopRes.status === 'fulfilled' && shopRes.value?.exists() ? shopRes.value.data() : null;
  const storeData = storeRes.status === 'fulfilled' && storeRes.value?.exists() ? storeRes.value.data() : null;

  if (!userData && !shopData && !storeData) return null;

  if (
    userData?.status === 'deleted' || userData?.isDeleted === true ||
    shopData?.status === 'deleted' || shopData?.isDeleted === true ||
    storeData?.status === 'deleted' || storeData?.isDeleted === true
  ) {
    return null;
  }

  // HARD GUARD: Never treat a customer/citizen account as a merchant store!
  const uRole = String(userData?.role || '').toLowerCase().trim();
  const isMerchantRole = ['owner', 'admin', 'manager', 'wholesaler', 'distributor', 'merchant', 'superadmin'].includes(uRole);
  const explicitShopName =
    String(userData?.shopName || '').trim() ||
    String(shopData?.shopName || '').trim() ||
    String(storeData?.shopName || '').trim();

  const isCustomerRole = ['customer', 'client', 'consumer', 'citizen'].includes(uRole);
  if (isCustomerRole && userData?.isOwner !== true && !explicitShopName) {
    return null;
  }

  const hasMerchantProof =
    Boolean(shopData && (String(shopData.shopName || '').trim() || shopData.isOwner === true || shopData.merchantType)) ||
    Boolean(storeData && (String(storeData.shopName || '').trim() || storeData.isOwner === true || storeData.merchantType)) ||
    Boolean(userData && (isMerchantRole || userData.isOwner === true || Boolean(String(userData.shopName || '').trim())));

  if (!hasMerchantProof) {
    return null;
  }

  // Never allow a customer's own personal phone to masquerade as a store (except Master Project Owner)
  const resolvedPhoneNorm = normalizePhoneNumber(userData?.phone || shopData?.phone || storeData?.phone || '');
  const cleanIdPhoneNorm = normalizePhoneNumber(cleanId);
  if (
    options?.excludeNormalizedPhone &&
    !isMasterOwnerIdentity(null, options.excludeNormalizedPhone, options.excludeNormalizedPhone)
  ) {
    if (
      (resolvedPhoneNorm && resolvedPhoneNorm === options.excludeNormalizedPhone) ||
      (cleanIdPhoneNorm && cleanIdPhoneNorm === options.excludeNormalizedPhone)
    ) {
      return null;
    }
  }

  const fallbackStoreName =
    explicitShopName ||
    String(shopData?.name || '').trim() ||
    String(storeData?.name || '').trim() ||
    (isMerchantRole || userData?.isOwner === true ? String(userData?.name || '').trim() : '');

  if (!fallbackStoreName) return null;

  const merged: any = {
    ...(storeData || {}),
    ...(shopData || {}),
    ...(userData || {}),
    id: cleanId,
    shopName: fallbackStoreName,
    logoUrl: userData?.logoUrl || shopData?.logoUrl || storeData?.logoUrl || '',
    address: userData?.address || shopData?.address || storeData?.address || '',
    phone: userData?.phone || shopData?.phone || storeData?.phone || '',
  };

  return isRealSelectedStore(merged) ? merged : null;
}

/**
 * Discovers EVERY store genuinely linked to this customer (via normalized phone variants & UID)
 * across all linkage collections, excluding deleted/unlinked records and NEVER returning the customer themselves as a store.
 */
async function discoverVerifiedLinkedStoreIds(
  rawPhone: string,
  authUserObj?: any,
  seedRecord?: any
): Promise<{ storeIds: string[]; selfUids: Set<string>; hadAnyNetworkSuccess: boolean }> {
  const normPhone = normalizePhoneNumber(rawPhone);
  const phoneVariants = buildPhoneLookupVariants(rawPhone).slice(0, 10);
  const storeIds = new Set<string>();
  const selfUids = new Set<string>();
  let hadAnyNetworkSuccess = false;

  const registerSelfId = (id: any) => {
    const s = String(id || '').trim();
    if (s) selfUids.add(s);
  };

  registerSelfId(authUserObj?.uid);
  registerSelfId(authUserObj?.id);
  registerSelfId(auth.currentUser?.uid);
  registerSelfId(seedRecord?.uid);
  registerSelfId(seedRecord?.id);
  if (normPhone) registerSelfId(normPhone);
  if (rawPhone?.trim()) registerSelfId(rawPhone.trim());

  const isRecordActive = (rec: any): boolean => {
    if (!rec) return false;
    if (rec.isDeleted === true || rec.unlinked === true) return false;
    const st = String(rec.status || '').toLowerCase();
    if (st === 'deleted' || st === 'revoked' || st === 'rejected' || st === 'unlinked') return false;
    return true;
  };

  const addStoreCandidate = (cand: any, recordSelfId?: string) => {
    if (!cand) return;
    const s = String(cand).trim();
    if (
      s &&
      !PLACEHOLDER_STORE_IDS.has(s) &&
      s !== 'system' &&
      s !== recordSelfId &&
      !selfUids.has(s) &&
      s !== normPhone &&
      s !== rawPhone.trim() &&
      !phoneVariants.includes(s)
    ) {
      storeIds.add(s);
    }
  };

  const addStoresFromRecord = (record: any, recordSelfId?: string) => {
    if (!isRecordActive(record)) return;
    if (Array.isArray(record.associatedStores)) record.associatedStores.forEach((v: any) => addStoreCandidate(v, recordSelfId));
    if (Array.isArray(record.linkedStores)) record.linkedStores.forEach((v: any) => addStoreCandidate(v, recordSelfId));
    [
      record.storeId,
      record.ownerId,
      record.shopId,
      record.primaryStoreId,
      record.createdByMerchantId,
      record.sourceStore,
    ].forEach((v) => addStoreCandidate(v, recordSelfId));
  };

  if (seedRecord) addStoresFromRecord(seedRecord, seedRecord?.id || seedRecord?.uid);
  if (Array.isArray(authUserObj?.associatedStores)) authUserObj.associatedStores.forEach((v: any) => addStoreCandidate(v));
  if (Array.isArray(authUserObj?.linkedStores)) authUserObj.linkedStores.forEach((v: any) => addStoreCandidate(v));

  const directDocIds = Array.from(
    new Set([normPhone, rawPhone.replace(/[\s\-\(\)]/g, '').trim(), normPhone ? `0${normPhone}` : '', normPhone ? `967${normPhone}` : ''].filter(Boolean))
  );

  const tasks: Promise<void>[] = [];

  for (const docId of directDocIds) {
    tasks.push(
      withTimeout(getDoc(doc(db, 'user_index', docId)), 2500)
        .then((snap) => {
          hadAnyNetworkSuccess = true;
          if (snap.exists()) {
            const d = snap.data();
            const dRole = String(d?.role || '').toLowerCase();
            if (!dRole || ['customer', 'client', 'consumer', 'citizen'].includes(dRole)) {
              registerSelfId(d?.uid);
            }
            addStoresFromRecord(d, d?.uid || snap.id);
          }
        })
        .catch(() => {})
    );
    tasks.push(
      withTimeout(getDoc(doc(db, 'users', docId)), 2500)
        .then((snap) => {
          hadAnyNetworkSuccess = true;
          if (snap.exists()) {
            const d = snap.data();
            const dRole = String(d?.role || '').toLowerCase();
            if (!dRole || ['customer', 'client', 'consumer', 'citizen'].includes(dRole)) {
              registerSelfId(snap.id);
              registerSelfId(d?.uid);
            }
            if (isRecordActive(d)) {
              if (Array.isArray(d.associatedStores)) d.associatedStores.forEach((v: any) => addStoreCandidate(v, snap.id));
              if (Array.isArray(d.linkedStores)) d.linkedStores.forEach((v: any) => addStoreCandidate(v, snap.id));
              [d.storeId, d.shopId, d.primaryStoreId, d.createdByMerchantId].forEach((v) => addStoreCandidate(v, snap.id));
              if (dRole === 'customer' || dRole === 'client' || !dRole) {
                if (d.ownerId && d.ownerId !== snap.id && d.ownerId !== d.uid) {
                  addStoreCandidate(d.ownerId, snap.id);
                }
              }
            }
          }
        })
        .catch(() => {})
    );
  }

  if (phoneVariants.length > 0) {
    tasks.push(
      withTimeout(getDocs(query(collection(db, 'users'), where('phone', 'in', phoneVariants))), 3000)
        .then((snap) => {
          hadAnyNetworkSuccess = true;
          snap.docs.forEach((d) => {
            const data = d.data();
            const dRole = String(data?.role || '').toLowerCase();
            if (!dRole || ['customer', 'client', 'consumer', 'citizen'].includes(dRole)) {
              registerSelfId(d.id);
              registerSelfId(data?.uid);
            }
            if (!isRecordActive(data)) return;
            if (Array.isArray(data.associatedStores)) data.associatedStores.forEach((v: any) => addStoreCandidate(v, d.id));
            if (Array.isArray(data.linkedStores)) data.linkedStores.forEach((v: any) => addStoreCandidate(v, d.id));
            if (dRole === 'customer' || dRole === 'client' || !dRole) {
              [data.storeId, data.shopId, data.primaryStoreId, data.createdByMerchantId].forEach((v) => addStoreCandidate(v, d.id));
              if (data.ownerId && data.ownerId !== d.id && data.ownerId !== data.uid) {
                addStoreCandidate(data.ownerId, d.id);
              }
            }
          });
        })
        .catch(() => {})
    );

    tasks.push(
      withTimeout(getDocs(query(collection(db, 'pending_activations'), where('customerPhone', 'in', phoneVariants))), 3500)
        .then((snap) => {
          hadAnyNetworkSuccess = true;
          snap.docs.forEach((d) => addStoresFromRecord(d.data()));
        })
        .catch(() => {})
    );

    tasks.push(
      withTimeout(getDocs(query(collection(db, 'customers'), where('phone', 'in', phoneVariants))), 3000)
        .then((snap) => {
          hadAnyNetworkSuccess = true;
          snap.docs.forEach((d) => {
            const data = d.data();
            if (data?.uid) registerSelfId(data.uid);
            addStoresFromRecord(data, d.id);
          });
        })
        .catch(() => {})
    );

    tasks.push(
      withTimeout(getDocs(query(collection(db, 'clients'), where('phone', 'in', phoneVariants))), 3000)
        .then((snap) => {
          hadAnyNetworkSuccess = true;
          snap.docs.forEach((d) => {
            const data = d.data();
            if (data?.uid) registerSelfId(data.uid);
            addStoresFromRecord(data, d.id);
          });
        })
        .catch(() => {})
    );

    tasks.push(
      withTimeout(getDocs(query(collection(db, 'leads'), where('phone', 'in', phoneVariants))), 3000)
        .then((snap) => {
          hadAnyNetworkSuccess = true;
          snap.docs.forEach((d) => addStoresFromRecord(d.data(), d.id));
        })
        .catch(() => {})
    );

    tasks.push(
      withTimeout(
        getDocs(query(collection(db, 'store_links'), where('targetEntity', 'in', phoneVariants), where('status', '==', 'ACTIVE'))),
        3000
      )
        .then((snap) => {
          hadAnyNetworkSuccess = true;
          snap.docs.forEach((d) => {
            const data = d.data();
            if (isRecordActive(data)) addStoreCandidate(data.sourceStore);
          });
        })
        .catch(() => {})
    );
  }

  const uid = authUserObj?.uid || auth.currentUser?.uid;
  if (uid) {
    tasks.push(
      withTimeout(
        getDocs(query(collection(db, 'store_links'), where('targetEntity', '==', uid), where('status', '==', 'ACTIVE'))),
        2500
      )
        .then((snap) => {
          hadAnyNetworkSuccess = true;
          snap.docs.forEach((d) => {
            const data = d.data();
            if (isRecordActive(data)) addStoreCandidate(data.sourceStore);
          });
        })
        .catch(() => {})
    );
  }

  await Promise.allSettled(tasks);

  // Final scrub: strip any self-UID discovered asynchronously by any parallel task
  selfUids.forEach((sid) => storeIds.delete(sid));

  return { storeIds: Array.from(storeIds), selfUids, hadAnyNetworkSuccess };
}

function getEmbeddingUrl(url: string) {
  if (!url) return '';
  url = url.trim();
  
  // 1. YouTube
  const ytRegex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/;
  const ytMatch = url.match(ytRegex);
  if (ytMatch) {
    return `https://www.youtube.com/embed/${ytMatch[1]}?autoplay=1&mute=1&controls=1&loop=1&playlist=${ytMatch[1]}`;
  }

  // 2. Vimeo
  const vimeoRegex = /(?:vimeo\.com\/)(?:video\/)?([0-9]+)/;
  const vimeoMatch = url.match(vimeoRegex);
  if (vimeoMatch) {
    return `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=1&muted=1&loop=1`;
  }

  return url;
}

const withTimeout = <T,>(promise: Promise<T>, timeoutMs: number = 8000, errorMsg: string = 'تعذر الاتصال بالخادم السحابي. يرجى التحقق من الإنترنت وإعادة المحاولة'): Promise<T> => {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(errorMsg));
    }, timeoutMs);
    promise.then(
      res => {
        clearTimeout(timer);
        resolve(res);
      },
      err => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
};

export function getPhonePermutations(phoneStr: string): string[] {
  return buildPhoneLookupVariants(phoneStr);
}

export default function CustomerPortal() {
  const { showLegacyUIBorders, showLegacyLoadingSpinners } = useLoading();
  const { links: officialLinks } = useAppLinks();

  // Helper classes for borders and styles that dynamically switch based on showLegacyUIBorders
  const gBorderColor = showLegacyUIBorders ? 'border-[#d4af37]/25' : 'border-white/5';
  const gBorderColor30 = showLegacyUIBorders ? 'border-[#d4af37]/30' : 'border-white/5';
  const gBorderColor35 = showLegacyUIBorders ? 'border-[#d4af37]/35' : 'border-white/10';
  const gBorderColor20 = showLegacyUIBorders ? 'border-[#d4af37]/20' : 'border-white/5';
  const gBgCard = showLegacyUIBorders ? 'bg-[#171d26]' : 'bg-[#111622]/50';
  const gBgDoubleCard = showLegacyUIBorders ? 'bg-[#002244]/50' : 'bg-[#111622]/40';
  const gRoundedHuge = showLegacyUIBorders ? 'rounded-[2.5rem]' : 'rounded-2xl';
  const gRoundedLarge = showLegacyUIBorders ? 'rounded-[2rem]' : 'rounded-xl';
  const gBorderRoyalGold40 = showLegacyUIBorders ? 'border-royal-gold/40' : 'border-white/10';
  const gBorderRoyalGold20 = showLegacyUIBorders ? 'border-royal-gold/20' : 'border-white/5';
  const gBorderRoyalGold30 = showLegacyUIBorders ? 'border-royal-gold/30' : 'border-white/5';
  const gTextColorRoyalGold = showLegacyUIBorders ? 'text-royal-gold' : 'text-amber-400';
  const gBgRoyalGold10 = showLegacyUIBorders ? 'bg-royal-gold/10' : 'bg-white/5';
  const gBgRoyalGold5 = showLegacyUIBorders ? 'bg-royal-gold/5' : 'bg-white/5';

  const navigate = useNavigate();
  const routeParams = useParams<{ shopId?: string; shopSlugOrId?: string }>();
  const [searchParams] = useSearchParams();
  const shopSlug = routeParams.shopId || routeParams.shopSlugOrId || searchParams.get('shop') || searchParams.get('store');

  // Synchronously compute active slug on mount to check matching cache
  const getActiveSlug = () => {
    const urlParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.split('?')[1]);
    const rawSlug =
      routeParams.shopId ||
      routeParams.shopSlugOrId ||
      urlParams.get('shop') ||
      urlParams.get('store') ||
      hashParams.get('shop') ||
      hashParams.get('store') ||
      shopSlug;
    const clean = rawSlug ? decodeURIComponent(rawSlug).trim() : null;
    if (clean && PLACEHOLDER_STORE_IDS.has(clean)) return null;
    return clean;
  };

  const [shopProfile, setShopProfile] = useState<any>(() => {
    try {
      CustomerStoreLinkRouter.cleanupStaleDemoStoreLinks();
      const activePhone = (localStorage.getItem('customerPhone') || '').replace(/[\s\-\(\)]/g, '').trim();
      const activeSlug = getActiveSlug();

      // Strictly only load a cached store if it belongs to the currently remembered customer's phone OR an explicit URL shop slug
      if (activePhone) {
        const cachedForPhone = localStorage.getItem(`jam_customer_store_profile_${activePhone}`);
        if (cachedForPhone) {
          const parsed = JSON.parse(cachedForPhone);
          if (isRealSelectedStore(parsed)) {
            if (!activeSlug || parsed.name === activeSlug || parsed.id === activeSlug || parsed.shopName === activeSlug) {
              return parsed;
            }
          }
        }
      }

      if (activeSlug) {
        const candidateKeys = ['jam_persisted_selected_store_profile', 'jam_portal_shop_profile'];
        for (const key of candidateKeys) {
          const cached = localStorage.getItem(key);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (isRealSelectedStore(parsed) && (parsed.name === activeSlug || parsed.id === activeSlug || parsed.shopName === activeSlug)) {
              return parsed;
            }
          }
        }
      }
    } catch (e) {
      console.error(e);
    }
    return {
      id: 'unselected_store',
      name: '',
      shopName: '',
      role: 'owner',
      status: 'active',
      customer_app_license: 'active',
      isCustomerPortalActive: true,
      vipSubscriptionActive: true,
      phone: '',
      email: '',
      currency: 'ر.ي',
      reservationNumbers: ''
    };
  });

  const [currentLead, setCurrentLead] = useState<Lead | null>(() => {
    try {
      const cached = localStorage.getItem('jam_portal_current_lead');
      if (cached) {
        const parsed = JSON.parse(cached);
        const cachedProfileStr = localStorage.getItem('jam_persisted_selected_store_profile') || localStorage.getItem('jam_portal_shop_profile');
        if (cachedProfileStr) {
          const cachedProfile = JSON.parse(cachedProfileStr);
          const activeSlug = getActiveSlug();
          if ((!activeSlug || cachedProfile.name === activeSlug || cachedProfile.id === activeSlug) && parsed.ownerId === cachedProfile.id) {
            return parsed;
          }
        }
      }
    } catch (e) {
      console.error(e);
    }
    return null;
  });

  const [authStep, setAuthStep] = useState<'login' | 'verify' | 'welcome' | 'dashboard'>('login');
  const [isPhoneReportsOpen, setIsPhoneReportsOpen] = useState(false);
  const [isExitConfirmModalOpen, setIsExitConfirmModalOpen] = useState(false);
  const [notifDrawerTab, setNotifDrawerTab] = useState<'inbox' | 'channels'>('inbox');
  const [pendingExitMode, setPendingExitMode] = useState<'logout' | 'final_logout' | 'native_exit'>('logout');

  const [loading, setLoading] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [customerStoreSwitchNotice, setCustomerStoreSwitchNotice] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<UserProfile | null>(null);
  const [customerProfile, setCustomerProfile] = useState<any>(null);

  // States for digital invoice scanning (QR Code destination)
  const [scannedInvoice, setScannedInvoice] = useState<any>(null);
  const [scannedInvoiceLoading, setScannedInvoiceLoading] = useState(false);

  const urlInvoiceId = searchParams.get('invoiceId') || searchParams.get('invoice');

  useEffect(() => {
    if (urlInvoiceId) {
      setScannedInvoiceLoading(true);
      const invoiceRef = doc(db, 'sales', urlInvoiceId);
      getDoc(invoiceRef).then(async (snap) => {
        if (snap.exists()) {
          setScannedInvoice(MultiTenantService.stripCostAndProfitFields({ id: snap.id, ...snap.data() }));
        } else {
          // Try returns collection
          const returnSnap = await getDoc(doc(db, 'returns', urlInvoiceId));
          if (returnSnap.exists()) {
            setScannedInvoice(MultiTenantService.stripCostAndProfitFields({ id: returnSnap.id, ...returnSnap.data(), isReturn: true }));
          } else {
            // Try held_invoices collection
            const heldSnap = await getDoc(doc(db, 'held_invoices', urlInvoiceId));
            if (heldSnap.exists()) {
              setScannedInvoice(MultiTenantService.stripCostAndProfitFields({ id: heldSnap.id, ...heldSnap.data(), isHeld: true }));
            } else {
              console.warn('Scanned digital invoice not found:', urlInvoiceId);
            }
          }
        }
      }).catch((err) => {
        console.error('Error loading digital invoice:', err);
      }).finally(() => {
        setScannedInvoiceLoading(false);
      });
    }
  }, [urlInvoiceId]);

  // States for store multi-tenancy cross-referencing
  const [matchingStores, setMatchingStores] = useState<any[]>([]);
  const [showStoreSelector, setShowStoreSelector] = useState(false);
  const [storeRejectionNotice, setStoreRejectionNotice] = useState<string | null>(null);
  const [pendingLoginInfo, setPendingLoginInfo] = useState<{
    phone: string;
    leadName?: string;
    isVip: boolean;
    vipData?: any;
  } | null>(null);
  const [isDualRegisterOpen, setIsDualRegisterOpen] = useState(false);

  // Refs for Firestore snapshot listener unsubscriptions to prevent permission errors on logout
  const unsubQuizzesRef = useRef<(() => void) | null>(null);
  const unsubTipsRef = useRef<(() => void) | null>(null);
  const unsubOffersRef = useRef<(() => void) | null>(null);
  const unsubInventoryRef = useRef<(() => void) | null>(null);
  const unsubBanksRef = useRef<(() => void) | null>(null);
  const [activeQuizzes, setActiveQuizzes] = useState<Quiz[]>([]);
  const [attemptedQuizIds, setAttemptedQuizIds] = useState<string[]>([]);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>('default');
  
  // 🔔 Simulated Notification Engine, Real-Time History & APK Overlay Perms States
  const [activeSimulatedNotification, setActiveSimulatedNotification] = useState<{
    id: string;
    title: string;
    body: string;
    tag?: string;
  } | null>(null);

  const [customerNotificationsList, setCustomerNotificationsList] = useState<Array<{
    id: string;
    title: string;
    body: string;
    category: 'maintenance' | 'sale' | 'payment' | 'store_link' | 'publish' | 'general';
    createdAt: number;
    read: boolean;
  }>>(() => {
    try {
      const savedPhone = (localStorage.getItem('customerPhone') || 'guest').replace(/[\s\-\(\)]/g, '').trim();
      const raw = localStorage.getItem(`jam_customer_notif_history_${savedPhone}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [isNotifDrawerOpen, setIsNotifDrawerOpen] = useState(false);

  const [overlayPermissionGranted, setOverlayPermissionGranted] = useState(() => {
    return localStorage.getItem('jam_apk_overlay_permission') === 'granted';
  });

  const [showAndroidOverlayModal, setShowAndroidOverlayModal] = useState(false);

  const playNotificationChime = () => {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gainNode = ctx.createGain();
      
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc1.frequency.setValueAtTime(880, ctx.currentTime + 0.12); // A5
      
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(1174.66, ctx.currentTime + 0.05); // D6
      
      gainNode.gain.setValueAtTime(0, ctx.currentTime);
      gainNode.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
      
      osc1.connect(gainNode);
      osc2.connect(gainNode);
      gainNode.connect(ctx.destination);
      
      osc1.start();
      osc2.start();
      osc1.stop(ctx.currentTime + 0.5);
      osc2.stop(ctx.currentTime + 0.5);
    } catch (e) {
      console.warn("Audio Context failed:", e);
    }
  };

  const triggerSimulatedNotification = (
    title: string,
    body: string,
    tag?: string,
    category: 'maintenance' | 'sale' | 'payment' | 'store_link' | 'publish' | 'general' = 'general',
    explicitChannelId?: UnifiedNotificationChannelId
  ) => {
    const channelMap: Record<typeof category, UnifiedNotificationChannelId> = {
      maintenance: 'ch_customer_maintenance',
      payment: 'ch_customer_debt_payment',
      sale: 'ch_customer_orders_delivery',
      store_link: 'ch_customer_linkages',
      publish: 'ch_customer_haraj_products',
      general: 'ch_ads_offers',
    };
    const resolvedChannel: UnifiedNotificationChannelId = explicitChannelId || channelMap[category] || 'ch_ads_offers';

    // Strict isolation: NEVER display merchant-only notifications in Store pro, and respect channel toggle
    if (!unifiedNotificationService.canReceiveChannelOnCurrentApp(resolvedChannel, undefined, undefined, 'store_pro')) {
      return;
    }
    if (!unifiedNotificationService.isChannelEnabled(resolvedChannel)) {
      return;
    }

    const dedupKey = tag || `${resolvedChannel}_${title}_${body}`.slice(0, 120);
    try {
      const seenRaw = localStorage.getItem('jam_dispatched_notif_ids_v1');
      const seenList: string[] = seenRaw ? JSON.parse(seenRaw) : [];
      if (seenList.includes(dedupKey)) {
        return; // Prevent repetitive notification spam for the same event
      }
      seenList.unshift(dedupKey);
      if (seenList.length > 200) seenList.length = 200;
      localStorage.setItem('jam_dispatched_notif_ids_v1', JSON.stringify(seenList));
    } catch (_) {}

    // Play sound chime once
    playNotificationChime();
    
    // Push state to in-app notification banner & history list
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setActiveSimulatedNotification({ id, title, body, tag: dedupKey });

    setCustomerNotificationsList(prev => {
      const next = [
        {
          id,
          title,
          body,
          category,
          createdAt: Date.now(),
          read: false
        },
        ...prev
      ].slice(0, 40);
      try {
        const activePhone = (localStorage.getItem('customerPhone') || 'guest').replace(/[\s\-\(\)]/g, '').trim();
        localStorage.setItem(`jam_customer_notif_history_${activePhone}`, JSON.stringify(next));
      } catch {}
      return next;
    });

    // Dispatch to real Android NotificationChannel shade or Web Notification API (respecting real OS permission)
    unifiedNotificationService.deliverLocalNotification({
      id: dedupKey,
      channelId: resolvedChannel,
      explicitCurrentApp: 'store_pro',
      title,
      message: body,
      forceBypassDedupe: true,
    });
  };

  useEffect(() => {
    if (!activeSimulatedNotification) return;
    const timer = setTimeout(() => {
      setActiveSimulatedNotification(null);
    }, 6000);
    return () => clearTimeout(timer);
  }, [activeSimulatedNotification]);
  const prevRepairsRef = useRef<Record<string, string>>({});
  const prevDebtRef = useRef<number | null>(null);
  const prevLinkedStoresSetRef = useRef<Set<string>>(new Set());
  const [phoneTips, setPhoneTips] = useState<any[]>([]);
  const [activeOffers, setActiveOffers] = useState<PromoOffer[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  
  const [phone, setPhone] = useState(() => {
    return localStorage.getItem('customerPhone') || '';
  });
  const [leadName, setLeadName] = useState(() => {
    return localStorage.getItem('customerName') || '';
  });
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');

  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizResult, setQuizResult] = useState<{ success: boolean; points: number } | null>(null);

  const [bookingItem, setBookingItem] = useState<PromoOffer | null>(null);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [bookingStep, setBookingStep] = useState<'info' | 'payment' | 'success'>('info');

  const [activeTab, setActiveTab] = useState<'home' | 'store' | 'maintenance' | 'doctor' | 'auction' | 'feedback' | 'rewards' | 'chat' | 'games' | 'reels' | 'local_player' | 'invite' | 'quiz' | 'voucher_vault' | 'notifications_center' | 'islamic_hub' | 'encrypted_chat'>('home');
  const [audioEngineState, setAudioEngineState] = useState(() => globalAudioEngine.getState());
  const [pendingAudioNavAction, setPendingAudioNavAction] = useState<(() => void) | null>(null);
  const approvedBgNavTrackRef = useRef<string | null>(null);
  const [isCustomerSidebarOpen, setIsCustomerSidebarOpen] = useState<boolean>(false);

  useEffect(() => {
    const unsub = globalAudioEngine.subscribe((nextState) => {
      setAudioEngineState(nextState);
      if (!nextState.isPlaying || !nextState.hasMedia) {
        approvedBgNavTrackRef.current = null;
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (activeTab === 'islamic_hub' || activeTab === 'local_player') {
      approvedBgNavTrackRef.current = null;
    }
  }, [activeTab]);

  const requestSafeTabChange = (
    nextTab: typeof activeTab,
    extraAction?: () => void
  ) => {
    const performNav = () => {
      setActiveTab(nextTab);
      if (extraAction) extraAction();
    };
    const isPlayingNow = globalAudioEngine.isAnyMediaCurrentlyPlaying();
    const currentTrackKey = `${audioEngineState.sourceKind}:${audioEngineState.fileName || ''}`;
    const leavingAudioPage = activeTab === 'islamic_hub' || activeTab === 'local_player';
    if (
      nextTab !== activeTab &&
      isPlayingNow &&
      (leavingAudioPage || approvedBgNavTrackRef.current !== currentTrackKey)
    ) {
      setPendingAudioNavAction(() => performNav);
      return;
    }
    performNav();
  };
  const [activeGameTab, setActiveGameTab] = useState<'circuit' | 'vault'>('circuit');
  const [promoVideos, setPromoVideos] = useState<any[]>([]);
  const [activeReelIndex, setActiveReelIndex] = useState<number>(0);
  const [muted, setMuted] = useState(true);
  const [likesCount, setLikesCount] = useState<Record<string, number>>({});
  const [floatingHearts, setFloatingHearts] = useState<any[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [videoErrors, setVideoErrors] = useState<Record<string, boolean>>({});
  const [isStatementOpen, setIsStatementOpen] = useState(false);
  const [statementInvoices, setStatementInvoices] = useState<any[]>([]);
  const [statementSummary, setStatementSummary] = useState<{
    salesDebt: number;
    maintenanceDebt: number;
    networkDebt: number;
    totalPaid: number;
    netDebt: number;
    salesCount: number;
    maintenanceCount: number;
  }>({
    salesDebt: 0,
    maintenanceDebt: 0,
    networkDebt: 0,
    totalPaid: 0,
    netDebt: 0,
    salesCount: 0,
    maintenanceCount: 0
  });
  const [loadingStatement, setLoadingStatement] = useState(false);
  const [membershipDetails, setMembershipDetails] = useState({ level: 'برونزي', nextLevel: 'فضي', progress: 0, color: 'text-gray-400' });
  const [myStoreOptions, setMyStoreOptions] = useState<any[]>([]);
  const [showLinkedStores, setShowLinkedStores] = useState(false);

  // Real-time live date and clock states
  const [liveTime, setLiveTime] = useState<string>('');
  const [hijriDateStr, setHijriDateStr] = useState<string>('');
  const [gregDateStr, setGregDateStr] = useState<string>('');

  useEffect(() => {
    const updateDateTime = () => {
      const now = new Date();
      try {
        const timeFormatter = new Intl.DateTimeFormat('ar-YE', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true
        });
        setLiveTime(timeFormatter.format(now));

        const hijriFormatter = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
          day: 'numeric',
          month: 'long',
          year: 'numeric'
        });
        setHijriDateStr(hijriFormatter.format(now) + ' هـ');

        const gregFormatter = new Intl.DateTimeFormat('ar-YE', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric'
        });
        setGregDateStr(gregFormatter.format(now) + ' م');
      } catch (e) {
        setLiveTime(now.toLocaleTimeString('ar-YE'));
        setGregDateStr(now.toLocaleDateString('ar-YE'));
      }
    };

    updateDateTime();
    const interval = setInterval(updateDateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  const [loginMode, setLoginMode] = useState<'normal' | 'vip'>('normal');
  const [vipCode, setVipCode] = useState(() => {
    localStorage.removeItem('jam_remembered_password');
    return localStorage.getItem('jam_remembered_vip_code') || '';
  });
  const [vipPassword, setVipPassword] = useState(() => {
    return localStorage.getItem('jam_remembered_vip_code') || '';
  });
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState<boolean>(() => {
    return localStorage.getItem('jam_customer_remember_me') !== 'false';
  });
  const [showForgotPasswordHelper, setShowForgotPasswordHelper] = useState<boolean>(false);
  const [vipError, setVipError] = useState<string | null>(null);
  const [authConnectionError, setAuthConnectionError] = useState<string | null>(null);
  const [isJamPayPopupOpen, setIsJamPayPopupOpen] = useState(false);

  // Phase 2 states
  const [hasCheckedSubscription, setHasCheckedSubscription] = useState(false);
  const [subscriptionWarningMessage, setSubscriptionWarningMessage] = useState<string | null>(null);
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [offlineRemainingDays, setOfflineRemainingDays] = useState<number | null>(null);

  // Phase 3 states
  const [printMethod, setPrintMethodState] = useState<PrintMethod>(printingService.getPrintMethod());

  const rememberedPhone = phone;
  const rememberedName = leadName || localStorage.getItem('customerName') || '';
  const isRecognized = !!rememberedPhone && !!rememberedName;
  const isFarewell = sessionStorage.getItem('jam_vip_logged_out_farewell') === 'true';

  // Support programmatic downloads (Excel / PDF / Backups / Tickets)
  useEffect(() => {
    // Explicitly ensure URL.createObjectURL is supported and clean
    console.log('✅ File download & Blob export engine enabled for Portal / WebView.');
  }, []);

  // Initialize live OTA hot-fix engine for Customer Portal & apps
  useEffect(() => {
    liveHotFixEngine.initialize();
    const unsubHotFix = liveHotFixEngine.subscribe((patch) => {
      if (patch && patch.active) {
        console.log("⚡ [CustomerPortal] Received Live OTA Push update:", patch.title);
      }
    });

    const handleHotFixApplied = () => {
      console.log("⚡ [CustomerPortal] HotFix applied. Refreshing state...");
    };
    window.addEventListener('jam:hotfix_applied', handleHotFixApplied);

    return () => {
      unsubHotFix();
      window.removeEventListener('jam:hotfix_applied', handleHotFixApplied);
    };
  }, []);

  useEffect(() => {
    const checkOfflineStatusOnLoad = () => {
      const lastLoginStr = localStorage.getItem('last_login') || localStorage.getItem('jam_last_login_time');
      const hasToken = localStorage.getItem('jam_offline_token');
      const isActuallyOffline = !navigator.onLine;

      if (lastLoginStr) {
        const lastLoginTime = parseInt(lastLoginStr, 10);
        const elapsedMs = Date.now() - lastLoginTime;
        const tenDaysMs = 10 * 24 * 60 * 60 * 1000;

        if (elapsedMs > tenDaysMs) {
          console.warn("⚠️ Local session has expired (exceeded 10 days limit). Requiring cloud re-validation or logout.");
          if (navigator.onLine) {
            // Online: Force a cloud re-validation
            if (auth.currentUser) {
              console.log("Cloud re-validation succeeded via active Firebase Auth session.");
              localStorage.setItem('last_login', Date.now().toString());
              localStorage.setItem('jam_last_login_time', Date.now().toString());
            } else {
              console.log("Cloud re-validation failed. Forcing logout.");
              performLogout();
            }
          } else {
            // Offline: Cannot re-validate. Force logout.
            console.warn("Offline session expired (> 10 days). Forcing logout.");
            performLogout();
          }
        } else {
          // Grant read-only access to cached data if offline
          if (isActuallyOffline && hasToken) {
            const remainingDays = Math.ceil((tenDaysMs - elapsedMs) / (24 * 60 * 60 * 1000));
            setIsOfflineMode(true);
            setOfflineRemainingDays(remainingDays);
            console.log(`🌐 Offline Mode Enabled. Read-only cached access granted. Token active for ${remainingDays} more days.`);
            
            const savedPhone = localStorage.getItem('customerPhone');
            const savedName = localStorage.getItem('customerName');
            const savedLead = localStorage.getItem('jam_portal_current_lead');
            const savedProfile = localStorage.getItem('jam_portal_shop_profile');

            if (savedPhone && savedName) {
              setPhone(savedPhone);
              setLeadName(savedName);
              if (savedLead) {
                try { setCurrentLead(JSON.parse(savedLead)); } catch (e) {}
              }
              if (savedProfile) {
                try { setShopProfile(JSON.parse(savedProfile)); } catch (e) {}
              }
              setIsAuthReady(true);
              setLoading(false);
            }
          }
        }
      }
    };
    checkOfflineStatusOnLoad();
  }, []);

  useEffect(() => {
    if (shopProfile) {
      const activeName = shopProfile.shopName || shopProfile.name || 'متجر JAM Pro';
      document.title = `تطبيق عملاء ${activeName} 👑`;
      
      // If there are dynamic primary/secondary colors in shopProfile, apply them
      if (shopProfile.primaryColor || shopProfile.secondaryColor) {
        const root = document.documentElement;
        if (shopProfile.primaryColor) {
          root.style.setProperty('--brand-primary', shopProfile.primaryColor);
        }
        if (shopProfile.secondaryColor) {
          root.style.setProperty('--brand-secondary', shopProfile.secondaryColor);
        }
      }
    } else {
      document.title = 'JAM System Pro - VIP Client Portal';
    }
  }, [shopProfile]);

  // 1. Back & Logout Guard (Mobile/Web/Android Hardware Back Button)
  useEffect(() => {
    const triggerExitConfirm = () => {
      setPendingExitMode('native_exit');
      setIsExitConfirmModalOpen(true);
    };

    let backListenerPromise: any = null;
    if (Capacitor.isNativePlatform()) {
      backListenerPromise = App.addListener('backButton', () => {
        triggerExitConfirm();
      });
    }

    const handleNativeBackEvent = (e: Event) => {
      e.preventDefault();
      triggerExitConfirm();
    };
    window.addEventListener('jam-hardware-back-button', handleNativeBackEvent);

    try {
      window.history.pushState({ jamBackGuard: true }, '', window.location.href);
    } catch (_) {}
    const handlePopState = () => {
      try {
        window.history.pushState({ jamBackGuard: true }, '', window.location.href);
      } catch (_) {}
      triggerExitConfirm();
    };
    window.addEventListener('popstate', handlePopState);

    return () => {
      if (backListenerPromise) backListenerPromise.then((l: any) => l.remove()).catch(() => {});
      window.removeEventListener('jam-hardware-back-button', handleNativeBackEvent);
      window.removeEventListener('popstate', handlePopState);
    };
  }, []);

  // No psychological engagement alerts on leave attempt to ensure a smooth exit with no warnings
  useEffect(() => {
    // Left empty intentionally to prevent warnings on exit
  }, []);

  useEffect(() => {
    if (currentLead) {
      const points = currentLead.points || 0;
      if (points > 10000) setMembershipDetails({ level: 'ملكي ماسي', nextLevel: 'القمة', progress: 100, color: 'text-cyan-400' });
      else if (points > 5000) setMembershipDetails({ level: 'ذهبي فاخر', nextLevel: 'ماسي', progress: (points / 10000) * 100, color: 'text-royal-gold' });
      else if (points > 1000) setMembershipDetails({ level: 'فضي متألق', nextLevel: 'ذهبي', progress: (points / 5000) * 100, color: 'text-stone-300' });
      else setMembershipDetails({ level: 'برونزي عادي', nextLevel: 'فضي', progress: (points / 1000) * 100, color: 'text-orange-400' });
    }
  }, [currentLead]);

  useEffect(() => {
    let active = true;
    if (!isAuthReady || !currentLead?.id) {
      setAttemptedQuizIds([]);
      return;
    }
    const fetchAttempts = async () => {
      try {
        const q = query(
          collection(db, 'customer_quiz_attempts'),
          where('leadId', '==', currentLead.id)
        );
        const snap = await getDocs(q);
        if (active) {
          const ids = snap.docs.map(d => d.data().quizId || d.id.split('_').pop() || '');
          setAttemptedQuizIds(ids.filter(Boolean));
        }
      } catch (err) {
        console.warn('Error fetching quiz attempts:', err);
      }
    };
    fetchAttempts();
    return () => { active = false; };
  }, [currentLead?.id, isAuthReady]);

  const [portalSummary, setPortalSummary] = useState<CustomerPortalSummaryDoc | null>(null);
  const [maintenanceOrders, setMaintenanceOrders] = useState<any[]>([]);
  const [activeRepairs, setActiveRepairs] = useState<any[]>([]);

  // 🛡️ Phase 4: Single Isolated Lightweight Summary Listener (`customer_portal_summaries/{storeId}_{phoneHash}`)
  // Feeds Store Pro customer balance, active repairs, maintenance list, and status alerts WITHOUT querying internal store collections!
  useEffect(() => {
    if (!currentLead?.phone || !shopProfile?.id || shopProfile.id === 'demo_store') {
      setPortalSummary(null);
      setCustomerProfile(null);
      setMaintenanceOrders([]);
      setActiveRepairs([]);
      return;
    }

    const targetStoreId = shopProfile.id;
    let initialSummaryLoadDone = false;

    const getRepairStatusArabic = (st: string) => {
      const s = String(st || '').toLowerCase();
      if (s === 'ready' || s === 'completed') return 'جاهز للاستلام 🏆 (يرجى أخذ جهازك)';
      if (s === 'working' || s === 'processing') return 'قيد العمل والإصلاح ⚙️';
      if (s === 'received') return 'تم استلامه في المختبر 📥';
      if (s === 'awaiting_response') return 'بانتظار ردك على التكلفة 💬';
      if (s === 'delivered') return 'تم تسليم الجهاز بنجاح ✅';
      if (s === 'failed') return 'تعذر الإصلاح ❌';
      return st || 'تحت المتابعة';
    };

    const unsubscribe = subscribeCustomerPortalSummary(targetStoreId, currentLead.phone, (summary) => {
      setPortalSummary(summary);

      if (!summary) {
        setCustomerProfile(null);
        setMaintenanceOrders([]);
        setActiveRepairs([]);
        initialSummaryLoadDone = true;
        return;
      }

      // 1. Update isolated customer balance profile
      const newDebt = Number(summary.netDebt || 0);
      prevDebtRef.current = newDebt;
      setCustomerProfile({
        id: summary.customerId || currentLead.id || summary.id,
        name: formatCleanCustomerName(summary.customerName || currentLead.name, 'العميل'),
        phone: currentLead.phone,
        storeId: summary.storeId,
        debt: newDebt,
        currency: summary.currency || 'YER'
      });

      // 2. Map compact maintenance items for both dashboard & maintenance tab (cost-isolated)
      const mappedRepairs = (summary.maintenanceItems || []).map((item) => ({
        id: item.id,
        ticketNumber: item.ticketNumber || item.id.slice(-6).toUpperCase(),
        deviceModel: item.deviceModel || item.deviceName,
        deviceName: item.deviceName,
        deviceBrand: item.deviceBrand || '',
        deviceType: item.deviceType || '',
        imei: item.imei || '',
        issue: item.issue || 'صيانة عامة',
        problem: item.issue || 'صيانة عامة',
        status: item.status || 'received',
        estimatedCost: Number(item.estimatedCost || 0),
        cost: Number(item.estimatedCost || 0),
        advancePayment: Number(item.advancePayment || 0),
        remainingDebt: Number(item.remainingDebt || 0),
        storeId: summary.storeId,
        createdAt: item.createdAtIso ? new Date(item.createdAtIso) : new Date(),
        updatedAt: item.updatedAtIso ? new Date(item.updatedAtIso) : new Date(),
        deliveredAt: item.deliveredAtIso ? new Date(item.deliveredAtIso) : null
      }));

      setMaintenanceOrders(mappedRepairs);

      // 3. Fire real-time local alerts when repair status changes
      const prev = prevRepairsRef.current;
      const nextMap: Record<string, string> = {};
      const storeTitle = formatCustomerStoreAppTitle(shopProfile);

      mappedRepairs.forEach((repair) => {
        const currentStatus = String(repair.status || 'received');
        nextMap[repair.id] = currentStatus;
        const oldStatus = prev[repair.id];
        const device = repair.deviceModel || repair.deviceName || repair.deviceType || 'جهازك';

        if (initialSummaryLoadDone) {
          if (oldStatus === undefined) {
            triggerSimulatedNotification(
              'استلام جهاز جديد للصيانة 🔧',
              `تم تسجيل واستلام جهازك (${device}) في قسم الصيانة لدى (${storeTitle}) بحالة: ${getRepairStatusArabic(currentStatus)}.`,
              `maint_new_${repair.id}`,
              'maintenance'
            );
          } else if (oldStatus !== currentStatus) {
            triggerSimulatedNotification(
              'تحديث حالة الصيانة 🔧',
              `تغيرت حالة جهازك (${device}) لدى (${storeTitle}) إلى: ${getRepairStatusArabic(currentStatus)}.`,
              `maint_status_${repair.id}_${currentStatus}`,
              'maintenance'
            );
          }
        }
      });

      prevRepairsRef.current = nextMap;
      initialSummaryLoadDone = true;

      const activeList = mappedRepairs.filter((item) => {
        const st = String(item.status || '').toLowerCase();
        return ['received', 'working', 'ready', 'processing', 'awaiting_response'].includes(st);
      });
      setActiveRepairs(activeList);
    });

    return () => {
      unsubscribe();
    };
  }, [currentLead?.phone, currentLead?.id, shopProfile?.id, isAuthReady]);

  // 🔔 Unified Real-Time Notification Engine for Store pro (Android Shade-Only + Tap-to-Open Electronic Voucher)
  // Receives manual vouchers sent from Jam store (Sales, Maintenance, Debt/Payment, Offers, Linkages)
  // plus Shared System Updates & Prayer Times — strictly isolated from merchant channels.
  useEffect(() => {
    const activePhone = (currentLead?.phone || phone || localStorage.getItem('customerPhone') || '').replace(/[\s\-\(\)]/g, '').trim();
    if (!isAuthReady || !activePhone || activePhone.length < 4) return;

    const phoneVariants = getPhonePermutations(activePhone).slice(0, 10);
    const activeStoreId = isRealSelectedStore(shopProfile) ? shopProfile.id : null;
    const storeTitle = formatCustomerStoreAppTitle(shopProfile);
    const currencyLabel = shopProfile?.currency || 'ر.ي';
    const unsubs: Array<() => void> = [];
    const bootTimeMs = Date.now() - 15000;

    // 1. Register active Store pro login session so Jam store merchants verify this customer is active in Store pro
    unifiedNotificationService.registerActiveLoginSession({
      uid: currentLead?.id || auth.currentUser?.uid,
      phone: activePhone,
      name: currentLead?.name || undefined,
      appId: 'store_pro',
      role: 'customer',
    }).catch(() => {});

    const dispatchIncomingStoreProDoc = (docId: string, data: any) => {
      if (!data) return;
      const chId = (data.channelId || '') as UnifiedNotificationChannelId;

      // Hard isolation: NEVER allow merchant-only channels in Store pro
      if (data.audience === 'merchant' || String(chId).startsWith('ch_merchant_')) {
        return;
      }
      // Respect targetApp routing
      if (data.targetApp && data.targetApp !== 'store_pro') {
        return;
      }
      // Respect strictLastSession when specified
      if (data.strictLastSession && data.targetSessionId && data.targetSessionId !== getOrCreateDeviceSessionId()) {
        return;
      }

      const createdAtMs =
        data.createdAt && typeof data.createdAt.toMillis === 'function'
          ? data.createdAt.toMillis()
          : typeof data.createdAt === 'number'
          ? data.createdAt
          : Date.now();
      if (createdAtMs < bootTimeMs) return;

      const resolvedChannel: UnifiedNotificationChannelId =
        chId && chId.startsWith('ch_')
          ? chId
          : data.type === 'maintenance'
          ? 'ch_customer_maintenance'
          : data.voucherKind === 'debt_payment'
          ? 'ch_customer_debt_payment'
          : data.voucherKind === 'offer'
          ? 'ch_ads_offers'
          : data.voucherKind === 'linkage'
          ? 'ch_customer_linkages'
          : 'ch_customer_orders_delivery';

      const voucherId = data.voucherId || data.meta?.voucherId || '';
      const voucherKind = data.voucherKind || data.meta?.voucherKind || '';

      // Shade-only Android OS notification: tapping opens ElectronicVoucherViewerModal directly!
      unifiedNotificationService.deliverLocalNotification({
        id: `store_pro_notif_${docId}`,
        channelId: resolvedChannel,
        audience: data.audience === 'all' ? 'all' : 'customer',
        targetApp: 'store_pro',
        explicitCurrentApp: 'store_pro',
        title: data.title || 'سند وإشعار جديد من المتجر',
        message: data.message || data.body || 'اضغط لفتح تفاصيل السند الإلكتروني.',
        severity: data.severity || 'info',
        voucherId: voucherId || undefined,
        voucherKind: voucherKind || undefined,
        shadeOnly: true,
      }).catch(() => {});
    };

    // 2. Keep linked stores list synchronized live in background (no duplicate popup spam)
    if (phoneVariants.length > 0) {
      let initCustLinks = true;
      const qCustLinks = query(
        collection(db, 'customers'),
        where('phone', 'in', phoneVariants)
      );
      unsubs.push(
        onSnapshot(qCustLinks, (snap) => {
          snap.docChanges().forEach(async (change) => {
            const data: any = change.doc.data();
            const linkedStoreId = data.storeId || data.ownerId || data.shopId;
            if (!linkedStoreId || PLACEHOLDER_STORE_IDS.has(linkedStoreId)) return;

            if (initCustLinks) {
              prevLinkedStoresSetRef.current.add(linkedStoreId);
              return;
            }

            if (change.type === 'added' && !prevLinkedStoresSetRef.current.has(linkedStoreId)) {
              prevLinkedStoresSetRef.current.add(linkedStoreId);
              let resolvedStoreName = data.shopName || data.storeName || 'متجر معتمد';
              let resolvedStoreObj: any = null;
              try {
                const sSnap = await getDoc(doc(db, 'shops', linkedStoreId));
                if (sSnap.exists()) {
                  resolvedStoreObj = { id: sSnap.id, ...sSnap.data() };
                  resolvedStoreName = resolvedStoreObj.shopName || resolvedStoreObj.name || resolvedStoreName;
                } else {
                  const uSnap = await getDoc(doc(db, 'users', linkedStoreId));
                  if (uSnap.exists()) {
                    resolvedStoreObj = { id: uSnap.id, ...uSnap.data() };
                    resolvedStoreName = resolvedStoreObj.shopName || resolvedStoreObj.name || resolvedStoreName;
                  }
                }
              } catch {}

              if (resolvedStoreObj && isRealSelectedStore(resolvedStoreObj)) {
                setMyStoreOptions(prev => {
                  if (prev.some(s => s.id === resolvedStoreObj.id)) return prev;
                  return [...prev, resolvedStoreObj];
                });
              }

              unifiedNotificationService.deliverLocalNotification({
                id: `store_link_${linkedStoreId}_${activePhone}`,
                channelId: 'ch_customer_linkages',
                audience: 'customer',
                targetApp: 'store_pro',
                explicitCurrentApp: 'store_pro',
                title: `ارتباط جديد بمتجر ${resolvedStoreName}`,
                message: `قام متجر (${resolvedStoreName}) بربط رقمك ليصبح ضمن متاجرك المعتمدة في Store pro.`,
                severity: 'success',
                shadeOnly: true,
              }).catch(() => {});
            }
          });
          initCustLinks = false;
        }, () => {})
      );
    }

    // 3. Keep active store offers synchronized + send shade-only offer alert on new offer
    if (activeStoreId) {
      let initOffers = true;
      const qOffersLive = query(
        collection(db, 'offers'),
        where('ownerId', '==', activeStoreId),
        limit(25)
      );
      unsubs.push(
        onSnapshot(qOffersLive, (snap) => {
          const list = snap.docs.map(d => ({ id: d.id, ...d.data() } as PromoOffer));
          if (list.length > 0) {
            setActiveOffers(list);
          }
          if (!initOffers) {
            snap.docChanges().forEach(change => {
              if (change.type === 'added') {
                const offer: any = change.doc.data();
                unifiedNotificationService.deliverLocalNotification({
                  id: `offer_pub_${change.doc.id}`,
                  channelId: 'ch_ads_offers',
                  audience: 'all',
                  targetApp: 'store_pro',
                  explicitCurrentApp: 'store_pro',
                  title: `عرض وتخفيض خاص من ${storeTitle}`,
                  message: `${offer.title || offer.name || 'عرض خاص للزبائن'} — ${Number(offer.price || offer.discountPrice || 0).toLocaleString()} ${currencyLabel}.`,
                  severity: 'info',
                  shadeOnly: true,
                }).catch(() => {});
              }
            });
          }
          initOffers = false;
        }, () => {})
      );
    }

    // 4. Direct Electronic Vouchers & Notifications routed to customer's phone number
    if (phoneVariants.length > 0) {
      let initDirectNotifs = true;
      const qCustNotifs = query(
        collection(db, 'notifications'),
        where('customerPhone', 'in', phoneVariants),
        limit(25)
      );
      unsubs.push(
        onSnapshot(qCustNotifs, (snap) => {
          if (!initDirectNotifs) {
            snap.docChanges().forEach(change => {
              if (change.type === 'added') {
                dispatchIncomingStoreProDoc(change.doc.id, change.doc.data());
              }
            });
          }
          initDirectNotifs = false;
        }, () => {})
      );
    }

    // 5. Direct Notifications routed to customer's UID
    const targetUid = currentLead?.id || auth.currentUser?.uid;
    if (targetUid) {
      let initUidNotifs = true;
      const qUidNotifs = query(
        collection(db, 'notifications'),
        where('receiverId', '==', targetUid),
        limit(25)
      );
      unsubs.push(
        onSnapshot(qUidNotifs, (snap) => {
          if (!initUidNotifs) {
            snap.docChanges().forEach(change => {
              if (change.type === 'added') {
                dispatchIncomingStoreProDoc(change.doc.id, change.doc.data());
              }
            });
          }
          initUidNotifs = false;
        }, () => {})
      );
    }

    // 6. Shared System Updates & Public Offers (`audience == 'all'`)
    let initSharedNotifs = true;
    const qSharedNotifs = query(
      collection(db, 'notifications'),
      where('audience', '==', 'all'),
      limit(15)
    );
    unsubs.push(
      onSnapshot(qSharedNotifs, (snap) => {
        if (!initSharedNotifs) {
          snap.docChanges().forEach(change => {
            if (change.type === 'added') {
              dispatchIncomingStoreProDoc(change.doc.id, change.doc.data());
            }
          });
        }
        initSharedNotifs = false;
      }, () => {})
    );

    // 7. Start offline Prayer Times (Yemen 22 Governorates)
    unifiedNotificationService.startPrayerScheduler();

    return () => {
      unsubs.forEach(u => {
        try { u(); } catch {}
      });
    };
  }, [currentLead?.id, currentLead?.phone, currentLead?.name, phone, shopProfile?.id, isAuthReady]);

  // 🌐 Cross-Store Real-Time Sync for Quran Hub & Encrypted Contacts Chat (persists seamlessly across store switches!)
  const canonicalCustomerPhone = normalizePhoneNumber(
    phone || currentLead?.phone || localStorage.getItem('customerPhone') || ''
  );
  const canonicalCustomerUid =
    auth.currentUser?.uid ||
    (canonicalCustomerPhone ? `storepro_customer_${canonicalCustomerPhone}` : '');

  useEffect(() => {
    if (!isAuthReady) return;
    islamicRemindersService.startScheduler();
    if (canonicalCustomerUid && canonicalCustomerPhone) {
      islamicRemindersService.startCloudSync(canonicalCustomerUid, canonicalCustomerPhone).catch(() => {});
      const resolvedDisplayName =
        currentLead?.name || leadName || localStorage.getItem('customerName') || 'مستخدم Store pro';
      encryptedContactsChatService
        .ensureIdentityAndDirectory({
          uid: canonicalCustomerUid,
          phone: canonicalCustomerPhone,
          displayName: resolvedDisplayName,
        })
        .then(() => {
          encryptedContactsChatService.startPresenceHeartbeat(canonicalCustomerUid, canonicalCustomerPhone);
        })
        .catch(() => {
          encryptedContactsChatService.startPresenceHeartbeat(canonicalCustomerUid, canonicalCustomerPhone);
        });
    }
    return () => {
      islamicRemindersService.stopScheduler();
      islamicRemindersService.stopCloudSync();
      encryptedContactsChatService.stopPresenceHeartbeat(true);
    };
  }, [canonicalCustomerUid, canonicalCustomerPhone, currentLead?.name, leadName, isAuthReady]);

  // 🌐 Online/Offline Listeners & Notification Permission Setup
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
    };
    const handleOffline = () => {
      setIsOnline(false);
      // Trigger immediate offline reminder if cached "ready" repairs exist
      try {
        const cached = localStorage.getItem('jam_cached_maintenance');
        if (cached) {
          const list = JSON.parse(cached) as any[];
          const readyDevices = list.filter(item => 
            item.status === 'ready' || 
            item.status === 'Ready' || 
            item.status === 'completed'
          );
          if (readyDevices.length > 0) {
            const devicesNames = readyDevices.map(d => d.deviceModel || d.deviceName || d.deviceType || 'هاتفك').join('، ');
            // Always trigger simulated overlay notification with sound chime
            triggerSimulatedNotification("تنبيه استلام أجهزة (أوفلاين) 📥", `تنبيه: أنت الآن غير متصل بالإنترنت. يرجى تذكر أخذ أجهزتك الجاهزة للاستلام: ${devicesNames}.`, 'offline-remind', 'maintenance');
          }
        }
      } catch (e) {
        console.warn('Offline checks error:', e);
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if ('Notification' in window) {
      setNotificationPermission(Notification.permission);
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // 🔄 Cache activeRepairs for offline checks
  useEffect(() => {
    if (!activeRepairs || activeRepairs.length === 0) return;
    try {
      localStorage.setItem('jam_cached_maintenance', JSON.stringify(activeRepairs));
    } catch (e) {
      console.warn(e);
    }
  }, [activeRepairs]);

  const [searchRepairId, setSearchRepairId] = useState('');
  const [trackedRepair, setTrackedRepair] = useState<any>(null);
  const [isSearchingRepair, setIsSearchingRepair] = useState(false);
  const [quizTimer, setQuizTimer] = useState(30);

  const [shopSearchQuery, setShopSearchQuery] = useState('');
  const [isSearchingShop, setIsSearchingShop] = useState(false);
  const [storeSearchQuery, setStoreSearchQuery] = useState('');
  const [expandedCompatibilities, setExpandedCompatibilities] = useState<Record<string, boolean>>({});
  const [searchHistory, setSearchHistory] = useState<any[]>([]);

  useEffect(() => {
    let timer: any;
    if (activeQuiz && !quizResult) {
      setQuizTimer(30);
      timer = setInterval(() => {
        setQuizTimer(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [activeQuiz, quizResult]);

  const handleTrackRepair = async (e: React.FormEvent) => {
    e.preventDefault();
    const queryId = searchRepairId.trim();
    if (!queryId) {
      setActiveTab('maintenance');
      return;
    }
    
    setIsSearchingRepair(true);
    setTrackedRepair(null);
    setMaintenanceOrders([]);

    // Security Guard: Prevent spying on others (unless it's a specific Repair ID/IMEI)
    const isPhoneQuery = /^[0-9]{7,15}$/.test(queryId);
    if (isPhoneQuery && currentLead && queryId !== currentLead.phone) {
      alert(`عذراً، لا يمكنك الاستعلام إلا عن طلبات خاصة برقمك. للاستفسار يرجى التواصل مع إدارة المحل على رقم: ${shopProfile.phone}`);
      setIsSearchingRepair(false);
      return;
    }

    try {
      // Archive Filter: 7 days
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - 7);

      // 🛡️ Phase 4: Search strictly inside isolated `customer_portal_summaries/{storeId}_{phoneHash}`
      const lookupPhone = isPhoneQuery ? queryId : (currentLead?.phone || phone || '');
      const summary =
        !isPhoneQuery && portalSummary
          ? portalSummary
          : await fetchCustomerPortalSummaryOnce(shopProfile.id, lookupPhone);

      const allItems = (summary?.maintenanceItems || []).map((item) => ({
        id: item.id,
        ticketNumber: item.ticketNumber || item.id.slice(-6).toUpperCase(),
        deviceModel: item.deviceModel || item.deviceName,
        deviceName: item.deviceName,
        deviceBrand: item.deviceBrand || '',
        deviceType: item.deviceType || '',
        imei: item.imei || '',
        issue: item.issue || 'صيانة عامة',
        problem: item.issue || 'صيانة عامة',
        status: item.status || 'received',
        estimatedCost: Number(item.estimatedCost || 0),
        cost: Number(item.estimatedCost || 0),
        advancePayment: Number(item.advancePayment || 0),
        remainingDebt: Number(item.remainingDebt || 0),
        storeId: shopProfile.id,
        createdAt: item.createdAtIso ? new Date(item.createdAtIso) : new Date(),
        updatedAt: item.updatedAtIso ? new Date(item.updatedAtIso) : new Date(),
        deliveredAt: item.deliveredAtIso ? new Date(item.deliveredAtIso) : null
      }));

      const normalizedQ = queryId.trim().toLowerCase();
      const results = isPhoneQuery
        ? allItems
        : allItems.filter(
            (o) =>
              o.id.toLowerCase() === normalizedQ ||
              o.id.toLowerCase().endsWith(normalizedQ) ||
              String(o.ticketNumber || '').toLowerCase() === normalizedQ ||
              String(o.imei || '').toLowerCase() === normalizedQ
          );

      // 7-Day Archiving Filter for Delivered items
      const filteredResults = results.filter((order) => {
        if (String(order.status || '').toLowerCase() !== 'delivered') return true;
        if (!order.deliveredAt) return true;
        return order.deliveredAt >= cutoffDate;
      });

      if (filteredResults.length > 0) {
        setMaintenanceOrders(filteredResults);
        setTrackedRepair(filteredResults[0]);
        setActiveTab('maintenance');
      } else {
        setTrackedRepair(null);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSearchingRepair(false);
    }
  };

  // Auto-fill info if Firebase Auth user is a customer, but do NOT auto-bypass the gate
  useEffect(() => {
    if (isAuthReady && authUser?.role === 'customer' && authStep === 'login' && shopProfile) {
      const autoPhone = authUser.phone || (authUser.email ? String(authUser.email).split('@')[0] : '');
      if (autoPhone) {
        setPhone(autoPhone);
        const cleanAuthName = formatCleanCustomerName(authUser.name, '');
        setLeadName(cleanAuthName);
        // Persist to remember so they are recognized automatically
        localStorage.setItem('customerPhone', autoPhone);
        if (cleanAuthName) {
          localStorage.setItem('customerName', cleanAuthName);
        }
        localStorage.setItem('jam_returning_vip', 'true');
      }
    }
  }, [isAuthReady, authUser, authStep, shopProfile]);

  // Refresh isolated summary when opening Maintenance tab (1-read O(1) lookup, offline-cached)
  useEffect(() => {
    let active = true;
    if (currentLead?.phone && activeTab === 'maintenance' && shopProfile?.id) {
      if (shopProfile.id === 'demo_store') {
        setMaintenanceOrders([]);
        return;
      }
      if (!portalSummary) {
        fetchCustomerPortalSummaryOnce(shopProfile.id, currentLead.phone)
          .then((summary) => {
            if (!active || !summary) return;
            setPortalSummary(summary);
            const mapped = (summary.maintenanceItems || []).map((item) => ({
              id: item.id,
              ticketNumber: item.ticketNumber || item.id.slice(-6).toUpperCase(),
              deviceModel: item.deviceModel || item.deviceName,
              deviceName: item.deviceName,
              deviceBrand: item.deviceBrand || '',
              deviceType: item.deviceType || '',
              imei: item.imei || '',
              issue: item.issue || 'صيانة عامة',
              problem: item.issue || 'صيانة عامة',
              status: item.status || 'received',
              estimatedCost: Number(item.estimatedCost || 0),
              cost: Number(item.estimatedCost || 0),
              advancePayment: Number(item.advancePayment || 0),
              remainingDebt: Number(item.remainingDebt || 0),
              storeId: summary.storeId,
              createdAt: item.createdAtIso ? new Date(item.createdAtIso) : new Date(),
              updatedAt: item.updatedAtIso ? new Date(item.updatedAtIso) : new Date(),
              deliveredAt: item.deliveredAtIso ? new Date(item.deliveredAtIso) : null
            }));
            setMaintenanceOrders(mapped);
          })
          .catch(() => {});
      }
    }
    return () => { active = false; };
  }, [currentLead?.phone, activeTab, shopProfile?.id, portalSummary]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        if (firebaseUser.isAnonymous || (firebaseUser.email || '').toLowerCase() === 'portal_guest_session@jam-pro.net') {
          setIsAuthReady(true);
          return;
        }
        // Fetch full profile
        try {
          const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
          if (userDoc.exists()) {
            const profile = userDoc.data() as UserProfile;
            setAuthUser(profile);
            
            // If it's a customer, pre-fill phone and potentially skip login step
            if (profile.role === 'customer') {
              const resolvedPhone = profile.phone || (profile.email ? String(profile.email).split('@')[0] : '');
              if (resolvedPhone) setPhone(resolvedPhone);
              if (profile.name) setLeadName(profile.name);
            }
          }
        } catch (err) {
          console.error('Error fetching user profile:', err);
        }
        setIsAuthReady(true);
      } else {
        ensureAuth().then(() => setIsAuthReady(true)).catch(err => {
          console.error('Anonymous auth failed:', err);
          setIsAuthReady(true); // Fallback
        });
      }
    });

    // Recover lead session from local storage
    const savedPhone = localStorage.getItem('customerPhone');
    const savedName = localStorage.getItem('customerName');
    if (savedPhone) {
      setPhone(savedPhone);
      if (savedName) setLeadName(savedName);
    }

    // Safety fallback for auth readiness (fast 1.2s unblocking)
    const timer = setTimeout(() => setIsAuthReady(true), 1200);

    return () => {
      unsub();
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    const checkGuestAndRecover = async () => {
      const isGuest = !authUser || authUser?.role === 'Guest' || authUser?.role === 'guest';
      if (isGuest && isAuthReady) {
        const savedPhone = localStorage.getItem('customerPhone');
        if (!savedPhone) {
          console.log('No guest/session on Portal, keeping clean login screen');
          setAuthStep('login');
        }
      }
    };
    checkGuestAndRecover();
  }, [authUser, isAuthReady]);

  // Real-time promo videos listener for the current active shop
  useEffect(() => {
    const currentStoreId = shopProfile?.id || localStorage.getItem('current_shop_id') || 'demo_store';
    if (!currentStoreId) return;

    const qVideos = query(
      collection(db, 'promo_videos'),
      where('store_id', '==', currentStoreId)
    );

    const unsubscribe = onSnapshot(qVideos, (snapshot) => {
      const vids: any[] = [];
      snapshot.forEach(docSnap => {
        vids.push({ id: docSnap.id, ...docSnap.data() });
      });
      vids.sort((a, b) => {
        const tA = a.createdAt?.seconds || a.createdAt?.toDate?.()?.getTime() || 0;
        const tB = b.createdAt?.seconds || b.createdAt?.toDate?.()?.getTime() || 0;
        return tB - tA; // Newer first
      });
      setPromoVideos(vids);
      setActiveReelIndex(0); // auto play newest one immediately
    }, (error) => {
      console.warn("Silent grace mechanism: error fetching promo videos for portal feed", error);
    });

    return () => unsubscribe();
  }, [shopProfile?.id]);

  const handleLikeReel = (reelId: string) => {
    setLikesCount(prev => ({
      ...prev,
      [reelId]: (prev[reelId] || 0) + 1
    }));

    const newHearts = Array.from({ length: 5 }).map(() => ({
      id: Date.now() + Math.random(),
      x: Math.floor(Math.random() * 80) + 10,
      y: Math.floor(Math.random() * 20) + 60,
    }));
    setFloatingHearts(prev => [...prev, ...newHearts]);
    setTimeout(() => {
      setFloatingHearts(prev => prev.filter(h => !newHearts.some(nh => nh.id === h.id)));
    }, 1000);
  };

  const handleShareReel = (reel: any) => {
    if (!reel) return;
    const url = reel.videoUrl || reel.url || window.location.href;
    navigator.clipboard.writeText(url).then(() => {
      setCopiedId(reel.id);
      setTimeout(() => setCopiedId(null), 2000);
    }).catch(() => {
      alert(`رابط الفيديو: ${url}`);
    });
  };

  // Load connected/linked store profiles for customer switcher (strictly isolated & verified per customer)
  useEffect(() => {
    const targetPhone = phone || currentLead?.phone || localStorage.getItem('customerPhone') || '';
    if (!targetPhone && (!authUser || !authUser.linkedStores || authUser.linkedStores.length === 0)) {
      setMyStoreOptions([]);
      return;
    }

    let cancelled = false;
    const fetchLinkedStores = async () => {
      try {
        const normTargetPhone = normalizePhoneNumber(targetPhone);
        const { storeIds, selfUids, hadAnyNetworkSuccess } = await discoverVerifiedLinkedStoreIds(targetPhone, authUser);
        if (cancelled) return;

        const resolvedDocs = await Promise.all(
          storeIds.map((sId) =>
            fetchMergedStoreProfile(sId, { excludeUids: selfUids, excludeNormalizedPhone: normTargetPhone })
          )
        );
        if (cancelled) return;

        let list = deduplicateCanonicalStores(resolvedDocs.filter((docData): docData is any => Boolean(docData)));

        // Offline fallback ONLY when Firestore could not be reached at all
        if (!hadAnyNetworkSuccess && list.length === 0) {
          const normPhone = normalizePhoneNumber(targetPhone);
          const rawClean = targetPhone.replace(/[\s\-\(\)]/g, '').trim();
          const cachedStr =
            (normPhone ? localStorage.getItem(`jam_customer_store_profile_${normPhone}`) : null) ||
            (rawClean ? localStorage.getItem(`jam_customer_store_profile_${rawClean}`) : null);
          if (cachedStr) {
            try {
              const parsed = JSON.parse(cachedStr);
              if (isRealSelectedStore(parsed) && !selfUids.has(parsed.id)) {
                list = [parsed];
              }
            } catch {}
          }
        }

        setMyStoreOptions(list);

        // Keep active shopProfile synchronized with freshly merged canonical subscription data
        if (isRealSelectedStore(shopProfile)) {
          const freshActive = list.find(
            (s) => s.id === shopProfile.id || (Array.isArray(s.aliasIds) && s.aliasIds.includes(shopProfile.id))
          );
          if (freshActive) {
            setShopProfile((prev: any) => {
              if (!prev) return prev;
              if (
                prev.id === freshActive.id &&
                prev.shopName === freshActive.shopName &&
                prev.status === freshActive.status &&
                prev.isExpired === freshActive.isExpired &&
                prev.customer_app_license === freshActive.customer_app_license &&
                prev.isCustomerPortalActive === freshActive.isCustomerPortalActive
              ) {
                return prev;
              }
              return { ...prev, ...freshActive };
            });
          }
        }
      } catch (err) {
        console.warn('Error querying linked store details:', err);
      }
    };
    fetchLinkedStores();
    return () => {
      cancelled = true;
    };
  }, [authUser, shopProfile?.id, phone, currentLead?.id]);

  const loadStoreCollectionsInBackground = useCallback(async (targetOwnerId: string) => {
    if (!targetOwnerId || PLACEHOLDER_STORE_IDS.has(targetOwnerId)) return;

    const hydrate = (key: string, setter: (val: any) => void) => {
      try {
        const c = localStorage.getItem(key);
        if (c) setter(MultiTenantService.stripCostAndProfitFields(JSON.parse(c)));
      } catch {}
    };
    hydrate(`jam_portal_quizzes_${targetOwnerId}`, setActiveQuizzes);
    hydrate(`jam_portal_tips_${targetOwnerId}`, setPhoneTips);
    hydrate(`jam_portal_offers_${targetOwnerId}`, setActiveOffers);
    hydrate(`jam_portal_inventory_${targetOwnerId}`, setInventory);
    hydrate(`jam_portal_banks_${targetOwnerId}`, setBankAccounts);

    const queryWithFallback = async (colName: string, extraFilters: any[] = []) => {
      try {
        const qStoreId = query(collection(db, colName), where('storeId', '==', targetOwnerId), ...extraFilters);
        const snap = await withTimeout(getDocs(qStoreId), 3000);
        if (!snap.empty) return snap;
      } catch {}
      const qOwnerId = query(collection(db, colName), where('ownerId', '==', targetOwnerId), ...extraFilters);
      return await withTimeout(getDocs(qOwnerId), 3000);
    };

    Promise.allSettled([
      queryWithFallback('quizzes', [where('isActive', '==', true)]).then(s => {
        const list = s.docs.map(d => ({ id: d.id, ...d.data() } as Quiz));
        setActiveQuizzes(list);
        localStorage.setItem(`jam_portal_quizzes_${targetOwnerId}`, JSON.stringify(list));
      }),
      queryWithFallback('phoneDoctorTips').then(s => {
        const list = s.docs.map(d => ({ id: d.id, ...d.data() }));
        setPhoneTips(list);
        localStorage.setItem(`jam_portal_tips_${targetOwnerId}`, JSON.stringify(list));
      }),
      queryWithFallback('offers', [where('status', '==', 'active')]).then(s => {
        const list = s.docs.map(d => MultiTenantService.stripCostAndProfitFields({ id: d.id, ...d.data() } as PromoOffer));
        setActiveOffers(list);
        localStorage.setItem(`jam_portal_offers_${targetOwnerId}`, JSON.stringify(list));
      }),
      queryWithFallback('inventory').then(s => {
        const list = s.docs
          .map(d => MultiTenantService.stripCostAndProfitFields({ id: d.id, ...d.data() } as InventoryItem))
          .filter((it: any) => it.isPrivate !== true && it.hideFromCustomerPortal !== true);
        setInventory(list);
        localStorage.setItem(`jam_portal_inventory_${targetOwnerId}`, JSON.stringify(list));
      }),
      queryWithFallback('bank_accounts').then(s => {
        const list = s.docs.map(d => ({ id: d.id, ...d.data() } as any)).filter(a => a.ownerId !== 'DELETED' && a.storeId !== 'DELETED');
        setBankAccounts(list);
        localStorage.setItem(`jam_portal_banks_${targetOwnerId}`, JSON.stringify(list));
      })
    ]).catch(() => {});
  }, []);

  const handleSwitchStore = async (storeId: string) => {
    if (!storeId || PLACEHOLDER_STORE_IDS.has(storeId)) return;
    setLoading(true);
    try {
      // 🛡️ Watchdog: Enforce isolation and purge previous store cache
      scopedStorageService.checkAndEnforceStoreSwitch(storeId);

      const activeCustomerPhone = (phone || currentLead?.phone || localStorage.getItem('customerPhone') || '').replace(/[\s\-\(\)]/g, '').trim();
      const normActivePhone = normalizePhoneNumber(activeCustomerPhone);
      const switchSelfUids = new Set<string>(
        [authUser?.uid, authUser?.id, auth.currentUser?.uid, activeCustomerPhone, normActivePhone].filter(Boolean) as string[]
      );

      // Resolve authoritative merged store profile (users + shops + stores) so shopName & subscription status are always accurate
      let resolvedStoreData: any = await fetchMergedStoreProfile(storeId, {
        excludeUids: switchSelfUids,
        excludeNormalizedPhone: normActivePhone
      });
      if (!resolvedStoreData) {
        resolvedStoreData =
          myStoreOptions.find(s => s.id === storeId) ||
          matchingStores.find(s => s.id === storeId) ||
          null;
      }

      if (!resolvedStoreData || !isRealSelectedStore(resolvedStoreData)) {
        console.warn('[handleSwitchStore] Rejected invalid/self store switch target:', storeId);
        return;
      }

      setShopProfile(resolvedStoreData);
      persistSelectedStoreProfile(resolvedStoreData, activeCustomerPhone);

      // Clear previous store's isolated state immediately
      setMaintenanceOrders([]);
      setStatementInvoices([]);
      setActiveQuizzes([]);
      setPhoneTips([]);
      setActiveOffers([]);
      setInventory([]);
      setBankAccounts([]);
      setShowLinkedStores(false);
      setShowStoreSelector(false);

      // Load new store collections in background immediately
      loadStoreCollectionsInBackground(storeId);

      // Refresh isolated customer lead for this newly selected store
      if (activeCustomerPhone) {
        try {
          const customerDisplayName = formatCleanCustomerName(
            currentLead?.name || leadName || localStorage.getItem('customerName'),
            'العميل'
          );
          const newLead = await withTimeout(
            smartCommerceService.getOrCreateLead(
              activeCustomerPhone,
              storeId,
              auth.currentUser?.uid,
              customerDisplayName
            ),
            2500
          );
          setCurrentLead(newLead);
          localStorage.setItem('jam_portal_current_lead', JSON.stringify(newLead));
        } catch (leadErr) {
          console.warn('[handleSwitchStore] Isolated lead refresh fallback:', leadErr);
        }
      }

      sessionStorage.setItem('jam_portal_entered_dashboard', 'true');
      setAuthStep('dashboard');
      setActiveTab('home');

      const targetDisplayName = formatCustomerStoreAppTitle(resolvedStoreData || { id: storeId, shopName: storeId });
      setCustomerStoreSwitchNotice(`مرحباً بك في (${targetDisplayName}) — تم فتح متجر المحل بكافة أقسامه بنجاح.`);
      setTimeout(() => setCustomerStoreSwitchNotice(null), 6000);
    } catch (err) {
      console.error('Failed to change active store:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    let watchdog: any;
    let unsubQuizzes: (() => void) | null = null;
    let unsubTips: (() => void) | null = null;
    let unsubOffers: (() => void) | null = null;
    let unsubInventory: (() => void) | null = null;
    let unsubBanks: (() => void) | null = null;
    let unsubShopProfile: (() => void) | null = null;

    const initPortal = async () => {
      CustomerStoreLinkRouter.cleanupStaleDemoStoreLinks();
      CustomerStoreLinkRouter.initStoreLinkFromURL();
      // Robust slug extraction from search, hash, active shopProfile, or persisted customer store selection
      const urlParams = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.split('?')[1]);
      const savedCustomerPhone = (localStorage.getItem('customerPhone') || '').replace(/[\s\-\(\)]/g, '').trim();
      const customerSpecificStoreId = savedCustomerPhone ? localStorage.getItem(`jam_customer_store_id_${savedCustomerPhone}`) : null;
      const persistedStoreId = localStorage.getItem('jam_persisted_selected_store_id');

      const rawCandidates = [
        urlParams.get('shop'),
        hashParams.get('shop'),
        searchParams.get('shop'),
        shopSlug,
        savedCustomerPhone && isRealSelectedStore(shopProfile) ? shopProfile.id : null,
        customerSpecificStoreId
      ];

      let activeSlug: string | null = null;
      for (const cand of rawCandidates) {
        if (cand) {
          const decoded = decodeURIComponent(String(cand)).trim();
          if (decoded && !PLACEHOLDER_STORE_IDS.has(decoded)) {
            activeSlug = decoded;
            break;
          }
        }
      }

      if (!isAuthReady) return;

      // Ensure Firebase Auth (or guest session) is initialized before running any Firestore queries
      if (!auth.currentUser) {
        try {
          await ensureAuth();
        } catch {}
      }

      const buildUnselectedPortalShopDoc = () => ({
        id: 'unselected_store',
        exists: () => true,
        data: () => ({
          name: '',
          shopName: '',
          role: 'owner',
          status: 'active',
          customer_app_license: 'active',
          isCustomerPortalActive: true,
          vipSubscriptionActive: true,
          phone: '',
          email: '',
          currency: 'ر.ي',
          reservationNumbers: '',
          createdAt: new Date()
        })
      });

      try {
        let shopDoc: any = null;

        if (!activeSlug) {
          shopDoc = buildUnselectedPortalShopDoc();
        } else {
          // 1. Try public shops collection first (allow read: if true)
          try {
            const shopDirect = await getDoc(doc(db, 'shops', activeSlug));
            if (!active) return;
            if (shopDirect.exists()) {
              shopDoc = shopDirect;
            }
          } catch {}

          // 2. Try finding by shopName in public shops collection
          if (!shopDoc) {
            try {
              const qShopName = query(collection(db, 'shops'), where('shopName', '==', activeSlug), limit(1));
              const snapShopName = await getDocs(qShopName);
              if (!active) return;
              if (!snapShopName.empty) {
                shopDoc = snapShopName.docs[0];
              }
            } catch {}
          }

          // 3. Try finding by ID in users
          if (!shopDoc) {
            try {
              const direct = await getDoc(doc(db, 'users', activeSlug));
              if (!active) return;
              if (direct.exists()) {
                shopDoc = direct;
              }
            } catch {}
          }

          // 4. Try finding by Name (slug) in users
          if (!shopDoc) {
            try {
              const qName = query(
                collection(db, 'users'),
                where('name', '==', activeSlug),
                where('role', 'in', ['admin', 'manager', 'wholesaler', 'superadmin', 'distributor', 'owner']),
                limit(1)
              );
              const snapName = await getDocs(qName);
              if (!active) return;
              if (!snapName.empty) {
                shopDoc = snapName.docs[0];
              }
            } catch {}
          }

          // 5. Try finding in stores collection
          if (!shopDoc) {
            try {
              const storeDirect = await getDoc(doc(db, 'stores', activeSlug));
              if (!active) return;
              if (storeDirect.exists()) {
                shopDoc = storeDirect;
              }
            } catch {}
          }
        }

        // Fallback for logged in customers or staff
        if (!shopDoc && authUser) {
          const fallbackId = authUser.shopId || authUser.ownerId || localStorage.getItem('jam_persisted_selected_store_id') || localStorage.getItem('current_shop_id');
          if (fallbackId && !PLACEHOLDER_STORE_IDS.has(fallbackId)) {
            try {
              const shopDirect = await getDoc(doc(db, 'shops', fallbackId));
              if (!active) return;
              if (shopDirect.exists()) shopDoc = shopDirect;
            } catch {}
            if (!shopDoc) {
              try {
                const direct = await getDoc(doc(db, 'users', fallbackId));
                if (!active) return;
                if (direct.exists()) shopDoc = direct;
              } catch {}
            }
          }
        }

        // If offline or Firestore lookup missed, ONLY check the store profile strictly scoped to this customer's phone
        if (!shopDoc && savedCustomerPhone) {
          const persistedStr = localStorage.getItem(`jam_customer_store_profile_${savedCustomerPhone}`);
          if (persistedStr) {
            try {
              const parsed = JSON.parse(persistedStr);
              if (isRealSelectedStore(parsed)) {
                shopDoc = {
                  id: parsed.id,
                  exists: () => true,
                  data: () => parsed
                };
              }
            } catch {}
          }
        }

        // Final safe fallback: open the Portal Login Gate with neutral unselected store until customer logs in and selects their store
        if (!shopDoc) {
          shopDoc = buildUnselectedPortalShopDoc();
        }

        const ownerId = shopDoc.id;
        const ownerData = shopDoc.data();
        let profileData: any = { id: shopDoc.id, ...ownerData };
        const normSavedCustomerPhone = normalizePhoneNumber(savedCustomerPhone || '');
        const startupSelfUids = new Set<string>(
          [authUser?.uid, authUser?.id, auth.currentUser?.uid, savedCustomerPhone, normSavedCustomerPhone].filter(Boolean) as string[]
        );

        const clearStaleCachedStore = () => {
          try {
            localStorage.removeItem('jam_persisted_selected_store_id');
            localStorage.removeItem('current_shop_id');
            localStorage.removeItem('jam_portal_selected_store_profile');
            if (savedCustomerPhone) {
              localStorage.removeItem(`jam_customer_store_id_${savedCustomerPhone}`);
              localStorage.removeItem(`jam_customer_store_profile_${savedCustomerPhone}`);
            }
            if (normSavedCustomerPhone) {
              localStorage.removeItem(`jam_customer_store_id_${normSavedCustomerPhone}`);
              localStorage.removeItem(`jam_customer_store_profile_${normSavedCustomerPhone}`);
            }
          } catch {}
        };

        // Helper to discover & verify ALL genuine linked stores for this customer (never self-store, always deduplicated)
        const loadAllVerifiedCustomerStores = async (): Promise<any[]> => {
          const targetPhone = savedCustomerPhone || localStorage.getItem('customerPhone') || '';
          if (!targetPhone) return [];
          try {
            const { storeIds, selfUids } = await discoverVerifiedLinkedStoreIds(targetPhone, authUser);
            const mergedExcludes = new Set<string>([...startupSelfUids, ...selfUids]);
            const resolved = await Promise.all(
              storeIds.map((sid) =>
                fetchMergedStoreProfile(sid, {
                  excludeUids: mergedExcludes,
                  excludeNormalizedPhone: normalizePhoneNumber(targetPhone)
                })
              )
            );
            const cleanStores = deduplicateCanonicalStores(
              resolved.filter((s): s is any => s !== null && isRealSelectedStore(s))
            );
            if (active && cleanStores.length > 0) {
              setMyStoreOptions(cleanStores);
            }
            return cleanStores;
          } catch (e) {
            console.warn('[initPortal] loadAllVerifiedCustomerStores warning:', e);
            return [];
          }
        };

        // Enrich with authoritative merged subscription & shop profile metadata from users/{id} + shops/{id}
        if (isRealSelectedStore(profileData)) {
          const mergedLive = await fetchMergedStoreProfile(ownerId, {
            excludeUids: startupSelfUids,
            excludeNormalizedPhone: normSavedCustomerPhone
          });
          if (!active) return;
          if (mergedLive) {
            profileData = { ...profileData, ...mergedLive };
            persistSelectedStoreProfile(profileData, savedCustomerPhone);

            // 🛡️ Watchdog: Detect store switch and isolate state
            const switchEvent = scopedStorageService.checkAndEnforceStoreSwitch(profileData.id);
            if (switchEvent.switched) {
              setMaintenanceOrders([]);
              setCustomerStoreSwitchNotice(`تم التبديل بنجاح إلى (${formatCustomerStoreAppTitle(profileData)}) وعزل وتحديث بياناتك لخصوصية المتجر.`);
              setTimeout(() => setCustomerStoreSwitchNotice(null), 7000);
            }
          } else if (savedCustomerPhone) {
            // Cached store was invalid or a legacy phantom self-store -> purge & auto-recover to first ACTIVE linked store!
            clearStaleCachedStore();
            const verifiedStores = await loadAllVerifiedCustomerStores();
            if (!active) return;
            const recoveredActive =
              verifiedStores.find((s) => !checkShopExpired(s)) || verifiedStores[0] || null;
            if (recoveredActive) {
              profileData = recoveredActive;
              persistSelectedStoreProfile(recoveredActive, savedCustomerPhone);
            } else {
              profileData = buildUnselectedPortalShopDoc().data();
            }
          }
        }

        // --- PHASE 2: Multi-Tenant Subscription Routing Logic (uses single canonical checkShopExpired) ---
        const current_shop = profileData;
        const isCurrentShopExpired = checkShopExpired(current_shop);

        if (isCurrentShopExpired && isRealSelectedStore(current_shop)) {
          console.log(`⚠️ Shop ${current_shop.shopName || current_shop.id} status resides as EXPIRED.`);
          setSubscriptionWarningMessage("اشتراك هذا المتجر منتهي. جاري التحويل لمتجر نشط...");

          let redirected = false;
          const savedPhone = savedCustomerPhone || localStorage.getItem('customerPhone');
          if (savedPhone) {
            try {
              const verifiedStores = await loadAllVerifiedCustomerStores();
              if (!active) return;
              const activeFallbackStore = verifiedStores.find(
                (candidate) => candidate.id !== current_shop.id && !checkShopExpired(candidate)
              );

              if (activeFallbackStore) {
                const activeShopId = activeFallbackStore.id;
                console.log(`🔄 Automatically redirecting to active shop: ${activeShopId}`);
                setSubscriptionWarningMessage("اشتراك هذا المتجر منتهي. جاري التحويل لمتجر نشط...");

                setShopProfile(activeFallbackStore);
                persistSelectedStoreProfile(activeFallbackStore, savedPhone);

                const sp = new URLSearchParams(window.location.search);
                sp.set('shop', activeShopId);
                window.history.replaceState(null, '', `${window.location.pathname}?${sp.toString()}`);

                setHasCheckedSubscription(true);
                if (active) setLoading(false);
                redirected = true;
                return;
              }
            } catch (err) {
              console.warn('Error during subscription routing lookup:', err);
            }
          }

          if (!redirected) {
            console.log("No active shop exists in linked list. Redirecting to Subscription Expired Notice Page.");
            setSubscriptionWarningMessage("اشتراك هذا المتجر منتهي الصلاحية ولا يوجد متجر بديل نشط.");
            setHasCheckedSubscription(true);
            setAuthStep('subscription-expired');
            if (active) setLoading(false);
            return;
          }
        } else {
          setHasCheckedSubscription(true);
        }

        if (active) {
          if (isRealSelectedStore(profileData)) {
            setShopProfile(profileData);
            persistSelectedStoreProfile(profileData, savedCustomerPhone);

            const handleLiveShopStatusDoc = (data: Record<string, any> | null, exists: boolean) => {
              if (!active) return;
              const decision = evaluateCustomerPortalShopLock(exists ? data : null);
              if (decision.locked) {
                if (decision.reason === 'deleted') {
                  try {
                    localStorage.removeItem('jam_persisted_selected_store_id');
                    localStorage.removeItem('current_shop_id');
                    localStorage.removeItem('jam_portal_selected_store_profile');
                  } catch {}
                  setShopProfile(buildUnselectedPortalShopDoc().data());
                  setInventory([]);
                  setActiveOffers([]);
                  setActiveQuizzes([]);
                  setPhoneTips([]);
                } else {
                  setSubscriptionWarningMessage(decision.message);
                  setAuthStep('subscription-expired');
                  setInventory([]);
                  setActiveOffers([]);
                }
                return;
              }
              if (data) {
                const updatedProfileData = { id: ownerId, ...data };
                if (isRealSelectedStore(updatedProfileData)) {
                  setShopProfile(updatedProfileData);
                  persistSelectedStoreProfile(updatedProfileData, savedCustomerPhone);
                }
              }
            };

            const unsubUserDoc = onSnapshot(
              doc(db, 'users', ownerId),
              (docSnap) => {
                handleLiveShopStatusDoc(docSnap.exists() ? (docSnap.data() as Record<string, any>) : null, docSnap.exists());
              },
              (err) => {
                console.warn("⚠️ Silent grace mechanism: Retaining last successfully loaded cached snapshot in component state.", err.message);
              }
            );

            const unsubShopMirrorDoc = onSnapshot(
              doc(db, 'shops', ownerId),
              (shopSnap) => {
                if (!active || !shopSnap.exists()) return;
                const shopData = shopSnap.data() as Record<string, any>;
                const decision = evaluateCustomerPortalShopLock(shopData);
                if (decision.locked) {
                  setSubscriptionWarningMessage(decision.message);
                  setAuthStep('subscription-expired');
                  setInventory([]);
                  setActiveOffers([]);
                }
              },
              () => {}
            );

            const handlePortalOnlineReconnect = () => {
              if (!active || !navigator.onLine) return;
              getDocFromServer(doc(db, 'users', ownerId))
                .then((snap) => handleLiveShopStatusDoc(snap.exists() ? (snap.data() as Record<string, any>) : null, snap.exists()))
                .catch(() => {});
              getDocFromServer(doc(db, 'shops', ownerId))
                .then((snap) => {
                  if (!active || !snap.exists()) return;
                  const decision = evaluateCustomerPortalShopLock(snap.data() as Record<string, any>);
                  if (decision.locked) {
                    setSubscriptionWarningMessage(decision.message);
                    setAuthStep('subscription-expired');
                    setInventory([]);
                    setActiveOffers([]);
                  }
                })
                .catch(() => {});
            };

            window.addEventListener('online', handlePortalOnlineReconnect);
            unsubShopProfile = () => {
              try { unsubUserDoc(); } catch {}
              try { unsubShopMirrorDoc(); } catch {}
              window.removeEventListener('online', handlePortalOnlineReconnect);
            };
          } else {
            setShopProfile(profileData);
          }
        }

        // Recover session for THIS shop - silently caches the lead details but leaves the gate screen active
        const savedPhone = localStorage.getItem('customerPhone');
        if (savedPhone && !currentLead && isRealSelectedStore(profileData)) {
           try {
             const lead = await smartCommerceService.getOrCreateLead(savedPhone, ownerId, auth.currentUser?.uid);
             if (!active) return;
             if (active) {
               setCurrentLead(lead);
               try {
                 localStorage.setItem('jam_portal_current_lead', JSON.stringify(lead));
               } catch (e) {}
             }
           } catch (e) {
             console.warn('Silent session recovery failed:', e);
           }
        }

        // توجيه الزبون فور دخوله إلى واجهة اختيار المتجر المرتبط بحسابه
        const needsStoreSelect = sessionStorage.getItem('customer_select_store_mode') === 'true' || 
                                 sessionStorage.getItem('jam_customer_just_logged_in') === 'true' || 
                                 searchParams.get('selectStore') === 'true';
        if (savedPhone && needsStoreSelect) {
          sessionStorage.removeItem('customer_select_store_mode');
          sessionStorage.removeItem('jam_customer_just_logged_in');
          await checkMultiStoreAndLogin(savedPhone, formatCleanCustomerName(leadName || localStorage.getItem('customerName'), 'العميل'), false);
        }

        if (!isRealSelectedStore(profileData)) {
          setActiveQuizzes([]);
          setPhoneTips([]);
          setActiveOffers([]);
          setInventory([]);
          setBankAccounts([]);
          if (active) setLoading(false);
          return;
        }

        if (!auth.currentUser) {
          if (active) setLoading(false);
          return; // Skip listening if user is logged out
        }

        if (!active) return;

        // Setup direct safe getDocs queries strictly isolated by ownerId / storeId
        const queryWithFallback = async (colName: string, extraFilters: any[] = []) => {
          try {
            const qStoreId = query(collection(db, colName), where('storeId', '==', ownerId), ...extraFilters);
            const snap = await getDocs(qStoreId);
            if (!snap.empty) return snap;
          } catch(e){}
          // Fallback to legacy ownerId
          const qOwnerId = query(collection(db, colName), where('ownerId', '==', ownerId), ...extraFilters);
          return await getDocs(qOwnerId);
        };

        try {
          const s = await queryWithFallback('quizzes', [where('isActive', '==', true)]);
          if (active) {
            const list = s.docs.map(d => ({ id: d.id, ...d.data() } as Quiz));
            setActiveQuizzes(list);
            localStorage.setItem(`jam_portal_quizzes_${ownerId}`, JSON.stringify(list));
          }
        } catch (err: any) {
          const cached = localStorage.getItem(`jam_portal_quizzes_${ownerId}`);
          if (cached && active) {
            try { setActiveQuizzes(JSON.parse(cached)); } catch(e){}
          }
        }

        try {
          const s = await queryWithFallback('phoneDoctorTips');
          if (active) {
            const list = s.docs.map(d => ({ id: d.id, ...d.data() }));
            setPhoneTips(list);
            localStorage.setItem(`jam_portal_tips_${ownerId}`, JSON.stringify(list));
          }
        } catch (err: any) {
          const cached = localStorage.getItem(`jam_portal_tips_${ownerId}`);
          if (cached && active) {
            try { setPhoneTips(JSON.parse(cached)); } catch(e){}
          }
        }

        try {
          const s = await queryWithFallback('offers', [where('status', '==', 'active')]);
          if (active) {
            const list = s.docs.map(d => MultiTenantService.stripCostAndProfitFields({ id: d.id, ...d.data() } as PromoOffer));
            setActiveOffers(list);
            localStorage.setItem(`jam_portal_offers_${ownerId}`, JSON.stringify(list));
          }
        } catch (err: any) {
          const cached = localStorage.getItem(`jam_portal_offers_${ownerId}`);
          if (cached && active) {
            try { setActiveOffers(MultiTenantService.stripCostAndProfitFields(JSON.parse(cached))); } catch(e){}
          }
        }

        try {
          const s = await queryWithFallback('inventory');
          if (active) {
            const list = s.docs
              .map(d => MultiTenantService.stripCostAndProfitFields({ id: d.id, ...d.data() } as InventoryItem))
              .filter((it: any) => it.isPrivate !== true && it.hideFromCustomerPortal !== true);
            setInventory(list);
            localStorage.setItem(`jam_portal_inventory_${ownerId}`, JSON.stringify(list));
          }
        } catch (err: any) {
          const cached = localStorage.getItem(`jam_portal_inventory_${ownerId}`);
          if (cached && active) {
            try { setInventory(MultiTenantService.stripCostAndProfitFields(JSON.parse(cached))); } catch(e){}
          }
        }

        try {
          const s = await queryWithFallback('bank_accounts');
          if (active) {
            const list = s.docs.map(d => ({ id: d.id, ...d.data() } as any)).filter(a => a.ownerId !== 'DELETED' && a.storeId !== 'DELETED');
            setBankAccounts(list);
            localStorage.setItem(`jam_portal_banks_${ownerId}`, JSON.stringify(list));
          }
        } catch (err: any) {
          const cached = localStorage.getItem(`jam_portal_banks_${ownerId}`);
          if (cached && active) {
            try { setBankAccounts(JSON.parse(cached)); } catch(e){}
          }
        }

      } catch (err: any) {
        console.warn('Portal init error (handled gracefully with complete silent cache override):', err);
        const cached = localStorage.getItem('jam_persisted_selected_store_profile') || localStorage.getItem('jam_portal_shop_profile');
        if (cached) {
          try {
            const parsed = JSON.parse(cached);
            if (active && isRealSelectedStore(parsed)) {
              setShopProfile(parsed);
              const hydrate = (key: string, setter: (val: any) => void) => {
                const c = localStorage.getItem(key);
                if (c) { try { setter(JSON.parse(c)); } catch(e){} }
              };
              hydrate(`jam_portal_quizzes_${parsed.id}`, setActiveQuizzes);
              hydrate(`jam_portal_tips_${parsed.id}`, setPhoneTips);
              hydrate(`jam_portal_offers_${parsed.id}`, setActiveOffers);
              hydrate(`jam_portal_inventory_${parsed.id}`, setInventory);
              hydrate(`jam_portal_banks_${parsed.id}`, setBankAccounts);
            }
          } catch (e) {}
        }
        if (active && !shopProfile) {
          const defaultProfile = buildUnselectedPortalShopDoc().data();
          setShopProfile({ id: 'unselected_store', ...defaultProfile });
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    // Watchdog timer (guarantees loading never stays stuck beyond 3.5 seconds)
    watchdog = setTimeout(() => {
      if (active) {
        const cached = localStorage.getItem('jam_persisted_selected_store_profile') || localStorage.getItem('jam_portal_shop_profile');
        if (cached) {
          try {
            const parsed = JSON.parse(cached);
            if (isRealSelectedStore(parsed)) {
              setShopProfile(parsed);
              loadStoreCollectionsInBackground(parsed.id);
              setLoading(false);
              return;
            }
          } catch (e) {}
        }
        setShopProfile((prev: any) => prev || {
          id: 'unselected_store',
          name: '',
          shopName: '',
          role: 'owner',
          status: 'active',
          customer_app_license: 'active',
          isCustomerPortalActive: true,
          vipSubscriptionActive: true,
          currency: 'ر.ي'
        });
        setLoading(false);
      }
    }, 3500);

    initPortal();
    return () => {
      active = false;
      if (watchdog) clearTimeout(watchdog);
      if (unsubQuizzes) { try { unsubQuizzes(); } catch(e){} }
      if (unsubTips) { try { unsubTips(); } catch(e){} }
      if (unsubOffers) { try { unsubOffers(); } catch(e){} }
      if (unsubInventory) { try { unsubInventory(); } catch(e){} }
      if (unsubBanks) { try { unsubBanks(); } catch(e){} }
      if (unsubShopProfile) { try { unsubShopProfile(); } catch(e){} }
    };
  }, [shopSlug, isAuthReady, authUser?.uid, loadStoreCollectionsInBackground]);

  const [ads, setAds] = useState<any[]>([]);
  const [activeAds, setActiveAds] = useState<any[]>([]);
  const [isAdOpen, setIsAdOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [activeAd, setActiveAd] = useState<any>(null);
  const [showAdOverlay, setShowAdOverlay] = useState(false);
  
  useEffect(() => {
    // Force Dark Mode for Customers as requested
    document.documentElement.classList.add('dark');
  }, []);

  useEffect(() => {
    let active = true;
    if (!isAuthReady) return;
    let platformAds: any[] = [];
    let merchantCitizenAds: any[] = [];

    const syncMergedAds = () => {
      if (!active) return;
      const seen = new Set<string>();
      const merged: any[] = [];
      for (const item of [...platformAds, ...merchantCitizenAds]) {
        if (!item?.id || seen.has(item.id)) continue;
        seen.add(item.id);
        merged.push(item);
      }
      setAds(merged);
    };

    const fetchAds = async () => {
      try {
        const adsRef = collection(db, 'ads');
        const q = query(
          adsRef,
          where('active', '==', true),
          where('segments', 'array-contains', 'customers'),
          orderBy('order', 'asc'),
          limit(30)
        );
        const s = await getDocs(q);
        platformAds = s.docs.map(d => ({ id: d.id, ...d.data() }));
        syncMergedAds();
      } catch (error: any) {
        console.warn("⚠️ Graceful Fallback: Error fetching ads:", error.message);
        platformAds = [];
        syncMergedAds();
      }
    };
    fetchAds();

    // Phase 2: Real-time hierarchical ads for Citizens (Tier 5)
    // Includes upper-tier B2C ads + Retailer linked-shop ads + Retailer "مشاركة للجميع" public citizen ads
    const linkedIds = Array.from(
      new Set(
        [
          shopProfile?.id,
          ...(Array.isArray(authUser?.linkedStores) ? authUser.linkedStores : []),
          ...(Array.isArray(authUser?.associatedStores) ? authUser.associatedStores : [])
        ].filter(Boolean) as string[]
      )
    );

    const unsubTierAds = subscribeToCitizenTargetedAds(linkedIds, (tierAds) => {
      merchantCitizenAds = tierAds.map((ad) => {
        const phone = (ad.storePhone || '').replace(/\D/g, '');
        const waPhone = phone ? (phone.startsWith('967') ? phone : `967${phone}`) : '';
        const scopeTag =
          ad.publisherTierLevel === 4
            ? ad.visibilityScope === 'all_citizens' || ad.shareToAllCitizens
              ? '🌐 عرض عام للمواطنين'
              : '🔒 عرض لزبائن المحل'
            : '⚡ عرض هرمي مباشر';
        return {
          id: `tier_ad_${ad.id}`,
          title: `${ad.productName} — ${Number(ad.price || 0).toLocaleString()} ${ad.currency || 'ر.ي'}`,
          content: `${ad.storeName} • ${scopeTag}${ad.description ? ' • ' + ad.description : ''}`,
          imageUrl: Array.isArray(ad.images) && ad.images.length > 0 ? ad.images[0] : '',
          link: waPhone
            ? `https://wa.me/${waPhone}?text=${encodeURIComponent(`مرحباً ${ad.storeName}، أود الاستفسار عن عرض: ${ad.productName}`)}`
            : ''
        };
      });
      syncMergedAds();
    });

    return () => {
      active = false;
      unsubTierAds();
    };
  }, [isAuthReady, shopProfile?.id, authUser?.linkedStores, authUser?.associatedStores]);

  const [currentAdIndex, setCurrentAdIndex] = useState(0);

  useEffect(() => {
    if (ads.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentAdIndex(prev => (prev + 1) % ads.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [ads.length]);

  const [isDemoSettingUp, setIsDemoSettingUp] = useState(false);

  const ensureDemoStoreAndData = async () => {
    try {
      // Actively purge and delete previous demo store/data to ensure a completely clean database
      const demoStoreRef = doc(db, 'users', 'demo_store');
      await deleteDoc(demoStoreRef);

      const demoVipRef = doc(db, 'pending_activations', 'demo_vip_activation');
      await deleteDoc(demoVipRef);

      const demoQuizRef = doc(db, 'quizzes', 'demo_quiz_1');
      await deleteDoc(demoQuizRef);

      const demoOffer1Ref = doc(db, 'offers', 'demo_offer_1');
      await deleteDoc(demoOffer1Ref);

      const demoOffer2Ref = doc(db, 'offers', 'demo_offer_2');
      await deleteDoc(demoOffer2Ref);

      const demoTipRef = doc(db, 'phoneDoctorTips', 'demo_tip_1');
      await deleteDoc(demoTipRef);

      console.log('🧹 Cleaned up and deleted all previous demo store data successfully from Firestore.');

      // Automatically configure shopProfile to be empty or pristine to prevent dummy redirects
      const profileData = {
        id: 'real_store_clean',
        name: 'store',
        shopName: 'متجر الجملة والتجزئة الرئيسي',
        role: 'owner',
        status: 'active',
        customer_app_license: 'active',
        phone: '777777777',
        email: 'info@jamsystem.com',
        bankInfo: {
          bankName: 'بنك الكريمي الإسلامي',
          accountNumber: '123456789',
          accountName: 'المؤسسة التجارية'
        },
        currency: 'ر.ي'
      };
      setShopProfile(profileData);
      localStorage.setItem('jam_portal_shop_profile', JSON.stringify(profileData));
      localStorage.setItem('current_shop_id', 'real_store_clean');
      
      // Clear URL params gracefully
      const sp = new URLSearchParams(window.location.search);
      sp.delete('shop');
      window.history.replaceState(null, '', `${window.location.pathname}?${sp.toString()}`);

    } catch (err) {
      console.error('Error cleaning up demo content inside Firestore:', err);
    }
  };

  const handleAutofillDemo = async (type: 'normal' | 'vip') => {
    setIsDemoSettingUp(true);
    setLoading(true);
    try {
      // Execute firestore seeding in background, catch all failures silently to avoid blocking user flow
      try {
        await ensureDemoStoreAndData();
      } catch (seedErr) {
        console.warn("Seeding demo store data failed but proceeding gracefully on client-side:", seedErr);
      }
      
      const demoLead = {
        id: 'demo_store_777777777',
        ownerId: 'demo_store',
        phone: '777777777',
        name: type === 'normal' ? 'الأستاذ أحمد (عميل تجريبي)' : 'الأستاذ أحمد (عميل VIP التجريبي)',
        points: 15400,
        totalSpent: 98000,
        repairCount: 3,
        saleCount: 5,
        completedQuizzes: [],
        lastVisitAt: new Date(),
        createdAt: new Date()
      };

      const demoProfile = {
        id: 'demo_store',
        name: 'demo',
        shopName: 'بوابة عملاء المتاجر المعتمدة',
        role: 'owner',
        status: 'active',
        customer_app_license: 'active',
        phone: '777777777',
        email: 'demo@jam-system.pro',
        bankInfo: {
          bankName: 'بنك الكريمي الإسلامي',
          accountNumber: '123456789',
          accountName: 'مؤسسة نظام جام برو لتقنية المعلومات'
        },
        currency: 'ر.ي'
      };

      setShopProfile(demoProfile);
      localStorage.setItem('jam_portal_shop_profile', JSON.stringify(demoProfile));
      localStorage.setItem('current_shop_id', 'demo_store');

      if (type === 'normal') {
        setLoginMode('normal');
        setPhone('777777777');
        setLeadName('الأستاذ أحمد (عميل تجريبي)');
        
        // Try background fetch, otherwise use constructed local mock
        let lead = demoLead;
        try {
          lead = await smartCommerceService.getOrCreateLead('777777777', 'demo_store', auth.currentUser?.uid, 'الأستاذ أحمد (عميل تجريبي)');
        } catch (dbErr) {
          console.warn('Real Firestore getOrCreateLead failed, using fallback mock data:', dbErr);
        }

        setCurrentLead(lead);
        localStorage.setItem('customerPhone', '777777777');
        localStorage.setItem('customerName', 'الأستاذ أحمد (عميل تجريبي)');
        localStorage.setItem('jam_portal_current_lead', JSON.stringify(lead));
        setAuthStep('dashboard');
        setActiveTab('home');
      } else {
        setLoginMode('vip');
        setPhone('777777777');
        setVipCode('77777777');
        setVipPassword('123456');
        
        // Try background fetch, otherwise use constructed local mock
        let lead = demoLead;
        try {
          lead = await smartCommerceService.getOrCreateLead('777777777', 'demo_store', auth.currentUser?.uid, 'الأستاذ أحمد (عميل VIP التجريبي)');
        } catch (dbErr) {
          console.warn('Real Firestore getOrCreateLead failed for VIP, using fallback mock data:', dbErr);
        }

        setCurrentLead(lead);
        localStorage.setItem('customerPhone', '777777777');
        localStorage.setItem('customerName', 'الأستاذ أحمد (عميل VIP التجريبي)');
        localStorage.setItem('jam_portal_current_lead', JSON.stringify(lead));
        localStorage.setItem('isVipLogged', 'true');
        localStorage.setItem('vipDocId', 'demo_vip_activation');
        setAuthStep('dashboard');
        setActiveTab('home');
      }
    } catch (err) {
      console.error('Autofill demo error:', err);
    } finally {
      setIsDemoSettingUp(false);
      setLoading(false);
    }
  };

  const completeLoginForStore = async (storeId: string, cleanPhone: string, inputName: string, isVip: boolean, vipData?: any) => {
    setLoading(true);
    try {
      let resolvedStoreData: any =
        matchingStores.find(s => s.id === storeId) ||
        myStoreOptions.find(s => s.id === storeId) ||
        (shopProfile?.id === storeId ? shopProfile : null);

      if (!resolvedStoreData || !isRealSelectedStore(resolvedStoreData)) {
        try {
          const shopSnap = await withTimeout(getDoc(doc(db, 'shops', storeId)), 2500);
          if (shopSnap.exists()) resolvedStoreData = { id: shopSnap.id, ...shopSnap.data() };
        } catch {}
      }
      if (!resolvedStoreData || !isRealSelectedStore(resolvedStoreData)) {
        try {
          const direct = await withTimeout(getDoc(doc(db, 'users', storeId)), 2500);
          if (direct.exists()) resolvedStoreData = { id: direct.id, ...direct.data() };
        } catch {}
      }
      if (!resolvedStoreData || !isRealSelectedStore(resolvedStoreData)) {
        try {
          const storeSnap = await withTimeout(getDoc(doc(db, 'stores', storeId)), 2500);
          if (storeSnap.exists()) resolvedStoreData = { id: storeSnap.id, ...storeSnap.data() };
        } catch {}
      }

      // Isolate customer data if switching to a different customer or different store
      const prevPhone = (localStorage.getItem('customerPhone') || '').replace(/[\s\-\(\)]/g, '').trim();
      const prevShopId = localStorage.getItem('jam_persisted_selected_store_id') || localStorage.getItem('current_shop_id') || '';
      if (prevPhone !== cleanPhone || prevShopId !== storeId) {
        setMaintenanceOrders([]);
        setStatementInvoices([]);
        setAttemptedQuizIds([]);
      }

      if (resolvedStoreData && isRealSelectedStore(resolvedStoreData)) {
        setShopProfile(resolvedStoreData);
        persistSelectedStoreProfile(resolvedStoreData, cleanPhone);
      }

      loadStoreCollectionsInBackground(storeId);

      const loggedUid = auth.currentUser?.uid || `client-auth-disabled-${cleanPhone}`;
      const finalName = formatCleanCustomerName(vipData?.customerName || vipData?.name || inputName, 'العميل');
      
      let lead: any = null;
      try {
        lead = await withTimeout(
          smartCommerceService.getOrCreateLead(cleanPhone, storeId, loggedUid, finalName),
          2500
        );
      } catch (leadErr) {
        console.warn('[CustomerPortal] getOrCreateLead fallback used:', leadErr);
        lead = {
          id: `cust_${storeId}_${cleanPhone}`,
          ownerId: storeId,
          phone: cleanPhone,
          name: finalName,
          points: Number(vipData?.points || 0),
          debt: Number(vipData?.debt || 0)
        };
      }
      
      if (isVip && vipData?.id && !vipData.isUsed) {
        try {
          await withTimeout(
            updateDoc(doc(db, 'pending_activations', vipData.id), {
              isUsed: true,
              updatedAt: serverTimestamp()
            }),
            2000
          );
        } catch (updateErr) {
          console.warn("⚠️ Skipping activation update.");
        }
      }

      setCurrentLead(lead);
      setPhone(cleanPhone);
      setLeadName(finalName);
      localStorage.setItem('customerPhone', cleanPhone);
      localStorage.setItem('customerName', finalName);
      localStorage.setItem('jam_portal_current_lead', JSON.stringify(lead));
      localStorage.setItem('isVipLogged', isVip ? 'true' : 'false');
      localStorage.setItem('jam_last_login_time', Date.now().toString());
      localStorage.setItem('last_login', Date.now().toString());
      localStorage.setItem('jam_offline_token', `offline-token-${storeId}-${cleanPhone}`);
      if (vipData?.id) {
        localStorage.setItem('vipDocId', vipData.id);
      }

      // Open the selected store directly into the full customer dashboard with all sections
      sessionStorage.setItem('jam_portal_entered_dashboard', 'true');
      setAuthStep('dashboard');
      setCustomerStoreSwitchNotice(null);
      setShowStoreSelector(false);
      const urlTab = searchParams.get('tab');
      if (!urlTab) {
        setActiveTab('home');
      }
    } catch (err) {
      console.error("Failed to complete login for store", storeId, err);
      throw err;
    } finally {
      setLoading(false);
    }
  };

  const checkMultiStoreAndLogin = async (cleanPhone: string, inputName: string, isVip: boolean, vipData?: any) => {
    try {
      const normPhone = normalizePhoneNumber(cleanPhone) || cleanPhone;
      const customerSavedStoreId =
        localStorage.getItem(`jam_customer_store_id_${normPhone}`) ||
        localStorage.getItem(`jam_customer_store_id_${cleanPhone}`);

      // 1. Discover ALL genuinely linked stores for THIS customer across every linkage collection (excluding self-UIDs & merging duplicates)
      const { storeIds: storeIdList, selfUids, hadAnyNetworkSuccess } = await discoverVerifiedLinkedStoreIds(
        cleanPhone,
        authUser,
        vipData
      );

      let fetchedStores: any[] = [];

      if (storeIdList.length > 0) {
        const storeDocs = await Promise.all(
          storeIdList.map((id) =>
            fetchMergedStoreProfile(id, { excludeUids: selfUids, excludeNormalizedPhone: normPhone })
          )
        );
        fetchedStores = deduplicateCanonicalStores(storeDocs.filter((s): s is any => s !== null && isRealSelectedStore(s)));
      }

      // Strictly forbid showing any unlinked store to any customer; allow offline fallback ONLY if Firestore was unreachable
      if (fetchedStores.length === 0 && !hadAnyNetworkSuccess) {
        const cachedForCustomer =
          localStorage.getItem(`jam_customer_store_profile_${normPhone}`) ||
          localStorage.getItem(`jam_customer_store_profile_${cleanPhone}`);
        if (cachedForCustomer) {
          try {
            const parsed = JSON.parse(cachedForCustomer);
            if (isRealSelectedStore(parsed) && !selfUids.has(parsed.id)) {
              fetchedStores.push(parsed);
            }
          } catch {}
        }
      }

      if (fetchedStores.length === 0) {
        setMyStoreOptions([]);
        setMatchingStores([]);
        setShowStoreSelector(false);
        setVipError(
          `عذراً، رقم الهاتف (${cleanPhone}) غير مرتبط بأي متجر معتمد حالياً. يُمنع إظهار أي متجر غير مرتبط بحسابك؛ يرجى مراجعة المحل لربط وتفعيل حسابك.`
        );
        setLoading(false);
        return;
      }

      // Sync shopProfile strictly to this customer's canonical linked store
      setMyStoreOptions(fetchedStores);
      const preferredCustomerStore =
        (customerSavedStoreId
          ? fetchedStores.find(
              (s) => s.id === customerSavedStoreId || (Array.isArray(s.aliasIds) && s.aliasIds.includes(customerSavedStoreId))
            )
          : null) ||
        fetchedStores.find((s) => s.id === shopProfile?.id || (Array.isArray(s.aliasIds) && s.aliasIds.includes(shopProfile?.id))) ||
        fetchedStores[0];
      if (preferredCustomerStore && isRealSelectedStore(preferredCustomerStore)) {
        setShopProfile(preferredCustomerStore);
        persistSelectedStoreProfile(preferredCustomerStore, cleanPhone);
      }

      // توجيه الزبون دائماً إلى واجهة اختيار المتجر المرتبط بحسابه فقط
      setMatchingStores(fetchedStores);
      setPendingLoginInfo({ phone: cleanPhone, leadName: inputName, isVip, vipData });
      setShowStoreSelector(true);
    } catch (err) {
      console.error("Multi-store check failed:", err);
      const cachedForCustomer = localStorage.getItem(`jam_customer_store_profile_${cleanPhone}`);
      if (cachedForCustomer) {
        try {
          const parsed = JSON.parse(cachedForCustomer);
          if (isRealSelectedStore(parsed)) {
            await completeLoginForStore(parsed.id, cleanPhone, inputName, isVip, vipData);
            return;
          }
        } catch {}
      }
      setVipError('تعذر التحقق من المتاجر المرتبطة بحسابك حالياً. يرجى التحقق من اتصال الإنترنت والمحاولة مجدداً.');
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent, method: 'whatsapp' | 'sms' | 'direct' = 'direct') => {
    if (e) e.preventDefault();
    setAuthConnectionError(null);
    if (phone.length < 4) return;
    setLoading(true);
    
    const cleanPhone = phone.replace(/[\s\-\(\)]/g, '').trim();
    const isMasterOwner = isMasterOwnerIdentity(null, cleanPhone, cleanPhone);

    // 👑 Master Project Owner can log in through ANY application
    if (!isMasterOwner) {
      const parsed = AccountPrefixService.parseIdentifier(cleanPhone);
      const hasAnyLetterPrefix =
        parsed.isShopOwner ||
        parsed.isEmployee ||
        /[a-zA-Z]/.test(cleanPhone) ||
        !/^\d{4,15}$/.test(cleanPhone.replace(/^\+/, ''));

      if (hasAnyLetterPrefix) {
        setLoading(false);
        setAuthConnectionError(
          'عذراً، تطبيق الزبائن مخصص للمواطنين فقط (الذين رقم دخولهم أرقام صافية بدون أي حرف قبله). حسابات التجار تُفتح حصرياً عبر تطبيق التجار (Jam store).'
        );
        return;
      }

      try {
        // Check if user document represents an ERP merchant registered by Owner or another merchant
        const uSnap = await withTimeout(getDoc(doc(db, 'users', cleanPhone)), 2500);
        if (uSnap.exists()) {
          const uData = uSnap.data();
          if (
            uData.isProgramUser ||
            uData.role === 'owner' ||
            uData.role === 'merchant_client' ||
            uData.accountPrefix ||
            (uData.businessTier && uData.businessTier !== 'individual' && uData.role !== 'customer')
          ) {
            setLoading(false);
            setAuthConnectionError(
              'عذراً، هذا الحساب مسجل كحساب تاجر. يرجى تسجيل الدخول عبر تطبيق التجار (Jam store).'
            );
            return;
          }
        }
      } catch (checkErr) {
        console.warn('[CustomerPortal] Notice checking merchant DB status:', checkErr);
      }
    }

    try {
      const targetPhoneForPortal = isMasterOwner ? '777503191' : cleanPhone;
      await checkMultiStoreAndLogin(targetPhoneForPortal, formatCleanCustomerName(leadName, isMasterOwner ? 'مالك المشروع (777503191)' : 'العميل'), isMasterOwner);
      console.log(`Login initiated for ${targetPhoneForPortal}, multi-tenancy store checked.`);
    } catch (err: any) {
      console.error('CustomerPortal login error:', err);
      setAuthConnectionError('عذراً، فشل تسجيل الدخول: ' + (err.message || 'خطأ غير معروف في الاتصال.'));
    } finally {
      setLoading(false);
    }
  };

  const preserveStoreProfilesAcrossStorageClear = (action: () => void) => {
    const preservedEntries: Array<[string, string]> = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        // Only preserve per-phone store mappings so one customer's store NEVER leaks to another customer
        if (
          k &&
          (k.startsWith('jam_customer_store_id_') ||
           k.startsWith('jam_customer_store_profile_'))
        ) {
          const val = localStorage.getItem(k);
          if (val) preservedEntries.push([k, val]);
        }
      }
    } catch {}

    action();

    try {
      for (const [k, val] of preservedEntries) {
        localStorage.setItem(k, val);
      }
    } catch {}
  };

  const handleFinalLogout = async () => {
    setLoading(true);
    try {
      if (unsubQuizzesRef.current) { try { unsubQuizzesRef.current(); } catch(e){} unsubQuizzesRef.current = null; }
      if (unsubTipsRef.current) { try { unsubTipsRef.current(); } catch(e){} unsubTipsRef.current = null; }
      if (unsubOffersRef.current) { try { unsubOffersRef.current(); } catch(e){} unsubOffersRef.current = null; }
      if (unsubInventoryRef.current) { try { unsubInventoryRef.current(); } catch(e){} unsubInventoryRef.current = null; }
      if (unsubBanksRef.current) { try { unsubBanksRef.current(); } catch(e){} unsubBanksRef.current = null; }

      setPhone('');
      setLeadName('');
      setVipCode('');
      setCurrentLead(null);
      setAuthUser(null);
      setMyStoreOptions([]);
      setMatchingStores([]);
      setIsCustomerSidebarOpen(false);
      setShopProfile({
        id: 'unselected_store',
        name: '',
        shopName: '',
        role: 'owner',
        status: 'active',
        customer_app_license: 'active',
        isCustomerPortalActive: true,
        vipSubscriptionActive: true,
        currency: 'ر.ي'
      });
      setMaintenanceOrders([]);
      setStatementInvoices([]);

      preserveStoreProfilesAcrossStorageClear(() => {
        localStorage.clear();
        sessionStorage.clear();
      });

      try {
        await auth.signOut();
      } catch {}
      try {
        await ensureAuth();
      } catch {}

      setAuthStep('login');
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickVipLogin = async () => {
    setLoading(true);
    setVipError(null);
    try {
      const savedPhone = localStorage.getItem('customerPhone') || phone;
      const savedName = formatCleanCustomerName(localStorage.getItem('customerName'), 'العميل');
      const cleanPhone = savedPhone.replace(/[\s\-\(\)]/g, '').trim();
      await checkMultiStoreAndLogin(cleanPhone, savedName, true);
      sessionStorage.removeItem('jam_vip_logged_out_farewell');
    } catch (err: any) {
      console.error(err);
      setVipError('عذراً، تعذرت المزامنة السريعة للحساب: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVipLogin = async (e: React.FormEvent) => {
    if (e) e.preventDefault();
    setVipError(null);
    const cleanPhone = phone.replace(/[\s\-\(\)]/g, '').trim();
    const enteredCode = vipCode.trim();
    const isMasterOwner = isMasterOwnerIdentity(null, cleanPhone, cleanPhone);

    if (cleanPhone.length < 4) {
      setVipError('يرجى إدخال رقم هاتف صحيح يتكون من 4 أرقام على الأقل.');
      return;
    }
    if (!isMasterOwner && (/[a-zA-Z]/.test(cleanPhone) || !/^\d{4,15}$/.test(cleanPhone.replace(/^\+/, '')))) {
      setVipError('عذراً، تطبيق الزبائن مخصص للمواطنين فقط (رقم الهاتف الصافي بدون أي حرف قبله). للتجار يرجى استخدام تطبيق التجار (Jam store).');
      return;
    }
    if (enteredCode.length < 3) {
      setVipError('يرجى إدخال كلمة المرور السرية الخاصة بحسابك.');
      return;
    }

    setLoading(true);

    if (isMasterOwner) {
      if (['777503191', '123456', '1234', 'admin', 'owner'].includes(enteredCode)) {
        try {
          await checkMultiStoreAndLogin('777503191', 'مالك المشروع (777503191)', true);
        } finally {
          setLoading(false);
        }
        return;
      } else {
        setVipError('عذراً، كلمة المرور غير صحيحة! يرجى التأكد من كلمة المرور السرية والمحاولة مرة أخرى.');
        setLoading(false);
        return;
      }
    }

    try {
      const shopId = isRealSelectedStore(shopProfile) ? shopProfile.id : 'main_hub_store';

      if (!auth.currentUser) {
        try {
          await withTimeout(ensureAuth(), 6500);
        } catch {}
        if (!auth.currentUser) {
          await new Promise((r) => setTimeout(r, 450));
          try {
            await withTimeout(ensureAuth(), 5000);
          } catch {}
        }
      }

      const phoneVariants = getPhonePermutations(cleanPhone).slice(0, 10);
      const topVariants = phoneVariants.slice(0, 6);

      const isRecordSuspended = (d: any): boolean => {
        if (!d) return false;
        const st = String(d.status || '').toLowerCase();
        return (
          st === 'suspended' ||
          st === 'blocked' ||
          st === 'disabled' ||
          st === 'inactive' ||
          st === 'deleted' ||
          d.isBlocked === true ||
          d.isSuspended === true
        );
      };

      const isMerchantOnlyRecord = (d: any): boolean => {
        if (!d) return false;
        return (
          d.isProgramUser === true ||
          d.role === 'owner' ||
          d.role === 'merchant_client' ||
          Boolean(d.accountPrefix)
        );
      };

      const matchesPasswordOrCode = async (d: any): Promise<boolean> => {
        if (!d) return false;
        const check = await verifySecretAgainstRecord(enteredCode, d, [
          cleanPhone,
          d.phone || '',
          d.customerPhone || ''
        ]);
        return check.matched;
      };

      const recordHasAnyPasswordField = (d: any): boolean => recordHasCredential(d);

      // Run all Firestore checks in parallel with automatic cold-start auth/network retry
      const runAccountLookup = async () => {
        let hadSuccessfulRead = false;
        const safeGetDoc = async (ref: any) => {
          try {
            const snap = await withTimeout(getDoc(ref), 5000);
            hadSuccessfulRead = true;
            return snap;
          } catch {
            return null;
          }
        };
        const safeGetDocs = async (q: any) => {
          try {
            const snap = await withTimeout(getDocs(q), 5000);
            hadSuccessfulRead = true;
            return snap;
          } catch {
            return null;
          }
        };

        const [idxSnaps, userSnaps, actSnap, custSnap, clientSnap] = await Promise.all([
          Promise.all(topVariants.map(v => safeGetDoc(doc(db, 'user_index', v)))),
          Promise.all(topVariants.map(v => safeGetDoc(doc(db, 'users', v)))),
          safeGetDocs(query(collection(db, 'pending_activations'), where('customerPhone', 'in', phoneVariants))),
          safeGetDocs(query(collection(db, 'customers'), where('phone', 'in', phoneVariants))),
          safeGetDocs(query(collection(db, 'clients'), where('phone', 'in', phoneVariants)))
        ]);

        const docs: any[] = [];
        let merchantOnly = false;
        const collectDoc = (id: string, data: any) => {
          if (!data) return;
          if (isMerchantOnlyRecord(data)) {
            merchantOnly = true;
            return;
          }
          docs.push({
            id,
            ...data,
            customerName: formatCleanCustomerName(data.customerName || data.name || data.clientName, 'العميل'),
            storeId: data.primaryStoreId || data.storeId || data.ownerId || data.shopId || shopId
          });
        };

        idxSnaps.forEach(s => { if (s && s.exists()) collectDoc(s.id, s.data()); });
        userSnaps.forEach(s => { if (s && s.exists()) collectDoc(s.id, s.data()); });
        if (actSnap && !actSnap.empty) actSnap.docs.forEach(d => collectDoc(d.id, d.data()));
        if (custSnap && !custSnap.empty) custSnap.docs.forEach(d => collectDoc(d.id, d.data()));
        if (clientSnap && !clientSnap.empty) clientSnap.docs.forEach(d => collectDoc(d.id, d.data()));

        return { docs, merchantOnly, hadSuccessfulRead };
      };

      let lookupResult = await runAccountLookup();
      if (lookupResult.docs.length === 0 && !lookupResult.merchantOnly && !lookupResult.hadSuccessfulRead) {
        // Cold-start auth/connection warm-up retry before reporting any error
        await new Promise((r) => setTimeout(r, 600));
        try { await withTimeout(ensureAuth(), 5000); } catch {}
        lookupResult = await runAccountLookup();
      }

      const foundAccountDocs = lookupResult.docs;
      const foundMerchantAccount = lookupResult.merchantOnly;

      // 1. If account is registered exclusively as a Merchant ERP account
      if (foundAccountDocs.length === 0 && foundMerchantAccount) {
        setVipError('عذراً، هذا الرقم مسجل كحساب تاجر وليس حساب عميل مواطن. يرجى تسجيل الدخول عبر تطبيق التجار (Jam store).');
        setLoading(false);
        return;
      }

      // 2. Distinguish connectivity failure from genuinely unregistered account
      if (foundAccountDocs.length === 0 && !lookupResult.hadSuccessfulRead) {
        setVipError('تعذر الاتصال بالخادم حالياً للتحقق من حسابك. يرجى التأكد من اتصال الإنترنت والمحاولة مرة أخرى.');
        setLoading(false);
        return;
      }

      // 3. If no account exists at all for this phone number
      if (foundAccountDocs.length === 0) {
        setVipError(`عذراً، هذا الحساب غير موجود! رقم الهاتف (${cleanPhone}) غير مسجل لدى أي متجر. يرجى التأكد من الرقم أو مراجعة المتجر لاعتماد حسابك.`);
        setLoading(false);
        return;
      }

      // 3. Check if all records for this phone number are suspended / disabled / blocked
      const activeDocs = foundAccountDocs.filter(d => !isRecordSuspended(d));
      if (activeDocs.length === 0) {
        setVipError('عذراً، هذا الحساب موقوف أو معطل حالياً من قِبل إدارة المتجر. يرجى مراجعة المتجر لإعادة تفعيل الحساب.');
        setLoading(false);
        return;
      }

      // 4. Verify password against active account records (salted SHA-256 + legacy backwards compatibility)
      let matchedDoc: any = undefined;
      for (const d of activeDocs) {
        if (String(d.id).trim() === enteredCode || (await matchesPasswordOrCode(d))) {
          matchedDoc = d;
          break;
        }
      }

      // If a suspended record matched the password while no active record did, inform that account is suspended
      if (!matchedDoc) {
        let suspendedMatched: any = undefined;
        for (const d of foundAccountDocs) {
          if (isRecordSuspended(d) && (String(d.id).trim() === enteredCode || (await matchesPasswordOrCode(d)))) {
            suspendedMatched = d;
            break;
          }
        }
        if (suspendedMatched) {
          setVipError('عذراً، هذا الحساب موقوف أو معطل حالياً من قِبل إدارة المتجر. يرجى مراجعة المتجر لإعادة تفعيل الحساب.');
          setLoading(false);
          return;
        }
      }

      // If no record in Firestore had a password field stored (legacy Firebase Auth-only account), verify against Firebase Auth ONLY if no Firestore password existed
      const anyDocHasPasswordStored = activeDocs.some(recordHasAnyPasswordField);
      if (!matchedDoc && !anyDocHasPasswordStored) {
        try {
          const authRes = await withTimeout(handleUnifiedPhoneLoginInBackground(cleanPhone, enteredCode), 3000);
          if (authRes?.success && authRes.user && !authRes.isNew) {
            matchedDoc = {
              ...activeDocs[0],
              uid: authRes.user.uid || activeDocs[0].id || cleanPhone
            };
          }
        } catch {}
      }

      if (!matchedDoc) {
        setVipError('عذراً، كلمة المرور غير صحيحة! يرجى التأكد من كلمة المرور السرية الخاصة بحسابك والمحاولة مرة أخرى.');
        setLoading(false);
        return;
      }

      // Upgrade Firebase Auth session in the background without blocking or crashing
      handleUnifiedPhoneLoginInBackground(cleanPhone, enteredCode).catch(() => null);

      const customerName = formatCleanCustomerName(matchedDoc?.customerName || matchedDoc?.name, 'العميل');
      localStorage.setItem('jam_customer_remember_me', rememberMe ? 'true' : 'false');
      if (rememberMe) {
        localStorage.setItem('jam_remembered_vip_code', enteredCode);
      } else {
        localStorage.removeItem('jam_remembered_vip_code');
      }
      await checkMultiStoreAndLogin(cleanPhone, customerName, true, matchedDoc);
    } catch (err: any) {
      console.error('VIP Auth Error:', err);
      setVipError('فشل الدخول السحابي: ' + (err.message || err));
    } finally {
      setLoading(false);
    }
  };

  const performLogout = async () => {
    setIsLoggingOut(true);
    (window as any).isLoggingOut = true;
    sessionStorage.setItem('just_logged_out', 'true');
    try {
      // Instantly shut down all snapshot listeners to prevent "Missing or insufficient permissions"
      if (unsubQuizzesRef.current) { try { unsubQuizzesRef.current(); } catch(e){} unsubQuizzesRef.current = null; }
      if (unsubTipsRef.current) { try { unsubTipsRef.current(); } catch(e){} unsubTipsRef.current = null; }
      if (unsubOffersRef.current) { try { unsubOffersRef.current(); } catch(e){} unsubOffersRef.current = null; }
      if (unsubInventoryRef.current) { try { unsubInventoryRef.current(); } catch(e){} unsubInventoryRef.current = null; }
      if (unsubBanksRef.current) { try { unsubBanksRef.current(); } catch(e){} unsubBanksRef.current = null; }

      // Clear active customer session while preserving the selected store profile so the app name stays fixed to the selected store
      preserveStoreProfilesAcrossStorageClear(() => {
        localStorage.clear();
        sessionStorage.clear();
      });

      sessionStorage.setItem('just_logged_out', 'true');

      // Reset customer session states so login screen is clean and isolated for the next login, never leaking the previous customer's store name
      setPhone('');
      setLeadName('');
      setVipCode('');
      setVerificationCode('');
      setCurrentLead(null);
      setAuthUser(null);
      setMyStoreOptions([]);
      setMatchingStores([]);
      setIsCustomerSidebarOpen(false);
      setShopProfile({
        id: 'unselected_store',
        name: '',
        shopName: '',
        role: 'owner',
        status: 'active',
        customer_app_license: 'active',
        isCustomerPortalActive: true,
        vipSubscriptionActive: true,
        currency: 'ر.ي'
      });
      setMaintenanceOrders([]);
      setStatementInvoices([]);
      setAuthStep('login');
      setIsLoggingOut(false);
      (window as any).isLoggingOut = false;

      try {
        await auth.signOut();
      } catch {}
      try {
        await ensureAuth();
      } catch {}
    } catch (error) {
      console.error("Secure logout failed:", error);
      setIsLoggingOut(false);
      setAuthStep('login');
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verificationCode.length < 4) return;
    setLoading(true);
    try {
      const cleanPhone = phone.replace(/[\s\-\(\)]/g, '').trim();
      await checkMultiStoreAndLogin(cleanPhone, formatCleanCustomerName(leadName, 'العميل'), false);
    } catch (err: any) {
      console.error('CustomerPortal verify error:', err);
      sessionStorage.setItem('jam_portal_entered_dashboard', 'false');
      setAuthStep('welcome');
    } finally {
      setLoading(false);
    }
  };

  // 🛡️ Phase 4: Compact Account Statement fed strictly from isolated `customer_portal_summaries/{storeId}_{phoneHash}`
  const handleOpenStatement = async () => {
    setIsStatementOpen(true);
    if (!currentLead?.phone || !shopProfile?.id) return;
    setLoadingStatement(true);
    try {
      const summary =
        portalSummary || (await fetchCustomerPortalSummaryOnce(shopProfile.id, currentLead.phone));

      if (!summary) {
        setStatementInvoices([]);
        setStatementSummary({
          salesDebt: 0,
          maintenanceDebt: 0,
          networkDebt: 0,
          totalPaid: 0,
          netDebt: Number(customerProfile?.debt || 0),
          salesCount: 0,
          maintenanceCount: 0
        });
        return;
      }

      setPortalSummary(summary);
      const formattedItems = (summary.recentStatementItems || []).map((item) => ({
        ...item,
        date: item.dateIso ? new Date(item.dateIso) : new Date()
      }));

      setStatementInvoices(formattedItems);
      setStatementSummary({
        salesDebt: Number(summary.salesDebt || 0),
        maintenanceDebt: Number(summary.maintenanceDebt || 0),
        networkDebt: Number(summary.networkDebt || 0),
        totalPaid: Number(summary.totalPaid || 0),
        netDebt: Number(summary.netDebt || 0),
        salesCount: Number(summary.salesCount || 0),
        maintenanceCount: Number(summary.maintenanceCount || 0)
      });
    } catch (e) {
      console.error('Error loading isolated statement summary:', e);
    } finally {
      setLoadingStatement(false);
    }
  };

  const submitAnswer = async (index: number) => {
    if (!currentLead || !activeQuiz) return;
    if (quizTimer === 0) {
      alert('انتهى الوقت! حاول مرة أخرى في المسابقات القادمة.');
      setActiveQuiz(null);
      return;
    }
    setQuizLoading(true);
    try {
      const res = await smartCommerceService.submitQuiz(currentLead.id, activeQuiz.id, index);
      setQuizResult(res);
      setAttemptedQuizIds(prev => [...prev, activeQuiz.id]);
      if (res.success) {
        confetti({
          particleCount: 150,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#D4AF37', '#00E5FF', '#FFFFFF']
        });
        // Update points locally
        setCurrentLead(prev => prev ? { ...prev, points: prev.points + res.points } : null);
      }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setQuizLoading(false);
    }
  };

  useEffect(() => {
    // Load search history from local storage
    const history = localStorage.getItem('jam_shop_search_history');
    if (history) setSearchHistory(JSON.parse(history));
  }, []);

  const handleShopSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (shopSearchQuery.trim().length < 3) return;
    
    setIsSearchingShop(true);
    try {
      const q = query(
        collection(db, 'users'),
        where('shopName', '>=', shopSearchQuery.trim()),
        where('shopName', '<=', shopSearchQuery.trim() + '\uf8ff'),
        where('role', 'in', ['manager', 'wholesaler', 'superadmin', 'distributor', 'owner']),
        limit(5)
      );
      const snap = await getDocs(q);
      const results = snap.docs.map(d => ({ id: d.id, ...d.data() })) as any[];
      
      if (results.length > 0) {
        // Save to history
        const newHistory = [results[0], ...searchHistory.filter(h => h.id !== results[0].id)].slice(0, 5);
        setSearchHistory(newHistory);
        localStorage.setItem('jam_shop_search_history', JSON.stringify(newHistory));
        
        // Navigate to shop
        window.location.search = `?shop=${results[0].name}`;
      } else {
        alert('لم يتم العثور على متجر بهذا الاسم');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsSearchingShop(false);
    }
  };

  if (loading) {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center gap-6 p-8 ${!showLegacyLoadingSpinners ? 'kill-global-spinners' : ''}`} style={{ background: 'linear-gradient(135deg, #0e1116 0%, #12161f 100%)' }}>
        <motion.div 
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: [0.8, 1.1, 1], opacity: 1 }}
          transition={{ repeat: Infinity, duration: 2 }}
          className="w-24 h-24 bg-[#171d26] rounded-[2.5rem] flex items-center justify-center shadow-[0_0_50px_rgba(212,175,55,0.15)] border border-[#d4af37]/30 relative group"
        >
           <div className="absolute inset-0 bg-[#d4af37]/5 blur-2xl opacity-10 group-hover:opacity-30 transition-opacity" />
           <img 
             src="/assets/icons/customer-vip-icon.png"
             onError={(e) => { e.currentTarget.src = "/assets/icons/customer-icon.svg" }}
             alt="Logo" 
             className="w-16 h-16 object-contain relative z-10 drop-shadow-[0_8px_16px_rgba(0,0,0,0.5)]" 
             referrerPolicy="no-referrer"
           />
        </motion.div>
        <div className="text-center space-y-2">
          <p className="text-[#d4af37] font-black animate-pulse tracking-[0.3em] uppercase text-[10px]">Royal Secure Access</p>
          <div className="w-32 h-1 bg-white/5 rounded-full mx-auto overflow-hidden">
            <motion.div 
              initial={{ x: '-100%' }}
              animate={{ x: '100%' }}
              transition={{ repeat: Infinity, duration: 1.5, ease: "linear" }}
              className="w-full h-full bg-[#d4af37] shadow-[0_0_10px_#D4AF37]"
            />
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`min-h-screen flex flex-col items-center justify-center gap-6 p-8 ${!showLegacyLoadingSpinners ? 'kill-global-spinners' : ''}`} style={{ background: 'linear-gradient(135deg, #0e1116 0%, #12161f 100%)' }}>
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center space-y-6 max-w-sm bg-[#171d26] p-10 rounded-[3rem] border border-[#d4af37]/30 shadow-2xl backdrop-blur-3xl animate-in fade-in zoom-in-95 duration-200"
        >
          <div className="w-20 h-20 bg-red-500/10 text-red-500 rounded-full flex items-center justify-center mx-auto border-2 border-red-500/20 shadow-[0_0_30px_rgba(239,68,68,0.2)]">
            <AlertTriangle size={40} />
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl font-black text-white leading-tight font-cairo">عذراً، فشل التحميل</h2>
            <p className="text-red-550 font-bold text-sm leading-relaxed font-cairo">{error}</p>
            <div className="text-[10px] text-gray-500 mt-4 tabular-nums">
              ID: {authUser?.shopId || 'N/A'} | Role: {authUser?.role || 'Guest'}
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <button 
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-4 bg-[#d4af37] text-[#0e1116] rounded-2xl font-black transition-all hover:brightness-110 active:scale-95 cursor-pointer"
            >
              محاولة أخرى
            </button>
            <button 
              type="button"
              onClick={performLogout}
              className="w-full py-3 text-gray-400 hover:text-white transition-colors font-bold text-sm cursor-pointer"
            >
              تسجيل الخروج والبدء من جديد
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  // شاشة استكشاف المتجر تم إزالتها بالكامل لفتح بوابة العملاء فوراً دون أي شاشات وسيطة

  if (scannedInvoiceLoading) {
    return (
      <div className="min-h-screen bg-[#0e1116] flex flex-col items-center justify-center p-6 text-center" dir="rtl">
        <Loader2 className="w-10 h-10 text-amber-500 animate-spin mb-4" />
        <p className="text-sm font-bold text-slate-300">جاري تحميل الفاتورة الرقمية المعتمدة...</p>
      </div>
    );
  }

  if (scannedInvoice) {
    const items = scannedInvoice.items || [];
    const invoiceDate = scannedInvoice.createdAt?.seconds 
      ? new Date(scannedInvoice.createdAt.seconds * 1000) 
      : (scannedInvoice.createdAt ? new Date(scannedInvoice.createdAt) : new Date());
    const totalBeforeDiscount = items.reduce((sum: number, item: any) => sum + ((item.price || 0) * (item.quantity || 1)), 0);
    const finalTotal = scannedInvoice.total || 0;
    const discount = scannedInvoice.discount || 0;
    const isReturn = scannedInvoice.isReturn || scannedInvoice.type === 'return';
    const isHeld = scannedInvoice.isHeld || scannedInvoice.id?.startsWith('HOLD-');

    return (
      <div className="min-h-screen bg-[#0e1116] text-gray-100 font-sans p-4 md:p-8 flex flex-col items-center justify-start overflow-y-auto" dir="rtl">
        <div className="w-full max-w-lg bg-[#111622]/90 border border-white/10 rounded-3xl p-6 shadow-2xl space-y-6 relative overflow-hidden my-4">
          <div className="absolute top-0 left-0 w-32 h-32 bg-amber-500/5 rounded-full blur-3xl -z-10"></div>
          
          {/* Header */}
          <div className="text-center border-b border-white/5 pb-4">
            <div className="w-16 h-16 bg-gradient-to-tr from-amber-500/20 to-yellow-400/20 text-amber-400 rounded-full mx-auto flex items-center justify-center mb-3 border border-amber-500/20">
              <ShieldCheck className="w-10 h-10" />
            </div>
            <h1 className="text-lg font-black text-white">{shopProfile?.shopName || 'متجر JAM Pro'}</h1>
            <p className="text-xs text-slate-400 mt-1">{shopProfile?.shopAddress || 'صنعاء - اليمن'}</p>
            <p className="text-[10px] text-emerald-400 font-bold bg-emerald-500/10 py-1 px-3 rounded-full inline-block mt-2">
              ✓ فاتورة رقمية معتمدة ومتوافقة مع الهواتف الذكية
            </p>
          </div>

          {/* Invoice Info Grid */}
          <div className="grid grid-cols-2 gap-3 text-xs bg-black/40 p-4 rounded-2xl border border-white/5">
            <div>
              <span className="text-slate-400 block mb-1">رقم الفاتورة:</span>
              <span className="font-mono font-black text-amber-400">#{scannedInvoice.id.slice(-8).toUpperCase()}</span>
            </div>
            <div className="text-left">
              <span className="text-slate-400 block mb-1">تاريخ الإصدار:</span>
              <span className="font-mono text-white">{invoiceDate.toLocaleString('ar-YE', { dateStyle: 'medium', timeStyle: 'short' })}</span>
            </div>
            <div>
              <span className="text-slate-400 block mb-1">نوع المعاملة:</span>
              <span className={`font-black ${isReturn ? 'text-rose-400' : isHeld ? 'text-amber-400' : 'text-emerald-400'}`}>
                {isReturn ? '↩️ مرتجع مبيعات' : isHeld ? '⏳ فاتورة معلقة بعربون' : '🛒 فاتورة مبيعات'}
              </span>
            </div>
            <div className="text-left">
              <span className="text-slate-400 block mb-1">طريقة الدفع:</span>
              <span className="font-bold text-white">
                {scannedInvoice.paymentMethod === 'cash' ? 'نقداً (كاش)' : scannedInvoice.paymentMethod === 'transfer' ? 'حوالة بنكية' : 'آجل'}
              </span>
            </div>
            {scannedInvoice.customerName && (
              <div className="col-span-2 border-t border-white/5 pt-2 mt-1">
                <span className="text-slate-400 block mb-1">العميل:</span>
                <span className="font-bold text-white text-sm">{scannedInvoice.customerName}</span>
              </div>
            )}
          </div>

          {/* Items List */}
          <div className="space-y-3">
            <h3 className="text-xs font-black text-slate-400 px-1">تفاصيل المنتجات والأصناف:</h3>
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {items.map((item: any, idx: number) => {
                const qty = item.qty || item.quantity || 1;
                const price = item.price || 0;
                return (
                  <div key={idx} className="flex justify-between items-center bg-white/[0.02] hover:bg-white/[0.04] p-3 rounded-xl border border-white/5 transition-all">
                    <div className="text-right">
                      <span className="text-xs font-bold text-white block">{item.name}</span>
                      <span className="text-[10px] text-slate-500 font-mono">
                        {qty} {item.unit || 'حبة'} × {Number(price).toLocaleString()} ر.ي
                      </span>
                    </div>
                    <div className="text-left">
                      <span className="text-xs font-black text-white font-mono">
                        {Number(price * qty).toLocaleString()} ر.ي
                      </span>
                    </div>
                  </div>
                );
              })}
              {items.length === 0 && (
                <p className="text-xs text-slate-500 text-center py-4">لا توجد أصناف في هذه الفاتورة.</p>
              )}
            </div>
          </div>

          {/* Totals Box */}
          <div className="bg-gradient-to-br from-[#1c120c] to-[#121622] border border-amber-500/20 p-4 rounded-2xl space-y-2.5">
            <div className="flex justify-between text-xs text-slate-400">
              <span>الإجمالي قبل الخصم:</span>
              <span className="font-mono font-bold text-white">{totalBeforeDiscount.toLocaleString()} ر.ي</span>
            </div>
            {discount > 0 && (
              <div className="flex justify-between text-xs text-rose-400">
                <span>خصم إضافي:</span>
                <span className="font-mono font-bold">-{discount.toLocaleString()} ر.ي</span>
              </div>
            )}
            <div className="flex justify-between text-sm font-black border-t border-white/5 pt-2.5 text-white">
              <span>صافي الفاتورة الرقمية:</span>
              <span className="font-mono text-amber-400 text-base">{finalTotal.toLocaleString()} ر.ي</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col gap-2 pt-2">
            <button
              onClick={() => window.print()}
              className="w-full py-3 bg-white/5 hover:bg-white/10 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition cursor-pointer border border-white/10"
            >
              <Printer className="w-4 h-4" />
              <span>حفظ كـ PDF أو طباعة ورقية</span>
            </button>
            <button
              onClick={() => {
                setScannedInvoice(null);
                setSearchParams({});
              }}
              className="w-full py-3 bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 font-black text-xs rounded-xl flex items-center justify-center gap-2 hover:brightness-110 transition cursor-pointer border-none"
            >
              <Store className="w-4 h-4" />
              <span>دخول بوابة الخدمات والعملاء 👑</span>
            </button>
          </div>

          {/* Copyright Footer */}
          <div className="text-center text-[10px] text-slate-500 pt-2 border-t border-white/5">
            <p className="font-bold">نظام AL-THURAYA ERP / JAM SYSTEM PRO</p>
            <p className="mt-0.5">شكراً لتسوقكم معنا ومساهمتكم في تقليص استهلاك الورق 🌳</p>
          </div>
        </div>
      </div>
    );
  }

  const unreadCustomerNotifCount = customerNotificationsList.filter(n => !n.read).length;

  return (
    <div className={`min-h-screen w-full text-gray-100 font-sans rtl selection:bg-[#d4af37] selection:text-[#0e1116] pb-28 overflow-y-auto overflow-x-hidden ${!showLegacyLoadingSpinners ? 'kill-global-spinners' : ''}`} style={{ background: 'linear-gradient(135deg, #0e1116 0%, #12161f 100%)', WebkitOverflowScrolling: 'touch' }}>
      
      {/* 📱 Android-style Sliding System Notification Panel */}
      <AnimatePresence>
        {activeSimulatedNotification && (
          <motion.div
            initial={{ opacity: 0, y: -100, scale: 0.95 }}
            animate={{ opacity: 1, y: 16, scale: 1 }}
            exit={{ opacity: 0, y: -50, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 350, damping: 25 }}
            className="fixed top-0 left-4 right-4 md:left-auto md:right-4 md:w-[420px] z-[99999] pointer-events-auto"
          >
            <div 
              onClick={() => setActiveSimulatedNotification(null)}
              className="bg-[#171d26]/95 backdrop-blur-xl border-2 border-[#d4af37]/40 rounded-3xl p-5 shadow-[0_20px_50px_rgba(0,0,0,0.5)] cursor-pointer hover:bg-[#1c2430] active:scale-[0.98] transition-all relative overflow-hidden group select-none text-right"
              dir="rtl"
            >
              {/* Subtle top bezel line indicating APK style */}
              <div className="absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-royal-gold/50 via-[#ffd700] to-royal-gold/50" />
              
              <div className="flex gap-4">
                {/* Simulated App Icon */}
                <div className="w-12 h-12 bg-deep-navy border border-[#d4af37]/30 rounded-2xl flex items-center justify-center shrink-0 relative shadow-inner">
                  <img 
                    src="/assets/icons/customer-vip-icon.png" 
                    onError={(e) => { e.currentTarget.src = "/assets/icons/customer-icon.svg" }}
                    alt="Logo" 
                    className="w-8 h-8 object-contain" 
                    referrerPolicy="no-referrer"
                  />
                  <span className="absolute -bottom-1 -right-1 w-5 h-5 bg-royal-gold rounded-full flex items-center justify-center text-[#0e1116] text-[8px] font-black border-2 border-[#171d26]">
                    Pro
                  </span>
                </div>
                
                {/* Content */}
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[#d4af37] font-black text-xs tracking-wider">نظام جـام برو • إشعار فوري</span>
                    <span className="text-[10px] text-zinc-400">الآن</span>
                  </div>
                  <h5 className="font-black text-white text-sm leading-snug">{activeSimulatedNotification.title}</h5>
                  <p className="text-xs text-zinc-300 leading-relaxed">{activeSimulatedNotification.body}</p>
                </div>
              </div>
              
              {/* Swipe to dismiss prompt */}
              <div className="mt-3 pt-3 border-t border-white/5 flex items-center justify-between text-[10px] text-zinc-500">
                <span>اضغط لإخفاء الإشعار 👆</span>
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                  مؤمن بالكامل بالذكاء الاصطناعي
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 🔔 Customer Filterable Real-Time Notification Center Drawer */}
      <AnimatePresence>
        {isNotifDrawerOpen && (
          <div className="fixed inset-0 z-[9998] bg-black/75 backdrop-blur-sm flex items-start justify-center sm:justify-end p-2 pt-14 sm:p-5 sm:pt-16" dir="rtl">
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.96 }}
              className="w-full max-w-2xl max-h-[84vh] overflow-y-auto rounded-3xl shadow-[0_25px_70px_rgba(0,0,0,0.85)]"
            >
              <FilterableNotificationCenter
                appId="store_pro"
                uid={auth.currentUser?.uid || currentLead?.id || undefined}
                phone={phone || currentLead?.phone || localStorage.getItem('customerPhone') || ''}
                onClose={() => setIsNotifDrawerOpen(false)}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ⚙️ Android Overlay / Draw-Over-Apps Permission Setting Modal Mockup */}
      <AnimatePresence>
        {showAndroidOverlayModal && (
          <div className="fixed inset-0 z-[9999] bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 50 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 30 }}
              className="w-full max-w-md bg-[#13171e] border border-zinc-800 rounded-[2.5rem] overflow-hidden shadow-[0_25px_60px_rgba(0,0,0,0.8)] text-right relative"
              dir="rtl"
            >
              {/* Top Android Bezel Style */}
              <div className="bg-[#1c222d] px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
                <span className="text-zinc-300 font-bold text-xs tracking-wide">إعدادات النظام (إذن صلاحية الظهور)</span>
                <button 
                  onClick={() => setShowAndroidOverlayModal(false)}
                  className="w-8 h-8 bg-black/25 rounded-full flex items-center justify-center text-zinc-400 hover:text-white transition-colors cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Body */}
              <div className="p-6 space-y-6">
                <div className="text-center space-y-3">
                  <div className="w-20 h-20 bg-[#d4af37]/10 border-2 border-[#d4af37]/30 rounded-3xl flex items-center justify-center mx-auto text-[#d4af37] shadow-lg">
                    <Smartphone size={40} className="animate-pulse" />
                  </div>
                  <h3 className="text-xl font-black text-white">الظهور فوق التطبيقات الأخرى</h3>
                  <p className="text-xs text-zinc-400 leading-relaxed px-4">
                    يتطلب تطبيق جـام برو (APK) منح صلاحية "الظهور والعمل في الخلفية" لعرض تراكبات الصيانة والإشعارات الصوتية الفورية.
                  </p>
                </div>

                {/* Settings Block simulating Android OS menu */}
                <div className="bg-[#181f2a] rounded-2xl p-4 border border-zinc-800 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500 font-bold text-[10px] tracking-wider uppercase">تراخيص النظام الفردية</span>
                    <span className="text-[10px] text-[#d4af37] font-bold">مطلوب للـ APK</span>
                  </div>

                  {/* App Row */}
                  <div className="flex items-center justify-between p-2 rounded-xl bg-black/20 border border-white/5">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-deep-navy border border-[#d4af37]/20 rounded-xl flex items-center justify-center shrink-0">
                        <img 
                          src="/assets/icons/customer-vip-icon.png" 
                          onError={(e) => { e.currentTarget.src = "/assets/icons/customer-icon.svg" }}
                          alt="Logo" 
                          className="w-7 h-7 object-contain" 
                          referrerPolicy="no-referrer"
                        />
                      </div>
                      <div className="text-right">
                        <h5 className="font-black text-white text-sm sm:text-base md:text-lg">JAM System Pro</h5>
                        <p className="text-[9px] text-zinc-500 mt-0.5">منصة الصيانة والدفع الذكي للزبائن</p>
                      </div>
                    </div>

                    {/* Styled Toggle Switch */}
                    <button
                      onClick={() => {
                        const nextState = !overlayPermissionGranted;
                        setOverlayPermissionGranted(nextState);
                        if (nextState) {
                          localStorage.setItem('jam_apk_overlay_permission', 'granted');
                          setTimeout(() => {
                            setShowAndroidOverlayModal(false);
                            triggerSimulatedNotification(
                              "تم منح الصلاحيات بالكامل 🎉",
                              "رائع! تطبيق الزبائن جاهز الآن لاستلام إشعارات الصيانة فوق التطبيقات الأخرى بنجاح."
                            );
                          }, 600);
                        } else {
                          localStorage.removeItem('jam_apk_overlay_permission');
                        }
                      }}
                      className={`w-12 h-6 rounded-full p-1 transition-colors duration-300 focus:outline-none cursor-pointer flex items-center ${overlayPermissionGranted ? 'bg-[#d4af37] justify-end' : 'bg-zinc-700 justify-start'}`}
                    >
                      <motion.div 
                        layout 
                        className="w-4 h-4 rounded-full bg-[#0e1116] shadow-md"
                        transition={{ type: "spring", stiffness: 500, damping: 30 }}
                      />
                    </button>
                  </div>

                  {/* Permissions Note */}
                  <div className="text-[10px] text-zinc-500 leading-relaxed pr-2 border-r-2 border-[#d4af37]/30">
                    * عند التفعيل، سيتم إرسال إشعار صوتي فوري وتحديث الشاشة فور تغيير حالة أي هاتف تحت الصيانة الخاصة بك.
                  </div>
                </div>

                <button
                  onClick={() => {
                    setOverlayPermissionGranted(true);
                    localStorage.setItem('jam_apk_overlay_permission', 'granted');
                    setShowAndroidOverlayModal(false);
                    triggerSimulatedNotification(
                      "تم تفعيل الإشعارات بنجاح! 🔔",
                      "منظومة إشعارات جـام برو العائمة قيد التشغيل والعمل الفوري الآن."
                    );
                  }}
                  className="w-full py-4 bg-royal-gold text-deep-navy rounded-2xl font-black text-sm hover:bg-gold-glow transition-all active:scale-95 shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Check size={16} />
                  <span>تأكيد الموافقة وتفعيل الصلاحيات</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* High-end gold/brushed-metal selection grid */}
      {showStoreSelector && (
        <div className="fixed inset-0 z-[250] bg-[#0e1116]/95 backdrop-blur-2xl flex items-center justify-center p-6" id="multi-store-selector-overlay">
          <motion.div 
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="w-full max-w-md bg-[#171d26] border border-[#d4af37]/30 rounded-[2.5rem] p-8 shadow-[0_0_80px_rgba(212,175,55,0.15)] relative overflow-hidden text-right"
            dir="rtl"
          >
            {/* Brushed-metal ambient sheen */}
            <div className="absolute inset-0 bg-gradient-to-tr from-white/5 via-transparent to-white/5 opacity-50 pointer-events-none" />
            <div className="absolute -top-40 -right-40 w-80 h-80 bg-[#d4af37]/10 rounded-full blur-[100px] pointer-events-none" />
            
            <div className="text-center space-y-3 mb-8 relative z-10">
              <div className="w-16 h-16 bg-[#171d26] rounded-2xl flex items-center justify-center mx-auto border border-[#d4af37]/30 shadow-[0_0_20px_rgba(212,175,55,0.15)]">
                <Store className="text-[#d4af37]" size={32} />
              </div>
              <h2 className="text-2xl font-black text-white leading-tight">اختيار الفرع / المتجر</h2>
              <p className="text-gray-400 font-bold text-xs leading-relaxed px-4">
                لقد وجدنا حسابك مسجلاً في أكثر من متجر فرعي شريك. يرجى اختيار جهة الخدمة لتحميل نقاطك وعروضك وصيانتك:
              </p>
            </div>

            {/* Notification when expired store is clicked */}
            {storeRejectionNotice && (
              <div className="mb-4 p-3.5 bg-rose-500/15 border border-rose-500/40 rounded-2xl text-rose-300 text-xs font-bold leading-relaxed text-right animate-in fade-in duration-200">
                <div className="flex items-start gap-2">
                  <AlertTriangle size={18} className="text-rose-400 shrink-0 mt-0.5" />
                  <span>{storeRejectionNotice}</span>
                </div>
              </div>
            )}

            {/* Grid Container */}
            <div className="grid gap-3 max-h-[350px] overflow-y-auto pr-1" id="store-selection-grid">
              {matchingStores.map((store, idx) => {
                const isExpired = checkShopExpired(store);
                return (
                  <motion.button
                    key={`${store.id}-${idx}`}
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      if (isExpired) {
                        setStoreRejectionNotice(`عذراً، يرفض الدخول لمتجر (${store.shopName || store.name || 'المحل'}) لأن اشتراك تطبيق الزبائن الخاص بهذا المحل منتهي الصلاحية أو غير نشط. يرجى التواصل مع إدارة المحل لتجديد الاشتراك.`);
                        return;
                      }
                      setStoreRejectionNotice(null);
                      completeLoginForStore(
                        store.id, 
                        pendingLoginInfo?.phone || phone || localStorage.getItem('customerPhone') || '', 
                        pendingLoginInfo?.leadName || leadName || '', 
                        pendingLoginInfo?.isVip || false, 
                        pendingLoginInfo?.vipData
                      );
                    }}
                    type="button"
                    className={`w-full relative group p-4 sm:p-5 rounded-2xl text-right transition-all flex items-center justify-between overflow-hidden shadow-lg cursor-pointer border ${
                      isExpired 
                        ? 'bg-rose-950/25 border-rose-500/30 hover:border-rose-500/60' 
                        : 'bg-[#0d1013] border-[#d4af37]/25 hover:border-[#d4af37] hover:shadow-[0_0_20px_rgba(212,175,55,0.2)]'
                    }`}
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-white/[0.02] to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    
                    <div className="flex items-center gap-3.5 relative z-10">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center border shrink-0 transition-colors ${
                        isExpired 
                          ? 'bg-rose-500/10 text-rose-400 border-rose-500/20' 
                          : 'bg-royal-gold/10 text-royal-gold border-royal-gold/20 group-hover:bg-royal-gold group-hover:text-deep-navy'
                      }`}>
                        <Store size={22} />
                      </div>
                      <div className="flex flex-col text-right">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-white font-black text-sm group-hover:text-royal-gold transition-colors">{store.shopName || store.name}</span>
                          <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${
                            isExpired 
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30' 
                              : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          }`}>
                            {isExpired ? 'اشتراك التطبيق منتهي ⚠️' : 'تطبيق الزبائن نشط ✓'}
                          </span>
                        </div>
                        <span className="text-[10px] text-gray-400 font-bold mt-1">
                          رمز الفرع: <span className="font-mono">{String(store.id || '').slice(-8).toUpperCase()}</span>
                          {store.phone ? ` • ${store.phone}` : ''}
                        </span>
                      </div>
                    </div>
                    
                    <ArrowRight size={18} className={`${isExpired ? 'text-rose-400' : 'text-royal-gold'} transform rotate-180 group-hover:translate-x-1 duration-200 shrink-0`} />
                  </motion.button>
                );
              })}
            </div>

            <button 
              type="button"
              onClick={() => {
                setShowStoreSelector(false);
                setStoreRejectionNotice(null);
                setLoading(false);
              }}
              className="mt-6 w-full py-3.5 bg-white/5 border border-white/10 hover:bg-white/10 text-gray-400 hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
            >
              إلغاء الرجوع للخلف
            </button>
          </motion.div>
        </div>
      )}
      {/* Royal Header with Dual Dates & Live Clock (Hidden on Login screen so app icon is never covered) */}
      {authStep !== 'login' && (
        <header className="fixed top-0 inset-x-0 z-[120] bg-[#001122]/95 backdrop-blur-3xl border-b border-royal-gold/30 shadow-[0_4px_30px_rgba(0,0,0,0.5)] pt-[env(safe-area-inset-top)]">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 sm:py-2 flex flex-col md:flex-row items-center justify-between gap-1.5 sm:gap-2 transition-all duration-300">
            
            {/* Right Brand Details */}
            <div className="flex items-center justify-between w-full md:w-auto gap-2">
              <div className="flex items-center gap-2">
                {authStep === 'dashboard' && (
                  <button
                    type="button"
                    onClick={() => setIsCustomerSidebarOpen(prev => !prev)}
                    className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-royal-gold/15 hover:bg-royal-gold/25 border border-royal-gold/40 text-royal-gold flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-sm"
                    title={isCustomerSidebarOpen ? 'إغلاق القائمة الجانبية' : 'فتح القائمة الجانبية للأقسام'}
                  >
                    <Menu size={16} />
                  </button>
                )}
                <div className="flex items-center gap-2 active:scale-95 transition-all cursor-pointer" onClick={() => requestSafeTabChange('home')}>
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl overflow-hidden flex items-center justify-center shadow-[0_0_16px_rgba(212,175,55,0.3)] border border-royal-gold/40 bg-[#040B24] shrink-0">
                    <img
                      src={shopProfile?.logoUrl || APP_ICONS.customerVip.dataUri}
                      onError={(e) => { e.currentTarget.src = "/assets/icons/customer-vip-icon.png"; }}
                      alt="Store Icon"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="flex flex-col text-right">
                    <span className="text-xs sm:text-sm font-black text-white leading-tight truncate max-w-[140px] sm:max-w-[240px]">
                      {formatCustomerStoreAppTitle(shopProfile)}
                    </span>
                    <span className="text-[8px] sm:text-[9px] font-black text-royal-gold/90 tracking-wide">
                      {isRealSelectedStore(shopProfile) ? 'بوابة خدمات وصيانة وعروض المتجر' : 'بوابة خدمات وعملاء المتاجر'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Mobile Only Quick Actions (compact & non-overflowing so Logout is always visible) */}
              <div className="flex md:hidden items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setCustomerNotificationsList(prev => prev.map(n => ({ ...n, read: true })));
                    setNotifDrawerTab('inbox');
                    setIsNotifDrawerOpen(prev => !prev);
                  }}
                  className="relative min-w-[36px] min-h-[36px] flex items-center justify-center bg-royal-gold/15 border border-royal-gold/40 rounded-xl text-royal-gold cursor-pointer shrink-0"
                  title="مركز الإشعارات والقنوات"
                >
                  <Bell size={15} />
                  {unreadCustomerNotifCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-red-600 text-white text-[9px] font-black flex items-center justify-center">
                      {unreadCustomerNotifCount}
                    </span>
                  )}
                </button>
                {myStoreOptions.length >= 1 && (authStep === 'dashboard' || authStep === 'welcome') && (
                  <button
                    type="button"
                    onClick={() => {
                      setMatchingStores(myStoreOptions);
                      setShowStoreSelector(true);
                    }}
                    className="min-h-[36px] flex items-center gap-1 bg-royal-gold/15 border border-royal-gold/40 px-2 rounded-xl text-[10px] font-black text-royal-gold whitespace-nowrap shrink-0 cursor-pointer"
                    title="تبديل المتجر"
                  >
                    <Store size={12} />
                    <span>المتاجر ({myStoreOptions.length})</span>
                  </button>
                )}
                {(authUser || currentLead || localStorage.getItem('customerPhone') || authStep === 'dashboard' || authStep === 'welcome') && (
                  <button
                    type="button"
                    onClick={() => {
                      setPendingExitMode('logout');
                      setIsExitConfirmModalOpen(true);
                    }}
                    className="min-h-[36px] px-2.5 bg-red-600 hover:bg-red-700 active:scale-95 rounded-xl text-white text-[10px] font-black flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                    title="تسجيل الخروج"
                  >
                    <LogOut size={13} />
                    <span>خروج</span>
                  </button>
                )}
              </div>
            </div>

            {/* Center Live Real-time Clock & Dual Dates Bar */}
            <div className="flex items-center justify-center gap-2 sm:gap-4 bg-white/[0.04] border border-white/10 px-2.5 sm:px-5 py-1 rounded-xl sm:rounded-2xl shadow-inner text-center w-full md:w-auto" dir="rtl">
              {/* Dual Dates */}
              <div className="flex items-center gap-1.5 text-[9.5px] sm:text-xs font-bold text-gray-300">
                <span className="text-royal-gold">📅</span>
                <span className="font-black text-royal-gold/90">{hijriDateStr || 'التقويم الهجري'}</span>
                <span className="text-gray-500">|</span>
                <span className="text-gray-300">{gregDateStr || 'التقويم الميلادي'}</span>
              </div>

              {/* Live Real-time Clock */}
              <div className="flex items-center gap-1.5 bg-[#001122]/90 border border-royal-gold/30 px-2 py-0.5 rounded-lg sm:rounded-xl shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                <span className="text-[10px] sm:text-xs font-black text-royal-gold tabular-nums tracking-wider">{liveTime || '00:00:00'}</span>
              </div>
            </div>

            {/* Left Quick Actions / Stats (Desktop) */}
            <div className="hidden md:flex items-center gap-2 overflow-visible">
              <button
                type="button"
                onClick={() => {
                  setCustomerNotificationsList(prev => prev.map(n => ({ ...n, read: true })));
                  setNotifDrawerTab('inbox');
                  setIsNotifDrawerOpen(prev => !prev);
                }}
                className="relative flex items-center gap-1.5 bg-royal-gold/10 hover:bg-royal-gold/20 px-3 py-1.5 rounded-xl border border-royal-gold/25 transition-all text-xs font-black text-royal-gold cursor-pointer"
                title="سجل الإشعارات الفورية"
              >
                <Bell size={14} />
                <span>الإشعارات</span>
                {unreadCustomerNotifCount > 0 && (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center">
                    {unreadCustomerNotifCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setNotifDrawerTab('channels');
                  setIsNotifDrawerOpen(true);
                }}
                className="flex items-center gap-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 rounded-xl border border-emerald-400/30 transition-all text-xs font-black text-emerald-300 cursor-pointer"
                title="قنوات الإشعارات ومواقيت الصلاة"
              >
                <BellRing size={14} />
                <span>قنوات الإشعارات والصلاة</span>
              </button>

              {/* Compact Store Switcher trigger */}
              {myStoreOptions.length >= 1 && (authStep === 'dashboard' || authStep === 'welcome') && (
                <button 
                  onClick={() => {
                    setMatchingStores(myStoreOptions);
                    setShowStoreSelector(true);
                  }}
                  className="flex items-center gap-1.5 bg-royal-gold/10 hover:bg-royal-gold/20 px-3 py-1.5 rounded-xl border border-royal-gold/25 transition-all text-xs font-black text-royal-gold cursor-pointer"
                  title="تبديل المتجر أو الفرع"
                >
                  <Store size={14} />
                  <span>المحلات ({myStoreOptions.length})</span>
                </button>
              )}

              {/* Compact Points pill */}
              {currentLead && (
                <button 
                  onClick={() => setActiveTab('rewards')}
                  className="flex items-center gap-1.5 bg-amber-500/10 border border-[#d4af37]/35 px-3 py-1.5 rounded-xl hover:bg-amber-500/20 transition-all cursor-pointer"
                >
                  <Trophy size={13} className="text-royal-gold animate-bounce" />
                  <span className="text-xs font-black text-white">{currentLead.points}</span>
                  <span className="text-[9px] font-bold text-royal-gold uppercase tracking-widest">نقطة</span>
                </button>
              )}

              {/* Compact Logout Icon */}
              {(authUser || currentLead || localStorage.getItem('customerPhone')) && (
                <button 
                  onClick={() => {
                    setPendingExitMode('logout');
                    setIsExitConfirmModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-white shadow-[0_4px_12px_rgba(239,68,68,0.25)] border border-red-500/30 transition-all font-black text-xs cursor-pointer"
                  title="تسجيل خروج"
                >
                  <LogOut size={13} />
                  <span>خروج</span>
                </button>
              )}
            </div>
          </div>
        </header>
      )}

      {/* 👑 VIP Customer Main Content */}
      <main className={`flex-1 max-w-7xl w-full mx-auto px-2.5 sm:px-6 space-y-4 sm:space-y-5 transition-all duration-300 ${authStep !== 'login' ? 'pt-[calc(5.4rem+env(safe-area-inset-top))] sm:pt-28 md:pt-24' : 'pt-[calc(1rem+env(safe-area-inset-top))] sm:pt-5'} ${authStep === 'dashboard' ? 'pr-[calc(3rem+env(safe-area-inset-right))] sm:pr-[calc(3.4rem+env(safe-area-inset-right))] md:pr-[calc(3.6rem+env(safe-area-inset-right))]' : ''}`}>
        {/* Phase 2 alerts inside main for perfect layout alignment */}
        {customerStoreSwitchNotice && (
          <div className="bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-amber-500/20 border border-royal-gold/40 rounded-2xl p-3 text-xs text-amber-200 flex items-center justify-between gap-3 text-right shadow-lg" dir="rtl">
            <div className="flex items-center gap-2">
              <span className="w-6 h-6 rounded-lg bg-royal-gold/20 text-royal-gold border border-royal-gold/40 flex items-center justify-center shrink-0">
                <Store size={14} />
              </span>
              <span className="font-bold text-amber-200 leading-relaxed">{customerStoreSwitchNotice}</span>
            </div>
            <button onClick={() => setCustomerStoreSwitchNotice(null)} className="text-royal-gold hover:text-white font-bold p-1">
              <X size={15} />
            </button>
          </div>
        )}
        {isOfflineMode && (
          <div className="bg-amber-600/10 border border-amber-500/20 text-amber-300/90 py-1 px-3 rounded-xl text-center text-[10px] font-bold flex items-center justify-center gap-1.5 relative z-10 w-fit mx-auto shadow-sm">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
            <span>أوفلاين 📶 - المتبقي {offlineRemainingDays} يوم للتفقد.</span>
          </div>
        )}

        {subscriptionWarningMessage && (
          <div className="bg-orange-600/20 border border-orange-500/30 text-orange-200 py-4 px-6 rounded-2xl text-center text-xs font-black relative z-10 flex flex-col items-center justify-center gap-1 leading-relaxed">
            <p>{subscriptionWarningMessage}</p>
          </div>
        )}
        <AnimatePresence mode="wait">
          {authStep === 'login' ? (
            <motion.div 
              key="login"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-4 pt-1 pb-12 max-w-xl mx-auto"
            >
              <div className="text-center space-y-2.5 relative pt-1 sm:pt-2">
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 bg-royal-gold/15 rounded-full blur-[70px] pointer-events-none" />
                <div className="inline-flex items-center justify-center w-20 h-20 sm:w-24 sm:h-24 rounded-[1.5rem] overflow-hidden bg-[#040B24] shadow-[0_12px_35px_rgba(212,175,55,0.35)] border-2 border-royal-gold/60 relative z-10 ring-4 ring-[#001122] mx-auto">
                  <img 
                    src={(isRecognized && shopProfile?.logoUrl) || APP_ICONS.customerVip.dataUri} 
                    onError={(e) => { e.currentTarget.src = "/assets/icons/customer-vip-icon.png"; }}
                    alt="Store Pro Logo" 
                    className="w-full h-full object-cover relative z-10" 
                    referrerPolicy="no-referrer"
                  />
                </div>
                <h1 className="text-base sm:text-xl md:text-2xl font-black text-center px-3 leading-tight relative z-10" id="login-welcome-title">
                  <span className="block text-royal-gold/90 mb-0.5 text-[10px] sm:text-xs font-black tracking-wide">
                    {isRecognized && isRealSelectedStore(shopProfile) ? 'تطبيق المتجر والصيانة الذكية المعتمد' : 'Store pro — منظومة المتاجر والصيانة للعملاء'}
                  </span>
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-royal-gold via-gold-glow to-royal-gold font-black drop-shadow-[0_0_20px_rgba(212,175,55,0.45)] text-base sm:text-2xl">
                    {isRecognized && isRealSelectedStore(shopProfile) ? formatCustomerStoreAppTitle(shopProfile) : 'بوابة الزبائن المعتمدة'}
                  </span>
                </h1>
                <p className="text-gray-300 font-bold px-4 leading-relaxed text-[11px] sm:text-xs max-w-md mx-auto">
                  بوابتك الرقمية لتسوق الهواتف، تتبع حالة الصيانة لحظة بلحظة، واستعراض الفواتير والضمانات
                </p>
                {isRecognized && isRealSelectedStore(shopProfile) && shopProfile?.reservationNumbers && (
                  <div className="mt-1.5 animate-in fade-in slide-in-from-bottom-4 duration-700">
                    <span className="text-[9.5px] text-royal-gold font-black uppercase tracking-widest block mb-1 opacity-80">أرقام التواصل والحجز بالمتجر</span>
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {shopProfile.reservationNumbers.split('|').map((num: string, idx: number) => (
                        <a 
                          key={idx}
                          href={`tel:${num.trim()}`}
                          className="px-3 py-1 bg-royal-gold/10 border border-royal-gold/30 rounded-full text-royal-gold font-black text-[11px] hover:bg-royal-gold/20 transition-all flex items-center gap-1"
                        >
                          <Phone size={11} />
                          {num.trim()}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {true && (
                <div className={`backdrop-blur-3xl space-y-5 relative group overflow-hidden ${showLegacyUIBorders ? 'bg-[#002244]/40 p-4 sm:p-7 rounded-[2rem] border-2 border-royal-gold/30 shadow-[0_30px_100px_rgba(0,0,0,0.65)]' : 'bg-[#111622]/60 p-4 sm:p-7 rounded-3xl border border-white/5'}`} id="royal-login-card">
                  {showLegacyUIBorders && <div className="absolute top-0 right-0 w-80 h-80 bg-royal-gold/5 rounded-full blur-[120px] -translate-y-1/2 translate-x-1/2 pointer-events-none" />}
                  
                  {vipError && (
                    <div className="p-3.5 bg-red-950/40 border border-red-500/30 rounded-2xl text-red-200 text-xs font-bold text-center animate-shake relative z-10" id="login-error-msg">
                      ⚠️ {vipError}
                    </div>
                  )}

                  {authConnectionError && (
                    <div className="p-4 bg-amber-950/40 border-2 border-amber-500/30 rounded-2xl text-amber-200 text-xs font-black text-right relative z-10 leading-relaxed shadow-lg" id="login-conn-error-msg">
                      <div className="flex items-center gap-2 mb-1.5 text-royal-gold">
                        <AlertTriangle size={16} className="animate-pulse" />
                        <span>تنبيه حالة الاتصال السحابي</span>
                      </div>
                      {authConnectionError}
                    </div>
                  )}

                  {isRecognized ? (
                    <div className="space-y-6 relative z-10 text-center animate-in fade-in zoom-in duration-500" id="client-recognized-landing">
                      
                      {/* Metallic Gold Shield Section showcasing Store Name superimposed over the mockup asset */}
                      <div className="relative mx-auto w-48 h-48 sm:w-56 sm:h-56 flex items-center justify-center">
                        <img 
                          src={clientLoginMockup} 
                          alt="Elite Golden Web Shield" 
                          className="w-full h-full object-contain absolute inset-0 z-0 drop-shadow-[0_20px_50px_rgba(212,175,55,0.4)]" 
                        />
                        <div className="relative z-10 flex flex-col items-center justify-center p-5 text-center max-w-[180px]">
                          <span className="text-royal-gold text-[9px] uppercase font-black tracking-widest block mb-1 opacity-90">المتجر المعتمد</span>
                          <h2 className="text-sm sm:text-base font-black text-white px-2 tracking-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] leading-snug">
                            {formatCustomerStoreAppTitle(shopProfile)}
                          </h2>
                        </div>
                      </div>

                      {/* Dynamic Greeting */}
                      <div className="space-y-2 px-4">
                        <h3 className="text-2xl sm:text-3xl font-black text-white leading-snug">
                          مرحباً بك يا <span className="text-transparent bg-clip-text bg-gradient-to-r from-royal-gold via-[#ffe58f] to-royal-gold font-black drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]">{rememberedName}</span>
                        </h3>
                        <p className="text-gray-400 font-bold text-xs tracking-wider">رقم الهاتف: <span className="font-mono text-royal-gold">{rememberedPhone}</span></p>
                      </div>

                      {/* Luxury Gold [دخول] Button */}
                      <div className="pt-1 max-w-xs mx-auto px-2">
                        <button 
                          type="button"
                          onClick={handleQuickVipLogin}
                          disabled={loading}
                          className="w-full py-4 bg-gradient-to-r from-royal-gold via-gold-glow to-royal-gold text-deep-navy shadow-[0_15px_45px_rgba(212,175,55,0.35)] hover:brightness-110 active:scale-[0.97] transition-all rounded-2xl font-black text-lg sm:text-xl border-t-2 border-white/20 flex items-center justify-center gap-3 cursor-pointer"
                          id="customer-login-quick-btn"
                        >
                          {loading ? (
                            <Loader2 className="animate-spin" size={24} />
                          ) : (
                            <>
                              <span>دخول</span>
                              <Sparkles size={18} className="text-deep-navy animate-pulse" />
                            </>
                          )}
                        </button>
                      </div>

                      {/* Clean logout options */}
                      <div className="pt-1">
                        <button 
                          type="button"
                          onClick={() => {
                            setPendingExitMode('final_logout');
                            setIsExitConfirmModalOpen(true);
                          }}
                          disabled={loading}
                          className="text-xs text-red-400 font-black hover:text-red-300 hover:underline transition-all cursor-pointer"
                          id="final-logout-btn"
                        >
                          تسجيل خروج / تبديل رقم الهاتف 🚪
                        </button>
                      </div>

                    </div>
                  ) : (
                    <div className="space-y-5 relative z-10">
                      {/* Clean Enlarged Store & Maintenance Showcase Banner (No Overlaid Text or Badges) */}
                      <div className="relative rounded-2xl overflow-hidden border-2 border-royal-gold/40 shadow-[0_15px_45px_rgba(0,0,0,0.65)] bg-[#040B24]">
                        <div className="relative h-52 sm:h-64 md:h-72 w-full overflow-hidden">
                          <img
                            src={citizenHeroBanner}
                            alt={formatCustomerStoreAppTitle(shopProfile)}
                            className="w-full h-full object-cover object-center"
                            referrerPolicy="no-referrer"
                          />
                        </div>
                      </div>

                      <form onSubmit={handleVipLogin} className="space-y-4 text-right" id="login-secure-form">
                        <div className="space-y-4">
                          {/* Phone Input */}
                          <div className="space-y-1">
                            <label htmlFor="customer-login-phone" className="block text-[11px] sm:text-xs font-black text-royal-gold px-2">
                              رقم الهاتف
                            </label>
                            <div className="relative group">
                              <input 
                                required
                                type="tel"
                                placeholder="أدخل رقم الهاتف المسجل لدى المتجر (مثال: 777000000)"
                                className={`w-full bg-[#0d1013] text-center text-white outline-none tracking-normal shadow-inner placeholder:text-[#718096] placeholder:text-[11px] placeholder:font-bold ${showLegacyUIBorders ? 'border border-[#d4af37]/35 hover:border-[#d4af37] py-3 px-3.5 rounded-2xl text-sm sm:text-base font-black focus:border-[#d4af37] focus:ring-4 focus:ring-[#d4af37]/15 transition-all' : 'border border-white/10 hover:border-white/25 py-3 px-3.5 rounded-2xl text-sm sm:text-base font-black focus:border-amber-500 transition-colors'}`}
                                value={phone}
                                onChange={e => setPhone(e.target.value)}
                                id="customer-login-phone"
                              />
                            </div>
                          </div>

                          {/* Password Input */}
                          <div className="space-y-1">
                            <label htmlFor="customer-login-password" className="block text-[11px] sm:text-xs font-black text-royal-gold px-2">
                              كلمة السر
                            </label>
                            <div className="relative group flex items-center">
                              <input 
                                required
                                type={showPassword ? 'text' : 'password'}
                                placeholder="أدخل كلمة السر الخاصة بحسابك"
                                className={`w-full bg-[#0d1013] text-center text-white outline-none shadow-inner placeholder:text-[#718096] placeholder:text-[11px] placeholder:font-bold tracking-normal ${showLegacyUIBorders ? 'border border-[#d4af37]/35 hover:border-[#d4af37] py-3 px-3.5 pl-11 rounded-2xl text-sm sm:text-base font-bold focus:border-[#d4af37] focus:ring-4 focus:ring-[#d4af37]/15 transition-all' : 'border border-white/10 hover:border-white/25 py-3 px-3.5 pl-11 rounded-2xl text-sm sm:text-base font-bold focus:border-amber-500 transition-colors'}`}
                                value={vipCode}
                                onChange={e => setVipCode(e.target.value)}
                                id="customer-login-password"
                              />
                              <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute left-3 text-gray-400 hover:text-royal-gold transition-colors p-1.5 rounded-lg focus:outline-none cursor-pointer z-10"
                                title={showPassword ? "إخفاء كلمة السر" : "إظهار كلمة السر"}
                              >
                                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                              </button>
                            </div>
                          </div>

                          {/* Remember Me & Forgot Password Row */}
                          <div className="flex items-center justify-between px-1 pt-0.5 text-xs font-black" dir="rtl">
                            <label className="flex items-center gap-2 text-gray-200 hover:text-white cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={rememberMe}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setRememberMe(checked);
                                  localStorage.setItem('jam_customer_remember_me', checked ? 'true' : 'false');
                                }}
                                className="w-4 h-4 rounded border-royal-gold/40 bg-[#0d1013] text-royal-gold focus:ring-royal-gold/30 accent-[#d4af37] cursor-pointer"
                              />
                              <span>تذكرني</span>
                            </label>

                            <button
                              type="button"
                              onClick={() => setShowForgotPasswordHelper(prev => !prev)}
                              className="text-royal-gold hover:text-amber-300 hover:underline transition-colors cursor-pointer"
                            >
                              نسيت كلمة السر؟
                            </button>
                          </div>

                          {/* Forgot Password Helper Box */}
                          {showForgotPasswordHelper && (
                            <div className="p-3.5 rounded-2xl bg-[#040B24]/90 border border-royal-gold/35 text-xs text-gray-200 space-y-2.5 animate-in fade-in duration-200" dir="rtl">
                              <p className="font-bold text-amber-200 leading-relaxed">
                                لاستعادة كلمة السر أو إعادة تعيينها، يرجى التواصل مع إدارة المتجر المعتمد المسجل لديه رقم هاتفك أو عبر البريد الرسمي للدعم:
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                {shopProfile?.phone && (
                                  <a
                                    href={`https://wa.me/967${String(shopProfile.phone).replace(/[\s\-\(\)]/g, '')}?text=${encodeURIComponent(`السلام عليكم، أرجو تزويدي بكلمة السر الخاصة برقمي (${phone || ''}) للدخول إلى تطبيق الزبائن.`)}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-[11px] flex items-center gap-1.5"
                                  >
                                    <MessageSquare size={13} />
                                    <span>مراسلة واتساب المتجر ({shopProfile.phone})</span>
                                  </a>
                                )}
                                <a
                                  href={`mailto:${MEAS_LEGAL_CONFIG.officialEmail}?subject=${encodeURIComponent('طلب استعادة كلمة المرور - Store Pro')}`}
                                  className="px-3 py-1.5 rounded-xl bg-royal-gold/15 hover:bg-royal-gold/25 border border-royal-gold/40 text-royal-gold font-black text-[11px] flex items-center gap-1.5"
                                  dir="ltr"
                                >
                                  <span>{MEAS_LEGAL_CONFIG.officialEmail}</span>
                                </a>
                              </div>
                            </div>
                          )}
                        </div>

                        <button 
                          type="submit"
                          disabled={loading}
                          className="w-full py-4 bg-gradient-to-r from-royal-gold via-gold-glow to-royal-gold text-deep-navy rounded-2xl font-black text-base sm:text-lg shadow-[0_15px_45px_rgba(212,175,55,0.3)] flex items-center justify-center gap-3 hover:brightness-110 active:scale-95 transition-all disabled:opacity-50 border-t-2 border-white/20 cursor-pointer"
                          id="customer-login-btn"
                        >
                          {loading ? <Loader2 className="animate-spin" size={22} /> : (
                            <>
                              <span>تسجيل الدخول إلى المتجر</span>
                              <ArrowRight size={20} />
                            </>
                          )}
                        </button>
                      </form>
                      {/* Official Social & Support Channels */}
                      <div className="pt-3 border-t border-white/10 space-y-2" dir="rtl">
                        <span className="text-[10px] font-black text-amber-400/90 block text-center">
                          🌐 القنوات الرسمية للمنظومة والدعم المباشر:
                        </span>
                        <div className="grid grid-cols-4 gap-1.5">
                          <a
                            href={officialLinks.telegramChannelUrl || 'https://t.me/jampronet'}
                            target="_blank"
                            rel="noreferrer"
                            className="py-2 px-1.5 rounded-xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-300 text-[10px] font-black flex items-center justify-center gap-1 transition-all active:scale-95"
                          >
                            <Send size={12} />
                            <span>تيليجرام</span>
                          </a>
                          <a
                            href={officialLinks.whatsappChannelUrl || 'https://whatsapp.com/channel/0029VbE4Jzk8KMqgIy0UdM3B'}
                            target="_blank"
                            rel="noreferrer"
                            className="py-2 px-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[10px] font-black flex items-center justify-center gap-1 transition-all active:scale-95"
                          >
                            <MessageSquare size={12} />
                            <span>واتساب</span>
                          </a>
                          <a
                            href={officialLinks.facebookPageUrl || 'https://www.facebook.com/share/1A56EEyqL6/'}
                            target="_blank"
                            rel="noreferrer"
                            className="py-2 px-1.5 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-300 text-[10px] font-black flex items-center justify-center gap-1 transition-all active:scale-95"
                          >
                            <Globe size={12} />
                            <span>فيسبوك</span>
                          </a>
                          <a
                            href={officialLinks.youtubeTutorialsUrl || 'https://www.youtube.com/@jamstore-h1c'}
                            target="_blank"
                            rel="noreferrer"
                            className="py-2 px-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[10px] font-black flex items-center justify-center gap-1 transition-all active:scale-95"
                          >
                            <Video size={12} />
                            <span>يوتيوب</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-gray-400 text-center px-4 leading-relaxed font-bold opacity-85" id="login-security-label" dir="rtl">
                    خصوصيتك وبياناتك محمية ومشفرة بالكامل وفق بروتوكولات الأمان المعتمدة في منظومة {MEAS_LEGAL_CONFIG.entityNameAr}.
                  </p>
                  <div className="pt-2 border-t border-white/10 text-center space-y-2" dir="rtl">
                    <div className="text-xs font-black text-amber-300 tracking-wide">
                      {MEAS_LEGAL_CONFIG.entityNameFullAr}
                    </div>
                    <div className="flex items-center justify-center flex-wrap gap-3 text-[11px] font-bold text-slate-300">
                      <a
                        href="/about"
                        onClick={(e) => {
                          e.preventDefault();
                          navigateToLegalPage('about');
                        }}
                        className="bg-transparent border-0 p-0 text-slate-300 hover:text-amber-300 hover:underline underline-offset-4 transition-colors cursor-pointer"
                      >
                        من نحن
                      </a>
                      <span className="text-slate-600 select-none">•</span>
                      <a
                        href="/privacy-policy"
                        onClick={(e) => {
                          e.preventDefault();
                          navigateToLegalPage('privacy-policy');
                        }}
                        className="bg-transparent border-0 p-0 text-slate-300 hover:text-amber-300 hover:underline underline-offset-4 transition-colors cursor-pointer"
                      >
                        سياسة الخصوصية
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          ) : authStep === 'verify' ? (
            <motion.div 
              key="verify"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="space-y-10 py-12"
            >
              <div className="text-center space-y-4">
                <div className="inline-block p-5 bg-royal-gold/10 rounded-[3rem] text-royal-gold mb-4 border border-royal-gold/20">
                   <Clock size={64} className="animate-spin-slow" />
                </div>
                <h2 className="text-3xl font-black text-white px-4 text-center">أدخل رمز التحقق</h2>
                <p className="text-gray-400 font-bold px-12 leading-relaxed">
                  لقد أرسلنا رمزاً لهاتفك لضمان خصوصيتك وأمان بياناتك
                </p>
              </div>

              <form onSubmit={handleVerify} className="space-y-6">
                <input 
                  required
                  type="text"
                  maxLength={6}
                  placeholder="------"
                  className="w-full bg-[#0d1013] border border-[#d4af37]/35 p-8 rounded-3xl text-center text-5xl font-black text-[#d4af37] focus:border-[#d4af37] transition-all outline-none tracking-[0.5em] placeholder-[#718096]"
                  value={verificationCode}
                  onChange={e => setVerificationCode(e.target.value)}
                />
                <button 
                  type="submit"
                  className="w-full py-6 bg-royal-gold text-deep-navy rounded-3xl font-black text-xl shadow-lg hover:bg-gold-glow transition-all"
                >
                  تأكيد الدخول
                </button>
                <button 
                  type="button"
                  onClick={() => setAuthStep('login')}
                  className="w-full text-gray-500 font-bold text-sm hover:text-white transition-colors"
                >
                  تغيير رقم الهاتف
                </button>
              </form>
            </motion.div>
          ) : authStep === 'welcome' ? (
            <motion.div 
              key="welcome"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="backdrop-blur-3xl p-6 sm:p-10 rounded-[3rem] border border-royal-gold/35 bg-[#001122]/90 shadow-[0_50px_150px_rgba(0,0,0,0.85)] text-center space-y-8 relative overflow-hidden max-w-2xl mx-auto"
            >
              <div className="absolute inset-0 bg-gradient-to-b from-royal-gold/15 via-transparent to-transparent opacity-60 pointer-events-none" />
              <div className="absolute -top-24 -left-24 w-48 h-48 bg-royal-gold/20 rounded-full blur-[80px]" />
              <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-royal-gold/20 rounded-full blur-[80px]" />

              <div className="relative z-10 space-y-6 text-right" dir="rtl">
                {/* Store App Icon & Dynamic Store Title */}
                <div className="text-center space-y-3">
                  <div className="inline-flex items-center justify-center w-24 h-24 rounded-[2rem] overflow-hidden bg-[#040B24] shadow-[0_0_50px_rgba(212,175,55,0.3)] border-2 border-royal-gold/50 mx-auto">
                    <img
                      src={shopProfile?.logoUrl || APP_ICONS.customerVip.dataUri}
                      onError={(e) => { e.currentTarget.src = "/assets/icons/customer-vip-icon.png"; }}
                      alt="Store Pro Icon"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="space-y-1">
                    <span className="text-xs font-black text-royal-gold uppercase tracking-widest block">منصة التسوق والصيانة المعتمدة للعملاء</span>
                    <h2 className="text-2xl sm:text-3xl font-black text-white leading-tight">
                      {formatCustomerStoreAppTitle(shopProfile)}
                    </h2>
                  </div>
                </div>

                <div className="p-5 bg-white/5 rounded-2xl border border-white/10 space-y-1 text-center">
                  <span className="text-xs text-gray-400 block font-bold">مرحباً بك يا</span>
                  <span className="text-xl md:text-2xl font-black text-royal-gold block drop-shadow-[0_0_15px_rgba(212,175,55,0.3)]">
                    {formatCleanCustomerName(
                      currentLead?.leadName || currentLead?.name || customerProfile?.name || authUser?.name || localStorage.getItem('customerName'),
                      'العميل'
                    )}
                  </span>
                </div>

                {/* Primary Enter Action */}
                <div className="space-y-3 pt-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const custPhone = phone || currentLead?.phone || localStorage.getItem('customerPhone') || '';
                        const normCustPhone = normalizePhoneNumber(custPhone);
                        const selfSet = new Set<string>(
                          [authUser?.uid, authUser?.id, auth.currentUser?.uid, custPhone, normCustPhone].filter(Boolean) as string[]
                        );
                        if (isRealSelectedStore(shopProfile)) {
                          const liveStore = await fetchMergedStoreProfile(shopProfile.id, {
                            excludeUids: selfSet,
                            excludeNormalizedPhone: normCustPhone
                          });
                          if (liveStore && !checkShopExpired(liveStore)) {
                            setShopProfile(liveStore);
                            persistSelectedStoreProfile(liveStore, custPhone);
                            sessionStorage.setItem('jam_portal_entered_dashboard', 'true');
                            setAuthStep('dashboard');
                            return;
                          }
                          // If cached store turned out to be invalid/self-store or expired, auto-pick first active real linked store
                          const activeAlternative = deduplicateCanonicalStores(myStoreOptions).find(
                            (opt) => opt.id !== shopProfile?.id && !checkShopExpired(opt)
                          );
                          if (activeAlternative) {
                            await handleSwitchStore(activeAlternative.id);
                            return;
                          }
                        }
                        sessionStorage.setItem('jam_portal_entered_dashboard', 'true');
                        setAuthStep('dashboard');
                      } catch (enterErr) {
                        console.warn('[Welcome Enter] Safe fallback:', enterErr);
                        sessionStorage.setItem('jam_portal_entered_dashboard', 'true');
                        setAuthStep('dashboard');
                      }
                    }}
                    className="w-full py-5 bg-gradient-to-r from-royal-gold via-gold-glow to-royal-gold text-deep-navy font-black text-lg rounded-2xl shadow-xl hover:shadow-[0_0_35px_rgba(212,175,55,0.5)] hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-3 cursor-pointer border border-white/20"
                  >
                    <span>دخول إلى {formatCustomerStoreAppTitle(shopProfile)}</span>
                    <Send size={20} className="rotate-180 text-deep-navy" />
                  </button>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setMatchingStores(myStoreOptions);
                        setShowStoreSelector(true);
                      }}
                      className="py-3.5 bg-white/5 hover:bg-white/10 border border-white/10 text-white font-black text-xs sm:text-sm rounded-xl transition-all flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
                    >
                      <span>تبديل المتجر ({myStoreOptions.length})</span>
                      <Store size={15} className="text-royal-gold" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPendingExitMode('logout');
                        setIsExitConfirmModalOpen(true);
                      }}
                      className="py-3.5 bg-red-950/20 hover:bg-red-900/30 border border-red-500/20 text-red-200 font-black text-xs sm:text-sm rounded-xl transition-all flex items-center justify-center gap-2 active:scale-95 cursor-pointer"
                    >
                      <span>تسجيل خروج</span>
                      <X size={15} />
                    </button>
                  </div>
                </div>

                {/* 9 Service Quick Tiles Directly on Welcome Screen */}
                <div className="pt-4 border-t border-white/10 space-y-3">
                  <span className="text-xs font-black text-royal-gold/90 block text-right">
                    الخدمات والأقسام المتاحة للزبون:
                  </span>
                  <div className="grid grid-cols-3 gap-2.5">
                    {[
                      { id: 'store', label: 'المتجر الملكي', icon: ShoppingBasket, color: 'from-amber-500/20 to-amber-500/5' },
                      { id: 'doctor', label: 'طبيب الهاتف', icon: Stethoscope, color: 'from-emerald-500/20 to-emerald-500/5' },
                      { id: 'local_player', label: 'مشغل الصوت', icon: Music, color: 'from-cyan-500/20 to-cyan-500/5' },
                      { id: 'maintenance', label: 'تتبع الصيانة', icon: Wrench, color: 'from-blue-500/20 to-blue-500/5' },
                      { id: 'rewards', label: 'نقاط الولاء', icon: Trophy, color: 'from-yellow-500/20 to-yellow-500/5' },
                      { id: 'quiz', label: 'المسابقات', icon: Gamepad2, color: 'from-purple-500/20 to-purple-500/5' },
                      { id: 'reels', label: 'فيديوهات التاجر', icon: Video, color: 'from-rose-500/20 to-rose-500/5' },
                      { id: 'invite', label: 'دعوة الأصدقاء', icon: Share2, color: 'from-teal-500/20 to-teal-500/5' },
                      { id: 'auction', label: 'الحراج العام', icon: Gavel, color: 'from-indigo-500/20 to-indigo-500/5' },
                      { id: 'notification_channels', label: 'الإشعارات والصلاة', icon: BellRing, color: 'from-emerald-500/20 to-teal-500/5' },
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          if (item.id === 'notification_channels') {
                            setNotifDrawerTab('channels');
                            setIsNotifDrawerOpen(true);
                            return;
                          }
                          sessionStorage.setItem('jam_portal_entered_dashboard', 'true');
                          setAuthStep('dashboard');
                          setActiveTab(item.id as any);
                          if (item.id === 'local_player') {
                            window.dispatchEvent(new CustomEvent('toggle-jam-media-player', { detail: { open: true } }));
                          }
                        }}
                        className={`p-3 rounded-2xl bg-gradient-to-b ${item.color} border border-white/10 hover:border-royal-gold/40 flex flex-col items-center justify-center gap-1.5 transition-all hover:scale-105 active:scale-95 cursor-pointer`}
                      >
                        <item.icon size={20} className="text-royal-gold" />
                        <span className="text-[11px] font-black text-white">{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Display linked stores list directly for elegance */}
                <div className="pt-4 border-t border-white/10 text-right space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-royal-gold/90 flex items-center gap-1.5">
                      <Store size={15} className="text-royal-gold" />
                      المحلات المسجل لديها حسابك ({myStoreOptions.length}):
                    </span>
                    <span className="text-[10px] text-gray-400 font-bold">اضغط لاختيار وتفعيل المتجر</span>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 max-h-52 overflow-y-auto pr-1">
                    {myStoreOptions.length === 0 ? (
                      <div className="p-3.5 text-center text-xs text-gray-400 font-bold bg-white/5 rounded-2xl border border-white/5">
                        المتجر النشط: {shopProfile?.shopName || 'المتجر الحالي'}
                      </div>
                    ) : (
                      myStoreOptions.map((opt) => {
                        const isCurrent = opt.id === shopProfile?.id;
                        const isOptExpired = checkShopExpired(opt);
                        return (
                          <div 
                            key={opt.id}
                            onClick={() => {
                              if (isOptExpired) {
                                alert(`عذراً، يرفض الدخول لمتجر (${opt.shopName || opt.name || 'المحل'}) لأن اشتراك تطبيق الزبائن لهذا المحل منتهي الصلاحية أو غير نشط.`);
                                return;
                              }
                              if (!isCurrent) {
                                handleSwitchStore(opt.id);
                              }
                            }}
                            className={`p-4 rounded-2xl border flex items-center justify-between cursor-pointer transition-all ${
                              isCurrent 
                                ? 'bg-gradient-to-r from-royal-gold/20 via-royal-gold/10 to-transparent border-royal-gold/60 text-royal-gold shadow-[0_0_20px_rgba(212,175,55,0.15)] ring-1 ring-royal-gold/40' 
                                : isOptExpired
                                ? 'bg-rose-950/20 border-rose-500/30 text-gray-400'
                                : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-royal-gold/30 text-gray-300'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div className={`p-2 rounded-xl ${
                                isCurrent 
                                  ? 'bg-royal-gold/20 text-royal-gold' 
                                  : isOptExpired 
                                  ? 'bg-rose-500/10 text-rose-400' 
                                  : 'bg-white/5 text-gray-400'
                              }`}>
                                <Store size={18} />
                              </div>
                              <div className="text-right">
                                <div className="flex items-center gap-2">
                                  <span className="font-black text-sm block text-white">{opt.shopName || opt.name || 'متجر معتمد'}</span>
                                  {isOptExpired && (
                                    <span className="text-[9px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/30 px-2 py-0.5 rounded-full">
                                      الاشتراك منتهي ⚠️
                                    </span>
                                  )}
                                </div>
                                {opt.address && <span className="text-[10px] text-gray-400 block">{opt.address}</span>}
                              </div>
                            </div>
                            {isCurrent ? (
                              <span className="bg-royal-gold text-deep-navy text-[10px] font-black px-3 py-1 rounded-full shadow-md flex items-center gap-1">
                                ✓ المتجر النشط
                              </span>
                            ) : isOptExpired ? (
                              <span className="text-[10px] text-rose-400 font-bold px-2 py-1 rounded-lg border border-rose-500/20 bg-rose-500/10">
                                غير متاح 🔒
                              </span>
                            ) : (
                              <span className="text-[11px] text-gray-400 hover:text-royal-gold font-bold px-2 py-1 rounded-lg border border-white/10 bg-white/5">
                                اختيار وتفعيل ←
                              </span>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            isRealSelectedStore(shopProfile) && checkShopExpired(shopProfile) ? (
              <motion.div 
                key="suspended"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-[#171d26] border border-[#d4af37]/30 p-8 sm:p-10 rounded-[2.5rem] text-center space-y-6 shadow-2xl relative overflow-hidden z-10"
              >
                <div className="absolute top-0 right-0 w-32 h-32 bg-orange-500/5 rounded-full blur-[50px] pointer-events-none" />
                <div className="inline-block p-5 bg-orange-500/10 rounded-full text-orange-500 mb-2">
                  <AlertTriangle size={48} className="animate-pulse" />
                </div>
                <h3 className="text-2xl font-black text-white">اشتراك المحل موقوف أو منتهي</h3>
                <p className="text-gray-400 font-bold leading-relaxed text-sm">
                  عذراً، جرى إيقاف صلاحية الدخول لمتجر <strong>({shopProfile?.shopName || 'المحل التجاري'})</strong> لعدم تجديد الاشتراك أو رخصة تطبيق الزبائن VIP الخاصة بهم.<br/>
                  الرجاء مراجعة إدارة المحل لتجديد الاشتراك.
                </p>

                {/* المحلات المرتبطة بحسابك */}
                {myStoreOptions.length > 0 && (
                  <div className="pt-4 border-t border-white/10 text-right space-y-3">
                    <h4 className="text-sm font-bold text-gray-300">المحلات الأخرى المرتبطة بحسابك:</h4>
                    <div className="grid grid-cols-1 gap-2 max-h-48 overflow-y-auto pr-1">
                      {deduplicateCanonicalStores(myStoreOptions)
                        .filter((opt) => {
                          const cPhone = normalizePhoneNumber(phone || currentLead?.phone || localStorage.getItem('customerPhone') || '');
                          const oPhone = normalizePhoneNumber(opt?.phone || '');
                          if (cPhone && oPhone && cPhone === oPhone && !isMasterOwnerIdentity(null, cPhone, cPhone)) {
                            return false;
                          }
                          return opt.id !== shopProfile?.id;
                        })
                        .map((opt) => {
                        const isOptExpired = checkShopExpired(opt);
                        return (
                          <div 
                            key={opt.id}
                            onClick={() => {
                              if (!isOptExpired) {
                                handleSwitchStore(opt.id);
                              } else {
                                alert(`عذراً، اشتراك متجر (${opt.shopName || opt.name || 'المحل'}) منتهي الصلاحية أيضاً.`);
                              }
                            }}
                            className={`p-3.5 rounded-xl border flex items-center justify-between cursor-pointer transition-all ${
                              isOptExpired 
                                ? 'bg-red-500/10 border-red-500/20 text-gray-400' 
                                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20 shadow-md shadow-emerald-950/20'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <Store size={16} className={isOptExpired ? 'text-red-400' : 'text-emerald-400'} />
                              <span className="font-bold text-xs">{opt.shopName || opt.name || 'متجر غير معروف'}</span>
                            </div>
                            <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${
                              isOptExpired ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-300'
                            }`}>
                              {isOptExpired ? 'منتهي الصلاحية' : 'نشط - اضغط للدخول 🔑'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={performLogout}
                    className="px-6 py-2.5 bg-white/5 hover:bg-white/10 text-gray-300 rounded-xl font-black text-xs transition-colors border border-white/10"
                  >
                    تسجيل الخروج والرجوع للموقع الموحد
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div 
                key="dashboard"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="space-y-5 sm:space-y-8"
              >
              {/* Home Dashboard View */}
              {activeTab === 'home' && (
                <div className="space-y-4 sm:space-y-6">
                    {/* Dynamic Greeting on Customer Dashboard Header */}
                    <div className={`p-4 sm:p-6 flex flex-col gap-1.5 text-right relative overflow-hidden ${showLegacyUIBorders ? 'bg-[#001122]/40 backdrop-blur-3xl rounded-2xl sm:rounded-[2.25rem] border border-royal-gold/20 shadow-lg shadow-black/10' : 'bg-[#111622]/50 rounded-2xl border border-white/5'}`}>
                      {showLegacyUIBorders && <div className="absolute top-1/2 left-0 -translate-y-1/2 w-48 h-48 bg-royal-gold/5 rounded-full blur-[60px] pointer-events-none" />}
                      <span className="text-[9px] font-black text-royal-gold/70 uppercase tracking-widest leading-none">لوحة التحكم للشركاء VIP</span>
                      <h2 className="text-lg sm:text-2xl md:text-3xl font-black text-white leading-tight drop-shadow-[0_0_15px_rgba(212,175,55,0.25)]">
                        أهلاً بك، {formatCleanCustomerName(
                          currentLead?.name || customerProfile?.name || authUser?.name || leadName || localStorage.getItem('customerName'),
                          'العميل'
                        )}
                      </h2>
                      <p className="text-[11px] text-gray-300 font-bold leading-relaxed">
                        بوابتك الرقمية الحصرية لمتابعة صيانة أجهزتك، تجميع النقاط، واستكشاف العروض الفورية.
                      </p>
                      <div className="pt-1.5 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsPhoneReportsOpen(true)}
                          className="px-4 py-2.5 rounded-xl sm:rounded-2xl bg-gradient-to-r from-rose-600 to-amber-500 hover:brightness-110 text-white font-black text-xs flex items-center gap-2 shadow-lg shadow-rose-900/30 cursor-pointer transition-all"
                        >
                          <ShieldCheck size={16} className="shrink-0" />
                          <span>🚨 تقديم بلاغ فقدان أو سرقة جوال — سوق المفقودات</span>
                        </button>
                      </div>
                    </div>

                    {/* Glowing Live Active repairs / bookings Alert Banner */}
                    {activeRepairs.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        className={`p-3.5 sm:p-5 flex items-center justify-between flex-wrap gap-3 text-right relative overflow-hidden ${showLegacyUIBorders ? 'bg-gradient-to-r from-amber-500/10 via-orange-500/15 to-amber-500/10 border-2 border-amber-500/30 rounded-2xl sm:rounded-[2.25rem] shadow-[0_0_30px_rgba(245,158,11,0.15)]' : 'bg-[#1e1510] border border-amber-500/20 rounded-2xl shadow-none'}`}
                      >
                        {showLegacyUIBorders && <div className="absolute top-0 right-0 w-24 h-24 bg-amber-500/10 rounded-full blur-[40px] pointer-events-none animate-pulse" />}
                        
                        <div className="flex items-center gap-2.5 flex-row-reverse z-10">
                          <div className={`w-9 h-9 sm:w-10 sm:h-10 bg-amber-500/20 text-amber-400 rounded-full flex items-center justify-center shrink-0 ${showLegacyLoadingSpinners ? 'animate-bounce' : ''}`}>
                            <Wrench size={18} />
                          </div>
                          <div>
                            <h4 className="text-xs sm:text-sm font-black text-white flex items-center gap-2 justify-end">
                              تحديث مباشر: جهازك قيد المعالجة بالصيانة ⚙️
                              {showLegacyLoadingSpinners && <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping inline-block" />}
                            </h4>
                            <p className="text-[10.5px] sm:text-[11px] text-gray-300 mt-0.5 leading-snug">
                              يوجد عدد ({activeRepairs.length}) أجهزة تحت الصيانة الفنية الفورية لدى المهندس. اضغط على التبويب لمتابعة الفحص.
                            </p>
                          </div>
                        </div>

                        <button
                          onClick={() => setActiveTab('maintenance')}
                          className="px-3.5 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xl sm:rounded-2xl shadow-md transition-all z-10 cursor-pointer"
                        >
                          أجهزتي في الصيانة 🛠️
                        </button>
                      </motion.div>
                    )}

                    {/* Central Ad Banner */}
                    {ads.length > 0 && (
                      <div className={`relative overflow-hidden h-40 sm:h-48 group ${showLegacyUIBorders ? 'rounded-2xl sm:rounded-[2.25rem] border-2 border-royal-gold/30 shadow-2xl' : 'rounded-2xl border border-white/5 shadow-none'}`}>
                         <div className="absolute inset-0 bg-navy-950/40 z-10" />
                         <motion.div 
                           animate={{ x: `-${currentAdIndex * 100}%` }}
                           transition={{ duration: 0.8, ease: "easeInOut" }}
                           className="flex w-full h-full"
                         >
                            {ads.map(ad => (
                              <div key={ad.id} className="min-w-full h-full relative">
                                {ad.imageUrl && <img src={ad.imageUrl} className="w-full h-full object-cover" referrerPolicy="no-referrer" />}
                                <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4 sm:p-6 z-20 space-y-1.5">
                                  <h3 className="text-base sm:text-xl font-black text-white drop-shadow-lg">{ad.title}</h3>
                                  <p className="text-xs font-bold text-royal-gold drop-shadow-md">{ad.content}</p>
                                  {ad.link && (
                                    <a 
                                      href={ad.link} 
                                      target="_blank" 
                                      rel="noopener noreferrer" 
                                      onClick={() => adService.trackClick(ad.id)}
                                      className="px-4 py-1.5 bg-royal-gold text-deep-navy rounded-full text-[10px] font-black uppercase tracking-widest mt-1"
                                    >التفاصيل</a>
                                  )}
                                </div>
                              </div>
                            ))}
                         </motion.div>
                      </div>
                    )}

                    {shopProfile?.reservationNumbers && (
                      <div className={`p-4 sm:p-5 flex items-center justify-between group overflow-hidden relative ${showLegacyUIBorders ? 'bg-gradient-to-r from-royal-gold/20 to-transparent rounded-2xl sm:rounded-[2.25rem] border border-royal-gold/30' : 'bg-[#111622]/50 rounded-2xl border border-white/5'}`}>
                        {showLegacyUIBorders && <div className="absolute top-0 right-0 w-20 h-20 bg-royal-gold/10 rounded-bl-[3rem] blur-xl group-hover:scale-150 transition-transform" />}
                        <div className="relative z-10 flex flex-col">
                          <span className="text-[10px] font-black text-royal-gold uppercase tracking-widest mb-1">أرقام حجوزات المركز</span>
                          <div className="flex flex-wrap gap-3">
                            {shopProfile.reservationNumbers.split('|').map((num: string, idx: number) => (
                              <a 
                                key={idx} 
                                href={`tel:${num.trim()}`}
                                className="text-base sm:text-lg font-black text-white hover:text-royal-gold transition-colors tabular-nums"
                              >
                                {num.trim()}
                              </a>
                            ))}
                          </div>
                        </div>
                        <div className="w-11 h-11 sm:w-14 sm:h-14 bg-royal-gold text-deep-navy rounded-xl sm:rounded-2xl flex items-center justify-center shadow-lg relative z-10 shrink-0">
                          <PhoneCall size={22} className={showLegacyLoadingSpinners ? 'animate-pulse' : ''} />
                        </div>
                      </div>
                    )}

                    {/* Dynamic Debt Statement Card */}
                    <div className="flex flex-wrap md:flex-nowrap items-center justify-between gap-3 p-4 sm:p-6 bg-white/5 backdrop-blur-md rounded-2xl sm:rounded-[2rem] border border-white/10 w-full animate-in fade-in slide-in-from-bottom-3 duration-500">
                      <div className="flex flex-col gap-0.5 min-w-[140px] flex-1 text-right">
                        <h3 className="text-xs sm:text-sm font-black text-white">إجمالي حساب الديون المستقرة</h3>
                        <p className="text-xl sm:text-3xl font-black text-rose-400 font-sans tracking-tight my-0.5">
                          {Number(customerProfile?.debt || 0).toLocaleString()} <span className="text-xs font-black text-gray-400">ر.ي</span>
                        </p>
                        <p className="text-[10px] sm:text-[11px] text-gray-400 leading-relaxed font-bold">تتم المزامنة تلقائياً مع الفايربيس السحابي</p>
                      </div>
                      <button 
                        onClick={handleOpenStatement}
                        className="flex-none px-4 py-2 sm:px-5 sm:py-2.5 bg-gradient-to-r from-red-600 to-amber-600 hover:brightness-110 text-white rounded-xl text-xs font-black active:scale-95 transition-all shadow-lg cursor-pointer"
                      >
                        كشف تفصيلي
                      </button>
                    </div>

                   {/* Quick Repair Track */}
                   <div className={`p-3.5 sm:p-4 space-y-2.5 ${showLegacyUIBorders ? 'bg-[#171d26] border border-[#d4af37]/30 rounded-2xl sm:rounded-3xl shadow-lg' : 'bg-[#111622]/60 border border-white/5 rounded-2xl'}`}>
                      <div className="flex items-center gap-2">
                        <Wrench size={14} className={showLegacyUIBorders ? 'text-royal-gold' : 'text-amber-400'} />
                        <span className="text-xs font-black text-white">تتبع كود صيانة جهازك فوراً</span>
                      </div>
                      <form onSubmit={handleTrackRepair} className="flex gap-2">
                        <input 
                          type="text"
                          placeholder="أدخل رقم الفاتورة أو رمز الـ IMEI للصيانة..."
                          className={`flex-1 bg-[#0d1013] px-3 py-2 text-xs font-bold text-white outline-none text-right placeholder-[#718096] ${showLegacyUIBorders ? 'border border-[#d4af37]/35 rounded-xl focus:border-[#d4af37] transition-all' : 'border border-white/10 focus:border-amber-500 rounded-xl'}`}
                          value={searchRepairId}
                          onChange={(e) => setSearchRepairId(e.target.value)}
                        />
                        <button 
                          type="submit"
                          disabled={isSearchingRepair}
                          className="bg-royal-gold text-deep-navy px-3.5 py-2 rounded-xl font-black text-xs active:scale-95 transition-all disabled:opacity-50 flex items-center gap-1.5 shrink-0 cursor-pointer"
                        >
                          <Search size={13} />
                          <span>{isSearchingRepair ? 'جاري التتبع...' : 'تتبع'}</span>
                        </button>
                      </form>
                   </div>

                   <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
                      {[
                        { id: 'store', label: 'متجر المحل', icon: ShoppingBasket, color: 'text-royal-gold', desc: 'منتجات وعروض المتجر' },
                        { id: 'auction', label: 'الحراج العام', icon: Gavel, color: 'text-amber-500', desc: 'المزادات والعروض العامة' },
                        { id: 'maintenance', label: 'متجر الصيانة', icon: Wrench, color: 'text-amber-400', desc: 'تتبع أجهزتك بالصيانة' },
                        { id: 'statement', label: 'كشف حساب', icon: FileText, color: 'text-rose-400', desc: 'الفواتير والمديونية' },
                        { id: 'doctor', label: 'طبيب الهاتف', icon: Stethoscope, color: 'text-cyan-400', desc: 'فحص وتشخيص الجهاز' },
                        { id: 'local_player', label: 'مشغل الموسيقى', icon: Music, color: 'text-amber-400', desc: 'الصوتيات والفيديوهات' },
                        { id: 'reels', label: 'عروض الريلز', icon: Video, color: 'text-rose-500', desc: 'مقاطع وعروض المتجر' },
                        { id: 'voucher_vault', label: 'مركز الوثائق والسندات', icon: ShieldCheck, color: 'text-emerald-400', desc: 'أرشيف فواتيرك المحمي للطباعة' },
                        { id: 'notifications_center', label: 'مركز الإشعارات', icon: Bell, color: 'text-amber-400', desc: 'إشعاراتك والأصوات والأذان' },
                        { id: 'islamic_hub', label: 'القرآن والأذكار والأذان', icon: BookOpen, color: 'text-emerald-400', desc: 'المصحف وعلامة الوقف والأحاديث' },
                        { id: 'encrypted_chat', label: 'مراسلة جهات الاتصال', icon: MessageSquareLock, color: 'text-violet-400', desc: 'دردشة مشفرة ومعزولة تماماً' },
                        { id: 'rewards', label: 'نقاط الولاء', icon: Gift, color: 'text-emerald-400', desc: 'حول نقاطك لمكافآت' },
                        { id: 'vault', label: 'الخزنة والألعاب', icon: Lock, color: 'text-royal-gold', desc: 'تحدي الأكواد والجوائز' },
                      ].map((item) => (
                        <button
                          key={item.id}
                          onClick={() => {
                            if (item.id === 'statement') {
                              handleOpenStatement();
                              return;
                            }
                            if (item.id === 'vault') {
                              requestSafeTabChange('games', () => setActiveGameTab('vault'));
                              return;
                            }
                            requestSafeTabChange(item.id as any, () => {
                              if (item.id === 'local_player') {
                                window.dispatchEvent(new CustomEvent('toggle-jam-media-player', { detail: { open: true } }));
                              }
                            });
                          }}
                          className={`flex items-center gap-2.5 p-2.5 sm:p-3.5 rounded-xl sm:rounded-2xl text-right cursor-pointer transition-all group active:scale-95 relative overflow-hidden ${showLegacyUIBorders ? 'bg-[#001122]/90 border border-royal-gold/15 hover:border-royal-gold/35 hover:shadow-lg' : 'bg-[#111622]/45 border border-white/5'}`}
                        >
                          <div className={`p-2 rounded-xl shrink-0 group-hover:scale-105 transition-transform ${item.color} ${showLegacyUIBorders ? 'bg-royal-gold/5 border border-royal-gold/15 shadow-md' : 'bg-white/5 border border-white/10 shadow-none'}`}>
                            <item.icon size={18} />
                          </div>
                          <div className="flex flex-col text-right min-w-0">
                            <span className="text-white font-black text-[11px] sm:text-xs leading-tight mb-0.5 truncate">{item.label}</span>
                            <span className="text-[9px] text-gray-400 font-bold leading-tight truncate">{item.desc}</span>
                          </div>
                        </button>
                      ))}
                   </div>

                   {/* Integrated Universal Local Media Player (B2B Phase 3 Patch) */}
                   <LocalMediaPlayer />


                </div>
              )}

              {/* Tab Navigation (Floating at bottom would be nice, but keeping integrated for now) */}
              <div className="hidden">
                {[
                  { id: 'home', label: 'الرئيسية', icon: Zap },
                  { id: 'chat', label: 'المحادثة', icon: MessageSquare },
                  { id: 'rewards', label: 'المكافآت', icon: Gift },
                  { id: 'store', label: 'المتجر', icon: ShoppingBasket },
                  { id: 'maintenance', label: 'أجهزتي في الصيانة', icon: Wrench },
                  { id: 'doctor', label: 'طبيب الهاتف', icon: Stethoscope },
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`flex items-center gap-2 px-6 py-3 rounded-2xl font-black text-[10px] transition-all whitespace-nowrap border-2 ${activeTab === tab.id ? 'bg-royal-gold text-deep-navy border-royal-gold shadow-[0_10px_20px_rgba(212,175,55,0.2)]' : 'bg-white/5 text-gray-400 border-transparent hover:border-white/10'}`}
                  >
                    <tab.icon size={14} />
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab === 'store' && (
                <div className="space-y-12">
                  {/* Simple Clean Product Search */}
                  <div className={`p-4 space-y-3 ${gBgCard} border ${gBorderColor30} ${gRoundedHuge}`}>
                    <div className="relative">
                      <input 
                        type="text"
                        value={storeSearchQuery}
                        onChange={(e) => setStoreSearchQuery(e.target.value)}
                        placeholder="البحث السريع عن المعروضات الحصرية، قطع الغيار المضمونة والخدمات..."
                        className={`w-full bg-[#0d1013] text-xs text-white placeholder-[#718096] p-3.5 pr-11 text-right outline-none ${showLegacyUIBorders ? 'border border-[#d4af37]/35 rounded-2xl focus:border-[#d4af37] transition-all' : 'border border-white/10 focus:border-amber-500 rounded-xl'}`}
                      />
                      <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                        <Search size={16} className={gTextColorRoyalGold} />
                      </div>
                      {storeSearchQuery && (
                        <button 
                          onClick={() => setStoreSearchQuery('')}
                          className="absolute left-3 top-1/2 -translate-y-1/2 bg-white/10 hover:bg-white/20 text-white rounded-lg px-2.5 py-1 text-[9px] font-bold"
                        >
                          تصفية
                        </button>
                      )}
                    </div>

                    {storeSearchQuery && (
                      <p className="text-[10px] text-gray-400">
                        عرض نتائج البحث لـ: <strong className="text-royal-gold font-mono">{storeSearchQuery}</strong>
                      </p>
                    )}
                  </div>

                  {/* Filter and render items */}
                  {(() => {
                    const queryClean = storeSearchQuery.toLowerCase().trim();
                    const filteredItems = inventory.filter(i => 
                      i.stock > 0 && (
                        !queryClean ||
                        (i.name || '').toLowerCase().includes(queryClean) ||
                        (i.category || '').toLowerCase().includes(queryClean) ||
                        (i.compatibilityList && i.compatibilityList.some(comp => comp.toLowerCase().includes(queryClean)))
                      )
                    );

                    return (
                      <>
                        {/* Global Inventory / Latest Products Section */}
                        <section className="space-y-6">
                          <div className="flex items-center justify-between">
                            <h3 className="text-xl font-black text-white flex items-center gap-3">
                              <div className="p-2 bg-royal-gold/10 rounded-xl text-royal-gold"><Package size={20} /></div>
                              أحدث المنتجات المتوفرة
                            </h3>
                          </div>
                          
                          <div className="flex gap-4 overflow-x-auto pb-6 no-scrollbar">
                            {filteredItems.slice(0, 10).map((item, idx) => (
                              <div 
                                key={`${item.id}-latest-${idx}`}
                                className="min-w-[170px] max-w-[170px] bg-[#171d26] rounded-2xl border border-[#d4af37]/25 p-3 flex flex-col justify-between max-h-[340px] overflow-hidden shadow-md"
                              >
                                <div>
                                  <div className="w-full h-24 bg-deep-navy rounded-lg overflow-hidden border border-white/10 flex items-center justify-center mb-1">
                                    {item.photo ? (
                                      <JamFastProductImage imageUrl={item.photo} altName={item.name} className="max-h-full max-w-full object-contain" />
                                    ) : (
                                      <div className="w-full h-full flex items-center justify-center text-gray-700">
                                        <ShoppingBasket size={18} />
                                      </div>
                                    )}
                                  </div>
                                  <div className="space-y-0.5 mt-1 text-right">
                                    <p className="text-[8px] font-bold text-royal-gold truncate">{item.category}</p>
                                    <h4 className="text-xs font-bold text-white truncate">{item.name}</h4>
                                    <p className="text-xs font-bold text-white">{(item.price || 0).toLocaleString()} <small className="text-[8px]">ر.ي</small></p>
                                  </div>
                                </div>

                                <button 
                                  onClick={() => {
                                    const mockOffer: PromoOffer = {
                                      id: 'item_' + item.id,
                                      ownerId: shopProfile?.id || '',
                                      itemId: item.id,
                                      itemName: item.name,
                                      originalPrice: item.price,
                                      promoPrice: item.price,
                                      description: item.name + ' - منتج متوفر حالياً',
                                      occasion: 'متوفر حديثاً',
                                      status: 'active',
                                      createdAt: Timestamp.now(),
                                      startTime: Timestamp.now(),
                                      endTime: Timestamp.now()
                                    };
                                    setBookingItem(mockOffer);
                                    setIsBookingModalOpen(true);
                                    setBookingStep('info');
                                  }}
                                  className="w-full mt-2 py-1.5 bg-white/5 hover:bg-royal-gold hover:text-deep-navy rounded-lg text-[9px] font-bold transition-all border border-white/10 text-center"
                                >
                                  احجز الآن
                                </button>
                              </div>
                            ))}
                          </div>
                        </section>

                        {/* Promoted and Published Products (Always Visible) */}
                        {inventory && inventory.some(i => i.status === 'published_in_market' || i.isPromoted || i.isPublished) && (
                          <section className="space-y-6">
                            <div className="flex items-center justify-between">
                              <h3 className="text-xl font-black text-[#d4af37] flex items-center gap-3">
                                <div className="p-2 bg-[#d4af37]/10 rounded-xl text-[#d4af37]"><Sparkles size={20} /></div>
                                المنتجات المروجة والمنشورة لكم 📣
                              </h3>
                            </div>
                            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 p-2">
                              {inventory.filter(i => i.status === 'published_in_market' || i.isPromoted || i.isPublished).map((item, idx) => (
                                <div key={`${item.id}-promoted-${idx}`} className={`p-3 rounded-2xl flex flex-col justify-between max-h-[460px] overflow-hidden ${showLegacyUIBorders ? 'bg-[#171d26] border border-[#d4af37]/45 shadow-md shadow-[#d4af37]/5' : 'bg-[#111622]/80 border border-white/5 shadow-none'}`}>
                                  <div>
                                    <div className="w-full h-28 md:h-36 bg-slate-950/40 rounded-lg p-1.5 overflow-hidden border border-white/5 flex items-center justify-center mb-1">
                                      {item.photo ? (
                                        <JamFastProductImage imageUrl={item.photo} altName={item.name} className="max-h-full max-w-full object-contain" />
                                      ) : (
                                        <div className="w-full h-full flex items-center justify-center text-gray-750">
                                          <ShoppingBasket size={18} />
                                        </div>
                                      )}
                                    </div>
                                    <span className="inline-block px-2 py-0.5 rounded bg-[#d4af37]/10 text-[#d4af37] text-[8px] font-black font-sans mb-1">منشور ومروج 📢</span>
                                    <h4 className="text-sm font-bold text-white mt-1 truncate">{item.name}</h4>
                                  </div>

                                  <div className="flex items-center justify-between mt-2 pt-1">
                                    <span className="text-xs md:text-sm font-bold text-royal-gold">{(item.price || 0).toLocaleString()} YER</span>
                                    <button 
                                      onClick={() => {
                                        const mockOffer: PromoOffer = {
                                          id: 'item_' + item.id,
                                          ownerId: shopProfile?.id || '',
                                          itemId: item.id,
                                          itemName: item.name,
                                          originalPrice: item.price,
                                          promoPrice: item.price,
                                          description: item.name,
                                          occasion: 'منتج مروج ومنشور',
                                          status: 'active',
                                          createdAt: Timestamp.now(),
                                          startTime: Timestamp.now(),
                                          endTime: Timestamp.now()
                                        };
                                        setBookingItem(mockOffer);
                                        setIsBookingModalOpen(true);
                                        setBookingStep('info');
                                      }}
                                      className="p-1.5 bg-royal-gold/10 text-royal-gold rounded-lg hover:bg-royal-gold hover:text-deep-navy transition-all"
                                    >
                                      <Plus size={12} />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </section>
                        )}

                        {/* General Inventory logic if autoExposeInventory is true */}
                        {shopProfile?.autoExposeInventory && (
                          <section className="space-y-6">
                            <div className="flex items-center justify-between">
                              <h3 className="text-xl font-black text-white flex items-center gap-3">
                                <div className="p-2 bg-royal-gold/10 rounded-xl text-royal-gold"><ShoppingBasket size={20} /></div>
                                المخزن الشامل
                              </h3>
                            </div>
                            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 p-2">
                              {filteredItems.map((item, idx) => (
                                <div key={`${item.id}-all-${idx}`} className={`p-3 rounded-2xl flex flex-col justify-between max-h-[460px] overflow-hidden ${showLegacyUIBorders ? 'bg-[#171d26] border border-[#d4af37]/25 shadow-md' : 'bg-[#111622]/50 border border-white/5 shadow-none'}`}>
                                  <div>
                                    <div className="w-full h-28 md:h-36 bg-slate-950/40 rounded-lg p-1.5 overflow-hidden border border-white/5 flex items-center justify-center mb-1">
                                      {item.photo ? (
                                        <JamFastProductImage imageUrl={item.photo} altName={item.name} className="max-h-full max-w-full object-contain" />
                                      ) : (
                                        <div className="w-full h-full flex items-center justify-center text-gray-750">
                                          <ShoppingBasket size={18} />
                                        </div>
                                      )}
                                    </div>
                                    <h4 className="text-sm font-bold text-white mt-1 truncate">{item.name}</h4>
                                  </div>

                                  <div className="flex items-center justify-between mt-2 pt-1">
                                    <span className="text-xs md:text-sm font-bold text-royal-gold">{(item.price || 0).toLocaleString()} YER</span>
                                    <button 
                                      onClick={() => {
                                        const mockOffer: PromoOffer = {
                                          id: 'item_' + item.id,
                                          ownerId: shopProfile?.id || '',
                                          itemId: item.id,
                                          itemName: item.name,
                                          originalPrice: item.price,
                                          promoPrice: item.price,
                                          description: item.name,
                                          occasion: 'منتج في المخزن',
                                          status: 'active',
                                          createdAt: Timestamp.now(),
                                          startTime: Timestamp.now(),
                                          endTime: Timestamp.now()
                                        };
                                        setBookingItem(mockOffer);
                                        setIsBookingModalOpen(true);
                                        setBookingStep('info');
                                      }}
                                      className="p-1.5 bg-royal-gold/10 text-royal-gold rounded-lg hover:bg-royal-gold hover:text-deep-navy transition-all"
                                    >
                                      <Plus size={12} />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </section>
                        )}
                      </>
                    );
                  })()}

                  {/* Active Offers */}
                  <section className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-black text-white flex items-center gap-3">
                        <div className="p-2 bg-royal-gold/10 rounded-xl text-royal-gold"><Gift size={20} /></div>
                        عروض اليوم الحصرية
                      </h3>
                    </div>
                    
                    <div className="grid grid-cols-1 gap-6">
                      {activeOffers.map((offer, idx) => (
                        <motion.div 
                          key={`${offer.id}-${idx}`}
                          className={`p-6 space-y-6 relative group overflow-hidden ${showLegacyUIBorders ? 'bg-[#171d26] border border-[#d4af37]/25 rounded-[2.5rem] shadow-2xl' : 'bg-[#111622]/50 border border-white/5 rounded-2xl shadow-none'}`}
                        >
                          {showLegacyUIBorders && <div className="absolute top-0 left-0 w-32 h-32 bg-royal-gold/5 rounded-full -translate-x-1/2 -translate-y-1/2 blur-2xl group-hover:bg-royal-gold/10 transition-all" />}
                          
                          <div className="flex gap-6 items-start">
                            <div className="w-32 h-32 bg-deep-navy rounded-[2rem] overflow-hidden border border-white/10 flex-shrink-0">
                              {offer.image ? (
                                <img src={offer.image} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-gray-700">
                                   <ShoppingBasket size={48} />
                                </div>
                              )}
                            </div>
                            <div className="flex-1 space-y-2 pt-2">
                              <span className="bg-royal-gold/10 text-royal-gold text-[8px] font-black px-2 py-0.5 rounded uppercase tracking-tighter">{offer.occasion}</span>
                              <h4 className="text-lg font-black text-white">{offer.itemName}</h4>
                              <p className="text-[10px] font-bold text-gray-500 leading-relaxed text-right line-clamp-2">{offer.description}</p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between pt-4 border-t border-white/5">
                             <div className="flex flex-col text-right">
                                <span className="text-[10px] text-gray-500 line-through font-bold">{(offer.originalPrice || 0).toLocaleString()} ر.ي</span>
                                <span className="text-2xl font-black text-royal-gold tabular-nums">{(offer.promoPrice || 0).toLocaleString()} <small className="text-[10px] font-bold uppercase">ر.ي</small></span>
                             </div>
                             <button 
                                onClick={() => {
                                  setBookingItem(offer);
                                  setIsBookingModalOpen(true);
                                  setBookingStep('info');
                                }}
                                className="bg-royal-gold text-deep-navy h-14 px-8 rounded-2xl font-black hover:bg-gold-glow transition-all flex items-center gap-2 shadow-lg active:scale-95"
                             >
                                <ShoppingBasket size={20} />
                                حجز فوري
                             </button>
                          </div>
                        </motion.div>
                      ))}
                      {activeOffers.length === 0 && (
                        <div className="p-16 text-center bg-white/5 rounded-[3rem] border-2 border-dashed border-white/5 space-y-4">
                            <ShoppingBasket size={48} className="mx-auto text-gray-800" />
                            <p className="text-gray-500 font-bold">لا يوجد عروض نشطة حالياً.. تفحص المزادات!</p>
                        </div>
                      )}
                    </div>
                  </section>
                </div>
              )}

              {activeTab === 'maintenance' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xl font-black text-white flex items-center gap-3">
                      <div className="p-2 bg-royal-gold/10 rounded-xl text-royal-gold"><Wrench size={20} /></div>
                      طلبات الصيانة الخاصة بك
                    </h3>
                  </div>

                  {/* Offline Active Devices Reminder (حتى لو كان الزبون أوفلاين) */}
                  {!isOnline && (
                    <motion.div 
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-5 bg-amber-500/10 border border-amber-500/30 rounded-[2rem] space-y-3"
                    >
                      <div className="flex items-center gap-3 text-amber-400">
                        <AlertTriangle className="animate-pulse shrink-0" size={24} />
                        <div>
                          <h4 className="font-black text-sm text-white">تنبيه صيانة أوفلاين (غير متصل بالشبكة)</h4>
                          <p className="text-[11px] text-zinc-400">يمكنك مراجعة أجهزتك واستلامها من المحل حتى بدون إنترنت.</p>
                        </div>
                      </div>
                      {(() => {
                        try {
                          const cached = localStorage.getItem('jam_cached_maintenance');
                          if (cached) {
                            const list = JSON.parse(cached) as any[];
                            const readyList = list.filter(item => 
                              item.status === 'ready' || 
                              item.status === 'Ready' || 
                              item.status === 'completed'
                            );
                            if (readyList.length > 0) {
                              return (
                                <div className="p-3 bg-black/30 rounded-xl space-y-2 border border-amber-500/10 mt-2">
                                  <p className="text-xs font-bold text-amber-300">⚠️ الأجهزة التالية جاهزة تماماً وتنتظرك لاستلامها:</p>
                                  <ul className="list-disc list-inside text-[11px] font-bold text-zinc-300 space-y-1">
                                    {readyList.map((d, i) => (
                                      <li key={i}>
                                        {d.deviceModel || d.deviceName || d.deviceType || 'هاتفك'} - <span className="text-green-400">جاهز للاستلام</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              );
                            }
                          }
                        } catch (e) {}
                        return null;
                      })()}
                    </motion.div>
                  )}

                  {/* System Notifications Authorization Banner (صلاحيات إشعارات فوق التطبيقات الأخرى) */}
                  <div className="p-6 bg-[#171d26] border border-[#d4af37]/20 rounded-[2.5rem] flex flex-col md:flex-row items-stretch md:items-center justify-between gap-5 shadow-[0_4px_30px_rgba(0,0,0,0.2)]">
                    <div className="flex items-start gap-4 text-right">
                      <div className="w-14 h-14 bg-[#d4af37]/10 border border-[#d4af37]/30 rounded-[1.25rem] flex items-center justify-center text-[#d4af37] shrink-0 relative">
                        <Bell size={26} className={(!overlayPermissionGranted || notificationPermission === 'default') ? "animate-bounce" : ""} />
                        <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-royal-gold rounded-full border-2 border-[#171d26] animate-ping" />
                        <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-royal-gold rounded-full border-2 border-[#171d26]" />
                      </div>
                      <div>
                        <h4 className="font-black text-white text-base">منظومة الإشعارات والظهور فوق التطبيقات (APK)</h4>
                        <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
                          تفعيل هذا الخيار يمنح التطبيق صلاحية الظهور كأيقونة عائمة ونافذة منبثقة (Overlay Draw) وصلاحيات الإشعارات الصوتية لتنبيهك بحالة الصيانة فوراً حتى لو كان التطبيق مغلقاً.
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0">
                      {overlayPermissionGranted ? (
                        <div className="w-full sm:w-auto px-4 py-2.5 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center justify-center gap-2 text-emerald-400 font-black text-xs">
                          <Check size={14} />
                          <span>صلاحية النظام مفعلة بنجاح</span>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setShowAndroidOverlayModal(true);
                          }}
                          className="w-full sm:w-auto px-5 py-2.5 bg-royal-gold text-deep-navy font-black text-xs rounded-xl hover:bg-gold-glow transition-all shadow-md active:scale-95 whitespace-nowrap cursor-pointer flex items-center justify-center gap-2"
                        >
                          <span>منح صلاحية الظهور والاشعارات الآن</span>
                        </button>
                      )}
                    </div>
                  </div>
                  
                  <div className="space-y-4">
                    {maintenanceOrders
                      .filter(order => {
                        // Strict Data Isolation (Diamond Isolation Protocol)
                        if (shopProfile?.id !== 'demo_store') {
                          const currentUserId = currentLead?.id || '';
                          if (!currentLead || (order.customerPhone !== currentLead.phone && order.customerId !== currentUserId)) {
                            return false;
                          }
                        }
                        
                        // Time-To-Live (TTL) Logic: Hide any phone exactly 30 days after its status is "Received" (تم الاستلام / received) or delivered
                        if (order.status === 'Received' || order.status === 'received' || order.status === 'delivered') {
                          const updateTime = order.updatedAt?.toDate ? order.updatedAt.toDate().getTime() :
                                             order.updatedAt?.seconds ? order.updatedAt.seconds * 1000 :
                                             order.updatedAt ? new Date(order.updatedAt).getTime() :
                                             order.deliveredAt?.toDate ? order.deliveredAt.toDate().getTime() :
                                             order.deliveredAt?.seconds ? order.deliveredAt.seconds * 1000 :
                                             order.createdAt?.toDate ? order.createdAt.toDate().getTime() :
                                             order.createdAt?.seconds ? order.createdAt.seconds * 1000 : null;
                                                
                          if (updateTime) {
                            const ageMs = Date.now() - updateTime;
                            const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
                            if (ageMs > thirtyDaysMs) return false;
                          }
                        }
                        return true;
                      })
                      .map((order, idx) => (
                      <motion.div 
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        key={`${order.id}-${idx}`}
                        className={`p-6 space-y-4 relative overflow-hidden group ${showLegacyUIBorders ? 'bg-[#171d26] border border-[#d4af37]/25 rounded-[2.5rem]' : 'bg-[#111622]/50 border border-white/5 rounded-2xl'}`}
                      >
                        <div className="flex items-center justify-between">
                           <div className="flex items-center gap-3">
                              <div className={`w-12 h-12 bg-deep-navy rounded-2xl flex items-center justify-center border transition-colors ${showLegacyUIBorders ? 'border-white/10 group-hover:border-royal-gold/30' : 'border-white/5'}`}>
                                <Smartphone className={gTextColorRoyalGold} size={24} />
                              </div>
                              <div>
                                <h4 className="font-black text-white">{order.deviceModel}</h4>
                                <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">{order.deviceBrand}</p>
                              </div>
                           </div>
                           <div className={`px-4 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-widest ${
                              order.status === 'ready' ? 'bg-success/20 text-success' :
                              order.status === 'delivered' ? 'bg-royal-gold/20 text-royal-gold' :
                              order.status === 'working' ? 'bg-blue-500/20 text-blue-500' :
                              order.status === 'failed' ? 'bg-red-500/20 text-red-500' :
                              'bg-gray-500/20 text-gray-400'
                           }`}>
                              {order.status === 'ready' ? 'جاهز للاستلام' :
                               order.status === 'delivered' ? 'تم التسليم' :
                               order.status === 'working' ? 'قيد الصيانة' :
                               order.status === 'failed' ? 'فشل الإصلاح' :
                               'بانتظار الفحص'}
                           </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                           <div className="p-3 bg-white/5 rounded-2xl border border-white/5">
                              <span className="block text-[8px] font-black text-gray-500 uppercase tracking-widest mb-1">المشكلة</span>
                              <p className="text-xs font-bold text-white leading-relaxed">{order.issue}</p>
                           </div>
                           <div className="p-3 bg-white/5 rounded-2xl border border-white/5">
                              <span className="block text-[8px] font-black text-gray-500 uppercase tracking-widest mb-1">التكلفة</span>
                              <div className="flex items-center gap-1">
                                 <span className="text-sm font-black text-royal-gold">{(order.cost || 0).toLocaleString()}</span>
                                 <span className="text-[8px] text-gray-500">ر.ي</span>
                              </div>
                           </div>
                        </div>

                        {order.status === 'ready' && (
                          <div className="bg-success/10 p-4 rounded-2xl border border-success/20 flex items-center gap-3">
                             <CheckCircle2 className="text-success shrink-0" size={20} />
                             <p className="text-xs font-bold text-success leading-relaxed">
                               جهازك جاهز للاستلام! يمكنك زيارتنا الآن لاستلامه. المبلغ المتبقي: {((order.cost || 0) - (order.advancePayment || 0)).toLocaleString()} ر.ي
                             </p>
                          </div>
                        )}

                        {order.status === 'awaiting_response' && (
                          <div className="bg-orange-500/10 p-4 rounded-2xl border border-orange-500/20 flex items-center gap-3">
                             <AlertTriangle className="text-orange-500 shrink-0" size={20} />
                             <p className="text-xs font-bold text-orange-500 leading-relaxed">
                               بانتظار ردك للموافقة على عملية الإصلاح. التكلفة المتوقعة: {order.cost} ر.ي
                             </p>
                          </div>
                        )}

                        <div className="flex items-center gap-2">
                           <div className="flex-1 h-1.5 bg-deep-navy rounded-full overflow-hidden">
                              <motion.div 
                                initial={{ width: 0 }}
                                animate={{ width: 
                                  order.status === 'delivered' ? '100%' :
                                  order.status === 'ready' ? '80%' :
                                  order.status === 'working' ? '50%' :
                                  '20%'
                                }}
                                className={`h-full ${order.status === 'failed' ? 'bg-red-500' : 'bg-royal-gold'}`} 
                              />
                           </div>
                           <span className="text-[8px] font-black text-gray-500 uppercase tracking-widest">Progress</span>
                        </div>
                      </motion.div>
                    ))}

                    {maintenanceOrders.length === 0 && (
                      <div className="p-20 text-center bg-white/5 rounded-[3rem] border-2 border-dashed border-white/5 space-y-4">
                          <Package size={48} className="mx-auto text-gray-800" />
                          <p className="text-gray-500 font-bold">لم نجد أي طلبات صيانة مسجلة بهذا الرقم في هذا المتجر.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'doctor' && (
                <PhoneDoctor lead={currentLead} ownerId={shopProfile?.id || ''} inventory={inventory} tips={phoneTips} />
              )}

              {activeTab === 'games' && (
                <div className="space-y-6">
                  {/* Games Switcher Tab */}
                  <div className="flex bg-slate-900/60 p-1.5 rounded-2xl border border-white/5 gap-2" dir="rtl">
                    <button 
                      onClick={() => setActiveGameTab('circuit')} 
                      className={`flex-1 py-3 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        activeGameTab === 'circuit' 
                          ? 'bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 shadow-[0_4px_15px_rgba(6,182,212,0.3)]' 
                          : 'text-gray-400 hover:text-white bg-transparent hover:bg-white/5'
                      }`}
                    >
                      ⚡ لعبة توصيل الدوائر (50 مستوى)
                    </button>
                    <button 
                      onClick={() => setActiveGameTab('vault')} 
                      className={`flex-1 py-3 text-xs font-black rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                        activeGameTab === 'vault' 
                          ? 'bg-gradient-to-r from-royal-gold to-yellow-500 text-slate-950 shadow-[0_4px_15px_rgba(212,175,55,0.3)]' 
                          : 'text-gray-400 hover:text-white bg-transparent hover:bg-white/5'
                      }`}
                    >
                      🔐 لعبة الخزن والأرقام السرية
                    </button>
                  </div>

                  {activeGameTab === 'circuit' ? (
                    <CircuitGame />
                  ) : (
                    <TheGoldenVault currentLead={currentLead} shopProfile={shopProfile} customerProfile={currentLead} />
                  )}
                </div>
              )}

              {activeTab === 'rewards' && (
                <div className="space-y-10">
                   <div className="text-right space-y-4">
                      <div className={`inline-block px-4 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${showLegacyUIBorders ? 'bg-royal-gold/10 border border-royal-gold/30 text-royal-gold' : 'bg-white/5 border border-white/10 text-amber-400'}`}>
                        Loyalty Program
                      </div>
                      <h3 className="text-3xl font-black text-white">متجر الهدايا والمكافآت</h3>
                      <p className="text-sm font-bold text-gray-500 leading-relaxed">استبدل نقاطك الملكية بهدايا وخصومات حصرية من {shopProfile?.shopName || 'المتجر'}.</p>
                   </div>
                   
                   {/* Points Progress */}
                   <div className={`p-8 relative overflow-hidden group ${showLegacyUIBorders ? 'bg-[#002244]/50 rounded-[3rem] border-2 border-royal-gold/20 shadow-2xl' : 'bg-[#111622]/50 rounded-2xl border border-white/5 shadow-none'}`}>
                      {showLegacyUIBorders && <div className="absolute top-0 right-0 w-32 h-32 bg-royal-gold/5 rounded-full blur-3xl" />}
                      <div className="flex items-center justify-between mb-6">
                        <div className="space-y-1">
                           <span className="text-4xl font-black text-royal-gold">{(currentLead?.points || 0).toLocaleString()}</span>
                           <span className="text-[10px] text-gray-400 font-bold block uppercase tracking-tighter">نقطة متاحة</span>
                        </div>
                        <div className={`w-16 h-16 bg-deep-navy rounded-2xl flex items-center justify-center border ${showLegacyUIBorders ? 'text-royal-gold border-royal-gold/30 shadow-lg' : 'text-amber-400 border-white/5 shadow-none'}`}>
                           <Trophy size={32} />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="flex justify-between text-[10px] font-black uppercase tracking-widest text-gray-500">
                           <span>{(currentLead?.points || 0) >= 1000 ? 'VIP Status Achieved' : 'المستوى التالي: VIP'}</span>
                           <span>{Math.min(100, Math.floor(((currentLead?.points || 0) / 1000) * 100))}%</span>
                        </div>
                        <div className="h-3 bg-deep-navy rounded-full overflow-hidden border border-white/5">
                           <motion.div 
                             initial={{ width: 0 }}
                             animate={{ width: `${Math.min(100, Math.floor(((currentLead?.points || 0) / 1000) * 100))}%` }}
                             className="h-full bg-gradient-to-r from-royal-gold to-gold-glow shadow-[0_0_15px_#D4AF37]"
                           />
                        </div>
                      </div>
                   </div>

                   {currentLead?.phone && shopProfile?.id && (
                     <div className="my-10">
                       <DailyFortuneGame storeId={shopProfile.id} customerPhone={currentLead.phone} />
                     </div>
                   )}

                   <ReferralSystem lead={currentLead} ownerId={shopProfile?.id || ''} shopName={shopProfile?.shopName || 'المتجر'} />

                   {/* Referral Redemption */}
                   <div className={`p-6 space-y-4 ${showLegacyUIBorders ? 'bg-[#171d26] border border-[#d4af37]/25 rounded-[2.5rem]' : 'bg-[#111622]/50 border border-white/5 rounded-2xl'}`}>
                      <div className="flex items-center gap-3">
                        <Gift className={showLegacyUIBorders ? 'text-royal-gold' : 'text-amber-400'} size={20} />
                        <h4 className="text-sm font-black text-white">هل لديك كود دعوة من صديق؟</h4>
                      </div>
                      <div className="flex gap-2">
                        <input 
                          type="text"
                          placeholder="أدخل كود الخصم هنا"
                          className={`flex-1 bg-[#0d1013] text-xs font-bold text-white outline-none uppercase placeholder-[#718096] ${showLegacyUIBorders ? 'border border-[#d4af37]/35 rounded-2xl px-4 py-3 focus:border-[#d4af37] transition-all' : 'border border-white/10 focus:border-amber-500 rounded-xl px-4 py-2.5'}`}
                          id="referralCodeInput"
                        />
                        <button 
                          onClick={async () => {
                            const input = document.getElementById('referralCodeInput') as HTMLInputElement;
                            const code = input.value.trim();
                            if(!code) return;
                            try {
                              const discount = await smartCommerceService.redeemReferral(shopProfile?.id || '', currentLead?.phone || phone, code);
                              alert(`مبروك! تم تفعيل كود الخصم بقيمة ${discount} ر.ي وربح صديقك 1000 نقطة!`);
                              input.value = '';
                            } catch (err: any) {
                              alert(err.message);
                            }
                          }}
                          className="bg-royal-gold text-deep-navy px-6 py-3 rounded-2xl font-black text-xs active:scale-95 transition-all"
                        >
                          تفعيل
                        </button>
                      </div>
                   </div>

                   {/* Quick Tasks */}
                   <section className="space-y-5">
                      <h3 className="text-lg font-black text-white flex items-center gap-3">
                        <div className="p-1.5 bg-royal-gold/10 rounded-lg text-royal-gold"><Award size={18} /></div>
                        مهام سريعة للربح
                      </h3>
                      <div className="grid gap-3">
                        {activeQuizzes.filter(quiz => !attemptedQuizIds.includes(quiz.id)).length === 0 ? (
                          <div className="text-center p-6 bg-white/5 border border-dashed border-white/10 rounded-[2rem] text-gray-400 font-bold">
                            لا توجد مسابقات جديدة متاحة حالياً. انتظر المسابقات القادمة!
                          </div>
                        ) : (
                          activeQuizzes.filter(quiz => !attemptedQuizIds.includes(quiz.id)).map(quiz => (
                            <button 
                              key={quiz.id}
                              onClick={() => setActiveQuiz(quiz)}
                              className="flex items-center gap-4 p-5 bg-[#171d26] border border-[#d4af37]/20 rounded-[2rem] hover:border-[#d4af37] transition-all text-right group"
                            >
                              <div className="w-12 h-12 bg-deep-navy border border-white/10 rounded-xl flex items-center justify-center group-hover:bg-royal-gold/20 transition-colors shrink-0">
                                <Trophy className="text-royal-gold" size={24} />
                              </div>
                              <div className="flex-1 min-w-0">
                                <h4 className="font-black text-white text-sm truncate mb-1">{quiz.question}</h4>
                                <div className="flex items-center gap-2">
                                  <Zap size={10} className="text-royal-gold" />
                                  <span className="text-[9px] font-black text-royal-gold uppercase">+ {quiz.points} نقطة</span>
                                </div>
                              </div>
                            </button>
                          ))
                        )}
                      </div>
                   </section>
                </div>
              )}

              {activeTab === 'auction' && (
                <LiveAuction lead={currentLead} ownerId="global" />
              )}

              {activeTab === 'chat' && (
                <CustomerChat lead={currentLead} shopProfile={shopProfile} />
              )}

              {activeTab === 'feedback' && (
                <ComplaintsCenter lead={currentLead} ownerId={shopProfile?.id || ''} />
              )}

              {activeTab === 'quiz' && (
                <div className="space-y-6" dir="rtl">
                  <div className="bg-[#002244]/40 p-6 rounded-3xl border border-royal-gold/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                      <h2 className="text-xl font-black text-white flex items-center gap-2">
                        <span className="p-2 bg-gradient-to-br from-purple-500 to-amber-500 rounded-xl text-white shadow-lg">
                          <Gamepad2 size={18} />
                        </span>
                        المسابقات الملكية وتحديات النقاط 🎮
                      </h2>
                      <p className="text-xs text-gray-400 font-bold mt-1">
                        شارك في التحديات والأسئلة اليومية لكسب نقاط ولاء وهدايا فورية من {shopProfile?.shopName || 'المتجر'}.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 bg-white/5 px-4 py-2 rounded-2xl border border-white/10">
                      <Trophy size={16} className="text-royal-gold" />
                      <span className="text-xs font-black text-white">رصيدك: {(currentLead?.points || 0).toLocaleString()} نقطة</span>
                    </div>
                  </div>

                  {/* Quizzes Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {activeQuizzes.filter(quiz => !attemptedQuizIds.includes(quiz.id)).length === 0 ? (
                      <div className="col-span-2 p-10 bg-white/5 rounded-3xl border border-white/5 text-center space-y-3">
                        <Trophy size={48} className="mx-auto text-royal-gold/40 animate-pulse" />
                        <h4 className="text-white font-black text-base">لا توجد مسابقات جديدة حالياً</h4>
                        <p className="text-xs text-gray-400 font-bold">تابعنا باستمرار، يتم إضافة أسئلة ومسابقات وجوائز بشكل دوري!</p>
                      </div>
                    ) : (
                      activeQuizzes.filter(quiz => !attemptedQuizIds.includes(quiz.id)).map(quiz => (
                        <div 
                          key={quiz.id}
                          className="p-6 bg-gradient-to-br from-[#0d1627] to-[#040914] border border-royal-gold/25 rounded-3xl space-y-4 hover:border-royal-gold/60 transition-all text-right shadow-lg"
                        >
                          <div className="flex items-center justify-between">
                            <span className="px-3 py-1 bg-royal-gold/20 text-royal-gold rounded-full text-[10px] font-black border border-royal-gold/30">
                              + {quiz.points} نقطة
                            </span>
                            <span className="text-xs font-bold text-gray-400">سؤال تفاعلي</span>
                          </div>
                          <h4 className="font-black text-white text-base leading-relaxed">{quiz.question}</h4>
                          <button
                            onClick={() => setActiveQuiz(quiz)}
                            className="w-full py-3 bg-royal-gold text-deep-navy font-black text-xs rounded-xl hover:bg-gold-glow transition-all flex items-center justify-center gap-2 cursor-pointer shadow-md"
                          >
                            <span>بدء الإجابة الآن</span>
                            <Zap size={14} />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'invite' && (
                <div className="space-y-6" dir="rtl">
                  <div className="bg-[#002244]/40 p-6 rounded-3xl border border-royal-gold/30 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div>
                      <h2 className="text-xl font-black text-white flex items-center gap-2">
                        <span className="p-2 bg-gradient-to-br from-teal-500 to-emerald-500 rounded-xl text-white shadow-lg">
                          <Share2 size={18} />
                        </span>
                        دعوة الأصدقاء واكسب نقاط 🤝
                      </h2>
                      <p className="text-xs text-gray-400 font-bold mt-1">
                        شارك رابط المتجر مع أصدقائك واحصل على نقاط ولاء ومكافآت فورية عند كل تسجيل أو زيارة.
                      </p>
                    </div>
                  </div>

                  <div className="p-8 bg-gradient-to-br from-[#0d1627] to-[#040914] border border-royal-gold/30 rounded-3xl space-y-6 text-center shadow-xl">
                    <div className="w-20 h-20 bg-royal-gold/10 rounded-full flex items-center justify-center mx-auto text-royal-gold border border-royal-gold/30 shadow-[0_0_30px_rgba(212,175,55,0.2)]">
                      <Share2 size={36} />
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-2xl font-black text-white">رمز الدعوة الملكي الخاص بك</h3>
                      <p className="text-xs text-gray-400 font-bold max-w-md mx-auto leading-relaxed">
                        شارك كود الدعوة هذا مع عائلتك وأصدقائك ليتم تسجيلهم تحت عضويتك وتحصل على مكافآت قيمة!
                      </p>
                    </div>

                    <div className="p-4 bg-white/5 rounded-2xl border border-royal-gold/40 flex items-center justify-between max-w-md mx-auto">
                      <span className="font-mono text-xl font-black text-royal-gold tracking-widest">
                        VIP-{currentLead?.phone?.slice(-4) || '7777'}
                      </span>
                      <button
                        onClick={() => {
                          const inviteCode = `VIP-${currentLead?.phone?.slice(-4) || '7777'}`;
                          navigator.clipboard.writeText(inviteCode);
                          alert('تم نسخ رمز الدعوة بنجاح!');
                        }}
                        className="px-4 py-2 bg-royal-gold text-deep-navy font-black text-xs rounded-xl hover:bg-gold-glow transition-all"
                      >
                        نسخ الكود
                      </button>
                    </div>

                    <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
                      <button
                        onClick={() => {
                          const shareText = `ادعوك لزيارة المتجر الملكي لـ ${shopProfile?.shopName || 'المتجر'}! استخدم كود الدعوة الخاص بي: VIP-${currentLead?.phone?.slice(-4) || '7777'} واستمتع بخدمات صيانة وعروض حصرية: ${window.location.origin}`;
                          if (navigator.share) {
                            navigator.share({ title: `بوابة ${shopProfile?.shopName || 'المتجر'}`, text: shareText, url: window.location.origin });
                          } else {
                            navigator.clipboard.writeText(shareText);
                            alert('تم نسخ رابط الدعوة بنجاح!');
                          }
                        }}
                        className="w-full sm:w-auto px-8 py-4 bg-gradient-to-r from-royal-gold to-gold-glow text-deep-navy font-black text-sm rounded-2xl shadow-lg hover:scale-105 transition-all flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Share2 size={16} />
                        <span>مشاركة الرابط عبر الواتساب والتطبيقات</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'reels' && (
                <div className="space-y-6" dir="rtl">
                  {/* Top Premium Reels Header */}
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-slate-900/40 p-6 rounded-3xl border border-white/5">
                    <div>
                      <h2 className="text-xl font-black text-white flex items-center gap-2">
                        <span className="p-2 bg-gradient-to-br from-rose-500 to-amber-500 rounded-xl text-white shadow-lg shadow-rose-500/10">
                          <Video size={18} />
                        </span>
                        العروض الترويجية المصورة (Reels) 🎥
                      </h2>
                      <p className="text-xs text-gray-400 font-bold mt-1">
                        تابع واستكشف آخر العروض المرئية والخصومات والتحديثات الحية المنشورة من قبل المتجر.
                      </p>
                    </div>
                  </div>

                  {/* Reels Player Container */}
                  {promoVideos.length === 0 ? (
                    <div className="h-[460px] border-2 border-dashed border-white/10 rounded-[2.5rem] bg-gradient-to-b from-slate-900/10 via-slate-900/30 to-slate-900/60 flex flex-col items-center justify-center p-8 text-center">
                      <div className="w-16 h-16 bg-white/5 border border-white/10 rounded-2xl flex items-center justify-center text-rose-500 shadow-xl mb-4">
                        <Video size={28} className="animate-pulse" />
                      </div>
                      <h3 className="text-base font-black text-white">لا توجد عروض ترويجية مرئية حالياً</h3>
                      <p className="text-xs text-gray-400 max-w-sm mt-1 font-bold leading-relaxed">
                        لم يقم {shopProfile?.shopName || 'المحل'} بإضافة عروض فيديو حتى الآن. يرجى مراجعة صفحة المتجر لاحقاً لمشاهدة الفيديوهات الجديدة عند نشرها.
                      </p>
                    </div>
                  ) : (
                    <div className="relative bg-black rounded-[2.5rem] border border-white/10 overflow-hidden shadow-2xl flex items-center justify-center mx-auto max-w-md h-[580px]">
                      
                      {/* Video Player Display */}
                      <div className="absolute inset-0 bg-[#020612] flex items-center justify-center z-10 p-4 text-center">
                        {(() => {
                          const activeReel = promoVideos[activeReelIndex];
                          if (!activeReel) return null;
                          const srcUrl = activeReel.videoUrl || activeReel.url || '';

                          if (videoErrors[activeReel.id] || !srcUrl.trim().startsWith('http')) {
                            return (
                              <div className="flex flex-col items-center justify-center p-6 text-center text-white space-y-4">
                                <Video size={40} className="text-amber-500 animate-bounce" />
                                <h3 className="text-xs font-black">تعذر تشغيل العرض كمقطع مرئي مباشر</h3>
                                <p className="text-[10px] text-gray-400 max-w-xs leading-relaxed font-bold">
                                  قد يكون الرابط عبارة عن صفحة ويب أو يحتاج إلى تشغيل خارجي. يمكنك فتح الرابط مباشرة لمشاهدة العرض.
                                </p>
                                <a 
                                  href={srcUrl || '#'} 
                                  target="_blank" 
                                  rel="noopener noreferrer"
                                  className="px-5 py-2.5 bg-gradient-to-r from-rose-500 to-amber-500 hover:from-rose-600 hover:to-amber-600 rounded-xl text-[10px] font-black text-white transition-all shadow-lg cursor-pointer"
                                >
                                  مشاهدة العرض بالخارج 🌐
                                </a>
                              </div>
                            );
                          }

                          const embedding = getEmbeddingUrl(srcUrl);
                          const isIframe = embedding.includes('youtube.com') || embedding.includes('player.vimeo.com');

                          if (isIframe) {
                            return (
                              <iframe 
                                className="w-full h-full pointer-events-auto animate-none"
                                src={embedding} 
                                allow="autoplay; encrypted-media" 
                                allowFullScreen 
                                referrerPolicy="no-referrer"
                                title={activeReel.title}
                              />
                            );
                          } else {
                            // direct mp4 player
                            return (
                              <video 
                                key={srcUrl}
                                src={srcUrl} 
                                className="w-full h-full object-cover animate-none"
                                controls
                                autoPlay
                                loop
                                muted={muted}
                                playsInline
                                onError={() => setVideoErrors(prev => ({ ...prev, [activeReel.id]: true }))}
                              />
                            );
                          }
                        })()}
                      </div>

                      {/* Floating hearts animation overlays */}
                      <div className="absolute inset-0 pointer-events-none z-30">
                        {floatingHearts.map(heart => (
                          <div
                            key={heart.id}
                            className="absolute text-rose-500 text-2xl transition-all duration-1000 ease-out"
                            style={{ 
                              left: heart.x + '%',
                              top: heart.y + '%',
                              transform: 'scale(1.5)',
                              opacity: 0
                            }}
                          >
                            ❤️
                          </div>
                        ))}
                      </div>

                      {/* Volume toggler for raw HTML5 videos only */}
                      {!(promoVideos[activeReelIndex]?.videoUrl || promoVideos[activeReelIndex]?.url || '').includes('youtube.com') && !(promoVideos[activeReelIndex]?.videoUrl || promoVideos[activeReelIndex]?.url || '').includes('vimeo.com') && (
                        <button 
                          onClick={() => setMuted(!muted)}
                          className="absolute top-4 right-4 bg-black/40 hover:bg-black/60 p-2.5 rounded-full text-white transition-all z-20 cursor-pointer"
                        >
                          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                        </button>
                      )}

                      {/* Header Badge */}
                      <div className="absolute top-4 left-4 z-20">
                        <span className="px-3 py-1.5 bg-rose-500/90 text-white text-[9px] font-black tracking-widest uppercase rounded-full shadow-lg flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping"></span>
                          بث حي للعروض 🔴
                        </span>
                      </div>

                      {/* Bottom Description & Profile Info Overlays */}
                      <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black via-black/40 to-transparent p-5 pt-20 text-right text-xs z-20 pointer-events-none">
                        <div className="pointer-events-auto flex flex-col gap-2 max-w-[80%]">
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                            <span className="text-white font-extrabold text-[13px]">
                              {shopProfile?.shopName || shopProfile?.name || 'متجر JAM Pro'}
                            </span>
                          </div>
                          <h4 className="text-amber-100 font-bold text-xs leading-relaxed">
                            {promoVideos[activeReelIndex]?.title}
                          </h4>
                        </div>
                      </div>

                      {/* Sidebar Interaction Buttons */}
                      <div className="absolute right-4 bottom-20 flex flex-col gap-4 z-25 text-center pointer-events-auto">
                        <button
                          onClick={() => handleLikeReel(promoVideos[activeReelIndex].id)}
                          className="w-10 h-10 bg-black/50 hover:bg-black/70 border border-white/10 rounded-full flex items-center justify-center text-white transition active:scale-90"
                        >
                          <Heart size={18} className="text-rose-500 fill-rose-500" />
                        </button>
                        <span className="text-[10px] text-white font-mono font-bold -mt-3.5 bg-black/30 rounded px-1 self-center">
                          {likesCount[promoVideos[activeReelIndex].id] || 0}
                        </span>

                        <button
                          onClick={() => handleShareReel(promoVideos[activeReelIndex])}
                          className="w-10 h-10 bg-black/50 hover:bg-black/70 border border-white/10 rounded-full flex items-center justify-center text-white transition active:scale-90"
                        >
                          <Share2 size={18} className="text-blue-400" />
                        </button>
                        <span className="text-[9px] text-white -mt-3 text-center self-center bg-black/30 px-1 rounded truncate max-w-[60px]">
                          {copiedId === promoVideos[activeReelIndex].id ? 'تم النسخ!' : 'مشاركة'}
                        </span>
                      </div>

                      {/* Navigation controls (Next/Previous) */}
                      <div className="absolute bottom-4 left-4 flex gap-2 z-25 pointer-events-auto">
                        <button
                          disabled={activeReelIndex === 0}
                          onClick={() => setActiveReelIndex(prev => prev - 1)}
                          className="px-3.5 py-1.5 bg-black/60 hover:bg-black/80 border border-white/10 rounded-xl text-white text-[10px] font-black transition disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                        >
                          ▲ السابق
                        </button>
                        <button
                          disabled={activeReelIndex === promoVideos.length - 1}
                          onClick={() => setActiveReelIndex(prev => prev + 1)}
                          className="px-3.5 py-1.5 bg-black/60 hover:bg-black/80 border border-white/10 rounded-xl text-white text-[10px] font-black transition disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                        >
                          التالي ▼
                        </button>
                      </div>

                    </div>
                  )}
                </div>
              )}

              {activeTab === 'local_player' && (
                <div className="space-y-6">
                  {/* Luxury Universal Media Player Hub Card */}
                  <div className="bg-gradient-to-br from-[#0e1626] via-[#131c2e] to-[#0a101d] p-6 sm:p-8 rounded-[2.5rem] border-2 border-[#d4af37]/40 shadow-2xl text-right relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-48 h-48 bg-gradient-to-bl from-amber-500/10 to-transparent rounded-full blur-3xl pointer-events-none" />
                    
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-5 relative z-10">
                      <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-2xl bg-radial from-[#1e293b] to-black border-2 border-[#d4af37] flex items-center justify-center text-[#d4af37] shadow-[0_0_20px_rgba(212,175,55,0.3)] shrink-0">
                          <Music size={30} />
                        </div>
                        <div>
                          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-black mb-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                            مشغل الميديا الشامل الفوري (صوتيات وفيديو)
                          </div>
                          <h3 className="text-xl sm:text-2xl font-black text-white">مشغل الوسائط المتكامل VIP</h3>
                          <p className="text-xs text-gray-300 font-bold mt-1">
                            يدعم كافة الصيغ، قوائم التشغيل، والتشغيل المستمر بالخلفية وستارة إشعارات الجوال وشاشة القفل 📱
                          </p>
                        </div>
                      </div>

                      {/* Primary Open Button */}
                      <button
                        onClick={() => {
                          window.dispatchEvent(new CustomEvent('toggle-jam-media-player', { detail: { open: true } }));
                        }}
                        className="w-full md:w-auto px-8 py-3.5 bg-gradient-to-r from-amber-500 via-[#d4af37] to-amber-600 text-slate-950 font-black text-xs sm:text-sm rounded-2xl flex items-center justify-center gap-2.5 shadow-xl hover:brightness-110 active:scale-95 transition-all cursor-pointer"
                      >
                        <Play size={18} fill="currentColor" />
                        <span>فتح والتحكم بمشغل الميديا الآن 🎵</span>
                      </button>
                    </div>

                    {/* Features Badges */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-6 border-t border-white/10">
                      <div className="p-3 bg-white/5 rounded-xl border border-white/5 text-center">
                        <span className="block text-amber-300 text-xs font-black">🎵 كافة الصيغ</span>
                        <span className="text-[9px] text-gray-400">MP3, MP4, WAV, M4A, FLAC</span>
                      </div>
                      <div className="p-3 bg-white/5 rounded-xl border border-white/5 text-center">
                        <span className="block text-emerald-300 text-xs font-black">🎧 خلفية وشاشة القفل</span>
                        <span className="text-[9px] text-gray-400">تحكم عبر ستارة إشعارات الهاتف</span>
                      </div>
                      <div className="p-3 bg-white/5 rounded-xl border border-white/5 text-center">
                        <span className="block text-sky-300 text-xs font-black">📋 قوائم تشغيل ذكية</span>
                        <span className="text-[9px] text-gray-400">إضافة ملفات متعددة وتكرار وعشوائي</span>
                      </div>
                      <div className="p-3 bg-white/5 rounded-xl border border-white/5 text-center">
                        <span className="block text-purple-300 text-xs font-black">📱 نافذة عائمة مصغرة</span>
                        <span className="text-[9px] text-gray-400">أيقونة أندرويد عائمة فوق الصفحات</span>
                      </div>
                    </div>
                  </div>

                  {/* Embedded MX Player View */}
                  <MXLocalPlayer />
                </div>
              )}

              {activeTab === 'voucher_vault' && (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setActiveTab('home')}
                    className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-black text-white inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ArrowRight size={15} />
                    <span>العودة للرئيسية</span>
                  </button>
                  <ElectronicVoucherArchiveVault
                    appId="store_pro"
                    uid={auth.currentUser?.uid || currentLead?.id || undefined}
                    phone={phone || currentLead?.phone || localStorage.getItem('customerPhone') || ''}
                    ownerDisplayName={currentLead?.name || leadName || 'حساب الزبون'}
                  />
                </div>
              )}

              {activeTab === 'notifications_center' && (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => setActiveTab('home')}
                    className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-black text-white inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ArrowRight size={15} />
                    <span>العودة للرئيسية</span>
                  </button>
                  <FilterableNotificationCenter
                    appId="store_pro"
                    uid={auth.currentUser?.uid || currentLead?.id || undefined}
                    phone={phone || currentLead?.phone || localStorage.getItem('customerPhone') || ''}
                  />
                </div>
              )}

              {activeTab === 'islamic_hub' && (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => requestSafeTabChange('home')}
                    className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-black text-white inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ArrowRight size={15} />
                    <span>العودة للرئيسية</span>
                  </button>
                  <IslamicHubPanel
                    onOpenNotificationSettings={() => requestSafeTabChange('notifications_center')}
                  />
                </div>
              )}

              {activeTab === 'encrypted_chat' && (
                <div className="space-y-4">
                  <button
                    type="button"
                    onClick={() => requestSafeTabChange('home')}
                    className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-black text-white inline-flex items-center gap-2 cursor-pointer"
                  >
                    <ArrowRight size={15} />
                    <span>العودة للرئيسية</span>
                  </button>
                  <EncryptedContactsChatPanel
                    myUid={canonicalCustomerUid}
                    myPhone={canonicalCustomerPhone || phone || currentLead?.phone || localStorage.getItem('customerPhone') || ''}
                    myDisplayName={formatCleanCustomerName(currentLead?.name || leadName || localStorage.getItem('customerName'), 'العميل')}
                  />
                </div>
              )}

              {/* Enhanced Footer Profile Card */}
              <div className="bg-gradient-to-br from-navy-900 via-deep-navy to-navy-900 p-8 rounded-[3.5rem] border-2 border-white/5 text-center space-y-6 shadow-2xl relative overflow-hidden group">
                <div className="absolute top-0 right-0 w-full h-full bg-royal-gold/[0.02] opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="relative">
                    <div className="w-24 h-24 bg-deep-navy rounded-[2.5rem] border-4 border-royal-gold flex items-center justify-center text-4xl font-black text-royal-gold mx-auto shadow-[0_0_40px_rgba(212,175,55,0.3)]">
                        {String(currentLead?.phone || phone || '00').slice(-2)}
                    </div>
                    <div className="absolute -top-1 -right-1 bg-success text-white p-1.5 rounded-xl border-4 border-deep-navy">
                        <CheckCircle2 size={16} />
                    </div>
                </div>
                <div className="space-y-1">
                    <h3 className="text-2xl font-black text-white">
                      {formatCleanCustomerName(currentLead?.name || customerProfile?.name || authUser?.name || leadName, 'العميل')}
                    </h3>
                    <p className="text-royal-gold/60 text-xs font-black tracking-[0.3em] uppercase">Premium Member</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 bg-white/5 rounded-3xl border border-white/10 backdrop-blur-md">
                        <span className="block text-[8px] font-black text-gray-500 uppercase tracking-widest mb-1">الرصيد الحالي</span>
                        <div className="flex items-center justify-center gap-1">
                           <span className="text-2xl font-black text-royal-gold tabular-nums">{(currentLead?.points || 0).toLocaleString()}</span>
                           <span className="text-[10px] text-royal-gold">ن</span>
                        </div>
                    </div>
                    <div className="p-4 bg-white/5 rounded-3xl border border-white/10 backdrop-blur-md">
                        <span className="block text-[8px] font-black text-gray-500 uppercase tracking-widest mb-1">تاريخ الإنضمام</span>
                        <div className="flex items-center justify-center">
                          <span className="text-sm font-black text-white">
                            {currentLead?.createdAt?.toDate && typeof currentLead.createdAt.toDate === 'function' 
                              ? currentLead.createdAt.toDate().toLocaleDateString('ar-YE') 
                              : currentLead?.createdAt?.seconds 
                                ? new Date(currentLead.createdAt.seconds * 1000).toLocaleDateString('ar-YE')
                                : new Date().toLocaleDateString('ar-YE')}
                          </span>
                        </div>
                    </div>
                </div>

                {/* Official Channels Bar in Customer Portal Footer */}
                <div className="pt-4 border-t border-white/10 space-y-2.5" dir="rtl">
                  <span className="text-[11px] font-black text-royal-gold block">
                    🌐 القنوات الرسمية لمنظومة JAM System Pro:
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <a
                      href={officialLinks.telegramChannelUrl || 'https://t.me/jampronet'}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2.5 rounded-2xl bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-sky-300 font-black flex items-center justify-between transition"
                    >
                      <span className="flex items-center gap-1.5"><Send size={13} /> تيليجرام</span>
                      <ExternalLink size={12} />
                    </a>
                    <a
                      href={officialLinks.whatsappChannelUrl || 'https://whatsapp.com/channel/0029VbE4Jzk8KMqgIy0UdM3B'}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2.5 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 font-black flex items-center justify-between transition"
                    >
                      <span className="flex items-center gap-1.5"><MessageSquare size={13} /> واتساب</span>
                      <ExternalLink size={12} />
                    </a>
                    <a
                      href={officialLinks.facebookPageUrl || 'https://www.facebook.com/share/1A56EEyqL6/'}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2.5 rounded-2xl bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 text-blue-300 font-black flex items-center justify-between transition"
                    >
                      <span className="flex items-center gap-1.5"><Globe size={13} /> فيسبوك</span>
                      <ExternalLink size={12} />
                    </a>
                    <a
                      href={officialLinks.youtubeTutorialsUrl || 'https://www.youtube.com/@jamstore-h1c'}
                      target="_blank"
                      rel="noreferrer"
                      className="p-2.5 rounded-2xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 font-black flex items-center justify-between transition"
                    >
                      <span className="flex items-center gap-1.5"><Video size={13} /> يوتيوب</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
                <div className="pt-4 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingExitMode('logout');
                      setIsExitConfirmModalOpen(true);
                    }}
                    className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-red-600/15 hover:bg-red-600/25 border border-red-500/35 text-red-200 hover:text-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <LogOut size={16} />
                    <span>تسجيل الخروج من الحساب</span>
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </main>

      {/* Floating Edge Icon Rail & Expandable Side Navigation Drawer (Auto-closes immediately on page selection) */}
      {authStep === 'dashboard' && (
        <>
          {isCustomerSidebarOpen && (
            <div
              className="fixed inset-0 z-[145] bg-black/55 backdrop-blur-xs transition-opacity"
              onClick={() => setIsCustomerSidebarOpen(false)}
            />
          )}
          <aside
            className={`fixed right-0 top-[calc(4.85rem+env(safe-area-inset-top))] md:top-[calc(3.75rem+env(safe-area-inset-top))] bottom-0 z-[150] bg-gradient-to-b from-[#030914] via-[#091124] to-[#030914] backdrop-blur-3xl border-l border-[#d4af37]/35 shadow-[-8px_0_45px_rgba(0,0,0,0.65)] flex flex-col py-2 gap-1 overflow-y-auto no-scrollbar pr-[env(safe-area-inset-right)] transition-all duration-200 ${
              isCustomerSidebarOpen
                ? 'w-[calc(12.5rem+env(safe-area-inset-right))] sm:w-[calc(14rem+env(safe-area-inset-right))] items-stretch px-2'
                : 'w-[calc(2.65rem+env(safe-area-inset-right))] sm:w-[calc(3rem+env(safe-area-inset-right))] items-center px-1'
            }`}
            dir="rtl"
          >
            {/* Button to Open / Close the Side Navigation Drawer */}
            <button
              type="button"
              onClick={() => setIsCustomerSidebarOpen(prev => !prev)}
              className={`flex items-center justify-center rounded-xl bg-royal-gold/15 hover:bg-royal-gold/25 border border-royal-gold/45 text-[#d4af37] transition-all cursor-pointer shrink-0 mb-1 shadow-sm ${
                isCustomerSidebarOpen ? 'w-full py-2 px-2.5 justify-between' : 'w-8 h-8 sm:w-9 sm:h-9'
              }`}
              title={isCustomerSidebarOpen ? 'إغلاق القائمة الجانبية' : 'فتح القائمة الجانبية'}
            >
              {isCustomerSidebarOpen ? (
                <>
                  <span className="text-[11px] font-black text-royal-gold">أقسام المتجر</span>
                  <PanelRightClose className="w-4 h-4 text-royal-gold shrink-0" />
                </>
              ) : (
                <PanelRightOpen className="w-4 h-4 text-royal-gold shrink-0" />
              )}
            </button>

            <div className="flex flex-col gap-1 w-full pb-[calc(2.5rem+env(safe-area-inset-bottom))]">
              {[
                { id: 'home', label: 'الرئيسية', icon: Zap },
                { id: 'store', label: 'متجر المحل', icon: ShoppingBasket },
                { id: 'auction', label: 'الحراج العام', icon: Gavel },
                { id: 'maintenance', label: 'متجر الصيانة', icon: Wrench },
                { id: 'statement', label: 'كشف حساب', icon: FileText },
                { id: 'voucher_vault', label: 'مركز الوثائق', icon: ShieldCheck },
                { id: 'notifications_center', label: 'مركز الإشعارات', icon: Bell },
                { id: 'islamic_hub', label: 'القرآن والأذكار', icon: BookOpen },
                { id: 'encrypted_chat', label: 'مراسلة جهات الاتصال', icon: MessageSquareLock },
                { id: 'doctor', label: 'طبيب الهاتف', icon: Stethoscope },
                { id: 'local_player', label: 'مشغل الموسيقى', icon: Music },
                { id: 'reels', label: 'عروض الريلز', icon: Video },
                { id: 'rewards', label: 'نقاط الولاء', icon: Trophy },
                { id: 'quiz', label: 'المسابقات', icon: Gamepad2 },
                { id: 'invite', label: 'دعوة الأصدقاء', icon: Share2 },
                { id: 'chat', label: 'المحادثة', icon: MessageSquare },
                { id: 'feedback', label: 'الشكاوى والآراء', icon: AlertCircle },
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  title={tab.label}
                  onClick={() => {
                    // Auto-hide the sidebar immediately when any section is selected
                    setIsCustomerSidebarOpen(false);
                    if (tab.id === 'statement') {
                      handleOpenStatement();
                      return;
                    }
                    requestSafeTabChange(tab.id as any, () => {
                      if (tab.id === 'local_player') {
                        window.dispatchEvent(new CustomEvent('toggle-jam-media-player', { detail: { open: true } }));
                      }
                    });
                  }}
                  className={`w-full flex items-center transition-all cursor-pointer rounded-xl ${
                    isCustomerSidebarOpen
                      ? 'flex-row justify-start gap-2.5 py-2 px-2.5'
                      : 'flex-col justify-center py-2 px-0.5'
                  } ${
                    activeTab === tab.id 
                      ? 'bg-gradient-to-br from-royal-gold/30 via-royal-gold/15 to-gold-glow/10 border border-royal-gold/50 text-[#d4af37] font-black shadow-[0_4px_14px_rgba(212,175,55,0.22)]' 
                      : 'text-gray-400 hover:text-white hover:bg-white/10 border border-white/5'
                  }`}
                >
                  <tab.icon 
                    className={`w-4 h-4 shrink-0 transition-transform ${
                      activeTab === tab.id ? 'text-[#d4af37] drop-shadow-[0_0_8px_rgba(212,175,55,0.6)] scale-105' : 'text-gray-300'
                    }`} 
                  />
                  {isCustomerSidebarOpen && (
                    <span className={`text-xs font-black truncate ${activeTab === tab.id ? 'text-[#d4af37]' : 'text-gray-200'}`}>
                      {tab.label}
                    </span>
                  )}
                </button>
              ))}

              {/* Prominent Logout Button Always Accessible in Side Drawer */}
              <div className="pt-2 mt-2 border-t border-red-500/20">
                <button
                  type="button"
                  title="تسجيل الخروج"
                  onClick={() => {
                    setIsCustomerSidebarOpen(false);
                    setPendingExitMode('logout');
                    setIsExitConfirmModalOpen(true);
                  }}
                  className={`w-full min-h-[44px] flex items-center transition-all cursor-pointer rounded-xl bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 text-red-200 hover:text-white ${
                    isCustomerSidebarOpen
                      ? 'flex-row justify-start gap-2.5 py-2.5 px-2.5'
                      : 'flex-col justify-center py-2 px-0.5'
                  }`}
                >
                  <LogOut className="w-4 h-4 shrink-0 text-red-300" />
                  {isCustomerSidebarOpen && (
                    <span className="text-xs font-black truncate">تسجيل الخروج</span>
                  )}
                </button>
              </div>
            </div>
          </aside>
        </>
      )}

      {/* Quiz Modal */}
      <AnimatePresence>
        {activeQuiz && (
          <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => { if(!quizLoading) setActiveQuiz(null); setQuizResult(null); }} className="absolute inset-0 bg-deep-navy/95 backdrop-blur-2xl" />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 30 }} 
              animate={{ scale: 1, opacity: 1, y: 0 }} 
              exit={{ scale: 0.9, opacity: 0, y: 30 }} 
              className="relative w-full max-w-sm bg-[#171d26] rounded-[3rem] border border-[#d4af37]/30 shadow-[0_30px_100px_rgba(0,0,0,0.5)] overflow-hidden"
            >
              <div className="p-10 space-y-8 text-center">
                {quizResult ? (
                  <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                    <div className={`w-28 h-28 rounded-[2.5rem] mx-auto flex items-center justify-center ${quizResult.success ? 'bg-success/20 text-success' : 'bg-red-500/20 text-red-500'}`}>
                        {quizResult.success ? <Trophy size={56} /> : <X size={56} />}
                    </div>
                    <div>
                        <h3 className="text-3xl font-black text-white mb-2">{quizResult.success ? 'أحسنت يا بطل!' : 'للأسف.. حاول مرة أخرى'}</h3>
                        <p className="text-gray-400 font-bold leading-relaxed">
                            {quizResult.success 
                              ? `لقد ربحت ${quizResult.points} نقطة ولاء تمت إضافتها إلى محفظتك في متجر ${shopProfile?.shopName || 'المتجر'}.` 
                              : 'الإجابة خاطئة، لا تقلق، لدينا مسابقات متجددة يومياً.. لا تتوقف عن المحاولة!'}
                        </p>
                    </div>
                    <button 
                        onClick={() => { setActiveQuiz(null); setQuizResult(null); }}
                        className="w-full py-5 bg-royal-gold text-deep-navy rounded-2xl font-black text-xl hover:bg-gold-glow transition-all"
                    >
                        استمرار
                    </button>
                  </motion.div>
                ) : (
                  <>
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-2 text-royal-gold">
                        <Clock size={16} />
                        <span className="text-xl font-black tabular-nums">{quizTimer}s</span>
                      </div>
                      <div className="flex items-center gap-2 text-gray-500">
                        <Trophy size={16} />
                        <span className="text-[10px] font-black">{activeQuiz.points} pts</span>
                      </div>
                    </div>
                    <h3 className="text-2xl font-black text-white leading-tight">{activeQuiz.question}</h3>
                    <div className="grid gap-3 pt-4">
                      {activeQuiz.options.map((opt, i) => (
                        <button 
                          key={i}
                          disabled={quizLoading}
                          onClick={() => submitAnswer(i)}
                          className="w-full p-5 bg-white/5 border border-white/10 rounded-2xl font-black text-white hover:bg-royal-gold hover:text-deep-navy disabled:opacity-50 transition-all flex items-center justify-between group"
                        >
                          <span className="text-right flex-1">{opt}</span>
                          <div className="w-6 h-6 border-2 border-white/10 rounded-full group-hover:border-deep-navy transition-colors shrink-0 mr-4" />
                        </button>
                      ))}
                    </div>
                    {quizLoading && <div className="p-4"><Loader2 className="animate-spin text-royal-gold mx-auto" size={32} /></div>}
                  </>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Booking Drawer */}
      <AnimatePresence>
        {isBookingModalOpen && bookingItem && (
          <div className="fixed inset-0 z-[200] flex items-end justify-center">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsBookingModalOpen(false)} className="absolute inset-0 bg-deep-navy/95 backdrop-blur-2xl" />
            <motion.div 
               initial={{ y: '100%' }} 
               animate={{ y: 0 }} 
               exit={{ y: '100%' }} 
               transition={{ type: 'spring', damping: 25, stiffness: 200 }}
               className="relative w-full max-w-xl bg-[#171d26] rounded-t-[4rem] border-t border-[#d4af37]/35 shadow-[0_-20px_100px_rgba(0,0,0,0.4)] p-10 max-h-[90vh] overflow-y-auto no-scrollbar"
            >
              <div className="absolute top-4 left-1/2 -translate-x-1/2 w-16 h-1.5 bg-white/10 rounded-full" />
              
              <div className="space-y-10 py-6">
                {bookingStep === 'info' ? (
                  <>
                    <div className="text-center space-y-6">
                      <div className="w-24 h-24 bg-royal-gold/10 rounded-[2.5rem] flex items-center justify-center mx-auto text-royal-gold border border-royal-gold/20">
                        <ShoppingBasket size={48} />
                      </div>
                      <div className="space-y-2">
                        <h3 className="text-3xl font-black text-white">تأكيد حجز المنتج</h3>
                        <p className="text-gray-400 font-bold">أنت الآن تقوم بحجز <span className="text-white">{bookingItem.itemName}</span> بسعر العرض الخاص</p>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                       <div className="p-5 bg-white/5 rounded-3xl border border-white/10 text-center">
                          <span className="block text-[10px] text-gray-500 font-black mb-1">سعر الحجز</span>
                          <span className="text-2xl font-black text-royal-gold">{(bookingItem?.promoPrice || 0).toLocaleString()} ر.ي</span>
                       </div>
                       <div className="p-5 bg-white/5 rounded-3xl border border-white/10 text-center">
                          <span className="block text-[10px] text-gray-500 font-black mb-1">صلاحية الحجز</span>
                          <span className="text-lg font-black text-white">24 ساعة</span>
                       </div>
                    </div>

                    <div className="bg-royal-gold/5 border border-royal-gold/20 p-6 rounded-[2.5rem] space-y-4">
                        <div className="flex items-center gap-3 text-royal-gold">
                            <AlertCircle size={20} />
                            <h4 className="font-black text-sm">تذكير بالأمان والجدية</h4>
                        </div>
                        <ul className="text-xs text-gray-400 space-y-2 list-disc pr-5 font-bold leading-relaxed">
                            <li>الحجز لا يعتبر نهائياً إلا بعد إرفاق صورة إشعار التحويل.</li>
                            <li>المحل يضمن توفير المنتج لك فور تأكيد الدفع.</li>
                            <li>في حال عدم الدفع خلال المدة المحددة، يُلغى الحجز تلقائياً.</li>
                        </ul>
                    </div>

                    <button 
                      onClick={() => setBookingStep('payment')}
                      className="w-full py-6 bg-royal-gold text-deep-navy rounded-3xl font-black text-xl shadow-xl flex items-center justify-center gap-4 hover:bg-gold-glow transition-all"
                    >
                      إكمال عملية الدفع <ArrowRight size={24} />
                    </button>
                  </>
                ) : bookingStep === 'payment' ? (
                  <div className="space-y-10 animate-in slide-in-from-left duration-300">
                    <div className="space-y-6">
                        <h4 className="text-xl font-black text-white flex items-center gap-3">
                           <div className="p-2 bg-royal-gold/10 rounded-xl text-royal-gold"><Banknote size={20} /></div>
                           بيانات التحويل المعتمدة
                        </h4>

                        {/* Payment Method Selector */}
                        <div className="bg-[#001122]/60 p-4 border border-white/5 rounded-2xl space-y-3">
                          <span className="text-gray-400 font-bold text-xs block mb-1">وسيلة الدفع المفضلة:</span>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="p-4 bg-royal-gold/10 border-2 border-royal-gold/50 rounded-2xl text-white font-black text-xs text-center flex items-center justify-center gap-2 select-none">
                              🏛️ التحويل والترتيب البنكي المباشر (مفعل)
                            </div>
                            <button
                              type="button"
                              onClick={() => setIsJamPayPopupOpen(true)}
                              className="p-4 bg-gradient-to-r from-amber-500/10 to-yellow-600/5 border border-amber-500/60 hover:border-amber-400 text-amber-400 rounded-2xl font-bold text-xs text-center flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.02] shadow-[0_0_15px_rgba(245,158,11,0.15)] transition-all relative overflow-hidden group duration-200"
                              id="jampay-disabled-btn"
                            >
                              <span className="w-2 h-2 bg-amber-400 rounded-full animate-pulse" />
                              <span className="flex items-center gap-1.5 font-bold">
                                📱 JAM Pay <span className="text-[10px] text-amber-400/75 font-medium">(جام بي - المحفظة الرقمية)</span>
                              </span>
                            </button>
                          </div>
                        </div>

                        {/* Customer Portal Deposit Wallets Card */}
                        <WalletDepositCard
                          wallets={bankAccounts}
                          ownerId={shopProfile?.ownerId || shopProfile?.uid}
                          storeName={shopProfile?.shopName || 'المحل'}
                          title="المحافظ الإلكترونية والحسابات المعتمدة للإيداع"
                          subtitle="قم بنسخ رقم المحفظة وتحويل المبلغ، ثم ارفع إثبات الحوالة أدناه:"
                          allowEdit={false}
                        />

                        <div className="space-y-4">
                          {(() => {
                            const source = shopProfile?.bankDisplaySource || 'both';
                            
                            if (source === 'hidden') {
                              return (
                                <div className="p-8 text-center bg-deep-navy border-2 border-white/5 rounded-[3rem]">
                                  <AlertTriangle className="mx-auto text-amber-500 mb-2 animate-pulse" size={32} />
                                  <p className="font-black text-white text-base">بوابة الدفع المباشر مغلقة حالياً</p>
                                  <p className="text-xs text-gray-400 mt-1">يرجى التواصل مع إدارة المحل مباشرةً لتأكيد طريقة الدفع المناسبة واستكمال حجز الجهاز.</p>
                                </div>
                              );
                            }

                            const showMain = source === 'main' || source === 'both';
                            const showMulti = source === 'multi' || source === 'both';
                            
                            const renderMainCard = () => {
                              const hasMainData = !!(shopProfile?.bankInfo?.bankName || shopProfile?.bankInfo?.accountNumber);
                              if (!hasMainData && source === 'main') {
                                 return (
                                   <div className="p-8 text-center bg-deep-navy border-2 border-white/5 rounded-[3rem]">
                                     <p className="font-bold text-gray-400 text-sm">لا يتوفر حساب بنكي رئيسي مُعرّف حالياً.</p>
                                   </div>
                                 );
                              }
                              if (!hasMainData && source === 'both') return null;

                              return (
                                <div key="main-bank-card" className="bg-gradient-to-br from-royal-gold/[0.05] to-deep-navy border-2 border-royal-gold/25 p-8 rounded-[3rem] space-y-6 relative overflow-hidden">
                                  <div className="absolute top-2 left-2 bg-royal-gold/20 text-royal-gold text-[8px] font-black px-3 py-1 rounded-full uppercase tracking-wider">الحساب البنكي الرئيسي</div>
                                  <div className="flex justify-between items-center border-b border-white/5 pb-4">
                                      <span className="text-gray-500 font-bold">اسم الحساب / البنك</span>
                                      <span className="text-white font-black">{shopProfile?.bankInfo?.bankName || 'الكريمي للتمويل'}</span>
                                  </div>
                                  <div className="flex flex-col items-center gap-2 py-4 bg-royal-gold/5 rounded-3xl border border-royal-gold/20">
                                      <span className="text-xs font-black text-gray-400">رقم الحساب أو الخدمة</span>
                                      <span className="text-3xl font-black text-royal-gold tracking-widest tabular-nums">{shopProfile?.bankInfo?.accountNumber || '123456789'}</span>
                                  </div>
                                  <div className="flex justify-between items-center pt-4">
                                      <span className="text-gray-500 font-bold">باسم (المستفيد الكامل)</span>
                                      <span className="text-white font-black">{shopProfile?.bankInfo?.accountName || shopProfile?.shopName}</span>
                                  </div>
                                </div>
                              );
                            };

                            const renderedCards: any[] = [];
                            
                            if (showMain) {
                              const card = renderMainCard();
                              if (card) renderedCards.push(card);
                            }

                            if (showMulti && bankAccounts.length > 0) {
                              bankAccounts.forEach(account => {
                                renderedCards.push(
                                  <div key={account.id} className="bg-deep-navy border-2 border-white/5 p-8 rounded-[3rem] space-y-6 relative overflow-hidden group hover:border-royal-gold/20 transition-all">
                                    <div className="absolute top-0 left-0 w-full h-full bg-royal-gold/[0.01]" />
                                    <div className="flex justify-between items-center border-b border-white/5 pb-4">
                                        <span className="text-gray-500 font-bold">اسم البنك / الخدمة</span>
                                        <span className="text-white font-black">{account.bankName}</span>
                                    </div>
                                    <div className="flex flex-col items-center gap-2 py-4 bg-royal-gold/5 rounded-3xl border border-royal-gold/25">
                                        <span className="text-xs font-black text-gray-400">رقم الحساب أو الخدمة</span>
                                        <span className="text-3xl font-black text-royal-gold tracking-widest tabular-nums">{account.accountNumber}</span>
                                    </div>
                                    <div className="flex justify-between items-center pt-4">
                                        <span className="text-gray-500 font-bold">باسم (المستفيد الكامل)</span>
                                        <span className="text-white font-black">{account.accountName}</span>
                                    </div>
                                  </div>
                                );
                              });
                            }

                            if (renderedCards.length === 0) {
                              return (
                                <div className="p-8 text-center bg-deep-navy border-2 border-white/5 rounded-[3rem]">
                                  <p className="font-bold text-gray-400 text-sm">لا تتوفر حسابات بنكية مضافة حالياً.</p>
                                </div>
                              );
                            }

                            return renderedCards;
                          })()}
                        </div>
                    </div>

                    <div className="space-y-6">
                        <h4 className="text-xl font-black text-white flex items-center gap-3">
                           <div className="p-2 bg-royal-gold/10 rounded-xl text-royal-gold"><Send size={20} /></div>
                           رفع إثبات الدفع
                        </h4>
                        <label className="block w-full text-center py-16 border-4 border-dashed border-white/5 rounded-[3rem] hover:border-royal-gold/30 cursor-pointer transition-all bg-white/5 relative group">
                            <input type="file" className="hidden" />
                            <div className="space-y-4">
                                <div className="w-20 h-20 bg-deep-navy rounded-full flex items-center justify-center mx-auto border-2 border-white/10 group-hover:border-royal-gold/30 transition-all">
                                   <Smartphone className="text-gray-600 group-hover:text-royal-gold transition-colors" size={32} />
                                </div>
                                <div className="space-y-1">
                                  <p className="text-white font-black">اضغط لاختيار صورة الإشعار</p>
                                  <p className="text-[10px] text-gray-500 font-bold">Screenshot, JPG, PNG (Max 5MB)</p>
                                </div>
                            </div>
                        </label>
                    </div>

                    <div className="flex gap-4">
                      <button 
                        onClick={() => setBookingStep('info')}
                        className="w-20 py-6 bg-white/5 text-gray-400 rounded-3xl font-black hover:bg-white/10 transition-all flex items-center justify-center"
                      >
                         <ArrowRight className="rotate-180" />
                      </button>
                      <button 
                        onClick={() => setBookingStep('success')}
                        className="flex-1 py-6 bg-royal-gold text-deep-navy rounded-3xl font-black text-xl shadow-2xl hover:bg-gold-glow transition-all"
                      >
                        تأكيد وإرسال الطلب
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-12 space-y-8 animate-in zoom-in duration-500">
                    <div className="relative inline-block">
                        <div className="w-32 h-32 bg-success/10 text-success rounded-[3rem] flex items-center justify-center mx-auto border-4 border-success/20">
                            <CheckCircle2 size={64} className="animate-pulse" />
                        </div>
                        <div className="absolute -top-4 -right-4 w-12 h-12 bg-royal-gold rounded-2xl flex items-center justify-center shadow-xl rotate-12">
                           <Trophy size={24} className="text-deep-navy" />
                        </div>
                    </div>
                    <div className="space-y-3 px-6">
                        <h3 className="text-3xl font-black text-white">تم إرسال طلبك ملكياً!</h3>
                        <p className="text-gray-400 font-bold leading-relaxed px-4">
                           طلبك في "الأمانة" الآن.. سيقوم فريق <span className="text-royal-gold">{shopProfile?.shopName || 'المتجر'}</span> بمراجعة الدفع وتأكيد حجز جهازك فوراً.
                        </p>
                    </div>
                    <button 
                        onClick={() => {
                          setIsBookingModalOpen(false);
                          setBookingStep('info');
                        }}
                        className="w-full py-6 bg-white/5 border-2 border-white/10 text-white rounded-[2.5rem] font-black text-lg hover:bg-white/10 transition-all"
                    >
                        العودة لاستكشاف المتجر
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Detailed Debt Statement Modal */}
      <AnimatePresence>
        {isStatementOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
            dir="rtl"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 50 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 50 }}
              className="bg-[#001122]/95 border border-white/10 w-full max-w-lg rounded-[2.5rem] p-6 shadow-2xl relative overflow-hidden flex flex-col max-h-[85vh] text-right"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-red-500/5 rounded-full -translate-y-1/2 translate-x-1/2 blur-2xl" />
              
              <div className="flex items-center justify-between border-b border-white/5 pb-4 mb-4 select-none">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-red-500/10 rounded-xl text-red-400">
                    <FileText size={18} />
                  </div>
                  <h3 className="text-lg font-black text-white">كشف الحساب التفصيلي</h3>
                </div>
                <button 
                  onClick={() => setIsStatementOpen(false)}
                  className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-4 pr-1 pl-1">
                {/* Customer & Store Info Card */}
                <div className="bg-white/5 p-4 rounded-2xl border border-white/5 space-y-2">
                  <div className="flex justify-between items-center text-xs font-bold text-gray-400">
                    <span>المتجر التابع له</span>
                    <span className="text-royal-gold font-black">{shopProfile?.shopName || 'المتجر الرئيسي'}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs font-bold text-gray-400">
                    <span>اسم العميل</span>
                    <span className="text-white font-black">{currentLead?.name}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs font-bold text-gray-400">
                    <span>رقم الهاتف المربوط</span>
                    <span className="text-white font-mono font-black">{currentLead?.phone}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs font-bold text-gray-400 border-t border-white/5 pt-2 mt-2">
                    <span>إجمالي المديونية القائمة</span>
                    <span className="text-xl font-black text-rose-400">
                      {((customerProfile?.debt !== undefined ? customerProfile.debt : statementSummary.netDebt) || 0).toLocaleString()} <span className="text-xs font-bold">ر.ي</span>
                    </span>
                  </div>
                </div>

                {/* Multi-Category Breakdown Cards */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-blue-500/10 border border-blue-500/20 p-2.5 rounded-xl text-center">
                    <span className="text-[10px] text-blue-300 font-bold block mb-1">📱 جوالات ومبيعات</span>
                    <span className="text-xs font-black text-white block">{statementSummary.salesDebt.toLocaleString()}</span>
                    <span className="text-[9px] text-gray-400">ر.ي</span>
                  </div>
                  <div className="bg-amber-500/10 border border-amber-500/20 p-2.5 rounded-xl text-center">
                    <span className="text-[10px] text-amber-300 font-bold block mb-1">🔧 صيانة أجهزة</span>
                    <span className="text-xs font-black text-white block">{statementSummary.maintenanceDebt.toLocaleString()}</span>
                    <span className="text-[9px] text-gray-400">ر.ي</span>
                  </div>
                  <div className="bg-emerald-500/10 border border-emerald-500/20 p-2.5 rounded-xl text-center">
                    <span className="text-[10px] text-emerald-300 font-bold block mb-1">📶 رصيد وشرايح</span>
                    <span className="text-xs font-black text-white block">{statementSummary.networkDebt.toLocaleString()}</span>
                    <span className="text-[9px] text-gray-400">ر.ي</span>
                  </div>
                </div>

                <h4 className="text-xs font-black text-gray-400 tracking-wider">سجل الفواتير والعمليات التفصيلية</h4>

                {loadingStatement ? (
                  <div className="flex flex-col items-center justify-center py-12 space-y-3">
                    <Loader2 className="animate-spin text-royal-gold" size={32} />
                    <span className="text-xs text-gray-400 font-bold">جاري تحميل العمليات السحـابيـة...</span>
                  </div>
                ) : statementInvoices.length === 0 ? (
                  <div className="text-center py-12 bg-white/2 rounded-2xl border border-dashed border-white/5">
                    <p className="text-xs text-gray-400 font-bold">لا توجد عمليات أو فواتير مسجلة لهذا الرقم في هذا المتجر.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {statementInvoices.map((inv: any, idx: number) => {
                      const isSale = inv.type === 'sale';
                      const isNetwork = inv.type === 'network';
                      const isMaint = inv.type === 'maintenance';

                      return (
                        <div key={`${inv.id}-${idx}`} className="bg-white/2 p-4 rounded-2xl border border-white/5 transition-all hover:bg-white/5 flex flex-col gap-2 text-right">
                          <div className="flex justify-between items-start">
                            <div>
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm">
                                  {isMaint ? '🔧' : isNetwork ? '📶' : '📱'}
                                </span>
                                <span className="text-white font-black text-sm block">{inv.title}</span>
                              </div>
                              <span className="text-[10px] font-mono text-gray-500 block mt-0.5">
                                {inv.id.toUpperCase().slice(-10)} • {inv.date ? inv.date.toLocaleDateString('ar-EG') : '--'}
                              </span>
                            </div>
                            <span className={`px-2.5 py-1 rounded-full text-[9px] font-black ${
                              inv.isDebt
                                ? 'bg-red-500/15 text-red-400 border border-red-500/20' 
                                : 'bg-green-500/15 text-green-400 border border-green-500/20'
                            }`}>
                              {inv.status}
                            </span>
                          </div>

                          {/* Item/Issue Details */}
                          {(inv.itemsSummary || inv.issue) && (
                            <div className="bg-white/5 p-2 rounded-xl text-[11px] text-gray-300 font-medium leading-relaxed">
                              {isMaint ? (
                                <span><strong className="text-amber-400">العطل/الخدمة:</strong> {inv.issue}</span>
                              ) : (
                                <span><strong className="text-blue-400">الأصناف:</strong> {inv.itemsSummary}</span>
                              )}
                            </div>
                          )}

                          <div className="border-t border-white/5 pt-2 flex justify-between items-center text-xs">
                            <span className="text-gray-400">
                              {isMaint ? 'تكلفة الصيانة:' : isNetwork ? 'قيمة الخدمة:' : 'إجمالي الفاتورة:'}
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-white font-black">
                                {(inv.amount || 0).toLocaleString()} ر.ي
                              </span>
                              {isMaint && inv.advancePayment > 0 && (
                                <span className="text-[10px] text-emerald-400 font-bold">
                                  (مدفوع مقدم: {inv.advancePayment.toLocaleString()})
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="border-t border-white/5 pt-4 mt-4 text-center">
                <p className="text-[10px] text-gray-500 font-bold leading-relaxed">
                  تتم المزامنة تلقائياً من خلال النظام المطور Jam system pro 2026. <br />
                  بإشراف المطور العصر الحديث للأنظمة المحاسبية (MEAS).
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* JAM Pay Popup Modal */}
      <AnimatePresence>
        {isJamPayPopupOpen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[250] flex items-center justify-center p-4 bg-black/95 backdrop-blur-md"
            dir="rtl"
            id="jampay-popup-overlay"
          >
            <motion.div 
              initial={{ scale: 0.9, y: 50 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 50 }}
              className="bg-[#021830] border-2 border-royal-gold/40 w-full max-w-lg rounded-[2.5rem] p-8 shadow-[0_20px_80px_rgba(212,175,55,0.2)] relative overflow-hidden flex flex-col text-right space-y-6"
              id="jampay-popup-content"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-royal-gold/5 rounded-full -translate-y-1/2 translate-x-1/2 blur-2xl pointer-events-none" />
              
              <div className="flex items-center justify-between border-b border-white/10 pb-4 select-none">
                <div className="flex items-center gap-3">
                  <div className="p-3 bg-royal-gold/10 rounded-2xl text-royal-gold shadow-[0_0_20px_rgba(212,175,55,0.2)] border border-royal-gold/30">
                    <ShieldCheck size={24} className="animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-xl font-black text-white">بوابة JAM Pay السحابية</h3>
                    <span className="text-[10px] text-royal-gold font-bold block uppercase tracking-widest">Secure E-Payment Gateway</span>
                  </div>
                </div>
                <button 
                  onClick={() => setIsJamPayPopupOpen(false)}
                  className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors border border-white/5"
                  id="close-jampay-btn"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-6 py-2">
                {/* Arabic Content */}
                <div className="p-5 bg-royal-gold/5 border border-royal-gold/20 rounded-2xl space-y-2 text-right">
                  <div className="flex items-center gap-2 text-royal-gold font-black text-sm">
                    <span className="bg-royal-gold text-deep-navy px-2 py-0.5 rounded text-[10px] font-bold">قريباً جداً</span>
                    <span>تطوير شبكة دفع رقمية متكاملة</span>
                  </div>
                  <p className="text-gray-200 font-bold text-xs sm:text-sm leading-relaxed">
                    🚀 ميزة JAM Pay قيد التطوير حالياً! نحن نعمل على بناء شبكة دفع رقمية متكاملة لتسهيل معاملاتكم المالية.. انتظرونا قريباً جداً في التحديث القادم.
                  </p>
                </div>

                {/* English Content */}
                <div className="p-5 bg-white/[0.02] border border-white/15 rounded-2xl space-y-2 text-left" dir="ltr">
                  <div className="flex items-center gap-2 text-amber-400 font-black text-xs">
                    <span className="bg-amber-500/20 text-amber-300 px-2 py-0.5 rounded text-[9px] font-bold">Coming Soon</span>
                    <span>Integrated Payment Network</span>
                  </div>
                  <p className="text-gray-300 font-medium text-xs leading-relaxed">
                    🚀 JAM Pay feature is currently under development! We are actively building an integrated digital payment network to streamline your financial transactions.. Stay tuned, coming very soon.
                  </p>
                </div>
              </div>

              <button 
                onClick={() => setIsJamPayPopupOpen(false)}
                className="w-full py-4 bg-gradient-to-r from-royal-gold via-gold-glow to-royal-gold text-deep-navy rounded-2xl font-black text-sm transition-all hover:brightness-110 active:scale-95 shadow-md"
                id="jampay-ok-btn"
              >
                حسناً، فهمت
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AdOverlay 
        ads={activeAds}
        isOpen={isAdOpen}
        onClose={() => {
          setIsAdOpen(false);
          if (isLoggingOut) performLogout();
        }}
      />

      {/* 📜 Mandatory First-Launch Terms & Privacy Consent (شركة العصر الحديث للأنظمة المحاسبية والتقنية) */}
      <TermsAndPrivacyConsentModal
        currentUserId={currentLead?.id || phone || undefined}
        currentUserName={currentLead?.name || leadName || undefined}
        appVersion="1.0.5"
      />

      {/* 👑 Smart Dual Registration Voucher (Citizen vs Merchant) */}
      <SmartDualAccountModal
        isOpen={isDualRegisterOpen}
        onClose={() => setIsDualRegisterOpen(false)}
        registeringMerchantProfile={shopProfile}
        onSuccess={(accountData) => {
          if (accountData?.category === 'citizen' && accountData?.phone) {
            setPhone(accountData.phone);
          }
        }}
      />

      {/* 🛡️ نافذة البلاغات وفحص الجوالات للعميل والتاجر */}
      {isPhoneReportsOpen && (
        <div className="fixed inset-0 z-[99999] bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-5xl max-h-[94vh] overflow-y-auto rounded-3xl">
            <PhoneSecurityReportsHub
              profile={(customerProfile || currentLead || shopProfile) as any}
              onClose={() => setIsPhoneReportsOpen(false)}
              embedded
            />
          </div>
        </div>
      )}

      {/* 🚪 نافذة تأكيد الخروج مع خيارات استمرار الصوت بالخلفية أو إيقافه */}
      <AppExitConfirmModal
        isOpen={isExitConfirmModalOpen}
        onClose={() => setIsExitConfirmModalOpen(false)}
        onConfirmExit={({ keepAudioInBackground }) => {
          setIsExitConfirmModalOpen(false);
          if (keepAudioInBackground) {
            if ((window as any).AndroidNativeBridge?.minimizeToBackground) {
              (window as any).AndroidNativeBridge.minimizeToBackground();
              return;
            }
            if (Capacitor.isNativePlatform()) {
              App.minimizeApp().catch(() => {});
              return;
            }
            return;
          }
          if (pendingExitMode === 'native_exit') {
            if ((window as any).AndroidNativeBridge?.exitAppNow) {
              (window as any).AndroidNativeBridge.exitAppNow();
              return;
            }
            if (Capacitor.isNativePlatform()) {
              App.exitApp();
              return;
            }
          }
          if (pendingExitMode === 'final_logout') {
            handleFinalLogout();
            return;
          }
          const logoutAd = ads.find(a => a.trigger === 'logout');
          if (logoutAd) {
            setActiveAds([logoutAd]);
            setIsAdOpen(true);
            setIsLoggingOut(true);
            adService.trackView(logoutAd.id);
            setTimeout(() => {
              performLogout();
            }, 4000);
          } else {
            performLogout();
          }
        }}
        appTitle="تطبيق الزبائن Store pro"
      />
      {/* 🎧 شريط تلاوة القرآن المصغر أثناء التصفح في صفحات أخرى */}
      {authStep === 'dashboard' &&
        audioEngineState.hasMedia &&
        audioEngineState.sourceKind === 'quran' &&
        activeTab !== 'islamic_hub' && (
          <div
            className="fixed bottom-4 left-3 right-12 sm:right-16 z-[165] max-w-md mx-auto bg-gradient-to-r from-[#062019]/95 via-[#072b21]/95 to-[#062019]/95 backdrop-blur-xl border border-emerald-400/40 rounded-2xl px-3.5 py-2.5 shadow-[0_14px_40px_rgba(0,0,0,0.65)] flex items-center justify-between gap-2.5"
            dir="rtl"
          >
            <button
              type="button"
              onClick={() => setActiveTab('islamic_hub')}
              className="flex items-center gap-2.5 min-w-0 text-right cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                <BookOpen size={17} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-white truncate">
                  {audioEngineState.fileName || 'القرآن الكريم'}
                </p>
                <p className="text-[10px] font-bold text-emerald-300/90 truncate">
                  {audioEngineState.isPlaying ? 'جاري التلاوة • اضغط للعودة للمصحف' : 'متوقف مؤقتاً'}
                </p>
              </div>
            </button>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => globalAudioEngine.togglePlay()}
                className="w-9 h-9 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center hover:brightness-110 active:scale-95 transition cursor-pointer"
                title={audioEngineState.isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              >
                {audioEngineState.isPlaying ? <Pause size={16} /> : <Play size={16} />}
              </button>
              <button
                type="button"
                onClick={() => globalAudioEngine.stopAndClose()}
                className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 hover:bg-rose-500/25 flex items-center justify-center transition cursor-pointer"
                title="إيقاف وإغلاق"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        )}

      {/* 🕌 نافذة سؤال مواصلة تشغيل القرآن/الصوت عند الانتقال لصفحة أخرى */}
      {pendingAudioNavAction && (
        <div
          className="fixed inset-0 z-[100000] bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          dir="rtl"
        >
          <div className="w-full max-w-md bg-gradient-to-b from-[#0b162a] to-[#060c18] border border-emerald-400/35 rounded-3xl p-6 shadow-2xl space-y-5 text-right">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
                <Volume2 size={24} />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-black text-white">هل تريد مواصلة التشغيل؟</h3>
                <p className="text-xs font-bold text-emerald-300 truncate mt-0.5">
                  {audioEngineState.fileName || 'القرآن الكريم / المشغل الصوتي'}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed font-bold">
              التلاوة أو الصوت قيد التشغيل حالياً. اختر ما إذا كنت تريد استمرار التشغيل أثناء انتقالك للصفحة الأخرى أو إيقافه الآن:
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  globalAudioEngine.setAllowBackground(true);
                  approvedBgNavTrackRef.current = `${audioEngineState.sourceKind}:${audioEngineState.fileName || ''}`;
                  const fn = pendingAudioNavAction;
                  setPendingAudioNavAction(null);
                  fn();
                }}
                className="w-full min-h-[46px] px-4 py-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-110 text-slate-950 font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer transition"
              >
                <Play size={16} />
                <span>مواصلة التشغيل والانتقال للصفحة</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  globalAudioEngine.stopAllMediaPlayback();
                  approvedBgNavTrackRef.current = null;
                  const fn = pendingAudioNavAction;
                  setPendingAudioNavAction(null);
                  fn();
                }}
                className="w-full min-h-[46px] px-4 py-3 rounded-2xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 font-black text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition"
              >
                <VolumeX size={16} />
                <span>إيقاف التشغيل والانتقال</span>
              </button>

              <button
                type="button"
                onClick={() => setPendingAudioNavAction(null)}
                className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-bold text-xs cursor-pointer transition"
              >
                البقاء في الصفحة الحالية
              </button>
            </div>
          </div>
        </div>
      )}

      <ElectronicVoucherViewerModal
        isSessionReady={Boolean(isAuthReady && (currentLead || phone || auth.currentUser))}
      />
    </div>
  );
}

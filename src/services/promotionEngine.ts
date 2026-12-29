import { 
  collection, 
  doc, 
  getDocs, 
  getDoc, 
  setDoc, 
  addDoc, 
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  onSnapshot, 
  serverTimestamp 
} from 'firebase/firestore';
import { db } from '../firebase';
import { 
  PromotionDeal, 
  CartPromotionEvaluation, 
  AppliedDealBreakdown, 
  PromotionalRewardItem 
} from '../types/promotions';

const CACHE_PREFIX = 'jam_promotions_';

export const getLocalCacheKey = (shopId: string): string => `${CACHE_PREFIX}${shopId}`;

/**
 * Returns cached promotions from device local storage (Offline LAN mesh resilience)
 */
export const getCachedDeals = (shopId: string): PromotionDeal[] => {
  try {
    const raw = localStorage.getItem(getLocalCacheKey(shopId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('Failed reading cached promotions:', err);
    return [];
  }
};

/**
 * Updates local cache with promotions list
 */
export const setCachedDeals = (shopId: string, deals: PromotionDeal[]): void => {
  try {
    localStorage.setItem(getLocalCacheKey(shopId), JSON.stringify(deals));
  } catch (err) {
    console.warn('Failed caching promotions:', err);
  }
};

/**
 * Fetches active promotions from Firestore, falling back to local cache if offline.
 */
export const getShopDeals = async (shopId: string, onlyActive = false): Promise<PromotionDeal[]> => {
  if (!shopId) return [];

  try {
    const colRef = collection(db, 'promotions');
    const q = onlyActive 
      ? query(colRef, where('shopId', '==', shopId), where('isActive', '==', true))
      : query(colRef, where('shopId', '==', shopId));
      
    const snap = await getDocs(q);
    const deals: PromotionDeal[] = [];

    snap.forEach((d) => {
      const data = d.data();
      deals.push({
        id: d.id,
        shopId: data.shopId || shopId,
        title: data.title || 'عرض ترويجي',
        description: data.description || '',
        dealType: data.dealType || 'discount_price',
        targetProductId: data.targetProductId || '',
        targetProductName: data.targetProductName || '',
        targetBarcode: data.targetBarcode || '',
        targetPrice: Number(data.targetPrice) || 0,
        targetImageUrl: data.targetImageUrl || '',
        rewardProductId: data.rewardProductId || '',
        rewardProductName: data.rewardProductName || '',
        rewardBarcode: data.rewardBarcode || '',
        rewardQty: Number(data.rewardQty) || 1,
        rewardProductPrice: Number(data.rewardProductPrice) || 0,
        rewardImageUrl: data.rewardImageUrl || '',
        dealPrice: data.dealPrice !== undefined ? Number(data.dealPrice) : undefined,
        discountPercentage: data.discountPercentage !== undefined ? Number(data.discountPercentage) : undefined,
        minOrderQty: Math.max(1, Number(data.minOrderQty) || 1),
        allocatedStock: data.allocatedStock ? Number(data.allocatedStock) : undefined,
        remainingStock: data.remainingStock !== undefined ? Number(data.remainingStock) : undefined,
        usedCount: Number(data.usedCount) || 0,
        startDate: data.startDate || '',
        endDate: data.endDate || '',
        isActive: data.isActive !== false,
        bannerImage: data.bannerImage || '',
        createdAt: data.createdAt,
        updatedAt: data.updatedAt
      });
    });

    // Update local cache
    setCachedDeals(shopId, deals);
    return deals;
  } catch (err) {
    console.warn('Network error fetching cloud promotions, falling back to cached deals:', err);
    const cached = getCachedDeals(shopId);
    return onlyActive ? cached.filter(d => d.isActive) : cached;
  }
};

/**
 * Real-time listener for shop promotions
 */
export const subscribeToShopDeals = (
  shopId: string, 
  callback: (deals: PromotionDeal[]) => void,
  onlyActive = false
): (() => void) => {
  if (!shopId) {
    callback([]);
    return () => {};
  }

  // Pre-load from cache immediately so UI has 0ms latency
  const cached = getCachedDeals(shopId);
  callback(onlyActive ? cached.filter(d => d.isActive) : cached);

  try {
    const colRef = collection(db, 'promotions');
    const q = onlyActive 
      ? query(colRef, where('shopId', '==', shopId), where('isActive', '==', true))
      : query(colRef, where('shopId', '==', shopId));

    const unsub = onSnapshot(q, (snap) => {
      const deals: PromotionDeal[] = [];
      snap.forEach((d) => {
        const data = d.data();
        deals.push({
          id: d.id,
          shopId: data.shopId || shopId,
          title: data.title || 'عرض ترويجي',
          description: data.description || '',
          dealType: data.dealType || 'discount_price',
          targetProductId: data.targetProductId || '',
          targetProductName: data.targetProductName || '',
          targetBarcode: data.targetBarcode || '',
          targetPrice: Number(data.targetPrice) || 0,
          targetImageUrl: data.targetImageUrl || '',
          rewardProductId: data.rewardProductId || '',
          rewardProductName: data.rewardProductName || '',
          rewardBarcode: data.rewardBarcode || '',
          rewardQty: Number(data.rewardQty) || 1,
          rewardProductPrice: Number(data.rewardProductPrice) || 0,
          rewardImageUrl: data.rewardImageUrl || '',
          dealPrice: data.dealPrice !== undefined ? Number(data.dealPrice) : undefined,
          discountPercentage: data.discountPercentage !== undefined ? Number(data.discountPercentage) : undefined,
          minOrderQty: Math.max(1, Number(data.minOrderQty) || 1),
          allocatedStock: data.allocatedStock ? Number(data.allocatedStock) : undefined,
          remainingStock: data.remainingStock !== undefined ? Number(data.remainingStock) : undefined,
          usedCount: Number(data.usedCount) || 0,
          startDate: data.startDate || '',
          endDate: data.endDate || '',
          isActive: data.isActive !== false,
          bannerImage: data.bannerImage || '',
          createdAt: data.createdAt,
          updatedAt: data.updatedAt
        });
      });

      setCachedDeals(shopId, deals);
      callback(deals);
    }, (err) => {
      console.warn('Firestore onSnapshot error on promotions:', err);
    });

    return unsub;
  } catch (err) {
    console.warn('Failed subscribing to promotions onSnapshot:', err);
    return () => {};
  }
};

/**
 * Create or update a promotion deal in Firestore and local cache
 */
export const savePromotionDeal = async (
  deal: Partial<PromotionDeal> & { shopId: string; title: string; dealType: PromotionDeal['dealType'] }
): Promise<string> => {
  const colRef = collection(db, 'promotions');
  const now = new Date().toISOString();

  const payload: Record<string, unknown> = {
    shopId: deal.shopId,
    title: deal.title.trim(),
    description: (deal.description || '').trim(),
    dealType: deal.dealType,
    targetProductId: deal.targetProductId || '',
    targetProductName: deal.targetProductName || '',
    targetBarcode: deal.targetBarcode || '',
    targetPrice: Number(deal.targetPrice) || 0,
    targetImageUrl: deal.targetImageUrl || '',
    rewardProductId: deal.rewardProductId || '',
    rewardProductName: deal.rewardProductName || '',
    rewardBarcode: deal.rewardBarcode || '',
    rewardQty: Number(deal.rewardQty) || 1,
    rewardProductPrice: Number(deal.rewardProductPrice) || 0,
    rewardImageUrl: deal.rewardImageUrl || '',
    dealPrice: deal.dealPrice !== undefined ? Number(deal.dealPrice) : null,
    discountPercentage: deal.discountPercentage !== undefined ? Number(deal.discountPercentage) : null,
    minOrderQty: Math.max(1, Number(deal.minOrderQty) || 1),
    allocatedStock: deal.allocatedStock ? Number(deal.allocatedStock) : null,
    remainingStock: deal.remainingStock !== undefined ? Number(deal.remainingStock) : (deal.allocatedStock || null),
    usedCount: Number(deal.usedCount) || 0,
    startDate: deal.startDate || '',
    endDate: deal.endDate || '',
    isActive: deal.isActive !== undefined ? deal.isActive : true,
    bannerImage: deal.bannerImage || '',
    updatedAt: serverTimestamp()
  };

  let dealId = deal.id;

  if (dealId) {
    const docRef = doc(db, 'promotions', dealId);
    await updateDoc(docRef, payload);
  } else {
    payload.createdAt = serverTimestamp();
    const docRef = await addDoc(colRef, payload);
    dealId = docRef.id;
  }

  // Sync cache
  const cached = getCachedDeals(deal.shopId);
  const updatedItem: PromotionDeal = {
    ...payload,
    id: dealId,
    targetPrice: Number(payload.targetPrice),
    minOrderQty: Number(payload.minOrderQty),
    usedCount: Number(payload.usedCount),
    dealPrice: payload.dealPrice !== null ? Number(payload.dealPrice) : undefined,
    rewardQty: payload.rewardQty ? Number(payload.rewardQty) : undefined,
    rewardProductPrice: payload.rewardProductPrice ? Number(payload.rewardProductPrice) : undefined,
    isActive: payload.isActive as boolean,
    title: payload.title as string,
    shopId: payload.shopId as string,
    dealType: payload.dealType as PromotionDeal['dealType'],
    targetProductId: payload.targetProductId as string,
    targetProductName: payload.targetProductName as string
  };
  const filtered = cached.filter(d => d.id !== dealId);
  setCachedDeals(deal.shopId, [updatedItem, ...filtered]);

  return dealId;
};

/**
 * Fast toggle of active status
 */
export const toggleDealActive = async (
  dealId: string, 
  currentStatus: boolean, 
  shopId: string
): Promise<void> => {
  const docRef = doc(db, 'promotions', dealId);
  await updateDoc(docRef, {
    isActive: !currentStatus,
    updatedAt: serverTimestamp()
  });

  const cached = getCachedDeals(shopId);
  const updated = cached.map(d => d.id === dealId ? { ...d, isActive: !currentStatus } : d);
  setCachedDeals(shopId, updated);
};

/**
 * Delete a promotion
 */
export const deletePromotionDeal = async (dealId: string, shopId: string): Promise<void> => {
  const docRef = doc(db, 'promotions', dealId);
  await deleteDoc(docRef);

  const cached = getCachedDeals(shopId);
  const updated = cached.filter(d => d.id !== dealId);
  setCachedDeals(shopId, updated);
};

/**
 * Core Promotion Engine Algorithm:
 * Evaluates active promotions on cart items, calculates discount per line,
 * verifies stock of reward items, and automatically constructs promotional free gift items.
 */
export const evaluateCartPromotions = (
  cartEntries: Record<string, { 
    product: { id: string; name: string; barcode?: string; imageUrl?: string; price: number; stock?: number }; 
    quantity: number; 
    appliedPrice: number 
  }>,
  deals: PromotionDeal[],
  inventoryMap?: Record<string, { stock: number; name?: string; price?: number }>
): CartPromotionEvaluation => {
  const result: CartPromotionEvaluation = {
    appliedDeals: [],
    totalSavings: 0,
    freeGifts: [],
    itemDiscounts: {},
    hasActivePromotions: false
  };

  const now = new Date();

  // Filter only active and date-valid deals
  const activeDeals = deals.filter(deal => {
    if (!deal.isActive) return false;

    // Check date boundaries if set
    if (deal.startDate) {
      const start = new Date(deal.startDate);
      if (now < start) return false;
    }
    if (deal.endDate) {
      const end = new Date(deal.endDate);
      // Give leeway until end of the specified day
      end.setHours(23, 59, 59, 999);
      if (now > end) return false;
    }

    // Check quota if allocated
    if (deal.allocatedStock !== undefined && deal.allocatedStock > 0) {
      const used = deal.usedCount || 0;
      if (used >= deal.allocatedStock) return false;
    }

    return true;
  });

  if (activeDeals.length === 0 || Object.keys(cartEntries).length === 0) {
    return result;
  }

  // Process deals by targetProductId
  for (const deal of activeDeals) {
    // Find matching cart item either by ID or barcode
    const cartEntry = Object.values(cartEntries).find(
      entry => entry.product.id === deal.targetProductId || 
               (deal.targetBarcode && entry.product.barcode && entry.product.barcode === deal.targetBarcode)
    );

    if (!cartEntry) continue;

    const qty = cartEntry.quantity;
    const minQty = Math.max(1, deal.minOrderQty || 1);

    // If minimum quantity condition is satisfied
    if (qty >= minQty) {
      // 1. DISCOUNT PRICE DEAL (تخفيض السعر)
      if (deal.dealType === 'discount_price') {
        const dealPrice = deal.dealPrice !== undefined ? deal.dealPrice : (
          deal.discountPercentage 
            ? Math.round(cartEntry.appliedPrice * (1 - deal.discountPercentage / 100))
            : cartEntry.appliedPrice
        );

        if (dealPrice < cartEntry.appliedPrice) {
          const savingsPerUnit = cartEntry.appliedPrice - dealPrice;
          const totalItemSavings = savingsPerUnit * qty;

          result.totalSavings += totalItemSavings;
          result.itemDiscounts[cartEntry.product.id] = {
            originalPrice: cartEntry.appliedPrice,
            discountedPrice: dealPrice,
            savingsPerUnit,
            totalItemSavings,
            appliedDealTitle: deal.title
          };

          result.appliedDeals.push({
            dealId: deal.id,
            dealTitle: deal.title,
            dealType: 'discount_price',
            savingsAmount: totalItemSavings,
            targetProductId: cartEntry.product.id,
            targetProductName: cartEntry.product.name,
            description: `خصم ${savingsPerUnit.toLocaleString()} لكل قطعة (إجمالي الوفر: ${totalItemSavings.toLocaleString()})`
          });
        }
      }

      // 2. VOLUME DISCOUNT DEAL (خصم تصاعدي للكميات الكبيرة)
      else if (deal.dealType === 'volume_discount') {
        const dealPrice = deal.dealPrice !== undefined ? deal.dealPrice : (
          deal.discountPercentage 
            ? Math.round(cartEntry.appliedPrice * (1 - deal.discountPercentage / 100))
            : cartEntry.appliedPrice
        );

        if (dealPrice < cartEntry.appliedPrice) {
          const savingsPerUnit = cartEntry.appliedPrice - dealPrice;
          const totalItemSavings = savingsPerUnit * qty;

          result.totalSavings += totalItemSavings;
          result.itemDiscounts[cartEntry.product.id] = {
            originalPrice: cartEntry.appliedPrice,
            discountedPrice: dealPrice,
            savingsPerUnit,
            totalItemSavings,
            appliedDealTitle: deal.title
          };

          result.appliedDeals.push({
            dealId: deal.id,
            dealTitle: deal.title,
            dealType: 'volume_discount',
            savingsAmount: totalItemSavings,
            targetProductId: cartEntry.product.id,
            targetProductName: cartEntry.product.name,
            description: `سعر جملة خاص لشراء ${minQty} قطع فأكثر (وفر ${totalItemSavings.toLocaleString()})`
          });
        }
      }

      // 3. BOGO / BUNDLE DEAL (اشترِ X واحصل على Y مجاناً)
      else if (deal.dealType === 'bundle_bogo') {
        const bundlesCount = Math.floor(qty / minQty);
        const rewardQtyPerBundle = Math.max(1, deal.rewardQty || 1);
        const wantedGiftQty = bundlesCount * rewardQtyPerBundle;

        if (wantedGiftQty > 0 && deal.rewardProductId) {
          // Stock Validation: Check real stock of the reward product
          let grantedGiftQty = wantedGiftQty;
          
          if (inventoryMap && inventoryMap[deal.rewardProductId]) {
            const currentStock = inventoryMap[deal.rewardProductId].stock;
            if (currentStock <= 0) {
              grantedGiftQty = 0; // Out of stock on shelf, prevent phantom gift
            } else if (currentStock < wantedGiftQty) {
              grantedGiftQty = currentStock; // Grant available stock
            }
          }

          if (grantedGiftQty > 0) {
            const rewardPrice = deal.rewardProductPrice || (
              inventoryMap && inventoryMap[deal.rewardProductId]?.price 
                ? inventoryMap[deal.rewardProductId].price 
                : 0
            );
            const giftSavings = rewardPrice * grantedGiftQty;

            result.totalSavings += giftSavings;

            result.freeGifts.push({
              productId: deal.rewardProductId,
              productName: deal.rewardProductName || 'هدية ترويجية مجانية 🎁',
              barcode: deal.rewardBarcode,
              quantity: grantedGiftQty,
              price: 0,
              originalPrice: rewardPrice,
              isPromotionalGift: true,
              dealId: deal.id,
              dealTitle: deal.title,
              imageUrl: deal.rewardImageUrl
            });

            result.appliedDeals.push({
              dealId: deal.id,
              dealTitle: deal.title,
              dealType: 'bundle_bogo',
              savingsAmount: giftSavings,
              targetProductId: cartEntry.product.id,
              targetProductName: cartEntry.product.name,
              rewardProductId: deal.rewardProductId,
              rewardProductName: deal.rewardProductName,
              rewardQty: grantedGiftQty,
              description: `هدية مجانية: ${grantedGiftQty}x ${deal.rewardProductName || 'منتج هدية'} (قيمة الهدية: ${giftSavings.toLocaleString()})`
            });
          }
        }
      }
    }
  }

  result.hasActivePromotions = result.appliedDeals.length > 0;
  return result;
};

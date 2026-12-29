export type DealType = 'discount_price' | 'bundle_bogo' | 'volume_discount';

export interface PromotionDeal {
  id: string;
  shopId: string;
  title: string;
  description?: string;
  dealType: DealType;
  
  // Target Product
  targetProductId: string;
  targetProductName: string;
  targetBarcode?: string;
  targetPrice: number;
  targetImageUrl?: string;
  
  // BOGO / Reward Product
  rewardProductId?: string;
  rewardProductName?: string;
  rewardBarcode?: string;
  rewardQty?: number;
  rewardProductPrice?: number;
  rewardImageUrl?: string;
  
  // Pricing & Conditions
  dealPrice?: number; // Discounted unit price
  discountPercentage?: number; // Explicit or calculated percentage
  minOrderQty: number; // Minimum quantity required to trigger the deal (default: 1 for discount, 2 for BOGO)
  
  // Quotas & Stock Guard
  allocatedStock?: number; // Total units allocated to this promotion
  remainingStock?: number;
  usedCount?: number; // How many times this promotion was redeemed
  
  // Schedule & State
  startDate?: string;
  endDate?: string;
  isActive: boolean;
  bannerImage?: string;
  
  createdAt?: any;
  updatedAt?: any;
}

export interface PromotionalRewardItem {
  productId: string;
  productName: string;
  barcode?: string;
  quantity: number;
  price: 0;
  originalPrice: number;
  isPromotionalGift: true;
  dealId: string;
  dealTitle: string;
  imageUrl?: string;
}

export interface AppliedDealBreakdown {
  dealId: string;
  dealTitle: string;
  dealType: DealType;
  savingsAmount: number;
  targetProductId: string;
  targetProductName: string;
  rewardProductId?: string;
  rewardProductName?: string;
  rewardQty?: number;
  description: string;
}

export interface CartPromotionEvaluation {
  appliedDeals: AppliedDealBreakdown[];
  totalSavings: number;
  freeGifts: PromotionalRewardItem[];
  itemDiscounts: Record<string, {
    originalPrice: number;
    discountedPrice: number;
    savingsPerUnit: number;
    totalItemSavings: number;
    appliedDealTitle: string;
  }>;
  hasActivePromotions: boolean;
}

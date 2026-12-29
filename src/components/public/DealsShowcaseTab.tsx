import React, { useMemo } from 'react';
import { 
  Sparkles, 
  Gift, 
  Flame, 
  Tag, 
  Clock, 
  ShoppingBag, 
  Layers, 
  Check, 
  Plus, 
  Percent, 
  ArrowRight,
  ShieldCheck,
  Zap
} from 'lucide-react';
import { PromotionDeal } from '../../types/promotions';
import { PortalProduct, CartEntry } from './QuickOrderPortal';
import { StandardCurrency, SUPPORTED_CURRENCIES } from '../../services/currencyService';
import { ProductImage } from '../common/ProductImage';

interface DealsShowcaseTabProps {
  deals: PromotionDeal[];
  products: PortalProduct[];
  selectedCurrency: StandardCurrency;
  convertPrice: (amount: number, targetCurr: StandardCurrency) => number;
  shopBaseCurrency: StandardCurrency;
  onAddToCart: (product: PortalProduct, quantity?: number) => void;
  cart: Record<string, CartEntry>;
  loading?: boolean;
}

export const DealsShowcaseTab: React.FC<DealsShowcaseTabProps> = ({
  deals,
  products,
  selectedCurrency,
  convertPrice,
  shopBaseCurrency,
  onAddToCart,
  cart,
  loading = false
}) => {
  // Map products by ID and Barcode for fast lookup
  const productMap = useMemo(() => {
    const map = new Map<string, PortalProduct>();
    products.forEach(p => {
      map.set(p.id, p);
      if (p.barcode) map.set(p.barcode, p);
    });
    return map;
  }, [products]);

  // Active Deals
  const activeDeals = useMemo(() => {
    return deals.filter(d => d.isActive);
  }, [deals]);

  if (loading) {
    return (
      <div className="py-24 text-center space-y-4">
        <div className="w-16 h-16 mx-auto rounded-3xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center animate-pulse text-amber-400">
          <Flame size={32} />
        </div>
        <p className="text-sm font-bold text-slate-300">جاري تحميل أحدث العروض والخصومات الترويجية...</p>
      </div>
    );
  }

  if (activeDeals.length === 0) {
    return (
      <div className="py-20 text-center space-y-4 bg-gradient-to-b from-slate-900/60 to-slate-950/60 rounded-3xl border border-slate-800/80 p-8 shadow-inner">
        <div className="w-16 h-16 mx-auto rounded-3xl bg-slate-800/50 border border-slate-700/50 flex items-center justify-center text-slate-500">
          <Gift size={32} />
        </div>
        <div className="space-y-1">
          <h3 className="text-base font-black text-slate-200">لا توجد عروض ترويجية نشطة حالياً</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            تابع المتجر بانتظام، يتم إطلاق عروض وتخفيضات أسبوعية وباقات هدايا مجانية مميزة!
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      
      {/* 🌟 Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-amber-950/40 via-yellow-950/20 to-slate-900 border border-amber-500/30 p-5 sm:p-6 shadow-2xl">
        <div className="absolute -left-12 -bottom-12 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 backdrop-blur-md">
              <Flame size={14} className="text-amber-400 animate-pulse" />
              <span>مهرجان التوفير الذكي • Smart Deals & BOGO</span>
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white tracking-wide">
              عروض وخصومات ترويجية حصرية 🔥
            </h2>
            <p className="text-xs text-slate-300 font-medium">
              أضف العرض إلى سلتك وسيتم تطبيق الخصومات والهدايا المجانية تلقائياً عند الدفع!
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-bold text-amber-400/90 bg-slate-950/60 px-3.5 py-2 rounded-2xl border border-amber-500/20">
            <Sparkles size={16} />
            <span>{activeDeals.length} عرض نشط متاح الآن</span>
          </div>
        </div>
      </div>

      {/* 💎 Deals Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
        {activeDeals.map((deal) => {
          // Find target product in catalog
          const targetProduct = productMap.get(deal.targetProductId) || 
            (deal.targetBarcode ? productMap.get(deal.targetBarcode) : undefined);
          
          const targetPrice = targetProduct?.price || deal.targetPrice || 0;
          const displayTargetPrice = convertPrice(targetPrice, selectedCurrency);

          // Discounted Price
          let calculatedDealPrice = deal.dealPrice;
          if (calculatedDealPrice === undefined && deal.discountPercentage) {
            calculatedDealPrice = Math.round(targetPrice * (1 - deal.discountPercentage / 100));
          }
          const displayDealPrice = calculatedDealPrice !== undefined 
            ? convertPrice(calculatedDealPrice, selectedCurrency) 
            : undefined;

          // Unit Savings
          const unitSavings = calculatedDealPrice !== undefined && targetPrice > calculatedDealPrice 
            ? targetPrice - calculatedDealPrice 
            : 0;
          const displaySavings = convertPrice(unitSavings, selectedCurrency);

          // Reward product for BOGO
          const rewardProduct = deal.rewardProductId 
            ? (productMap.get(deal.rewardProductId) || (deal.rewardBarcode ? productMap.get(deal.rewardBarcode) : undefined))
            : undefined;

          // Quantity in Cart
          const currentInCart = targetProduct ? (cart[targetProduct.id]?.quantity || 0) : 0;
          const isConditionMet = currentInCart >= deal.minOrderQty;

          // Badges and Types
          let typeBadgeText = 'تخفيض سعر';
          let typeBadgeClass = 'bg-rose-500/20 text-rose-300 border-rose-500/40';
          if (deal.dealType === 'bundle_bogo') {
            typeBadgeText = 'اشترِ واحصل على هدية 🎁';
            typeBadgeClass = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
          } else if (deal.dealType === 'volume_discount') {
            typeBadgeText = 'خصم كميات جملة ⚡';
            typeBadgeClass = 'bg-blue-500/20 text-blue-300 border-blue-500/40';
          }

          // Savings Badge Calculation
          let savingsPercentBadge = '';
          if (deal.dealType === 'discount_price' || deal.dealType === 'volume_discount') {
            if (deal.discountPercentage) {
              savingsPercentBadge = `خصم ${deal.discountPercentage}%`;
            } else if (targetPrice > 0 && calculatedDealPrice !== undefined) {
              const pct = Math.round(((targetPrice - calculatedDealPrice) / targetPrice) * 100);
              savingsPercentBadge = pct > 0 ? `وفر ${pct}%` : 'سعر مميز';
            }
          } else if (deal.dealType === 'bundle_bogo') {
            savingsPercentBadge = `هدية مجانية 🎁`;
          }

          const currencySymbol = SUPPORTED_CURRENCIES[selectedCurrency].symbol;

          return (
            <div
              key={deal.id}
              className="group relative rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900/95 to-slate-950 border border-amber-500/30 hover:border-amber-400 p-5 shadow-xl hover:shadow-amber-500/10 transition-all duration-300 flex flex-col justify-between"
            >
              {/* Pulsing subtle gold aura */}
              <div className="absolute inset-0 rounded-3xl bg-amber-500/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />

              <div>
                {/* Top Tags Bar */}
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className={`px-2.5 py-1 rounded-xl text-[11px] font-black border ${typeBadgeClass}`}>
                    {typeBadgeText}
                  </span>

                  {savingsPercentBadge && (
                    <span className="px-3 py-1 rounded-full text-xs font-black bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow-md flex items-center gap-1">
                      <Zap size={12} className="fill-slate-950" />
                      <span>{savingsPercentBadge}</span>
                    </span>
                  )}
                </div>

                {/* Deal Header */}
                <h3 className="text-base sm:text-lg font-black text-white group-hover:text-amber-300 transition-colors line-clamp-2 mb-1.5">
                  {deal.title}
                </h3>
                {deal.description && (
                  <p className="text-xs text-slate-400 font-medium line-clamp-2 mb-3 leading-relaxed">
                    {deal.description}
                  </p>
                )}

                {/* Main Product Showcase Box */}
                <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 mb-4 flex items-center gap-3">
                  {/* Image */}
                  <div className="w-16 h-16 rounded-xl overflow-hidden shrink-0">
                    <ProductImage
                      src={deal.targetImageUrl || targetProduct?.imageUrl}
                      name={deal.targetProductName || targetProduct?.name || 'صنف العرض'}
                      category={targetProduct?.category}
                      aspect="square"
                      className="w-full h-full rounded-xl"
                    />
                  </div>

                  {/* Target Info */}
                  <div className="flex-1 min-w-0">
                    <span className="text-[10px] font-bold text-slate-400 block truncate">
                      المنتج الأساسي المطلوب:
                    </span>
                    <h4 className="text-xs font-black text-white truncate">
                      {deal.targetProductName || targetProduct?.name || 'صنف العرض'}
                    </h4>

                    {/* Price Comparison */}
                    <div className="flex items-baseline gap-2 mt-1">
                      {displayDealPrice !== undefined && displayDealPrice < displayTargetPrice ? (
                        <>
                          <span className="text-sm font-black text-amber-400 font-mono">
                            {displayDealPrice.toLocaleString(undefined, {
                              minimumFractionDigits: SUPPORTED_CURRENCIES[selectedCurrency].fractionDigits,
                              maximumFractionDigits: SUPPORTED_CURRENCIES[selectedCurrency].fractionDigits
                            })} {currencySymbol}
                          </span>
                          <span className="text-xs text-slate-500 line-through font-mono">
                            {displayTargetPrice.toLocaleString()} {currencySymbol}
                          </span>
                        </>
                      ) : (
                        <span className="text-sm font-black text-white font-mono">
                          {displayTargetPrice.toLocaleString()} {currencySymbol}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* BOGO Reward Product Highlight Box (If bundle deal) */}
                {deal.dealType === 'bundle_bogo' && deal.rewardProductName && (
                  <div className="mb-4 bg-gradient-to-r from-emerald-950/40 via-emerald-900/20 to-slate-950 border border-emerald-500/40 rounded-2xl p-3 flex items-center gap-3 shadow-md">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400 flex items-center justify-center shrink-0">
                      <Gift size={20} className="animate-bounce" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400">
                          الهدية المجانية التلقائية:
                        </span>
                        <span className="text-[10px] bg-emerald-500 text-slate-950 font-black px-1.5 py-0.2 rounded-md">
                          مجاناً 100%
                        </span>
                      </div>
                      <div className="text-xs font-black text-emerald-100 truncate">
                        {deal.rewardQty || 1}x {deal.rewardProductName}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {deal.rewardProductPrice ? (
                          <span>قيمتها الأصلية: {convertPrice(deal.rewardProductPrice, selectedCurrency).toLocaleString()} {currencySymbol}</span>
                        ) : (
                          <span>تُضاف للسلة بقيمة 0.00 ريال فوراً</span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Conditions & Stock Guard Info */}
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-bold mb-4 px-1">
                  <span className="flex items-center gap-1">
                    <Check size={13} className="text-amber-400" />
                    <span>الحد الأدنى للتفعيل: {deal.minOrderQty} {deal.minOrderQty > 1 ? 'قطع' : 'قطعة'}</span>
                  </span>

                  {deal.allocatedStock ? (
                    <span className="text-amber-400/90 font-mono">
                      متبقي: {Math.max(0, deal.allocatedStock - (deal.usedCount || 0))} بالعرض
                    </span>
                  ) : (
                    <span className="text-emerald-400/90 flex items-center gap-1">
                      <ShieldCheck size={12} />
                      <span>متوفر في المخزون</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Action Button */}
              <div>
                {targetProduct ? (
                  <button
                    type="button"
                    onClick={() => {
                      // Add required quantity directly to activate deal immediately
                      const addQty = Math.max(1, deal.minOrderQty);
                      onAddToCart(targetProduct, addQty);
                    }}
                    className="w-full py-3 bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-2xl text-xs sm:text-sm shadow-lg shadow-amber-500/20 active:scale-98 transition-all flex items-center justify-center gap-2 group-hover:brightness-105"
                  >
                    <ShoppingBag size={16} />
                    <span>
                      {isConditionMet 
                        ? `العرض نشط بسلتك (${currentInCart} قطع) • أضف المزيد` 
                        : `إضافة العرض للسلة (${deal.minOrderQty} قطع)`
                      }
                    </span>
                  </button>
                ) : (
                  <div className="w-full py-2.5 bg-slate-800 text-slate-500 text-center rounded-2xl text-xs font-bold">
                    غير متوفر مؤقتاً في الكتالوج
                  </div>
                )}
              </div>

            </div>
          );
        })}
      </div>

    </div>
  );
};

export default DealsShowcaseTab;

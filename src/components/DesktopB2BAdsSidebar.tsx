import React, { useState, useEffect } from 'react';
import {
  Megaphone,
  ChevronLeft,
  ChevronRight,
  Phone,
  MessageSquare,
  Store,
  Eye,
  X
} from 'lucide-react';
import { B2BProductAd, ShopTier, levelToShopTier, subscribeToActiveB2BAds } from '../services/b2bAdsService';
import { COMMERCIAL_TIERS, resolveCommercialTierLevel } from '../utils/commercialTierHierarchy';
import { UserProfile } from '../types';

interface DesktopB2BAdsSidebarProps {
  profile: UserProfile | null;
  isDark?: boolean;
}

export default function DesktopB2BAdsSidebar({
  profile,
  isDark = true
}: DesktopB2BAdsSidebarProps) {
  const [ads, setAds] = useState<B2BProductAd[]>([]);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [selectedAdForModal, setSelectedAdForModal] = useState<B2BProductAd | null>(null);

  const viewerLevel = resolveCommercialTierLevel(profile);
  const viewerTier: ShopTier = levelToShopTier(viewerLevel === 0 ? 1 : viewerLevel);
  const viewerStoreId = profile?.ownerId || profile?.shopId || profile?.uid || '';

  useEffect(() => {
    const unsub = subscribeToActiveB2BAds(
      viewerTier,
      (activeList) => {
        // Show only ads from strictly upper tiers (and exclude own ads in feed to keep it clean for sourcing)
        const filtered = activeList.filter((ad) => {
          if (viewerLevel === 0) return true;
          return ad.storeId !== viewerStoreId;
        });
        setAds(filtered);
      },
      viewerStoreId
    );
    return () => unsub();
  }, [viewerTier, viewerLevel, viewerStoreId]);

  const buildWhatsAppHref = (ad: B2BProductAd) => {
    const phone = ad.storePhone || '777503191';
    const cleanPhone = phone.replace(/\D/g, '');
    const finalPhone = cleanPhone.startsWith('967') ? cleanPhone : `967${cleanPhone}`;
    const text = encodeURIComponent(
      `مرحباً ${ad.storeName}، أنا مهتم بعرضكم التجاري لمنتج: "${ad.productName}" بسعر: ${ad.price} ${ad.currency}. أود الاستفسار وطلب كمية.`
    );
    return `https://wa.me/${finalPhone}?text=${text}`;
  };

  const getTierBadge = (ad: B2BProductAd) => {
    const lvl =
      typeof ad.publisherTierLevel === 'number' && ad.publisherTierLevel >= 0 && ad.publisherTierLevel <= 5
        ? ad.publisherTierLevel
        : ad.publisherTier === 'importer'
          ? 1
          : ad.publisherTier === 'mega_wholesale'
            ? 2
            : ad.publisherTier === 'wholesale'
              ? 3
              : 4;
    const desc = COMMERCIAL_TIERS[lvl as 0 | 1 | 2 | 3 | 4 | 5] || COMMERCIAL_TIERS[3];
    return {
      label: `${desc.badgeEmoji} ${desc.shortLabelAr}`,
      color: desc.colorClass
    };
  };

  return (
    <>
      <aside
        id="desktop-b2b-ads-sidebar"
        className={`hidden xl:flex flex-col shrink-0 transition-all duration-300 border-r z-30 select-none ${
          isCollapsed ? 'w-12' : 'w-72 2xl:w-80'
        } ${
          isDark
            ? 'bg-slate-950/90 border-slate-800/80 text-white'
            : 'bg-slate-50/95 border-slate-200 text-slate-900'
        }`}
        style={{ minHeight: '100%' }}
        dir="rtl"
      >
        <div className="p-3.5 border-b border-white/5 flex items-center justify-between shrink-0">
          {!isCollapsed && (
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 text-slate-950 flex items-center justify-center font-black shadow-md shadow-amber-500/20">
                <Megaphone size={16} />
              </div>
              <div>
                <h4 className="text-xs font-black text-amber-400 flex items-center gap-1.5">
                  <span>بورصة الإعلانات الهرمية</span>
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                </h4>
                <p className="text-[10px] text-slate-400 font-bold">
                  عروض الطبقات الأعلى المصرح بها لك
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
            title={isCollapsed ? 'توسيع شريط الإعلانات' : 'طي الشريط'}
          >
            {isCollapsed ? <ChevronLeft size={16} /> : <ChevronRight size={16} />}
          </button>
        </div>

        {isCollapsed ? (
          <div className="flex-1 flex flex-col items-center py-4 space-y-4">
            <button
              onClick={() => setIsCollapsed(false)}
              className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 hover:bg-amber-500/30 cursor-pointer"
              title="عرض إعلانات المنتجات الهرمية"
            >
              <Megaphone size={18} />
            </button>
            <span className="text-[10px] font-black text-slate-400 [writing-mode:vertical-rl] rotate-180 tracking-widest">
              إعلانات ({ads.length})
            </span>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
            {ads.length === 0 ? (
              <div className="p-5 text-center bg-slate-900/40 rounded-2xl border border-white/5 space-y-2 mt-4">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-400 flex items-center justify-center mx-auto">
                  <Megaphone size={24} />
                </div>
                <h5 className="text-xs font-black text-white">لا توجد إعلانات نشطة لطبقتك الآن</h5>
                <p className="text-[11px] text-slate-400 leading-relaxed font-medium">
                  ستظهر هنا تلقائياً عروض الطبقات الأعلى منك فقط وفقاً لهرم الطبقات التجارية.
                </p>
              </div>
            ) : (
              ads.map((ad) => {
                const badge = getTierBadge(ad);
                const hasImg = ad.images && ad.images.length > 0;
                return (
                  <div
                    key={ad.id}
                    className="bg-slate-900/90 hover:bg-slate-850 border border-slate-800 hover:border-amber-500/40 rounded-2xl overflow-hidden transition-all duration-200 shadow-md group"
                  >
                    {hasImg ? (
                      <div
                        onClick={() => setSelectedAdForModal(ad)}
                        className="relative h-28 w-full bg-slate-950 overflow-hidden cursor-pointer"
                      >
                        <img
                          src={ad.images[0]}
                          alt={ad.productName}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                        <div className="absolute top-2 right-2 px-2 py-0.5 rounded-lg text-[9px] font-black backdrop-blur-md border shadow-sm border-white/10 bg-slate-950/80 text-white">
                          عرض ترويجي ⚡
                        </div>
                        <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-lg text-xs font-black font-mono bg-amber-500 text-slate-950 shadow-md">
                          {ad.price.toLocaleString()} {ad.currency}
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 bg-gradient-to-r from-slate-950 to-indigo-950/40 flex items-center justify-between border-b border-white/5">
                        <span className="text-[10px] font-black text-amber-400">⚡ عرض خاص مباشر</span>
                        <span className="text-xs font-mono font-black text-emerald-400">
                          {ad.price.toLocaleString()} {ad.currency}
                        </span>
                      </div>
                    )}

                    <div className="p-3 space-y-2">
                      <div className="flex items-start justify-between gap-1.5">
                        <h5
                          onClick={() => setSelectedAdForModal(ad)}
                          className="text-xs font-black text-white hover:text-amber-400 cursor-pointer line-clamp-1 transition-colors"
                          title={ad.productName}
                        >
                          {ad.productName}
                        </h5>
                      </div>

                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-slate-400 font-bold flex items-center gap-1">
                          <Store size={11} className="text-amber-400" />
                          <span className="line-clamp-1 max-w-[120px]">{ad.storeName}</span>
                        </span>
                        <span className={`px-1.5 py-0.5 rounded-md font-bold text-[9px] border ${badge.color}`}>
                          {badge.label}
                        </span>
                      </div>

                      {ad.description && (
                        <p className="text-[10px] text-slate-400 line-clamp-2 leading-relaxed">
                          {ad.description}
                        </p>
                      )}

                      <div className="pt-1 flex items-center gap-1.5 border-t border-white/5">
                        <a
                          href={buildWhatsAppHref(ad)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 py-1.5 px-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[10px] font-black flex items-center justify-center gap-1 cursor-pointer transition-colors active:scale-95 shadow-sm"
                          title="طلب أو تفاوض عبر واتساب"
                        >
                          <MessageSquare size={12} />
                          <span>طلب بالواتساب</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => setSelectedAdForModal(ad)}
                          className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs cursor-pointer transition-colors"
                          title="عرض تفاصيل الإعلان"
                        >
                          <Eye size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </aside>

      {selectedAdForModal && (
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 overflow-y-auto"
          dir="rtl"
        >
          <div className="relative w-full max-w-lg bg-slate-900 border border-amber-500/30 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            <div className="p-4 bg-slate-950 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Megaphone size={18} className="text-amber-400" />
                <h4 className="text-sm font-black text-white">تفاصيل العرض الترويجي الهرمي</h4>
              </div>
              <button
                onClick={() => setSelectedAdForModal(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-xl hover:bg-white/5 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto custom-scrollbar">
              {selectedAdForModal.images && selectedAdForModal.images.length > 0 && (
                <div className="space-y-2">
                  <div className="w-full h-56 rounded-2xl overflow-hidden bg-slate-950 border border-slate-800">
                    <img
                      src={selectedAdForModal.images[0]}
                      alt={selectedAdForModal.productName}
                      className="w-full h-full object-contain"
                    />
                  </div>
                  {selectedAdForModal.images.length > 1 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {selectedAdForModal.images.map((img, idx) => (
                        <div
                          key={idx}
                          className="w-16 h-16 rounded-xl overflow-hidden border border-slate-700 shrink-0"
                        >
                          <img src={img} alt="alt" className="w-full h-full object-cover" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-black text-white">{selectedAdForModal.productName}</h3>
                  <p className="text-xs text-slate-400 font-bold mt-0.5 flex items-center gap-1.5">
                    <Store size={13} className="text-amber-400" />
                    <span>المعلن: {selectedAdForModal.storeName}</span>
                  </p>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono font-black text-base">
                  {selectedAdForModal.price.toLocaleString()} {selectedAdForModal.currency}
                </div>
              </div>

              {selectedAdForModal.description && (
                <div className="bg-slate-950/70 p-3.5 rounded-2xl border border-white/5 text-xs text-slate-300 leading-relaxed">
                  {selectedAdForModal.description}
                </div>
              )}

              <div className="pt-2 flex items-center gap-3">
                <a
                  href={buildWhatsAppHref(selectedAdForModal)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 py-3 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-95"
                >
                  <MessageSquare size={16} />
                  <span>طلب مباشر عبر واتساب 💬</span>
                </a>

                {selectedAdForModal.storePhone && (
                  <a
                    href={`tel:${selectedAdForModal.storePhone}`}
                    className="p-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                    title="اتصال هاتفي"
                  >
                    <Phone size={16} />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

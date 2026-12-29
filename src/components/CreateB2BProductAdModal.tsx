import React, { useState, useEffect } from 'react';
import {
  X,
  Megaphone,
  Upload,
  Image as ImageIcon,
  CheckCircle,
  AlertCircle,
  Search,
  Clock,
  ShieldCheck,
  Trash2,
  Phone,
  Globe,
  Lock
} from 'lucide-react';
import { InventoryItem, UserProfile } from '../types';
import {
  publishB2BProductAd,
  getStoreAdConfig,
  getTodayPublishedAdsCount,
  StoreAdConfig,
  ShopTier,
  levelToShopTier
} from '../services/b2bAdsService';
import {
  AdVisibilityScope,
  COMMERCIAL_TIERS,
  CommercialTierLevel,
  getAllowedPublishTargetLevels,
  resolveCommercialTierLevel,
  sanitizeTargetLevelsForPublisher
} from '../utils/commercialTierHierarchy';

interface CreateB2BProductAdModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  inventory: InventoryItem[];
  preSelectedProduct?: InventoryItem | null;
  onAdPublished?: () => void;
}

export default function CreateB2BProductAdModal({
  isOpen,
  onClose,
  profile,
  inventory,
  preSelectedProduct,
  onAdPublished
}: CreateB2BProductAdModalProps) {
  const [config, setConfig] = useState<StoreAdConfig | null>(null);
  const [todayAdsCount, setTodayAdsCount] = useState(0);
  const [loadingConfig, setLoadingConfig] = useState(true);

  // Form states
  const [productSearch, setProductSearch] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<InventoryItem | null>(null);
  const [productName, setProductName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState<number | ''>('');
  const [currency, setCurrency] = useState('ر.ي');
  const [availableStock, setAvailableStock] = useState<number | ''>('');
  const [images, setImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [storePhone, setStorePhone] = useState('');

  // Phase 2: Canonical 0..5 Hierarchy Target Levels + Retail Citizen Share Scope
  const [selectedAudienceLevels, setSelectedAudienceLevels] = useState<CommercialTierLevel[]>([]);
  const [retailVisibilityScope, setRetailVisibilityScope] = useState<AdVisibilityScope>('linked_customers');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const effectiveStoreId = profile?.ownerId || profile?.shopId || profile?.uid || '';
  const effectiveStoreName = profile?.shopName || profile?.name || 'متجرنا';

  const resolvedProfileLevel = resolveCommercialTierLevel(profile);
  const publisherTierLevel: CommercialTierLevel =
    config?.tierLevel !== undefined
      ? config.tierLevel
      : resolvedProfileLevel === 0
        ? 0
        : resolvedProfileLevel;

  const isRetailPublisher = publisherTierLevel === 4;
  const allowedLowerLevels = getAllowedPublishTargetLevels(publisherTierLevel);
  const publisherDescriptor = COMMERCIAL_TIERS[publisherTierLevel] || COMMERCIAL_TIERS[4];

  // Load config & quota
  useEffect(() => {
    if (!isOpen || !effectiveStoreId) return;

    let isMounted = true;
    setLoadingConfig(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    Promise.all([
      getStoreAdConfig(effectiveStoreId),
      getTodayPublishedAdsCount(effectiveStoreId)
    ])
      .then(([cfg, count]) => {
        if (!isMounted) return;
        setConfig(cfg);
        setTodayAdsCount(count);
        const pubLvl = cfg.tierLevel ?? resolveCommercialTierLevel(profile);
        const allowed = getAllowedPublishTargetLevels(pubLvl);
        setSelectedAudienceLevels(allowed);
        setStorePhone(profile?.phone || '');
        setLoadingConfig(false);
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error(err);
        setLoadingConfig(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen, effectiveStoreId, profile]);

  useEffect(() => {
    if (preSelectedProduct) {
      selectProduct(preSelectedProduct);
    }
  }, [preSelectedProduct]);

  const selectProduct = (item: InventoryItem) => {
    setSelectedProduct(item);
    setProductName(item.name || '');
    setPrice(isRetailPublisher ? item.price || '' : item.wholesalePrice || item.price || '');
    setAvailableStock(item.stock || item.quantity || 1);
    setDescription(
      isRetailPublisher
        ? `عرض خاص من ${effectiveStoreName} على ${item.name}. متوفر حالياً وجاهز للتسليم.`
        : `عرض ترويجي خاص من ${effectiveStoreName} لسلعة ${item.name}. متوفر كمية وجاهز للتوريد الفوري.`
    );

    const prodImg = (item as any).image || (item as any).imageUrl || (item as any).photo;
    if (prodImg && !images.includes(prodImg)) {
      setImages([prodImg]);
    }
  };

  const toggleAudienceLevel = (lvl: CommercialTierLevel) => {
    if (!allowedLowerLevels.includes(lvl)) return;
    setSelectedAudienceLevels((prev) => {
      if (prev.includes(lvl)) {
        const next = prev.filter((x) => x !== lvl);
        return next.length > 0 ? next : prev;
      }
      return [...prev, lvl].sort((a, b) => a - b) as CommercialTierLevel[];
    });
  };

  const handleAddImageUrl = () => {
    if (!imageUrlInput.trim()) return;
    if (config && images.length >= config.maxImagesPerAd) {
      setErrorMessage(`الحد الأقصى للصور في باقتك هو ${config.maxImagesPerAd} صور لكل إعلان.`);
      return;
    }
    setImages((prev) => [...prev, imageUrlInput.trim()]);
    setImageUrlInput('');
    setErrorMessage(null);
  };

  const handleRemoveImage = (index: number) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (config && images.length >= config.maxImagesPerAd) {
      setErrorMessage(`الحد الأقصى للصور في باقتك هو ${config.maxImagesPerAd} صور لكل إعلان.`);
      return;
    }

    const reader = new FileReader();
    reader.onload = (uploadEvent) => {
      const base64 = uploadEvent.target?.result as string;
      if (base64) {
        setImages((prev) => [...prev, base64]);
        setErrorMessage(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const filteredInventory = inventory
    .filter((item) => {
      if (!productSearch) return false;
      const term = productSearch.toLowerCase();
      return (
        (item.name || '').toLowerCase().includes(term) ||
        (item.barcode || '').toLowerCase().includes(term)
      );
    })
    .slice(0, 5);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productName.trim()) {
      setErrorMessage('يرجى تحديد اسم المنتج أو اختيار صنف من المخزن.');
      return;
    }
    if (!price || Number(price) <= 0) {
      setErrorMessage('يرجى إدخال سعر ترويجي صالح للمنتج.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const finalAudienceLevels = isRetailPublisher
      ? ([5] as CommercialTierLevel[])
      : sanitizeTargetLevelsForPublisher(publisherTierLevel, selectedAudienceLevels);

    const finalTargetTiers: ShopTier[] = finalAudienceLevels.map(levelToShopTier);
    const finalScope: AdVisibilityScope = isRetailPublisher ? retailVisibilityScope : 'b2b_lower_tiers';

    const res = await publishB2BProductAd(
      {
        storeId: effectiveStoreId,
        storeName: effectiveStoreName,
        storePhone: storePhone.trim(),
        publisherTier: config?.tier || levelToShopTier(publisherTierLevel === 0 ? 1 : publisherTierLevel),
        publisherTierLevel,
        productId: selectedProduct?.id,
        productName: productName.trim(),
        description: description.trim(),
        price: Number(price),
        currency,
        availableStock: Number(availableStock) || 1,
        images,
        targetTiers: finalTargetTiers,
        allowedAudienceTiers: finalAudienceLevels,
        visibilityScope: finalScope,
        shareToAllCitizens: finalScope === 'all_citizens',
        displaySchedule: config?.displaySchedule || 'always'
      },
      config?.adDisplayDurationHours || 48
    );

    setIsSubmitting(false);

    if (res.success) {
      setSuccessMessage(res.message);
      setTodayAdsCount((prev) => prev + 1);

      setSelectedProduct(null);
      setProductName('');
      setDescription('');
      setPrice('');
      setAvailableStock('');
      setImages([]);

      if (onAdPublished) onAdPublished();

      setTimeout(() => {
        setSuccessMessage(null);
      }, 4500);
    } else {
      setErrorMessage(res.message);
    }
  };

  if (!isOpen) return null;

  const remainingDailyAds = config ? Math.max(0, config.dailyAdsLimit - todayAdsCount) : 0;
  const isQuotaExhausted = config ? todayAdsCount >= config.dailyAdsLimit : false;
  const canPublish = (isRetailPublisher || config?.canAdvertise) && !isQuotaExhausted;

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 overflow-y-auto"
      dir="rtl"
    >
      <div className="relative w-full max-w-2xl bg-slate-900 border border-amber-500/30 rounded-3xl shadow-2xl overflow-hidden my-8 animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-5 sm:p-6 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-amber-600 text-slate-950 flex items-center justify-center font-black shadow-lg shadow-amber-500/20">
              <Megaphone size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg font-black text-white">
                  {isRetailPublisher
                    ? 'نشر عرض وإعلان للمواطنين والزبائن'
                    : 'نشر إعلان هرمي للمنتج (B2B / B2C)'}
                </h3>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black border ${publisherDescriptor.colorClass}`}>
                  {publisherDescriptor.badgeEmoji} {publisherDescriptor.labelAr}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {isRetailPublisher
                  ? 'انشر عروض محلك لزبائنك المرتبطين في Store Pro أو شاركها للجميع من المواطنين (ممنوع النشر للتجار)'
                  : 'يظهر إعلانك حصرياً للطبقات الأدنى من طبقتك فقط — ولا يظهر للمنافسين أو الطبقات الأعلى'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl hover:bg-white/5 transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Status / Quota Banner */}
        <div className="bg-slate-950/70 px-6 py-3 border-b border-white/5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <Clock size={14} className="text-amber-400" />
            <span className="text-slate-300 font-bold">رصيد الإعلانات اليوم:</span>
            <span
              className={`font-black font-mono px-2 py-0.5 rounded-lg ${
                isQuotaExhausted ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              متبقي {remainingDailyAds} من {config?.dailyAdsLimit || 0} إعلانات
            </span>
          </div>

          <div className="flex items-center gap-2 text-slate-400 font-medium">
            <span>مدة الظهور:</span>
            <span className="text-amber-300 font-black">{config?.adDisplayDurationHours || 48} ساعة</span>
            <span>• أقصى صور:</span>
            <span className="text-indigo-300 font-black">{config?.maxImagesPerAd || 2}</span>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 max-h-[70vh] overflow-y-auto custom-scrollbar space-y-5">
          {errorMessage && (
            <div className="p-3.5 bg-rose-500/15 border border-rose-500/30 text-rose-200 rounded-2xl flex items-center gap-2 text-xs font-bold">
              <AlertCircle size={16} className="text-rose-400 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 rounded-2xl flex items-center gap-2 text-xs font-bold">
              <CheckCircle size={16} className="text-emerald-400 shrink-0" />
              <span>{successMessage}</span>
            </div>
          )}

          {!isRetailPublisher && !config?.canAdvertise && !loadingConfig && (
            <div className="p-4 bg-amber-500/10 border border-amber-500/30 text-amber-200 rounded-2xl text-xs space-y-2">
              <div className="flex items-center gap-2 font-black text-amber-400">
                <ShieldCheck size={18} />
                <span>صلاحية الإعلانات غير مفعلة لهذا المحل</span>
              </div>
              <p className="text-slate-300 leading-relaxed">
                تتطلب ميزة نشر الإعلانات التجارية تفعيل اشتراك الإعلانات من قبل إدارة المنظومة. يرجى التواصل مع إدارة النظام للتفعيل.
              </p>
            </div>
          )}

          {/* Product Quick Picker from Inventory */}
          <div className="space-y-2 bg-slate-950/40 p-4 rounded-2xl border border-white/5">
            <label className="text-xs font-black text-slate-300 flex items-center gap-2">
              <Search size={14} className="text-amber-400" />
              <span>اختيار منتج من المخزن (تعبئة فورية وتلقائية):</span>
            </label>
            <div className="relative">
              <input
                type="text"
                placeholder="ابحث بالاسم أو الباركود لاستيراد بيانات السلعة من المخزن..."
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="w-full bg-slate-800/80 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-amber-400"
              />
              {filteredInventory.length > 0 && (
                <div className="absolute top-full left-0 right-0 mt-1 bg-slate-850 border border-slate-700 rounded-xl shadow-xl z-20 overflow-hidden divide-y divide-slate-800">
                  {filteredInventory.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => {
                        selectProduct(item);
                        setProductSearch('');
                      }}
                      className="p-2.5 hover:bg-slate-800 cursor-pointer flex items-center justify-between text-xs transition-colors"
                    >
                      <div className="font-bold text-white">{item.name}</div>
                      <div className="text-amber-400 font-mono font-black">
                        {isRetailPublisher ? item.price : item.wholesalePrice || item.price} {currency}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Product Name */}
            <div>
              <label className="block text-xs font-black text-slate-300 mb-1.5">
                اسم المنتج المعلن عنه *
              </label>
              <input
                type="text"
                required
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder={
                  isRetailPublisher
                    ? 'مثال: شاحن أصلي سريع مع ضمان شهر - عرض خاص للزبائن'
                    : 'مثال: شاشات آيفون 14 أصلية - كمية جملة'
                }
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 font-bold"
              />
            </div>

            {/* Price & Currency & Stock */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-black text-slate-300 mb-1.5">
                  {isRetailPublisher ? 'سعر البيع للمواطن *' : 'السعر الترويجي / الجملة *'}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={price}
                    onChange={(e) => setPrice(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="0"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 font-mono font-bold"
                  />
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-black">
                    {currency}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-300 mb-1.5">العملة</label>
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 font-bold cursor-pointer"
                >
                  <option value="ر.ي">ريال يمني (ر.ي)</option>
                  <option value="سعودي">ريال سعودي (ر.س)</option>
                  <option value="دولار">دولار أمريكي ($)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-black text-slate-300 mb-1.5">الكمية المتوفرة للعرض</label>
                <input
                  type="number"
                  min="1"
                  value={availableStock}
                  onChange={(e) => setAvailableStock(e.target.value === '' ? '' : Number(e.target.value))}
                  placeholder="مثال: 50"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 font-mono font-bold"
                />
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-black text-slate-300 mb-1.5">
                وصف العرض والمواصفات والشروط
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="اكتب تفاصيل المنتج، الضمان، شروط التسليم..."
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-amber-400 leading-relaxed"
              />
            </div>

            {/* WhatsApp Contact Phone */}
            <div>
              <label className="block text-xs font-black text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Phone size={14} className="text-emerald-400" />
                <span>رقم التواصل والواتساب لطلبات الشراء</span>
              </label>
              <input
                type="text"
                value={storePhone}
                onChange={(e) => setStorePhone(e.target.value)}
                placeholder="77XXXXXXX"
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-400 font-mono font-bold"
              />
            </div>

            {/* Images Manager */}
            <div className="space-y-2 bg-slate-950/40 p-4 rounded-2xl border border-white/5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-black text-slate-300 flex items-center gap-1.5">
                  <ImageIcon size={14} className="text-indigo-400" />
                  <span>صور المنتج (الحد الأقصى: {config?.maxImagesPerAd || 2}):</span>
                </label>
                <span className="text-[11px] font-mono font-bold text-slate-500">
                  {images.length} / {config?.maxImagesPerAd || 2}
                </span>
              </div>

              {images.length > 0 && (
                <div className="flex items-center gap-3 flex-wrap">
                  {images.map((img, i) => (
                    <div
                      key={i}
                      className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-700 group"
                    >
                      <img src={img} alt="preview" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(i)}
                        className="absolute top-1 right-1 p-1 bg-rose-600/90 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                        title="حذف الصورة"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {(!config || images.length < config.maxImagesPerAd) && (
                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="text"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="رابط صورة مباشر (URL)..."
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={handleAddImageUrl}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold cursor-pointer"
                  >
                    إضافة رابط
                  </button>
                  <label className="px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1">
                    <Upload size={13} />
                    <span>رفع ملف</span>
                    <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>
              )}
            </div>

            {/* Phase 2: Hierarchical Target Audience / Retail Citizen Share Selector */}
            {isRetailPublisher ? (
              <div className="bg-slate-950/70 p-4 rounded-2xl border border-cyan-500/25 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black text-cyan-300">نطاق ظهور عرض التجزئة (للمواطنين فقط):</span>
                  <span className="text-[10px] font-bold text-slate-400">مخفي تلقائياً عن التجار</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRetailVisibilityScope('linked_customers')}
                    className={`p-3 rounded-xl border text-right transition-all cursor-pointer flex items-start gap-2.5 ${
                      retailVisibilityScope === 'linked_customers'
                        ? 'bg-cyan-500/15 border-cyan-400 text-white shadow-sm'
                        : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <Lock size={16} className="text-cyan-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-black">زبائن محلي المرتبطين فقط</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        يظهر فقط للزبائن المسجلين والمرتبطين بمتجرك في تطبيق Store Pro.
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRetailVisibilityScope('all_citizens')}
                    className={`p-3 rounded-xl border text-right transition-all cursor-pointer flex items-start gap-2.5 ${
                      retailVisibilityScope === 'all_citizens'
                        ? 'bg-emerald-500/15 border-emerald-400 text-white shadow-sm'
                        : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <Globe size={16} className="text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-black">🌐 مشاركة للجميع (عام للمواطنين)</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        يظهر العرض لعامة المواطنين في تطبيق Store Pro مع بقائه معزولاً عن التجار.
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-slate-950/60 p-4 rounded-2xl border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs text-slate-300 font-black">
                    الطبقات الأدنى المستهدفة (الإعلان الهرمي):
                  </span>
                  <span className="text-[10px] text-amber-300 font-bold">
                    لا يظهر للمنافسين ولا للطبقات الأعلى منك
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {allowedLowerLevels.map((lvl) => {
                    const desc = COMMERCIAL_TIERS[lvl];
                    const active = selectedAudienceLevels.includes(lvl);
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => toggleAudienceLevel(lvl)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer flex items-center gap-1.5 ${
                          active
                            ? 'bg-indigo-500/25 border-indigo-400 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-300'
                        }`}
                      >
                        <span>{desc.badgeEmoji}</span>
                        <span>{desc.shortLabelAr}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Submit Buttons */}
            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-black cursor-pointer"
              >
                إلغاء
              </button>

              <button
                type="submit"
                disabled={isSubmitting || !canPublish}
                className={`px-6 py-2.5 rounded-xl font-black text-xs flex items-center gap-2 cursor-pointer transition-all shadow-lg ${
                  canPublish
                    ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-yellow-500 text-slate-950 hover:brightness-110 shadow-amber-500/25 active:scale-95'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700'
                }`}
              >
                <Megaphone size={16} />
                <span>
                  {isSubmitting
                    ? 'جاري نشر الإعلان...'
                    : isRetailPublisher && retailVisibilityScope === 'all_citizens'
                      ? '🌐 نشر ومشاركة للجميع (للمواطنين)'
                      : isRetailPublisher
                        ? '🔒 نشر لزبائن محلي المرتبطين'
                        : 'نشر وتعميم الإعلان الهرمي 🚀'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

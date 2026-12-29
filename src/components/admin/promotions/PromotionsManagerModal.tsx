import React, { useState, useEffect, useMemo } from 'react';
import { 
  X, 
  Flame, 
  Plus, 
  Gift, 
  Percent, 
  TrendingDown, 
  Check, 
  Trash2, 
  Search, 
  Tag, 
  Calendar, 
  Sparkles, 
  Layers, 
  ShieldCheck, 
  AlertCircle, 
  ToggleLeft, 
  ToggleRight, 
  Edit3, 
  Zap, 
  Package, 
  BarChart2, 
  RefreshCw,
  ShoppingBag
} from 'lucide-react';
import { collection, getDocs, query, where, limit } from 'firebase/firestore';
import { db } from '../../../firebase';
import { PromotionDeal, DealType } from '../../../types/promotions';
import { 
  getShopDeals, 
  savePromotionDeal, 
  toggleDealActive, 
  deletePromotionDeal, 
  subscribeToShopDeals 
} from '../../../services/promotionEngine';

export interface ProductOption {
  id: string;
  name: string;
  price: number;
  stock: number;
  barcode?: string;
  category?: string;
  imageUrl?: string;
}

interface PromotionsManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  shopId: string;
  shopCurrency?: string;
}

export const PromotionsManagerModal: React.FC<PromotionsManagerModalProps> = ({
  isOpen,
  onClose,
  shopId,
  shopCurrency = 'ريال'
}) => {
  const [deals, setDeals] = useState<PromotionDeal[]>([]);
  const [loadingDeals, setLoadingDeals] = useState(true);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [rewardProductSearch, setRewardProductSearch] = useState('');

  // Mode: 'list' | 'create' | 'edit'
  const [viewMode, setViewMode] = useState<'list' | 'create' | 'edit'>('list');
  const [editingDealId, setEditingDealId] = useState<string | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dealType, setDealType] = useState<DealType>('discount_price');
  const [targetProductId, setTargetProductId] = useState('');
  const [dealPrice, setDealPrice] = useState<string>('');
  const [discountPercentage, setDiscountPercentage] = useState<string>('');
  const [minOrderQty, setMinOrderQty] = useState<number>(1);
  const [rewardProductId, setRewardProductId] = useState('');
  const [rewardQty, setRewardQty] = useState<number>(1);
  const [allocatedStock, setAllocatedStock] = useState<string>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [bannerImage, setBannerImage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 1. Subscribe to deals in real-time
  useEffect(() => {
    if (!isOpen || !shopId) return;
    setLoadingDeals(true);

    const unsub = subscribeToShopDeals(shopId, (fetched) => {
      setDeals(fetched);
      setLoadingDeals(false);
    });

    return () => unsub();
  }, [isOpen, shopId]);

  // 2. Fetch inventory products for selection
  useEffect(() => {
    if (!isOpen || !shopId) return;

    const fetchInventory = async () => {
      setLoadingProducts(true);
      try {
        const productList: ProductOption[] = [];

        // Check `items` collection (standard POS inventory)
        try {
          const itemsRef = collection(db, 'items');
          const qItems = query(itemsRef, where('ownerId', '==', shopId), limit(250));
          const snapItems = await getDocs(qItems);
          snapItems.forEach(d => {
            const data = d.data();
            productList.push({
              id: d.id,
              name: data.name || 'صنف',
              price: Number(data.price || data.retailPrice) || 0,
              stock: Number(data.stock) || 0,
              barcode: data.barcode || '',
              category: data.category || '',
              imageUrl: data.photo || data.imageUrl || ''
            });
          });
        } catch (e) {
          console.warn('Notice loading items collection:', e);
        }

        // Check `products` collection as fallback or supplement
        if (productList.length === 0) {
          try {
            const prodRef = collection(db, 'products');
            const qProd = query(prodRef, where('shopId', '==', shopId), limit(250));
            const snapProd = await getDocs(qProd);
            snapProd.forEach(d => {
              const data = d.data();
              productList.push({
                id: d.id,
                name: data.name || 'صنف',
                price: Number(data.price || data.retailPrice) || 0,
                stock: Number(data.stock) || 0,
                barcode: data.barcode || '',
                category: data.category || '',
                imageUrl: data.imageUrl || data.image || ''
              });
            });
          } catch (e) {
            console.warn('Notice loading products collection:', e);
          }
        }

        setProducts(productList);
      } catch (err) {
        console.warn('Failed fetching merchant products for promo manager:', err);
      } finally {
        setLoadingProducts(false);
      }
    };

    fetchInventory();
  }, [isOpen, shopId]);

  // Selected Target Product details
  const selectedTargetProduct = useMemo(() => {
    return products.find(p => p.id === targetProductId);
  }, [products, targetProductId]);

  // Selected Reward Product details
  const selectedRewardProduct = useMemo(() => {
    return products.find(p => p.id === rewardProductId);
  }, [products, rewardProductId]);

  // Reset form to blank
  const resetForm = () => {
    setTitle('');
    setDescription('');
    setDealType('discount_price');
    setTargetProductId('');
    setDealPrice('');
    setDiscountPercentage('');
    setMinOrderQty(1);
    setRewardProductId('');
    setRewardQty(1);
    setAllocatedStock('');
    setStartDate('');
    setEndDate('');
    setBannerImage('');
    setEditingDealId(null);
    setErrorMsg(null);
  };

  // Quick Presets (نماذج جاهزة وسريعة)
  const applyPreset = (type: 'clearance' | 'bogo' | 'flash_discount') => {
    resetForm();
    if (type === 'clearance') {
      setDealType('volume_discount');
      setMinOrderQty(5);
      setTitle('عرض تصفية كمية جملة (5 قطع فأكثر)');
      setDescription('اشترِ 5 حبات أو أكثر واحصل على سعر جملة خاص مخفض لكل حبة');
      if (selectedTargetProduct) {
        const discounted = Math.round(selectedTargetProduct.price * 0.8);
        setDealPrice(String(discounted));
        setDiscountPercentage('20');
      }
    } else if (type === 'bogo') {
      setDealType('bundle_bogo');
      setMinOrderQty(2);
      setRewardQty(1);
      setTitle('اشترِ 2 واحصل على 1 مجاناً 🎁');
      setDescription('اشترِ حبتين من هذا الصنف واحصل على صنف هدية ترويجية مجانية 100%');
    } else if (type === 'flash_discount') {
      setDealType('discount_price');
      setMinOrderQty(1);
      setTitle('سعر خاص لفترة محدودة 🔥');
      setDescription('تخفيض استثنائي على هذا الصنف لفترة محدودة حتى نفاد الكمية');
      if (selectedTargetProduct) {
        const discounted = Math.round(selectedTargetProduct.price * 0.75);
        setDealPrice(String(discounted));
        setDiscountPercentage('25');
      }
    }
    setViewMode('create');
  };

  // Populate form for editing
  const handleEditClick = (deal: PromotionDeal) => {
    setEditingDealId(deal.id);
    setTitle(deal.title);
    setDescription(deal.description || '');
    setDealType(deal.dealType);
    setTargetProductId(deal.targetProductId);
    setDealPrice(deal.dealPrice !== undefined ? String(deal.dealPrice) : '');
    setDiscountPercentage(deal.discountPercentage !== undefined ? String(deal.discountPercentage) : '');
    setMinOrderQty(deal.minOrderQty || 1);
    setRewardProductId(deal.rewardProductId || '');
    setRewardQty(deal.rewardQty || 1);
    setAllocatedStock(deal.allocatedStock !== undefined ? String(deal.allocatedStock) : '');
    setStartDate(deal.startDate || '');
    setEndDate(deal.endDate || '');
    setBannerImage(deal.bannerImage || '');
    setViewMode('edit');
  };

  // Handle Target Product change
  const handleSelectTargetProduct = (prod: ProductOption) => {
    setTargetProductId(prod.id);
    // If discount percentage already filled, recalculate dealPrice
    if (discountPercentage) {
      const pct = parseFloat(discountPercentage);
      if (!isNaN(pct)) {
        setDealPrice(String(Math.round(prod.price * (1 - pct / 100))));
      }
    } else if (!dealPrice && dealType === 'discount_price') {
      // Suggest 20% discount
      setDealPrice(String(Math.round(prod.price * 0.8)));
      setDiscountPercentage('20');
    }

    if (!title) {
      if (dealType === 'bundle_bogo') {
        setTitle(`عرض اشترِ 2 من ${prod.name} واحصل على هدية مجاناً`);
      } else {
        setTitle(`عرض خاص وتخفيض على ${prod.name}`);
      }
    }
  };

  // Synchronize price & percentage
  const handleDiscountPercentChange = (pctStr: string) => {
    setDiscountPercentage(pctStr);
    const pct = parseFloat(pctStr);
    if (!isNaN(pct) && selectedTargetProduct && pct >= 0 && pct <= 100) {
      const calculated = Math.round(selectedTargetProduct.price * (1 - pct / 100));
      setDealPrice(String(calculated));
    }
  };

  const handleDealPriceChange = (priceStr: string) => {
    setDealPrice(priceStr);
    const p = parseFloat(priceStr);
    if (!isNaN(p) && selectedTargetProduct && selectedTargetProduct.price > 0) {
      const pct = Math.round(((selectedTargetProduct.price - p) / selectedTargetProduct.price) * 100);
      setDiscountPercentage(String(Math.max(0, pct)));
    }
  };

  // Save deal
  const handleSaveDeal = async () => {
    setErrorMsg(null);
    if (!title.trim()) {
      setErrorMsg('يرجى كتابة عنوان العرض الترويجي');
      return;
    }
    if (!targetProductId) {
      setErrorMsg('يرجى اختيار الصنف الأساسي المستهدف للعرض من القائمة');
      return;
    }
    if (dealType === 'bundle_bogo' && !rewardProductId) {
      setErrorMsg('يرجى اختيار الصنف الهدية المجانية لعرض الباقة (BOGO)');
      return;
    }
    if ((dealType === 'discount_price' || dealType === 'volume_discount') && !dealPrice) {
      setErrorMsg('يرجى تحديد السعر التخفيضي للعرض');
      return;
    }

    setIsSaving(true);
    try {
      const targetProd = selectedTargetProduct;
      const rewardProd = selectedRewardProduct;

      await savePromotionDeal({
        id: editingDealId || undefined,
        shopId,
        title: title.trim(),
        description: description.trim(),
        dealType,
        targetProductId,
        targetProductName: targetProd?.name || '',
        targetBarcode: targetProd?.barcode || '',
        targetPrice: targetProd?.price || 0,
        targetImageUrl: targetProd?.imageUrl || '',
        rewardProductId: rewardProductId || undefined,
        rewardProductName: rewardProd?.name || undefined,
        rewardBarcode: rewardProd?.barcode || undefined,
        rewardQty: rewardProductId ? rewardQty : undefined,
        rewardProductPrice: rewardProd?.price || undefined,
        rewardImageUrl: rewardProd?.imageUrl || undefined,
        dealPrice: dealPrice ? parseFloat(dealPrice) : undefined,
        discountPercentage: discountPercentage ? parseFloat(discountPercentage) : undefined,
        minOrderQty: Math.max(1, minOrderQty),
        allocatedStock: allocatedStock ? parseInt(allocatedStock, 10) : undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        bannerImage: bannerImage.trim() || undefined,
        isActive: true
      });

      resetForm();
      setViewMode('list');
    } catch (err: unknown) {
      console.error('Failed saving deal:', err);
      setErrorMsg('حدث خطأ أثناء حفظ العرض، يرجى المحاولة ثانية');
    } finally {
      setIsSaving(false);
    }
  };

  // Toggle active status
  const handleToggle = async (deal: PromotionDeal) => {
    try {
      await toggleDealActive(deal.id, deal.isActive, shopId);
    } catch (err) {
      console.error('Failed toggling deal:', err);
    }
  };

  // Delete deal
  const handleDelete = async (dealId: string) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا العرض الترويجي نهائياً؟')) return;
    try {
      await deletePromotionDeal(dealId, shopId);
    } catch (err) {
      console.error('Failed deleting deal:', err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200" dir="rtl">
      <div className="w-full max-w-4xl max-h-[92vh] bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border border-amber-500/40 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-slate-100">
        
        {/* Top Header */}
        <div className="p-5 border-b border-slate-800 bg-slate-950/60 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center">
              <Flame size={24} className="animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-white">
                  محرك العروض والخصومات الترويجية الذكية
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  Smart BOGO Engine
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                تفعيل عروض التخفيض، باقات اشترِ واحصل على هدية مجاناً، وخصم الكميات
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {viewMode === 'list' ? (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setViewMode('create');
                }}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 rounded-xl text-xs font-black shadow-md flex items-center gap-1.5 transition-all active:scale-95"
              >
                <Plus size={16} />
                <span>إنشاء عرض جديد</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setViewMode('list');
                }}
                className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold transition-all"
              >
                العودة لقائمة العروض
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-all"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          
          {/* Quick Presets Bar (Always visible at top of list & create) */}
          <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
              <Zap size={16} className="text-amber-400 shrink-0" />
              <span>نماذج عروض سريعة جاهزة:</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => applyPreset('bogo')}
                className="flex-1 sm:flex-none px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-all flex items-center justify-center gap-1.5"
              >
                <Gift size={13} />
                <span>اشترِ واحصل على هدية مجاناً</span>
              </button>
              <button
                type="button"
                onClick={() => applyPreset('flash_discount')}
                className="flex-1 sm:flex-none px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-xs font-bold transition-all flex items-center justify-center gap-1.5"
              >
                <Flame size={13} />
                <span>سعر خاص لفترة محدودة</span>
              </button>
              <button
                type="button"
                onClick={() => applyPreset('clearance')}
                className="flex-1 sm:flex-none px-3 py-1.5 rounded-xl bg-blue-500/10 hover:bg-blue-500/20 text-blue-300 border border-blue-500/30 text-xs font-bold transition-all flex items-center justify-center gap-1.5"
              >
                <Package size={13} />
                <span>عرض تصفية كمية جملة</span>
              </button>
            </div>
          </div>

          {/* VIEW: CREATE / EDIT DEAL FORM */}
          {(viewMode === 'create' || viewMode === 'edit') && (
            <div className="bg-slate-900/90 border border-amber-500/30 rounded-3xl p-5 sm:p-6 space-y-5 shadow-xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2">
                  <Sparkles className="text-amber-400" size={18} />
                  <h3 className="text-sm sm:text-base font-black text-white">
                    {viewMode === 'edit' ? 'تعديل بيانات العرض الترويجي' : 'إنشاء عرض ترويجي جديد'}
                  </h3>
                </div>
                <span className="text-xs text-slate-400">
                  سيظهر العرض مباشرة في بوابة الزبون فور حفظه
                </span>
              </div>

              {errorMsg && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/40 rounded-xl flex items-center gap-2 text-rose-300 text-xs font-bold">
                  <AlertCircle size={16} className="shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Deal Type Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">نوع العرض الترويجي:</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setDealType('discount_price')}
                    className={`p-3.5 rounded-2xl border text-right transition-all flex flex-col justify-between ${
                      dealType === 'discount_price'
                        ? 'bg-rose-500/20 border-rose-500 text-white shadow-lg'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-black">🔥 تخفيض سعر مباشر</span>
                      <Percent size={16} className="text-rose-400" />
                    </div>
                    <span className="text-[11px] text-slate-400 leading-tight">
                      تخفيض السعر لصنف محدد بكمية معينة أو بنسبة مئوية
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDealType('bundle_bogo')}
                    className={`p-3.5 rounded-2xl border text-right transition-all flex flex-col justify-between ${
                      dealType === 'bundle_bogo'
                        ? 'bg-emerald-500/20 border-emerald-500 text-white shadow-lg'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-black">🎁 اشترِ واحصل على هدية (BOGO)</span>
                      <Gift size={16} className="text-emerald-400" />
                    </div>
                    <span className="text-[11px] text-slate-400 leading-tight">
                      اشترِ كمية X واحصل على صنف Y هدية مجانية تلقائياً بسعر 0.00
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDealType('volume_discount')}
                    className={`p-3.5 rounded-2xl border text-right transition-all flex flex-col justify-between ${
                      dealType === 'volume_discount'
                        ? 'bg-blue-500/20 border-blue-500 text-white shadow-lg'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-black">⚡ خصم كميات تصاعدي</span>
                      <Package size={16} className="text-blue-400" />
                    </div>
                    <span className="text-[11px] text-slate-400 leading-tight">
                      شراء كميات أكبر (مثلاً 5 حبات فأكثر) بسعر جملة خاص
                    </span>
                  </button>
                </div>
              </div>

              {/* Title & Description */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">عنوان العرض الترويجي *</label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="مثال: اشترِ 2 شاحن واحصل على كيبل مجاناً"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500 transition-all"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">وصف توضيحي أو شروط العرض</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="مثال: العرض ساري حتى نفاد الكمية في صالة العرض"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-xs text-white focus:outline-none focus:border-amber-500 transition-all"
                  />
                </div>
              </div>

              {/* Target Product Selection */}
              <div className="space-y-2 bg-slate-950/50 p-4 rounded-2xl border border-slate-800/80">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                    <Tag size={14} />
                    <span>المنتج الأساسي المستهدف بالعرض *</span>
                  </label>
                  {selectedTargetProduct && (
                    <span className="text-[11px] font-mono text-emerald-400 font-bold">
                      السعر الحالي: {selectedTargetProduct.price} {shopCurrency} • المخزون: {selectedTargetProduct.stock} حبة
                    </span>
                  )}
                </div>

                {/* Search in products */}
                <div className="relative">
                  <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="ابحث بالاسم أو الباركود لاختيار الصنف من المخزون..."
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl pr-9 pl-3.5 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-amber-500"
                  />
                </div>

                {/* Product Select List */}
                <div className="max-h-36 overflow-y-auto space-y-1 border border-slate-800 rounded-xl p-1 bg-slate-950">
                  {loadingProducts ? (
                    <div className="p-3 text-center text-xs text-slate-500">جاري تحميل أصناف المخزون...</div>
                  ) : products.filter(p => !productSearch || p.name.toLowerCase().includes(productSearch.toLowerCase()) || (p.barcode && p.barcode.includes(productSearch))).length === 0 ? (
                    <div className="p-3 text-center text-xs text-slate-500">لا توجد أصناف مطابقة للبحث</div>
                  ) : (
                    products
                      .filter(p => !productSearch || p.name.toLowerCase().includes(productSearch.toLowerCase()) || (p.barcode && p.barcode.includes(productSearch)))
                      .slice(0, 30)
                      .map(p => (
                        <div
                          key={p.id}
                          onClick={() => handleSelectTargetProduct(p)}
                          className={`p-2 rounded-lg cursor-pointer flex items-center justify-between text-xs transition-all ${
                            targetProductId === p.id 
                              ? 'bg-amber-500/20 border border-amber-500/50 text-white font-bold' 
                              : 'hover:bg-slate-900 text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <Package size={14} className={targetProductId === p.id ? 'text-amber-400' : 'text-slate-500'} />
                            <span className="truncate">{p.name}</span>
                            {p.barcode && <span className="text-[10px] text-slate-500 font-mono">({p.barcode})</span>}
                          </div>
                          <div className="flex items-center gap-2 font-mono shrink-0">
                            <span className="text-amber-400">{p.price} {shopCurrency}</span>
                            <span className="text-[10px] text-slate-500">| مخزون: {p.stock}</span>
                          </div>
                        </div>
                      ))
                  )}
                </div>
              </div>

              {/* BOGO Reward Product Picker (Only when dealType === 'bundle_bogo') */}
              {dealType === 'bundle_bogo' && (
                <div className="space-y-2 bg-emerald-950/20 p-4 rounded-2xl border border-emerald-500/30 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                      <Gift size={14} />
                      <span>الصنف الهدية المجانية التلقائية (بسعر 0.00 ريال للزبون) *</span>
                    </label>
                    {selectedRewardProduct && (
                      <span className="text-[11px] font-mono text-emerald-400 font-bold">
                        مخزون الهدية المتوفر: {selectedRewardProduct.stock} حبة
                      </span>
                    )}
                  </div>

                  <div className="relative">
                    <Search size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={rewardProductSearch}
                      onChange={(e) => setRewardProductSearch(e.target.value)}
                      placeholder="ابحث لاختيار صنف الهدية المجانية من المخزون..."
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl pr-9 pl-3.5 py-2 text-xs text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="max-h-36 overflow-y-auto space-y-1 border border-slate-800 rounded-xl p-1 bg-slate-950">
                    {products
                      .filter(p => !rewardProductSearch || p.name.toLowerCase().includes(rewardProductSearch.toLowerCase()) || (p.barcode && p.barcode.includes(rewardProductSearch)))
                      .slice(0, 30)
                      .map(p => (
                        <div
                          key={p.id}
                          onClick={() => {
                            setRewardProductId(p.id);
                            if (p.stock <= 0) {
                              alert('تنبيه: هذا الصنف غير متوفر حالياً في المخزون (الرصيد 0). تأكد من توفره في الرف ليتمكن النظام من منحه!');
                            }
                          }}
                          className={`p-2 rounded-lg cursor-pointer flex items-center justify-between text-xs transition-all ${
                            rewardProductId === p.id 
                              ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-200 font-bold' 
                              : 'hover:bg-slate-900 text-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <Gift size={14} className={rewardProductId === p.id ? 'text-emerald-400' : 'text-slate-500'} />
                            <span className="truncate">{p.name}</span>
                          </div>
                          <div className="flex items-center gap-2 font-mono shrink-0">
                            <span className="text-slate-400">قيمتها: {p.price} {shopCurrency}</span>
                            <span className={`text-[10px] ${p.stock <= 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                              (مخزون: {p.stock})
                            </span>
                          </div>
                        </div>
                      ))}
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <label className="text-xs font-bold text-slate-300">كمية الهدية المجانية لكل باقة:</label>
                    <input
                      type="number"
                      min={1}
                      value={rewardQty}
                      onChange={(e) => setRewardQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="w-20 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white font-mono text-center focus:outline-none focus:border-emerald-500"
                    />
                    <span className="text-xs text-slate-400">حبة مجاناً</span>
                  </div>
                </div>
              )}

              {/* Price / Discount Settings (for discount_price or volume_discount) */}
              {(dealType === 'discount_price' || dealType === 'volume_discount') && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-950/60 p-4 rounded-2xl border border-slate-800">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 block">السعر المخفض للقطعة ({shopCurrency}) *</label>
                    <input
                      type="number"
                      value={dealPrice}
                      onChange={(e) => handleDealPriceChange(e.target.value)}
                      placeholder="السعر بعد التخفيض"
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-amber-400 font-mono font-bold focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 block">نسبة الخصم %</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={discountPercentage}
                      onChange={(e) => handleDiscountPercentChange(e.target.value)}
                      placeholder="مثال: 25%"
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 block">الحد الأدنى للكمية للتفعيل</label>
                    <input
                      type="number"
                      min={1}
                      value={minOrderQty}
                      onChange={(e) => setMinOrderQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                      className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white font-mono text-center focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              )}

              {/* If BOGO, minimum order quantity input */}
              {dealType === 'bundle_bogo' && (
                <div className="flex items-center gap-3 bg-slate-950/60 p-3 rounded-2xl border border-slate-800 text-xs font-bold text-slate-300">
                  <span>اشترِ عدد:</span>
                  <input
                    type="number"
                    min={1}
                    value={minOrderQty}
                    onChange={(e) => setMinOrderQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                    className="w-20 bg-slate-900 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-white font-mono text-center focus:outline-none focus:border-emerald-500"
                  />
                  <span>حبات من الصنف الأساسي لتحصل على الهدية تلقائياً</span>
                </div>
              )}

              {/* Schedule, Quota & Stock Guard */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">حصة المخزون المخصصة للعرض</label>
                  <input
                    type="number"
                    min={1}
                    value={allocatedStock}
                    onChange={(e) => setAllocatedStock(e.target.value)}
                    placeholder="اختياري (مثال: 50 حبة)"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">تاريخ بداية العرض</label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">تاريخ انتهاء العرض</label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setViewMode('list');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition-all"
                >
                  إلغاء
                </button>

                <button
                  type="button"
                  disabled={isSaving}
                  onClick={handleSaveDeal}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 text-xs font-black shadow-lg shadow-amber-500/20 active:scale-95 transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>جاري حفظ العرض...</span>
                    </>
                  ) : (
                    <>
                      <Check size={16} />
                      <span>{viewMode === 'edit' ? 'حفظ التعديلات' : 'نشر وتفعيل العرض فوراً'}</span>
                    </>
                  )}
                </button>
              </div>

            </div>
          )}

          {/* VIEW: DEALS LIST */}
          {viewMode === 'list' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-slate-200 flex items-center gap-2">
                  <Flame size={16} className="text-amber-400" />
                  <span>العروض الترويجية المسجلة ({deals.length})</span>
                </h3>
                <span className="text-xs text-slate-400">
                  {deals.filter(d => d.isActive).length} عرض نشط حالياً
                </span>
              </div>

              {loadingDeals ? (
                <div className="py-16 text-center space-y-2">
                  <RefreshCw className="animate-spin text-amber-400 mx-auto" size={24} />
                  <p className="text-xs text-slate-400">جاري تحميل العروض الترويجية...</p>
                </div>
              ) : deals.length === 0 ? (
                <div className="py-16 text-center space-y-3 bg-slate-950/40 rounded-3xl border border-slate-800/80 p-6">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
                    <Flame size={28} />
                  </div>
                  <h4 className="text-sm font-black text-slate-200">لا توجد عروض ترويجية بعد</h4>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    ابدأ بإنشاء أول عرض ترويجي لجذب الزبائن ومضاعفة المبيعات عبر بوابة الطلب الذاتي
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setViewMode('create');
                    }}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black rounded-xl text-xs shadow-md transition-all inline-flex items-center gap-1.5"
                  >
                    <Plus size={14} />
                    <span>إنشاء أول عرض الآن</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {deals.map(deal => {
                    const isBogo = deal.dealType === 'bundle_bogo';
                    const isVolume = deal.dealType === 'volume_discount';

                    return (
                      <div
                        key={deal.id}
                        className={`rounded-2xl border p-4 transition-all flex flex-col justify-between ${
                          deal.isActive 
                            ? 'bg-slate-900/90 border-amber-500/30 hover:border-amber-400 shadow-lg' 
                            : 'bg-slate-950/60 border-slate-800/80 opacity-75'
                        }`}
                      >
                        <div>
                          {/* Top Row: Type & Status Toggle */}
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black border ${
                              isBogo 
                                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30' 
                                : isVolume 
                                ? 'bg-blue-500/10 text-blue-300 border-blue-500/30' 
                                : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                            }`}>
                              {isBogo ? 'اشترِ واحصل على هدية 🎁' : isVolume ? 'خصم كميات جملة ⚡' : 'تخفيض سعر مباشر 🔥'}
                            </span>

                            <button
                              type="button"
                              onClick={() => handleToggle(deal)}
                              className={`flex items-center gap-1.5 text-xs font-bold px-2 py-0.5 rounded-lg transition-all ${
                                deal.isActive 
                                  ? 'text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20' 
                                  : 'text-slate-500 bg-slate-800 hover:bg-slate-700'
                              }`}
                            >
                              {deal.isActive ? <ToggleRight size={20} /> : <ToggleLeft size={20} />}
                              <span>{deal.isActive ? 'مفعل' : 'معطل'}</span>
                            </button>
                          </div>

                          {/* Deal Title */}
                          <h4 className="text-sm font-black text-white line-clamp-1 mb-1">
                            {deal.title}
                          </h4>
                          {deal.description && (
                            <p className="text-[11px] text-slate-400 line-clamp-1 mb-2">
                              {deal.description}
                            </p>
                          )}

                          {/* Product Summary */}
                          <div className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-2.5 space-y-1 mb-3 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-slate-400 font-bold">المنتج المستهدف:</span>
                              <span className="text-slate-200 font-black truncate max-w-[200px]">
                                {deal.targetProductName}
                              </span>
                            </div>

                            {deal.dealPrice !== undefined ? (
                              <div className="flex items-center justify-between font-mono">
                                <span className="text-slate-400">سعر العرض:</span>
                                <div className="flex items-center gap-2">
                                  <span className="text-amber-400 font-black">{deal.dealPrice} {shopCurrency}</span>
                                  {deal.targetPrice > deal.dealPrice && (
                                    <span className="text-[10px] text-slate-500 line-through">{deal.targetPrice}</span>
                                  )}
                                </div>
                              </div>
                            ) : null}

                            {isBogo && deal.rewardProductName ? (
                              <div className="flex items-center justify-between text-emerald-400 font-bold">
                                <span>الهدية المجانية:</span>
                                <span>{deal.rewardQty || 1}x {deal.rewardProductName}</span>
                              </div>
                            ) : null}

                            <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1 border-t border-slate-800/60">
                              <span>الحد الأدنى: {deal.minOrderQty} قطعة</span>
                              {deal.allocatedStock ? (
                                <span className="text-amber-400/90 font-mono">
                                  تم استخدام: {deal.usedCount || 0} من {deal.allocatedStock}
                                </span>
                              ) : (
                                <span className="text-emerald-400/90">كمية غير محدودة</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Card Actions */}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-800/60">
                          <button
                            type="button"
                            onClick={() => handleEditClick(deal)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold transition-all flex items-center gap-1.5"
                          >
                            <Edit3 size={13} />
                            <span>تعديل</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(deal.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-all"
                            title="حذف العرض"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        </div>

      </div>
    </div>
  );
};

export default PromotionsManagerModal;

import React, { useState, useRef } from 'react';
import { 
  X, 
  Store, 
  MapPin, 
  Upload, 
  Image as ImageIcon, 
  Barcode, 
  Layers, 
  Check, 
  ShieldCheck, 
  Sparkles, 
  Globe, 
  Trash2, 
  User, 
  Phone, 
  Mail, 
  Lock, 
  Save, 
  Info, 
  Clock, 
  Eye, 
  EyeOff 
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AccountPrefixService } from '../services/accountPrefixService';
import { ImportFromContactsButton } from './ImportFromContactsButton';

export type BarcodeStrategyType = 'international' | 'custom_prefix';

export interface ShopFormValues {
  shopName: string;
  ownerName: string;
  phone: string;
  shopPhone?: string;
  address?: string;
  googleMapsUrl?: string;
  shopLogo?: string;
  barcodePrefix?: string;
  barcodeStrategy?: BarcodeStrategyType;
  businessType: 'importer' | 'mega_wholesale' | 'wholesale' | 'retailer';
  email: string;
  password?: string;
  subscriptionDuration?: string;
  subscriptionCustomDate?: string;
  planTier?: string;
  allowedPlatform?: string;
  maxDevicesCount?: number;
}

interface CreateShopModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (values: ShopFormValues) => Promise<void> | void;
  initialValues?: Partial<ShopFormValues>;
  isEditMode?: boolean;
  isSubmitting?: boolean;
}

export default function CreateShopModal({
  isOpen,
  onClose,
  onSubmit,
  initialValues,
  isEditMode = false,
  isSubmitting = false
}: CreateShopModalProps) {
  const [activeTab, setActiveTab] = useState<'info' | 'branding_barcode' | 'subscription'>('info');
  const [showPassword, setShowPassword] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState<ShopFormValues>({
    shopName: initialValues?.shopName || '',
    ownerName: initialValues?.ownerName || '',
    phone: initialValues?.phone || '',
    shopPhone: initialValues?.shopPhone || '',
    address: initialValues?.address || '',
    googleMapsUrl: initialValues?.googleMapsUrl || '',
    shopLogo: initialValues?.shopLogo || '',
    barcodePrefix: initialValues?.barcodePrefix || '',
    barcodeStrategy: initialValues?.barcodeStrategy || 'international',
    businessType: initialValues?.businessType || 'importer',
    email: initialValues?.email || '',
    password: initialValues?.password || '',
    subscriptionDuration: initialValues?.subscriptionDuration || '1year',
    subscriptionCustomDate: initialValues?.subscriptionCustomDate || '',
    planTier: initialValues?.planTier || 'royal',
    allowedPlatform: initialValues?.allowedPlatform || 'all',
    maxDevicesCount: initialValues?.maxDevicesCount || 3
  });

  // Re-sync when opened or initialValues change
  React.useEffect(() => {
    if (isOpen && initialValues) {
      setFormData(prev => ({
        ...prev,
        ...initialValues,
        barcodeStrategy: initialValues.barcodeStrategy || prev.barcodeStrategy || 'international'
      }));
    }
  }, [isOpen, initialValues]);

  if (!isOpen) return null;

  // Compress image client-side to ensure lightweight Base64 string (< 60KB)
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('يرجى اختيار ملف صورة صالح (PNG, JPG, WEBP)');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const MAX_WIDTH = 320;
        const MAX_HEIGHT = 320;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_WIDTH) {
            height *= MAX_WIDTH / width;
            width = MAX_WIDTH;
          }
        } else {
          if (height > MAX_HEIGHT) {
            width *= MAX_HEIGHT / height;
            height = MAX_HEIGHT;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL('image/webp', 0.85);
          setFormData(prev => ({ ...prev, shopLogo: compressedDataUrl }));
        }
      };
    };
    reader.readAsDataURL(file);
  };

  const currentPrefix = AccountPrefixService.getPrefix(formData.businessType, 'owner');
  const cleanPhone = AccountPrefixService.cleanRawPhone(formData.phone);
  const autoPrefixedUsername = cleanPhone ? AccountPrefixService.formatPrefixedUsername(cleanPhone, formData.businessType, 'owner') : '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.shopName || !formData.ownerName || !formData.phone) {
      alert('يرجى ملء كافة الحقول الأساسية المطلوبة أولاً');
      setActiveTab('info');
      return;
    }
    
    // Auto-standardize login identifier with role prefix if needed
    const finalCleanPhone = AccountPrefixService.cleanRawPhone(formData.phone);
    let finalEmail = formData.email?.trim() || '';
    if (!finalEmail || finalEmail === finalCleanPhone) {
      finalEmail = AccountPrefixService.formatPrefixedUsername(finalCleanPhone, formData.businessType, 'owner');
    }

    onSubmit({
      ...formData,
      email: finalEmail
    });
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto" dir="rtl">
      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-slate-900 border border-amber-500/30 rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-l from-amber-500/20 via-slate-900 to-slate-900 border-b border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center text-slate-950 shadow-md">
              <Store size={22} className="stroke-[2.5]" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white">
                {isEditMode ? 'تعديل بيانات ورخصة المحل' : 'سند إنشاء واشتراك محل جديد (مالك المنشأة)'}
              </h3>
              <p className="text-xs text-slate-400 font-medium">
                إدارة الهوية البصرية، موقع الخريطة، وآلية ترقيم الباركود ورخصة النظام
              </p>
            </div>
          </div>
          <button 
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-white/10 rounded-full transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-white/10 bg-slate-950/50 p-2 gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('info')}
            className={`flex-1 py-2 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'info'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Store size={15} />
            <span>1. البيانات الأساسية</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('branding_barcode')}
            className={`flex-1 py-2 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'branding_barcode'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Barcode size={15} />
            <span>2. الشعار، الخريطة والباركود</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('subscription')}
            className={`flex-1 py-2 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              activeTab === 'subscription'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <ShieldCheck size={15} />
            <span>3. رخصة الاشتراك والأجهزة</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* TAB 1: Basic Info */}
          {activeTab === 'info' && (
            <div className="space-y-4 animate-fade-in">
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950/70 border border-amber-500/25">
                <span className="text-xs font-black text-amber-300">تعبئة سريعة لبيانات المالك والتاجر:</span>
                <ImportFromContactsButton
                  compact
                  onImport={(contact) => {
                    setFormData((prev) => ({
                      ...prev,
                      ownerName: contact.name || prev.ownerName,
                      phone: contact.phone || prev.phone,
                      email: contact.email ? contact.email : prev.email
                    }));
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-black text-amber-300 block">تصنيف وفئة المتجر (المستوى التجاري) *</label>
                <select 
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-white outline-none focus:border-amber-400"
                  value={formData.businessType}
                  onChange={(e) => setFormData({ ...formData, businessType: e.target.value as any })}
                >
                  <option value="importer">👑 محل مستورد (مورّد وسلاسل توريد مستقلة)</option>
                  <option value="mega_wholesale">🏢 تاجر جملة الجملة (موزع رئيسي ومستودعات ضخمة)</option>
                  <option value="wholesale">💼 تاجر جملة (بيع تجاري للمحلات والموزعين)</option>
                  <option value="retailer">🛒 محل تجزئة (بيع مباشر للمستهلك والزبائن)</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">اسم المحل / المنشأة *</label>
                  <input 
                    required 
                    type="text" 
                    placeholder="مثال: مركز العزاني للإلكترونيات"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-white outline-none focus:border-amber-400"
                    value={formData.shopName}
                    onChange={(e) => setFormData({ ...formData, shopName: e.target.value })}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">اسم المالك / التاجر *</label>
                  <input 
                    required 
                    type="text" 
                    placeholder="مثال: محمد العزاني"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-white outline-none focus:border-amber-400"
                    value={formData.ownerName}
                    onChange={(e) => setFormData({ ...formData, ownerName: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">رقم هاتف المالك (الرئيسي) *</label>
                  <input 
                    required 
                    type="tel" 
                    placeholder="مثال: 770000000"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-white font-mono outline-none focus:border-amber-400"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">رقم هاتف المحل / الهاتف الأرضي</label>
                  <input 
                    type="tel" 
                    placeholder="مثال: 01234567 أو رقم آخر"
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-white font-mono outline-none focus:border-amber-400"
                    value={formData.shopPhone}
                    onChange={(e) => setFormData({ ...formData, shopPhone: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300 block">العنوان الجغرافي والمدينة</label>
                <input 
                  type="text" 
                  placeholder="مثال: صنعاء - شارع القصر - بجوار البريد"
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-white outline-none focus:border-amber-400"
                  value={formData.address}
                  onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                />
              </div>

              {!isEditMode && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-300 block">اسم الدخول / البريد الإلكتروني *</label>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono font-bold">
                        البادئة: {currentPrefix}
                      </span>
                    </div>
                    <input 
                      required 
                      type="text" 
                      placeholder={autoPrefixedUsername || `${currentPrefix}770000000`}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-mono text-emerald-400 font-bold outline-none focus:border-amber-400"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    />
                    {autoPrefixedUsername && (
                      <p className="text-[10px] text-zinc-400">
                        المعرف النظامي المولد: <span className="text-emerald-400 font-mono font-bold">{autoPrefixedUsername}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 block">كلمة السر *</label>
                    <div className="relative">
                      <input 
                        required={!isEditMode}
                        type={showPassword ? 'text' : 'password'}
                        placeholder="6 خانات على الأقل"
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 pl-9 text-xs sm:text-sm font-mono text-white outline-none focus:border-amber-400"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                      >
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Branding, Google Maps & Barcode Prefix */}
          {activeTab === 'branding_barcode' && (
            <div className="space-y-4 animate-fade-in">
              {/* 1) Google Maps URL */}
              <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                    <MapPin size={16} className="text-rose-400" />
                    <span>رابط موقع المحل على الخريطة (Google Maps URL)</span>
                  </label>
                  {formData.googleMapsUrl && (
                    <a 
                      href={formData.googleMapsUrl} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-[10px] text-sky-400 hover:underline flex items-center gap-1 font-bold"
                    >
                      <Globe size={12} /> اختبار الرابط ↗
                    </a>
                  )}
                </div>
                <input 
                  type="url"
                  placeholder="https://maps.google.com/?q=15.354,44.207 أو رابط خرائط جوجل المباشر"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-mono text-sky-300 outline-none focus:border-amber-400"
                  value={formData.googleMapsUrl}
                  onChange={(e) => setFormData({ ...formData, googleMapsUrl: e.target.value })}
                />
                <p className="text-[10px] text-slate-400">
                  يُحفظ الرابط في بيانات المتجر وسند التسليم ويسهل توجيه المندوبين وعملاء المتجر لموقعك الجغرافي مباشرة.
                </p>
              </div>

              {/* 2) Official Store Logo */}
              <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                    <ImageIcon size={16} className="text-amber-400" />
                    <span>شعار المحل الرسمي (Logo Uploader)</span>
                  </label>
                  <span className="text-[10px] text-slate-400">يُطبع تلقائياً برأس الفاتورة الحرارية 80/58 وفواتير النظام</span>
                </div>

                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-2xl bg-slate-900 border-2 border-dashed border-amber-500/40 flex items-center justify-center overflow-hidden shrink-0 relative group">
                    {formData.shopLogo ? (
                      <>
                        <img 
                          src={formData.shopLogo} 
                          alt="Store Logo" 
                          className="w-full h-full object-contain p-1"
                        />
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, shopLogo: '' })}
                          className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 flex items-center justify-center text-rose-400 transition-opacity cursor-pointer"
                          title="حذف الشعار"
                        >
                          <Trash2 size={18} />
                        </button>
                      </>
                    ) : (
                      <ImageIcon size={28} className="text-slate-600" />
                    )}
                  </div>

                  <div className="space-y-2 flex-1">
                    <input 
                      type="file" 
                      ref={fileInputRef}
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden" 
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-md transition-all active:scale-95"
                      >
                        <Upload size={14} />
                        <span>{formData.shopLogo ? 'استبدال الشعار' : 'رفع صورة الشعار'}</span>
                      </button>
                      {formData.shopLogo && (
                        <button
                          type="button"
                          onClick={() => setFormData({ ...formData, shopLogo: '' })}
                          className="px-3 py-2 rounded-xl bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 border border-rose-500/30 text-xs font-bold cursor-pointer"
                        >
                          إزالة
                        </button>
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400 leading-relaxed">
                      يتم ضغط الصورة تلقائياً لتناسب طابعات الإيصالات الفورية وتُطبع بالأبيض والأسود النقي وبأعلى دقة.
                    </p>
                  </div>
                </div>
              </div>

              {/* 3) Custom Barcode Prefix & Default Strategy */}
              <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-black text-amber-300 flex items-center gap-1.5">
                    <Barcode size={16} className="text-teal-400" />
                    <span>بادئة الباركود المخصص وآلية الترقيم للمحل</span>
                  </label>
                  <span className="text-[10px] text-slate-400">Barcode Prefix & Generation Strategy</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-300 block">
                      رمز / بادئة المحل المخصصة (Barcode Prefix):
                    </label>
                    <input 
                      type="text"
                      placeholder="مثال: az أو AML أو رمز المحل"
                      maxLength={8}
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-mono font-black text-amber-300 uppercase outline-none focus:border-amber-400"
                      value={formData.barcodePrefix}
                      onChange={(e) => setFormData({ ...formData, barcodePrefix: e.target.value.trim() })}
                    />
                    <p className="text-[10px] text-slate-400">
                      يُدمج هذا الرمز مع أرقام الأصناف المسجلة داخلياً لمنع تداخل المنتجات.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-300 block">
                      آلية الترقيم الافتراضية عند استلام بضاعة:
                    </label>
                    <div className="space-y-2 pt-1">
                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer hover:border-amber-500/50 transition-all">
                        <input 
                          type="radio" 
                          name="barcodeStrategy"
                          value="international"
                          checked={formData.barcodeStrategy === 'international'}
                          onChange={() => setFormData({ ...formData, barcodeStrategy: 'international' })}
                          className="accent-amber-500"
                        />
                        <span className="text-xs font-bold text-white">الباركود الموحد الدولي للمنتج (EAN-13 / UPC)</span>
                      </label>

                      <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-900 border border-slate-800 cursor-pointer hover:border-amber-500/50 transition-all">
                        <input 
                          type="radio" 
                          name="barcodeStrategy"
                          value="custom_prefix"
                          checked={formData.barcodeStrategy === 'custom_prefix'}
                          onChange={() => setFormData({ ...formData, barcodeStrategy: 'custom_prefix' })}
                          className="accent-amber-500"
                        />
                        <span className="text-xs font-bold text-white">
                          توليد باركود المحل المدمج: [
                          <span className="text-amber-400 font-mono font-black">{formData.barcodePrefix || 'رمز'}</span>
                          + تسلسلي فريد]
                        </span>
                      </label>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Subscription & Platforms */}
          {activeTab === 'subscription' && (
            <div className="space-y-4 animate-fade-in">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">مدة الاشتراك الأولي</label>
                  <select 
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-white outline-none focus:border-amber-400"
                    value={formData.subscriptionDuration}
                    onChange={(e) => setFormData({ ...formData, subscriptionDuration: e.target.value })}
                  >
                    <option value="1month">📅 شهر واحد (30 يوماً)</option>
                    <option value="3months">📅 3 شهور (ربع سنوي)</option>
                    <option value="6months">📅 6 شهور (نصف سنوي)</option>
                    <option value="1year">👑 سنة كاملة (12 شهر - الموصى به)</option>
                    <option value="lifetime">♾️ ترخيص مفتوح مدى الحياة</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">باقة ومستوى المنظومة</label>
                  <select 
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-white outline-none focus:border-amber-400"
                    value={formData.planTier}
                    onChange={(e) => setFormData({ ...formData, planTier: e.target.value })}
                  >
                    <option value="royal">💎 الباقة الماسية الملكية (كامل الصلاحيات والوحدات)</option>
                    <option value="gold">🌟 الباقة الذهبية الشاملة</option>
                    <option value="silver">⚡ الباقة الفضية المتقدمة</option>
                    <option value="basic">📦 الباقة الأساسية</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">المنصات المسموح تشغيلها</label>
                  <select 
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-white outline-none focus:border-amber-400"
                    value={formData.allowedPlatform}
                    onChange={(e) => setFormData({ ...formData, allowedPlatform: e.target.value })}
                  >
                    <option value="all">📱💻 جوال وكمبيوتر (كلاهما معاً)</option>
                    <option value="mobile">📱 تطبيق الجوال فقط</option>
                    <option value="desktop">💻 برنامج الكمبيوتر فقط</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-300 block">الحد الأقصى لأجهزة الكاشير المتصلة</label>
                  <input 
                    type="number"
                    min={1}
                    max={50}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-mono font-bold text-white outline-none focus:border-amber-400"
                    value={formData.maxDevicesCount}
                    onChange={(e) => setFormData({ ...formData, maxDevicesCount: parseInt(e.target.value) || 1 })}
                  />
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-200 flex items-center gap-2">
                <Sparkles size={18} className="text-amber-400 shrink-0" />
                <span>
                  يتم تطبيق هذه الإعدادات وعزل قاعدة بيانات المتجر والنسخ الاحتياطي تلقائياً بدقة أمنية صارمة.
                </span>
              </div>
            </div>
          )}

          {/* Footer Controls */}
          <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-700 text-slate-300 hover:bg-white/5 text-xs font-bold transition-all cursor-pointer"
            >
              إلغاء
            </button>

            <div className="flex items-center gap-2">
              {activeTab !== 'subscription' && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeTab === 'info') setActiveTab('branding_barcode');
                    else if (activeTab === 'branding_barcode') setActiveTab('subscription');
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-black transition-all cursor-pointer"
                >
                  التالي ⬅
                </button>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 text-xs font-black flex items-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer disabled:opacity-50"
              >
                <Save size={15} />
                <span>{isSubmitting ? 'جاري المعالجة والحفظ...' : (isEditMode ? 'تحديث وحفظ التعديلات' : 'إنشاء المحل وإصدار السند 🖨️')}</span>
              </button>
            </div>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

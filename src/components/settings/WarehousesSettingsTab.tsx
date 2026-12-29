import React from 'react';
import { motion } from 'motion/react';
import {
  Archive,
  Tag,
  Zap,
  RefreshCw,
  Loader2,
  Save,
  Truck,
  Users,
  Wrench,
  Gavel,
  Trash2,
  ShoppingBasket,
  Link2,
  Link2Off,
  ChevronDown,
  Plus,
  Image as ImageIcon,
  Upload,
  Package,
  X,
  MapPin,
  Activity,
  DollarSign,
  Banknote
} from 'lucide-react';
import { collection, addDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase';
import { uploadToMega } from '../../services/megaService';
import { UserProfile, Warehouse } from '../../types';

interface WarehousesSettingsTabProps {
  profile: UserProfile | null;
  effectiveStoreId: string;
  shopSettings: any;
  setShopSettings: React.Dispatch<React.SetStateAction<any>>;
  warehouses: Warehouse[];
  warehousesSubTab: 'mapping' | 'management' | 'quick-entry';
  setWarehousesSubTab: (tab: 'mapping' | 'management' | 'quick-entry') => void;
  newWarehouseName: string;
  setNewWarehouseName: (val: string) => void;
  newWarehouseCode: string;
  setNewWarehouseCode: (val: string) => void;
  newWarehouseLocation: string;
  setNewWarehouseLocation: (val: string) => void;
  isAddingWarehouse: boolean;
  setIsAddingWarehouse: (val: boolean) => void;
  quickEntryLabel: string;
  setQuickEntryLabel: (val: string) => void;
  quickEntryWarehouse: string;
  setQuickEntryWarehouse: (val: string) => void;
  quickEntryData: { name: string; stock: string; price: string; cost: string };
  setQuickEntryData: (val: { name: string; stock: string; price: string; cost: string }) => void;
  isQuickAdding: boolean;
  handleQuickEntry: (e: React.FormEvent) => void;
  saveSettings: () => void;
  isSaving: boolean;
  setStatus: (status: { type: 'success' | 'error' | 'info'; message: string } | null) => void;
}

export default function WarehousesSettingsTab({
  profile,
  effectiveStoreId,
  shopSettings,
  setShopSettings,
  warehouses,
  warehousesSubTab,
  setWarehousesSubTab,
  newWarehouseName,
  setNewWarehouseName,
  newWarehouseCode,
  setNewWarehouseCode,
  newWarehouseLocation,
  setNewWarehouseLocation,
  isAddingWarehouse,
  setIsAddingWarehouse,
  quickEntryLabel,
  setQuickEntryLabel,
  quickEntryWarehouse,
  setQuickEntryWarehouse,
  quickEntryData,
  setQuickEntryData,
  isQuickAdding,
  handleQuickEntry,
  saveSettings,
  isSaving,
  setStatus
}: WarehousesSettingsTabProps) {
  return (
    <motion.div
      key="warehouses"
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="space-y-6 md:space-y-8"
    >
      {/* Unified Warehouses, Brands/Units & Quick Inventory Entry Header */}
      <div className="bg-white dark:bg-navy-800 p-5 md:p-6 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-blue-500/10 text-blue-500 rounded-2xl flex items-center justify-center shrink-0">
            <Archive size={28} />
          </div>
          <div>
            <h3 className="text-lg md:text-xl font-black text-navy-900 dark:text-white">المخازن والأقسام والوحدات</h3>
            <p className="text-xs text-gray-500 font-bold">
              ربط المستودعات بالأقسام، إدارة الماركات والوحدات، والإدخال السريع للبضاعة
            </p>
          </div>
        </div>

        <div className="flex gap-2 p-1.5 bg-gray-100 dark:bg-navy-900 rounded-2xl border border-gray-200/60 dark:border-navy-700 flex-wrap">
          <button
            type="button"
            onClick={() => setWarehousesSubTab('mapping')}
            className={`px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
              warehousesSubTab === 'mapping'
                ? 'bg-brand-primary text-white shadow-sm'
                : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
            }`}
          >
            <Archive size={15} />
            ربط الأقسام والمستودعات
          </button>
          <button
            type="button"
            onClick={() => setWarehousesSubTab('management')}
            className={`px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
              warehousesSubTab === 'management'
                ? 'bg-brand-primary text-white shadow-sm'
                : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
            }`}
          >
            <Tag size={15} />
            الماركات والوحدات والتصنيفات
          </button>
          <button
            type="button"
            onClick={() => setWarehousesSubTab('quick-entry')}
            className={`px-4 py-2 rounded-xl font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
              warehousesSubTab === 'quick-entry'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-gray-500 hover:text-navy-900 dark:hover:text-white'
            }`}
          >
            <Zap size={15} />
            الإدخال السريع للبضاعة
          </button>
        </div>
      </div>

      {warehousesSubTab === 'mapping' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-white dark:bg-navy-800 p-6 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-sm items-center">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 bg-blue-500/10 text-blue-500 rounded-xl flex items-center justify-center shrink-0">
                <RefreshCw size={24} />
              </div>
              <div>
                <h4 className="font-black text-navy-900 dark:text-white">ذكاء التوجيه التلقائي للمخزون</h4>
                <p className="text-xs text-gray-500 mt-1">
                  عند البيع أو المرتجع، سيقوم النظام بخصم أو إضافة الكميات للمستودع المربوط هنا تلقائياً حسب المجال المختار.
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                onClick={saveSettings}
                disabled={isSaving}
                className="w-full md:w-auto px-8 py-4 bg-brand-primary text-white rounded-2xl font-black shadow-lg shadow-brand-primary/20 hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-3 cursor-pointer"
              >
                {isSaving ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} />}
                حفظ ربط المخازن والأقسام
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[
              { id: 'suppliers', label: 'سوق الموردين (المشتريات)', icon: Truck, desc: 'يوجه مبيعات الجملة وطلبات التوريد' },
              { id: 'customers', label: 'زبائن المحل (المبيعات)', icon: Users, desc: 'يوجه مبيعات العملاء المسجلين' },
              { id: 'maintenance', label: 'قسم الصيانة وقطع الغيار', icon: Wrench, desc: 'يوجه قطع الغيار المستخدمة في الصيانة' },
              { id: 'auction', label: 'قسم الحراج والحراج العام', icon: Gavel, desc: 'الجهة النهائية لبضائع الحراج بنوعيه' },
              { id: 'damaged', label: 'مخزن التالف والهوالك', icon: Trash2, desc: 'الجهة النهائية للبضائع غير الصالحة' },
              { id: 'cashSales', label: 'مبيع كاش (المحل)', icon: ShoppingBasket, desc: 'يوجه مبيعات المحل المباشرة' }
            ].map((domain) => {
              const currentWarehouse =
                shopSettings.warehouseMapping?.[domain.id as keyof typeof shopSettings.warehouseMapping] || '';
              const isLinked = currentWarehouse !== '';

              return (
                <div
                  key={domain.id}
                  className={`bg-white dark:bg-navy-900 p-6 md:p-8 rounded-3xl border transition-all duration-300 relative overflow-hidden flex flex-col justify-between ${
                    isLinked
                      ? 'border-emerald-500/20 hover:border-emerald-500/40 dark:border-emerald-500/10 shadow-emerald-500/[0.02] shadow-xl'
                      : 'border-gray-100 dark:border-navy-800 hover:border-amber-500/20'
                  }`}
                >
                  <div className="space-y-5 z-10">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
                            isLinked
                              ? 'bg-emerald-500/10 text-emerald-500'
                              : 'bg-gray-50 dark:bg-navy-950 text-gray-400 dark:text-gray-600'
                          }`}
                        >
                          <domain.icon size={24} />
                        </div>
                        <div>
                          <h4 className="font-black text-navy-900 dark:text-white text-sm md:text-base">
                            {domain.label}
                          </h4>
                          <p className="text-xs text-gray-500 dark:text-gray-400 font-bold">{domain.desc}</p>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isLinked ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            مرتبط وموجّه
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            توجيه يدوي
                          </span>
                        )}
                      </div>
                    </div>

                    {isLinked ? (
                      <div className="p-4 bg-emerald-500/[0.03] dark:bg-emerald-500/[0.01] rounded-2xl border border-emerald-500/10 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <Link2 size={18} className="text-emerald-500 shrink-0" />
                          <div>
                            <p className="text-[10px] text-gray-400 font-bold">المستودع النشط حالياً</p>
                            <p className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                              {currentWarehouse}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setShopSettings({
                              ...shopSettings,
                              warehouseMapping: {
                                ...(shopSettings.warehouseMapping || {
                                  suppliers: '',
                                  customers: '',
                                  maintenance: '',
                                  auction: '',
                                  damaged: '',
                                  cashSales: ''
                                }),
                                [domain.id]: ''
                              }
                            });
                            setStatus({
                              type: 'success',
                              message: `تم إلغاء ربط قسم: ${domain.label} بنجاح. لا تنسَ حفظ التغييرات!`
                            });
                          }}
                          className="px-3 py-2 text-xs font-black text-red-500 hover:bg-red-500/10 border border-red-500/10 rounded-xl transition-all flex items-center gap-1 hover:border-red-500/30 cursor-pointer"
                        >
                          <Link2Off size={14} />
                          إلغاء الربط
                        </button>
                      </div>
                    ) : (
                      <div className="p-4 bg-gray-50 dark:bg-navy-950 rounded-2xl border border-dashed border-gray-200 dark:border-navy-900 flex items-center gap-2">
                        <Link2Off size={18} className="text-gray-400 shrink-0" />
                        <p className="text-xs text-gray-400 font-bold">
                          لا يوجد مستودع مرتبط تلقائياً. اختر مستودعاً أدناه لتفعيل التوجيه التلقائي.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-5 pt-4 border-t border-gray-50 dark:border-navy-950 space-y-2 z-10">
                    <label className="text-[10px] font-black text-navy-900 dark:text-white uppercase tracking-widest px-1">
                      <span>تغيير الربط إلى مستودع آخر</span>
                    </label>
                    <div className="relative">
                      <select
                        className="w-full bg-gray-50 dark:bg-navy-950 border border-transparent p-3.5 rounded-2xl font-black text-sm appearance-none outline-none focus:ring-2 ring-brand-primary/20 cursor-pointer"
                        value={currentWarehouse}
                        onChange={(e) => {
                          const targetValue = e.target.value;
                          setShopSettings({
                            ...shopSettings,
                            warehouseMapping: {
                              ...(shopSettings.warehouseMapping || {
                                suppliers: '',
                                customers: '',
                                maintenance: '',
                                auction: '',
                                damaged: '',
                                cashSales: ''
                              }),
                              [domain.id]: targetValue
                            }
                          });
                        }}
                      >
                        <option value="">اختر مستودعاً للربط...</option>
                        {['المحل', ...warehouses.map((wh) => wh.name)].map((whName) => (
                          <option key={whName} value={whName}>
                            {whName}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
                        size={18}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Field Warehouses Management */}
          <div className="bg-white dark:bg-navy-800 p-6 md:p-8 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-lg space-y-6">
            <div className="flex items-center justify-between">
              <h4 className="font-black text-navy-900 dark:text-white flex items-center gap-2">
                <Archive className="text-brand-primary" size={22} />
                إدارة السعة المستودعية والمخازن الميدانية (Field Warehouses)
              </h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end bg-gray-50 dark:bg-navy-950 p-6 rounded-3xl border border-gray-100 dark:border-navy-900">
              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400">اسم المستودع / المخزن</label>
                <input
                  type="text"
                  placeholder="مثال: مخزن الدائري الغربي"
                  className="w-full bg-white dark:bg-navy-900 p-3.5 rounded-xl border border-gray-200 dark:border-navy-800 outline-none text-sm font-bold"
                  value={newWarehouseName}
                  onChange={(e) => setNewWarehouseName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400">الرمز الفريد للمستودع (Code)</label>
                <input
                  type="text"
                  placeholder="مثال: WH_WEST"
                  className="w-full bg-white dark:bg-navy-900 p-3.5 rounded-xl border border-gray-200 dark:border-navy-800 outline-none text-sm font-bold"
                  value={newWarehouseCode}
                  onChange={(e) => setNewWarehouseCode(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400">الموقع الجغرافي (اختياري)</label>
                <input
                  type="text"
                  placeholder="مثال: شارع الخمسين، صنعاء"
                  className="w-full bg-white dark:bg-navy-900 p-3.5 rounded-xl border border-gray-200 dark:border-navy-800 outline-none text-sm font-bold"
                  value={newWarehouseLocation}
                  onChange={(e) => setNewWarehouseLocation(e.target.value)}
                />
              </div>
              <div className="col-span-1 md:col-span-3 flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    if (!profile?.ownerId || !newWarehouseName || !newWarehouseCode) {
                      setStatus({ type: 'error', message: 'يرجى كتابة اسم ورمز المخزن!' });
                      return;
                    }
                    setIsAddingWarehouse(true);
                    try {
                      await addDoc(collection(db, 'warehouses'), {
                        ownerId: profile.ownerId,
                        storeId: effectiveStoreId,
                        shopId: effectiveStoreId,
                        name: newWarehouseName,
                        code: newWarehouseCode.toUpperCase().replace(/\s+/g, '_'),
                        location: newWarehouseLocation || '',
                        createdAt: serverTimestamp()
                      });
                      setNewWarehouseName('');
                      setNewWarehouseCode('');
                      setNewWarehouseLocation('');
                      setStatus({ type: 'success', message: 'تم إضافة المخزن الجديد بنجاح!' });
                    } catch (err) {
                      console.error(err);
                      setStatus({ type: 'error', message: 'فشل إضافة المستودع.' });
                    } finally {
                      setIsAddingWarehouse(false);
                    }
                  }}
                  disabled={isAddingWarehouse}
                  className="px-8 py-3 bg-brand-primary text-white font-bold rounded-xl shadow-lg flex items-center gap-2 hover:scale-[1.02] active:scale-95 transition-all cursor-pointer"
                >
                  {isAddingWarehouse ? <Loader2 className="animate-spin" size={18} /> : <Plus size={18} />}
                  إضافة مستودع جديد
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 mt-4">
              {warehouses.map((wh) => (
                <div
                  key={wh.id}
                  className="p-5 bg-gray-50 dark:bg-navy-950 rounded-2xl border border-gray-100 dark:border-navy-900 flex flex-col justify-between relative group hover:border-brand-primary/30 transition-all"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center">
                        <Archive size={16} />
                      </div>
                      <span className="font-black text-sm text-navy-900 dark:text-white">{wh.name}</span>
                    </div>
                    <p className="text-[10px] text-gray-400 mt-2 font-mono">CODE: {wh.code}</p>
                    {wh.location && <p className="text-[10px] text-gray-500 font-bold mt-1">📍 {wh.location}</p>}
                  </div>
                  <div className="flex justify-end mt-4">
                    <button
                      type="button"
                      onClick={async () => {
                        if (window.confirm(`هل أنت متأكد من حذف مستودع "${wh.name}"؟`)) {
                          try {
                            await deleteDoc(doc(db, 'warehouses', wh.id));
                            setStatus({ type: 'success', message: 'تم حذف المستودع بنجاح.' });
                          } catch (err) {
                            console.error(err);
                            setStatus({ type: 'error', message: 'فشل حذف المستودع' });
                          }
                        }
                      }}
                      className="text-xs text-danger hover:underline flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Trash2 size={12} />
                      حذف
                    </button>
                  </div>
                </div>
              ))}

              {warehouses.length === 0 && (
                <div className="col-span-full py-8 text-center bg-gray-50 dark:bg-navy-950 rounded-2xl border border-dashed border-gray-200 dark:border-navy-900">
                  <Archive className="mx-auto text-gray-300 dark:text-gray-700 animate-pulse mb-2" size={32} />
                  <p className="text-xs text-gray-400 font-bold">
                    لم تقم بإضافة مخازن فيزيائية مخصصة بعد. أضف مستودعاً للبدء.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {warehousesSubTab === 'management' && (
        <div className="space-y-6">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={saveSettings}
              disabled={isSaving}
              className="px-6 py-3 bg-brand-primary text-white rounded-2xl font-black text-xs flex items-center gap-2 shadow-md transition-all cursor-pointer"
            >
              {isSaving ? <Loader2 className="animate-spin" size={16} /> : <Save size={16} />}
              حفظ الماركات والوحدات
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Brands Section */}
            <div className="bg-white dark:bg-navy-800 p-6 md:p-8 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-lg space-y-6">
              <div className="flex items-center justify-between">
                <h4 className="font-black text-navy-900 dark:text-white flex items-center gap-2">
                  <Tag className="text-brand-primary" size={20} />
                  الماركات والعلامات التجارية
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    const name = window.prompt('اسم الماركة الجديدة:');
                    if (name) {
                      setShopSettings((prev: any) => ({
                        ...prev,
                        brands: [...(prev.brands || []), { id: Date.now().toString(), name, logo: '' }]
                      }));
                    }
                  }}
                  className="p-2 bg-brand-primary/10 text-brand-primary rounded-xl hover:bg-brand-primary hover:text-white transition-all cursor-pointer"
                >
                  <Plus size={18} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {shopSettings.brands?.map((brand: any) => (
                  <div
                    key={brand.id}
                    className="p-4 bg-gray-50 dark:bg-navy-950 rounded-2xl border border-gray-100 dark:border-navy-900 flex items-center justify-between group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-white rounded-lg border border-gray-200 overflow-hidden relative group/logo">
                        {brand.logo ? (
                          <img src={brand.logo} alt={brand.name} className="w-full h-full object-contain" />
                        ) : (
                          <ImageIcon
                            size={16}
                            className="text-gray-300 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
                          />
                        )}
                        <label className="absolute inset-0 bg-black/40 opacity-0 group-hover/logo:opacity-100 cursor-pointer flex items-center justify-center transition-opacity">
                          <Upload size={14} className="text-white" />
                          <input
                            type="file"
                            className="hidden"
                            accept="image/*"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (file && profile?.ownerId) {
                                try {
                                  const url = await uploadToMega(file, profile.ownerId, `brand_logo_${brand.id}`);
                                  setShopSettings((prev: any) => ({
                                    ...prev,
                                    brands: prev.brands?.map((b: any) => (b.id === brand.id ? { ...b, logo: url } : b))
                                  }));
                                } catch (err) {
                                  setStatus({ type: 'error', message: 'فشل رفع الشعار' });
                                }
                              }
                            }}
                          />
                        </label>
                      </div>
                      <span className="text-sm font-bold">{brand.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setShopSettings((prev: any) => ({
                          ...prev,
                          brands: prev.brands?.filter((b: any) => b.id !== brand.id)
                        }))
                      }
                      className="text-danger opacity-40 group-hover:opacity-100 transition-opacity cursor-pointer"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
                {(!shopSettings.brands || shopSettings.brands.length === 0) && (
                  <p className="col-span-full text-xs text-gray-400 italic text-center py-4">
                    لم يتم إضافة براندات بعد.
                  </p>
                )}
              </div>
            </div>

            {/* Units Section */}
            <div className="bg-white dark:bg-navy-800 p-6 md:p-8 rounded-3xl border border-gray-100 dark:border-navy-700 shadow-lg space-y-6">
              <div className="flex items-center justify-between">
                <h4 className="font-black text-navy-900 dark:text-white flex items-center gap-2">
                  <Package className="text-blue-500" size={20} />
                  وحدات القياس (Units)
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    const name = window.prompt('اسم الوحدة الجديدة:');
                    if (name) {
                      setShopSettings((prev: any) => ({
                        ...prev,
                        units: [...(prev.units || []), { id: Date.now().toString(), name }]
                      }));
                    }
                  }}
                  className="p-2 bg-blue-500/10 text-blue-500 rounded-xl hover:bg-blue-500 hover:text-white transition-all cursor-pointer"
                >
                  <Plus size={18} />
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {shopSettings.units?.map((unit: any) => (
                  <div
                    key={unit.id}
                    className="flex items-center gap-3 px-4 py-2 bg-gray-50 dark:bg-navy-950 border border-gray-100 dark:border-navy-900 rounded-xl group/unit"
                  >
                    <span className="text-sm font-bold">{unit.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setShopSettings((prev: any) => ({
                          ...prev,
                          units: prev.units?.filter((u: any) => u.id !== unit.id)
                        }))
                      }
                      className="text-danger opacity-40 group-hover/unit:opacity-100 transition-opacity cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
                {(!shopSettings.units || shopSettings.units.length === 0) && (
                  <p className="w-full text-xs text-gray-400 italic text-center py-4">
                    لم يتم إضافة وحدات قياس بعد (مثل حبة، كرتون).
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {warehousesSubTab === 'quick-entry' && (
        <div className="card-glass p-6 md:p-10 space-y-8">
          <form onSubmit={handleQuickEntry} className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 md:gap-8">
              <div className="space-y-3">
                <label className="text-xs font-black text-brand-primary flex items-center gap-2 uppercase tracking-widest">
                  <Tag size={14} />
                  نوع الصنف (اختياري)
                </label>
                <div className="relative flex gap-2">
                  <div className="relative flex-1">
                    <select
                      className="input-field pr-12 text-base font-bold bg-navy-900/10 border-brand-primary/20 focus:border-brand-primary appearance-none"
                      value={quickEntryLabel}
                      onChange={(e) => setQuickEntryLabel(e.target.value)}
                    >
                      <option value="">بدون تصنيف</option>
                      {(shopSettings.productLabels || ['سماعة', 'وصلة', 'شاحن', 'جوال', 'MP3']).map(
                        (label: string) => (
                          <option key={label} value={label} className="bg-navy-900 text-white">
                            {label}
                          </option>
                        )
                      )}
                    </select>
                    <Tag
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-brand-primary/50 pointer-events-none"
                      size={18}
                    />
                    <ChevronDown
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-primary/50 pointer-events-none"
                      size={18}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const newLabel = window.prompt('أدخل اسم النوع الجديد (مثلاً: بطارية):');
                      if (newLabel) {
                        setShopSettings((prev: any) => ({
                          ...prev,
                          productLabels: [...(prev.productLabels || []), newLabel]
                        }));
                        setQuickEntryLabel(newLabel);
                      }
                    }}
                    className="p-3.5 bg-brand-primary/5 text-brand-primary rounded-2xl border border-brand-primary/20 cursor-pointer"
                  >
                    <Plus size={18} />
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-xs font-black text-brand-primary flex items-center gap-2 uppercase tracking-widest">
                  <MapPin size={14} />
                  تحديد المخزن / الموقع
                </label>
                <div className="relative flex gap-2">
                  <div className="relative flex-1">
                    <select
                      className="input-field pr-12 text-base font-bold bg-navy-900/10 border-brand-primary/20 focus:border-brand-primary appearance-none"
                      value={quickEntryWarehouse}
                      onChange={(e) => setQuickEntryWarehouse(e.target.value)}
                    >
                      {['المحل', ...warehouses.map((wh) => wh.name)].map((whName) => (
                        <option key={whName} value={whName} className="bg-navy-900 text-white">
                          {whName}
                        </option>
                      ))}
                    </select>
                    <MapPin
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-brand-primary/50 pointer-events-none"
                      size={18}
                    />
                    <ChevronDown
                      className="absolute left-4 top-1/2 -translate-y-1/2 text-brand-primary/50 pointer-events-none"
                      size={18}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-xs font-black text-brand-primary flex items-center gap-2 uppercase tracking-widest">
                  <Package size={14} />
                  اسم الصنف
                </label>
                <input
                  id="quick-entry-name"
                  required
                  type="text"
                  placeholder="أدخل اسم المنتج هنا..."
                  className="input-field text-base font-bold"
                  value={quickEntryData.name}
                  onChange={(e) => setQuickEntryData({ ...quickEntryData, name: e.target.value })}
                />
              </div>

              <div className="space-y-3">
                <label className="text-xs font-black text-brand-primary flex items-center gap-2 uppercase tracking-widest">
                  <Activity size={14} />
                  الكمية المتوفرة
                </label>
                <input
                  required
                  type="number"
                  placeholder="0"
                  className="input-field text-xl font-black text-center"
                  value={quickEntryData.stock}
                  onChange={(e) => setQuickEntryData({ ...quickEntryData, stock: e.target.value })}
                />
              </div>

              <div className="space-y-3">
                <label className="text-xs font-black text-brand-primary flex items-center gap-2 uppercase tracking-widest">
                  <DollarSign size={14} />
                  سعر البيع ({shopSettings.currency})
                </label>
                <input
                  required
                  type="number"
                  placeholder="0.00"
                  className="input-field text-xl font-black text-center text-success"
                  value={quickEntryData.price}
                  onChange={(e) => setQuickEntryData({ ...quickEntryData, price: e.target.value })}
                />
              </div>

              <div className="space-y-3">
                <label className="text-xs font-black text-gray-400 flex items-center gap-2 uppercase tracking-widest">
                  <Banknote size={14} />
                  سعر التكلفة (اختياري)
                </label>
                <input
                  type="number"
                  placeholder="0.00"
                  className="input-field text-xl font-black text-center text-orange-500"
                  value={quickEntryData.cost}
                  onChange={(e) => setQuickEntryData({ ...quickEntryData, cost: e.target.value })}
                />
              </div>
            </div>

            <div className="flex justify-center pt-4">
              <button
                type="submit"
                disabled={isQuickAdding}
                className="px-14 py-4 btn-primary font-black text-base shadow-xl shadow-brand-primary/30 flex items-center gap-3 hover:scale-105 active:scale-95 transition-all cursor-pointer"
              >
                {isQuickAdding ? <Loader2 className="animate-spin" size={22} /> : <Zap size={22} />}
                إضافة للمخزن فوراً
              </button>
            </div>
          </form>
        </div>
      )}
    </motion.div>
  );
}

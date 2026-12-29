/**
 * 📦 src/components/PackagingAndTiersModal.tsx
 * =========================================================================
 * JAM System Pro - Multi-Unit Packaging, Conversion Factors & Tiered Pricing
 * =========================================================================
 * Capabilities:
 *  1. Multi-tier units (حبة, شدة, كرتون, باكت, طرد, درزن).
 *  2. Conversion factors (e.g. 1 Carton = 24 Pieces) with distinct barcodes & costs.
 *  3. Tiered price management: Retail, Wholesale, Mega-Wholesale, Importer.
 */

import React, { useState, useEffect } from 'react';
import { 
  Package, Plus, Trash2, Save, X, Layers, 
  Barcode, DollarSign, Calculator, ArrowRightLeft, Sparkles, Check
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { InventoryItem } from '../types';
import { audioService } from '../services/audioService';

export interface ProductUnit {
  id: string;
  name: string;
  factor: number; // Conversion factor to base piece (e.g., 24 for carton)
  price: number; // Selling price for this packaging
  cost: number; // Cost for this packaging
  barcode?: string; // Distinct barcode for box/carton
  wholesalePrice?: number;
}

interface PackagingAndTiersModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: InventoryItem | null;
  onSave: (updatedItem: InventoryItem) => void;
}

export const PackagingAndTiersModal: React.FC<PackagingAndTiersModalProps> = ({
  isOpen,
  onClose,
  item,
  onSave
}) => {
  const [units, setUnits] = useState<ProductUnit[]>([]);
  const [basePrice, setBasePrice] = useState<number>(0);
  const [baseCost, setBaseCost] = useState<number>(0);

  // Tiered Pricing
  const [priceRetail, setPriceRetail] = useState<number>(0);
  const [priceWholesale, setPriceWholesale] = useState<number>(0);
  const [priceMegaWholesale, setPriceMegaWholesale] = useState<number>(0);
  const [priceImported, setPriceImported] = useState<number>(0);

  useEffect(() => {
    if (item) {
      setBasePrice(Number(item.price || 0));
      setBaseCost(Number(item.cost || 0));
      setPriceRetail(Number(item.price_retail || item.price || 0));
      setPriceWholesale(Number(item.price_wholesale || item.wholesalePrice || (item.price ? item.price * 0.9 : 0)));
      setPriceMegaWholesale(Number(item.price_wholesale_wholesale || (item.price ? item.price * 0.85 : 0)));
      setPriceImported(Number(item.price_imported || (item.price ? item.price * 0.8 : 0)));

      // Load existing packaging units or prefill with base unit
      if (item.units && item.units.length > 0) {
        setUnits(item.units.map(u => ({ ...u })));
      } else {
        setUnits([
          {
            id: 'base-piece',
            name: 'حبة (قطعة)',
            factor: 1,
            price: Number(item.price || 0),
            cost: Number(item.cost || 0),
            barcode: item.barcode || ''
          }
        ]);
      }
    }
  }, [item, isOpen]);

  // Add new unit preset
  const handleAddUnit = (presetName: string, defaultFactor: number) => {
    const calculatedPrice = basePrice * defaultFactor * 0.95; // Suggested 5% package discount
    const calculatedCost = baseCost * defaultFactor;

    const newUnit: ProductUnit = {
      id: `unit-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      name: presetName,
      factor: defaultFactor,
      price: Math.round(calculatedPrice),
      cost: Math.round(calculatedCost),
      barcode: ''
    };

    setUnits(prev => [...prev, newUnit]);
    audioService.playSuccess();
  };

  const handleUpdateUnit = (id: string, fields: Partial<ProductUnit>) => {
    setUnits(prev => prev.map(u => u.id === id ? { ...u, ...fields } : u));
  };

  const handleRemoveUnit = (id: string) => {
    if (units.length <= 1) {
      alert('يجب الإبقاء على وحدة أساسية واحدة على الأقل للصنف.');
      return;
    }
    setUnits(prev => prev.filter(u => u.id !== id));
  };

  const handleSave = () => {
    if (!item) return;

    const updatedItem: InventoryItem = {
      ...item,
      units,
      price: basePrice,
      cost: baseCost,
      price_retail: priceRetail,
      price_wholesale: priceWholesale,
      price_wholesale_wholesale: priceMegaWholesale,
      price_imported: priceImported,
      updatedAt: new Date().toISOString()
    };

    onSave(updatedItem);
    audioService.playSuccess();
    onClose();
  };

  if (!isOpen || !item) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 md:p-6 bg-navy-900/85 backdrop-blur-md text-right" dir="rtl">
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        className="bg-white dark:bg-navy-800 rounded-3xl w-full max-w-4xl max-h-[92vh] flex flex-col border border-navy-100 dark:border-navy-700 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="p-6 border-b border-navy-100 dark:border-navy-700 flex items-center justify-between bg-gray-50/50 dark:bg-navy-900/30">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center shadow-inner">
              <Layers size={26} />
            </div>
            <div>
              <h3 className="text-xl font-black text-navy-900 dark:text-white">
                إدارة العبوات والوحدات المتعددة والشرائح
              </h3>
              <p className="text-xs text-gray-500 mt-0.5 font-bold">
                الصنف: <span className="text-brand-primary font-black">{item.name}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2.5 hover:bg-gray-200 dark:hover:bg-navy-700 rounded-2xl text-gray-400 hover:text-navy-900 dark:hover:text-white transition-all cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* 📦 Section 1: Packaging Units Table */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-black text-navy-900 dark:text-white text-base flex items-center gap-2">
                  <Package className="text-brand-primary" size={18} />
                  عبوات الصنف ومعاملات التحويل
                </h4>
                <p className="text-xs text-gray-500">
                  حدد معاملات التحويل بالقطع وسعر البيع والتكلفة والباركود الخاص بكل عبوة
                </p>
              </div>

              {/* Quick Preset Unit Buttons */}
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <span className="text-xs font-bold text-gray-400 ml-1">إضافة سريعة:</span>
                <button
                  type="button"
                  onClick={() => handleAddUnit('شدة (باكت)', 6)}
                  className="px-2.5 py-1 bg-gray-100 dark:bg-navy-700 hover:bg-brand-primary hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  + شدة (6)
                </button>
                <button
                  type="button"
                  onClick={() => handleAddUnit('درزن', 12)}
                  className="px-2.5 py-1 bg-gray-100 dark:bg-navy-700 hover:bg-brand-primary hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  + درزن (12)
                </button>
                <button
                  type="button"
                  onClick={() => handleAddUnit('كرتون (صندوق)', 24)}
                  className="px-2.5 py-1 bg-gray-100 dark:bg-navy-700 hover:bg-brand-primary hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  + كرتون (24)
                </button>
                <button
                  type="button"
                  onClick={() => handleAddUnit('طرد كبير', 48)}
                  className="px-2.5 py-1 bg-gray-100 dark:bg-navy-700 hover:bg-brand-primary hover:text-white rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  + طرد (48)
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {units.map((u, index) => (
                <div
                  key={u.id}
                  className="p-4 rounded-2xl bg-gray-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-700 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
                >
                  <div className="md:col-span-3">
                    <label className="block text-[11px] font-bold text-gray-400 mb-1">اسم العبوة / الوحدة</label>
                    <input
                      type="text"
                      value={u.name}
                      onChange={(e) => handleUpdateUnit(u.id, { name: e.target.value })}
                      placeholder="مثلاً: كرتون 24 حبة"
                      className="w-full px-3 py-2 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-gray-400 mb-1">المعادل بالحبات</label>
                    <input
                      type="number"
                      min="1"
                      value={u.factor}
                      disabled={index === 0} // Base unit factor is always 1
                      onChange={(e) => handleUpdateUnit(u.id, { factor: Math.max(1, parseInt(e.target.value) || 1) })}
                      className="w-full px-3 py-2 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-800 text-xs font-bold text-navy-900 dark:text-white text-center disabled:opacity-50"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-gray-400 mb-1">سعر البيع (ر.ي)</label>
                    <input
                      type="number"
                      value={u.price}
                      onChange={(e) => handleUpdateUnit(u.id, { price: parseFloat(e.target.value) || 0 })}
                      className="w-full px-3 py-2 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-800 text-xs font-bold text-brand-primary font-mono text-center"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-gray-400 mb-1">التكلفة (ر.ي)</label>
                    <input
                      type="number"
                      value={u.cost}
                      onChange={(e) => handleUpdateUnit(u.id, { cost: parseFloat(e.target.value) || 0 })}
                      className="w-full px-3 py-2 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-800 text-xs font-bold text-gray-600 dark:text-gray-300 font-mono text-center"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-bold text-gray-400 mb-1">باركود العبوة</label>
                    <input
                      type="text"
                      value={u.barcode || ''}
                      onChange={(e) => handleUpdateUnit(u.id, { barcode: e.target.value })}
                      placeholder="باركود الكرتون"
                      className="w-full px-3 py-2 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-800 text-xs font-mono text-navy-900 dark:text-white"
                    />
                  </div>

                  <div className="md:col-span-1 flex items-end justify-center pt-2">
                    {index !== 0 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveUnit(u.id)}
                        className="p-2 text-red-500 hover:bg-red-500/10 rounded-xl transition-all cursor-pointer"
                        title="حذف هذه الوحدة"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 🏷️ Section 2: Tiered Customer Pricing (شرائح أسعار العملاء) */}
          <div className="space-y-4 pt-4 border-t border-navy-100 dark:border-navy-700">
            <div>
              <h4 className="font-black text-navy-900 dark:text-white text-base flex items-center gap-2">
                <DollarSign className="text-emerald-500" size={18} />
                شرائح التسعير الخاصة (Tiered Pricing)
              </h4>
              <p className="text-xs text-gray-500">
                تحديد أسعار مخصصة بحسب نوع العميل (تجزئة، جملة، جملة الجملة، مستورد)
              </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-gray-50 dark:bg-navy-900/60 border border-navy-100 dark:border-navy-700">
                <label className="block text-xs font-bold text-gray-400 mb-1">سعر التجزئة (العادي)</label>
                <input
                  type="number"
                  value={priceRetail}
                  onChange={(e) => setPriceRetail(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-800 text-sm font-black text-navy-900 dark:text-white font-mono"
                />
              </div>

              <div className="p-4 rounded-2xl bg-blue-500/5 border border-blue-500/20">
                <label className="block text-xs font-bold text-blue-500 mb-1">سعر الجملة</label>
                <input
                  type="number"
                  value={priceWholesale}
                  onChange={(e) => setPriceWholesale(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-blue-200 dark:border-blue-900/50 bg-white dark:bg-navy-800 text-sm font-black text-blue-600 dark:text-blue-400 font-mono"
                />
              </div>

              <div className="p-4 rounded-2xl bg-purple-500/5 border border-purple-500/20">
                <label className="block text-xs font-bold text-purple-500 mb-1">سعر جملة الجملة</label>
                <input
                  type="number"
                  value={priceMegaWholesale}
                  onChange={(e) => setPriceMegaWholesale(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-purple-200 dark:border-purple-900/50 bg-white dark:bg-navy-800 text-sm font-black text-purple-600 dark:text-purple-400 font-mono"
                />
              </div>

              <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/20">
                <label className="block text-xs font-bold text-emerald-500 mb-1">سعر كبار المستوردين</label>
                <input
                  type="number"
                  value={priceImported}
                  onChange={(e) => setPriceImported(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-white dark:bg-navy-800 text-sm font-black text-emerald-600 dark:text-emerald-400 font-mono"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-navy-100 dark:border-navy-700 bg-gray-50/50 dark:bg-navy-900/30 flex items-center justify-between">
          <p className="text-xs text-gray-500">
            تُحسب الكميات المباعة في السلة بالمعادل بالقطع تلقائياً لخصم المخزون الإجمالي بدقة.
          </p>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 bg-gray-100 dark:bg-navy-700 text-navy-900 dark:text-white rounded-2xl font-bold text-sm cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-6 py-2.5 bg-brand-primary hover:bg-brand-primary/90 text-white rounded-2xl font-black text-sm shadow-lg shadow-brand-primary/25 flex items-center gap-2 cursor-pointer"
            >
              <Save size={18} />
              حفظ الوحدات والشرائح
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

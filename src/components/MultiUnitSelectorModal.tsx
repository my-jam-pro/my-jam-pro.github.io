/**
 * 📦 src/components/MultiUnitSelectorModal.tsx
 * =========================================================================
 * JAM System Pro - Quick POS Cashier Multi-Unit Selector Modal
 * =========================================================================
 * Popped up when selecting or scanning an item that contains multiple packaging units.
 * Lets the cashier pick [حبة | شدة | كرتون] with live prices and computes piece equivalents.
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Package, Check, Plus, Minus, X, AlertTriangle, 
  Layers, ShoppingCart, DollarSign, Calculator
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { InventoryItem } from '../types';
import { ProductUnit } from './PackagingAndTiersModal';
import { audioService } from '../services/audioService';

interface MultiUnitSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  item: InventoryItem | null;
  customerTier?: 'retail' | 'wholesale' | 'mega_wholesale' | 'importer' | string;
  onSelectUnit: (selectedUnit: ProductUnit, quantity: number, totalPieceEquivalent: number) => void;
}

export const MultiUnitSelectorModal: React.FC<MultiUnitSelectorModalProps> = ({
  isOpen,
  onClose,
  item,
  customerTier = 'retail',
  onSelectUnit
}) => {
  const [selectedUnitId, setSelectedUnitId] = useState<string>('');
  const [quantity, setQuantity] = useState<number>(1);

  // Available units list (includes default base piece if not already present)
  const availableUnits: ProductUnit[] = useMemo(() => {
    if (!item) return [];

    if (item.units && item.units.length > 0) {
      return item.units;
    }

    // Default fallback unit
    return [
      {
        id: 'base-piece',
        name: 'حبة (قطعة)',
        factor: 1,
        price: Number(item.price || 0),
        cost: Number(item.cost || 0),
        barcode: item.barcode
      }
    ];
  }, [item]);

  // Set default unit on open
  useEffect(() => {
    if (isOpen && availableUnits.length > 0) {
      setSelectedUnitId(availableUnits[0].id);
      setQuantity(1);
    }
  }, [isOpen, availableUnits]);

  const activeUnit = useMemo(() => {
    return availableUnits.find(u => u.id === selectedUnitId) || availableUnits[0];
  }, [availableUnits, selectedUnitId]);

  // Compute unit price respecting customer tier if applicable
  const activePrice = useMemo(() => {
    if (!item || !activeUnit) return 0;

    // If unit has its own price, scale by tier or unit price
    if (activeUnit.price > 0) {
      if (customerTier === 'wholesale' && item.price_wholesale) {
        return Math.round((item.price_wholesale / (item.price || 1)) * activeUnit.price);
      }
      return activeUnit.price;
    }

    // Fallback: base item price multiplied by factor
    const baseItemPrice = customerTier === 'wholesale' && item.price_wholesale
      ? item.price_wholesale
      : item.price;

    return Math.round(baseItemPrice * activeUnit.factor);
  }, [item, activeUnit, customerTier]);

  const totalAmount = useMemo(() => {
    return activePrice * quantity;
  }, [activePrice, quantity]);

  const totalPieceEquivalent = useMemo(() => {
    return (activeUnit?.factor || 1) * quantity;
  }, [activeUnit, quantity]);

  const availableStockPieces = Number(item?.stock || 0);
  const isOverStock = totalPieceEquivalent > availableStockPieces && availableStockPieces > 0;

  const handleConfirm = () => {
    if (!activeUnit) return;
    onSelectUnit(activeUnit, quantity, totalPieceEquivalent);
    audioService.playSuccess();
    onClose();
  };

  if (!isOpen || !item) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-navy-900/80 backdrop-blur-md text-right" dir="rtl">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="bg-white dark:bg-navy-800 rounded-3xl w-full max-w-lg border border-navy-100 dark:border-navy-700 shadow-2xl overflow-hidden space-y-6 p-6"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-navy-100 dark:border-navy-700">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center">
              <Package size={22} />
            </div>
            <div>
              <h3 className="font-black text-lg text-navy-900 dark:text-white">
                اختر نوع العبوة والكمية المطلوبة
              </h3>
              <p className="text-xs text-gray-500 font-bold">
                {item.name}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 dark:hover:bg-navy-700 rounded-xl transition-all cursor-pointer text-gray-400"
          >
            <X size={18} />
          </button>
        </div>

        {/* 🔘 Packaging Units Grid Selection */}
        <div className="space-y-2">
          <label className="block text-xs font-black uppercase text-gray-400 tracking-wider">
            العبوات المتاحة للصنف:
          </label>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            {availableUnits.map((u, idx) => {
              const isSelected = u.id === selectedUnitId;
              return (
                <div
                  key={u.id}
                  onClick={() => setSelectedUnitId(u.id)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer text-center space-y-1.5 ${
                    isSelected
                      ? 'border-brand-primary bg-brand-primary/10 ring-2 ring-brand-primary/25 shadow-md'
                      : 'border-navy-100 dark:border-navy-700 bg-gray-50 dark:bg-navy-900/50 hover:bg-gray-100 dark:hover:bg-navy-700'
                  }`}
                >
                  <span className="text-[10px] font-bold text-gray-400 font-mono">#{idx + 1}</span>
                  <p className="font-black text-sm text-navy-900 dark:text-white line-clamp-1">{u.name}</p>
                  <div className="text-xs font-mono font-black text-brand-primary">
                    {u.price.toLocaleString()} ر.ي
                  </div>
                  <span className="inline-block text-[10px] font-bold text-gray-500 bg-white/60 dark:bg-navy-800 px-2 py-0.5 rounded-full">
                    {u.factor} حبة
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 🔢 Quantity Stepper */}
        <div className="p-4 rounded-2xl bg-gray-50 dark:bg-navy-900/50 border border-navy-100 dark:border-navy-700 flex items-center justify-between">
          <span className="text-xs font-bold text-gray-500">الكمية من ({activeUnit?.name}):</span>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setQuantity(q => Math.max(1, q - 1))}
              className="w-10 h-10 rounded-xl bg-white dark:bg-navy-800 border border-navy-200 dark:border-navy-700 flex items-center justify-center font-bold text-gray-600 dark:text-gray-200 hover:bg-gray-100 transition-all cursor-pointer shadow-sm"
            >
              <Minus size={16} />
            </button>
            <input
              type="number"
              min="1"
              value={quantity}
              onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-16 py-2 text-center text-lg font-black font-mono text-navy-900 dark:text-white bg-transparent border-0 focus:outline-none"
            />
            <button
              onClick={() => setQuantity(q => q + 1)}
              className="w-10 h-10 rounded-xl bg-brand-primary text-white flex items-center justify-center font-bold hover:bg-brand-primary/90 transition-all cursor-pointer shadow-md shadow-brand-primary/20"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>

        {/* 📊 Summary Calculation Bar */}
        <div className="space-y-2 bg-brand-primary/5 dark:bg-brand-primary/10 p-4 rounded-2xl border border-brand-primary/20">
          <div className="flex items-center justify-between text-xs font-bold text-gray-600 dark:text-gray-300">
            <span>المعادل بالقطع المخصوم من المخزن:</span>
            <span className="font-mono text-navy-900 dark:text-white font-black">
              {totalPieceEquivalent} حبة
            </span>
          </div>

          <div className="flex items-center justify-between text-sm font-black text-navy-900 dark:text-white pt-2 border-t border-brand-primary/15">
            <span>إجمالي القيمة:</span>
            <span className="text-lg font-mono text-brand-primary font-black">
              {totalAmount.toLocaleString()} ر.ي
            </span>
          </div>

          {isOverStock && (
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-500 pt-1">
              <AlertTriangle size={14} />
              <span>تنبيه: الكمية المطلوبة تتجاوز الرصيد الحالي المتوفر ({availableStockPieces} حبة).</span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-3 pt-2">
          <button
            onClick={onClose}
            className="flex-1 py-3 bg-gray-100 dark:bg-navy-700 hover:bg-gray-200 text-navy-900 dark:text-white rounded-2xl font-bold text-sm cursor-pointer transition-all"
          >
            إلغاء
          </button>
          <button
            onClick={handleConfirm}
            className="flex-1 py-3 bg-brand-primary hover:bg-brand-primary/90 text-white rounded-2xl font-black text-sm shadow-lg shadow-brand-primary/25 flex items-center justify-center gap-2 cursor-pointer transition-all"
          >
            <ShoppingCart size={18} />
            إضافة للسلة ({totalAmount.toLocaleString()} ر.ي)
          </button>
        </div>
      </motion.div>
    </div>
  );
};

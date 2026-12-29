/**
 * 🔍 src/components/CycleCountingModal.tsx
 * =========================================================================
 * JAM System Pro - Rapid Barcode Cycle-Counting & Stock Reconciliation Engine
 * =========================================================================
 * Features:
 *  1. Continuous Laser Barcode Listener (USB/Bluetooth Scanner) & Camera Scanner.
 *  2. Instant Auto-Increment on scan with soft audio confirmation.
 *  3. Live Reconcilation Grid: System Stock vs Physical Count with (+/-) Variance.
 *  4. One-Click Inventory Adjustment Voucher creation & audit logging.
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Barcode, Check, AlertTriangle, Search, X, RotateCcw, 
  Save, Volume2, ArrowUpDown, Plus, Minus, Filter, Camera, 
  Package, FileCheck2, ShieldAlert, Sparkles, AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { InventoryItem } from '../types';
import { audioService } from '../services/audioService';
import { logActivity } from '../services/activityLogService';

export interface CountRecord {
  item: InventoryItem;
  systemStock: number;
  countedStock: number;
  difference: number;
  costPrice: number;
  differenceValue: number;
  lastScannedAt?: number;
}

interface CycleCountingModalProps {
  isOpen: boolean;
  onClose: () => void;
  inventory: InventoryItem[];
  shopId?: string;
  onReconcileComplete?: (reconciledItems: { id: string; newStock: number; difference: number }[]) => void;
}

export const CycleCountingModal: React.FC<CycleCountingModalProps> = ({
  isOpen,
  onClose,
  inventory,
  shopId = 'default_shop',
  onReconcileComplete
}) => {
  const [counts, setCounts] = useState<{ [itemId: string]: number }>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'variance' | 'deficit' | 'surplus' | 'counted'>('all');
  const [lastScannedItem, setLastScannedItem] = useState<{ name: string; barcode?: string; count: number } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const barcodeBuffer = useRef<string>('');
  const lastKeyTime = useRef<number>(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Initialize or reset counts
  useEffect(() => {
    if (isOpen) {
      setCounts({});
      setLastScannedItem(null);
      setTimeout(() => searchInputRef.current?.focus(), 150);
    }
  }, [isOpen]);

  // Global listener for USB / Bluetooth laser barcode scanners (Continuous scanning)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in regular text fields other than search
      const activeEl = document.activeElement;
      if (activeEl?.tagName === 'TEXTAREA' || (activeEl?.tagName === 'INPUT' && activeEl !== searchInputRef.current)) {
        return;
      }

      const now = Date.now();
      // Laser scanners type very fast (< 40ms between characters)
      if (now - lastKeyTime.current > 60) {
        barcodeBuffer.current = '';
      }
      lastKeyTime.current = now;

      if (e.key === 'Enter') {
        if (barcodeBuffer.current.trim().length >= 3) {
          processBarcodeScan(barcodeBuffer.current.trim());
          barcodeBuffer.current = '';
        }
      } else if (e.key.length === 1) {
        barcodeBuffer.current += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, inventory]);

  // Process barcode match
  const processBarcodeScan = (scannedCode: string) => {
    const cleanCode = scannedCode.trim().toLowerCase();
    const matchedItem = inventory.find(i => 
      (i.barcode && i.barcode.toLowerCase() === cleanCode) ||
      (i.units && i.units.some(u => u.barcode && u.barcode.toLowerCase() === cleanCode)) ||
      (i.name && i.name.toLowerCase() === cleanCode)
    );

    if (matchedItem) {
      incrementItemCount(matchedItem.id);
      audioService.playSuccess();
      setLastScannedItem({
        name: matchedItem.name,
        barcode: matchedItem.barcode,
        count: (counts[matchedItem.id] || 0) + 1
      });
    } else {
      audioService.playError();
    }
  };

  const incrementItemCount = (itemId: string, delta = 1) => {
    setCounts(prev => {
      const current = prev[itemId] || 0;
      const next = Math.max(0, current + delta);
      return { ...prev, [itemId]: next };
    });
  };

  const setManualCount = (itemId: string, value: number) => {
    setCounts(prev => ({
      ...prev,
      [itemId]: Math.max(0, value)
    }));
  };

  // Compile records table
  const countRecords: CountRecord[] = useMemo(() => {
    return inventory.map(item => {
      const systemStock = Number(item.stock || 0);
      const isCounted = counts[item.id] !== undefined;
      const countedStock = isCounted ? counts[item.id] : systemStock;
      const difference = isCounted ? countedStock - systemStock : 0;
      const costPrice = Number(item.cost || item.price || 0);
      const differenceValue = difference * costPrice;

      return {
        item,
        systemStock,
        countedStock,
        difference,
        costPrice,
        differenceValue
      };
    });
  }, [inventory, counts]);

  // Filtered view
  const filteredRecords = useMemo(() => {
    return countRecords.filter(record => {
      // Search term
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = record.item.name.toLowerCase().includes(q);
        const matchesBarcode = record.item.barcode?.toLowerCase().includes(q);
        if (!matchesName && !matchesBarcode) return false;
      }

      // Tab filter
      if (filterType === 'variance') return record.difference !== 0;
      if (filterType === 'deficit') return record.difference < 0;
      if (filterType === 'surplus') return record.difference > 0;
      if (filterType === 'counted') return counts[record.item.id] !== undefined;
      return true;
    });
  }, [countRecords, searchQuery, filterType, counts]);

  // Aggregate stats
  const totals = useMemo(() => {
    let countedItemsCount = 0;
    let totalDeficitQty = 0;
    let totalDeficitValue = 0;
    let totalSurplusQty = 0;
    let totalSurplusValue = 0;

    countRecords.forEach(r => {
      if (counts[r.item.id] !== undefined) {
        countedItemsCount += 1;
        if (r.difference < 0) {
          totalDeficitQty += Math.abs(r.difference);
          totalDeficitValue += Math.abs(r.differenceValue);
        } else if (r.difference > 0) {
          totalSurplusQty += r.difference;
          totalSurplusValue += r.differenceValue;
        }
      }
    });

    return {
      countedItemsCount,
      totalDeficitQty,
      totalDeficitValue,
      totalSurplusQty,
      totalSurplusValue,
      netDifferenceValue: totalSurplusValue - totalDeficitValue
    };
  }, [countRecords, counts]);

  // Commit Inventory Reconciliation Voucher
  const handleCommitReconciliation = async () => {
    setIsSubmitting(true);
    try {
      const itemsToUpdate: { id: string; newStock: number; difference: number }[] = [];
      const adjustmentLines: any[] = [];

      for (const [itemId, countedQty] of Object.entries(counts)) {
        const item = inventory.find(i => i.id === itemId);
        if (!item) continue;
        const diff = countedQty - (Number(item.stock) || 0);
        if (diff !== 0) {
          itemsToUpdate.push({
            id: itemId,
            newStock: countedQty,
            difference: diff
          });

          adjustmentLines.push({
            itemId,
            itemName: item.name,
            barcode: item.barcode,
            previousStock: item.stock,
            actualCounted: countedQty,
            difference: diff,
            unitCost: item.cost || item.price,
            totalImpact: diff * (item.cost || item.price)
          });
        }
      }

      // Log in audit logs
      try {
        await logActivity(
          'تسوية جرد دوري سريع بالباركود',
          'inventory',
          {
            itemsCount: itemsToUpdate.length,
            netDifferenceValue: totals.netDifferenceValue,
            adjustments: adjustmentLines.slice(0, 20)
          },
          shopId
        );
      } catch {}

      if (onReconcileComplete) {
        onReconcileComplete(itemsToUpdate);
      }

      audioService.playSuccess();
      setShowConfirmModal(false);
      onClose();
    } catch (e) {
      audioService.playError();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 md:p-6 bg-navy-900/85 backdrop-blur-md text-right" dir="rtl">
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.98 }}
        className="bg-white dark:bg-navy-800 rounded-3xl w-full max-w-6xl max-h-[92vh] flex flex-col border border-navy-100 dark:border-navy-700 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="p-6 border-b border-navy-100 dark:border-navy-700 flex flex-wrap items-center justify-between gap-4 bg-gray-50/50 dark:bg-navy-900/30">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center shadow-inner">
              <Barcode size={26} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-black text-navy-900 dark:text-white">
                  محرك جرد المخزون الدوري السريع (Cycle Counting)
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-black bg-brand-primary/10 text-brand-primary">
                  مسح مستمر نشط ⚡
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                امسح باركود الأصناف مباشرة بالليزر أو الكاميرا؛ يرتفع العداد تلقائياً مع صوت تأكيد فوري
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {totals.countedItemsCount > 0 && (
              <button
                onClick={() => setShowConfirmModal(true)}
                className="px-6 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl font-black text-sm shadow-lg shadow-emerald-500/25 flex items-center gap-2 transition-all cursor-pointer"
              >
                <FileCheck2 size={18} />
                اعتماد وتسوية الجرد ({totals.countedItemsCount} صنف)
              </button>
            )}
            <button
              onClick={onClose}
              className="p-2.5 hover:bg-gray-200 dark:hover:bg-navy-700 rounded-2xl text-gray-400 hover:text-navy-900 dark:hover:text-white transition-all cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* 📊 Live KPI Metrics */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 md:px-6 bg-white dark:bg-navy-800 border-b border-navy-100 dark:border-navy-700">
          <div className="p-3 rounded-2xl bg-gray-50 dark:bg-navy-900/50 border border-navy-100 dark:border-navy-700/60">
            <span className="text-[11px] font-bold text-gray-400">الأصناف المحصورة:</span>
            <div className="text-lg font-black text-navy-900 dark:text-white mt-0.5">
              {totals.countedItemsCount} <span className="text-xs text-gray-400 font-normal">/ {inventory.length} صنف</span>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-red-500/5 border border-red-500/15">
            <span className="text-[11px] font-bold text-red-500">إجمالي العجز (نقص):</span>
            <div className="text-lg font-black text-red-600 dark:text-red-400 mt-0.5">
              -{totals.totalDeficitQty} <span className="text-xs font-mono">({totals.totalDeficitValue.toLocaleString()} ر.ي)</span>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-emerald-500/5 border border-emerald-500/15">
            <span className="text-[11px] font-bold text-emerald-500">إجمالي الفائض (زيادة):</span>
            <div className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
              +{totals.totalSurplusQty} <span className="text-xs font-mono">({totals.totalSurplusValue.toLocaleString()} ر.ي)</span>
            </div>
          </div>

          <div className="p-3 rounded-2xl bg-brand-primary/5 border border-brand-primary/15">
            <span className="text-[11px] font-bold text-brand-primary">صافي الأثر المالي:</span>
            <div className={`text-lg font-black mt-0.5 ${totals.netDifferenceValue >= 0 ? 'text-emerald-500' : 'text-red-500'}`}>
              {totals.netDifferenceValue.toLocaleString()} ر.ي
            </div>
          </div>
        </div>

        {/* 🔍 Search & Filter Bar */}
        <div className="p-4 md:px-6 flex flex-col md:flex-row items-center justify-between gap-3 bg-gray-50/40 dark:bg-navy-900/20 border-b border-navy-100 dark:border-navy-700">
          <div className="relative w-full md:w-96">
            <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim()) {
                  processBarcodeScan(searchQuery.trim());
                  setSearchQuery('');
                }
              }}
              placeholder="امسح الباركود أو ابحث باسم الصنف..."
              className="w-full pl-4 pr-11 py-2.5 rounded-2xl border border-navy-200 dark:border-navy-700 bg-white dark:bg-navy-900 text-sm font-bold text-navy-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-primary/30"
            />
          </div>

          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto pb-1 md:pb-0">
            {[
              { id: 'all', label: 'الكل' },
              { id: 'variance', label: 'الفروقات فقط (+/-)' },
              { id: 'deficit', label: 'عجز فقط 🔻' },
              { id: 'surplus', label: 'فائض فقط 🔺' },
              { id: 'counted', label: 'المعدود فقط' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setFilterType(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer whitespace-nowrap ${
                  filterType === tab.id
                    ? 'bg-brand-primary text-white shadow-md shadow-brand-primary/20'
                    : 'bg-white dark:bg-navy-800 text-gray-500 hover:bg-gray-100 dark:hover:bg-navy-700 border border-navy-100 dark:border-navy-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 📦 Live Counting Items Table */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="border border-navy-100 dark:border-navy-700 rounded-2xl overflow-hidden">
            <table className="w-full text-right">
              <thead>
                <tr className="bg-gray-50 dark:bg-navy-900/60 border-b border-navy-100 dark:border-navy-700 text-xs font-black text-gray-400 uppercase tracking-wider">
                  <th className="py-3 px-4">الصنف والباركود</th>
                  <th className="py-3 px-4 text-center">الرصيد في النظام</th>
                  <th className="py-3 px-4 text-center">الرصيد الفعلي (المعدود)</th>
                  <th className="py-3 px-4 text-center">الفارق (+ / -)</th>
                  <th className="py-3 px-4 text-center">الأثر المالي</th>
                  <th className="py-3 px-4 text-left">تعديل سريع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-100 dark:divide-navy-700 text-sm">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-gray-400">
                      <Package size={36} className="mx-auto mb-2 opacity-30" />
                      لا توجد أصناف مطابقة للبحث أو الفلتر
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map(record => {
                    const isCounted = counts[record.item.id] !== undefined;
                    return (
                      <tr 
                        key={record.item.id} 
                        className={`transition-colors ${
                          isCounted 
                            ? (record.difference !== 0 ? 'bg-amber-500/5' : 'bg-emerald-500/5') 
                            : 'hover:bg-gray-50/50 dark:hover:bg-navy-900/30'
                        }`}
                      >
                        <td className="py-3 px-4">
                          <p className="font-bold text-navy-900 dark:text-white">{record.item.name}</p>
                          <span className="font-mono text-xs text-gray-400">{record.item.barcode || 'بدون باركود'}</span>
                        </td>

                        <td className="py-3 px-4 text-center font-bold text-gray-600 dark:text-gray-300">
                          {record.systemStock}
                        </td>

                        <td className="py-3 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5 bg-gray-100 dark:bg-navy-900/80 px-3 py-1 rounded-xl border border-navy-200 dark:border-navy-700">
                            <span className="font-black text-base text-brand-primary">
                              {record.countedStock}
                            </span>
                          </div>
                        </td>

                        <td className="py-3 px-4 text-center font-bold">
                          {record.difference === 0 ? (
                            <span className="text-gray-400 font-normal">مطابق (0)</span>
                          ) : record.difference > 0 ? (
                            <span className="text-emerald-500">+{record.difference} (فائض)</span>
                          ) : (
                            <span className="text-red-500">{record.difference} (عجز)</span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-center font-mono text-xs">
                          {record.differenceValue === 0 ? (
                            <span className="text-gray-400">0</span>
                          ) : (
                            <span className={record.differenceValue > 0 ? 'text-emerald-500 font-bold' : 'text-red-500 font-bold'}>
                              {record.differenceValue.toLocaleString()} ر.ي
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-4 text-left">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => incrementItemCount(record.item.id, -1)}
                              className="w-7 h-7 rounded-lg bg-gray-100 dark:bg-navy-700 hover:bg-gray-200 flex items-center justify-center text-gray-600 dark:text-gray-200 transition-all cursor-pointer"
                            >
                              <Minus size={14} />
                            </button>
                            <button
                              onClick={() => incrementItemCount(record.item.id, 1)}
                              className="w-7 h-7 rounded-lg bg-brand-primary text-white hover:bg-brand-primary/90 flex items-center justify-center transition-all cursor-pointer"
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 px-6 border-t border-navy-100 dark:border-navy-700 bg-gray-50/50 dark:bg-navy-900/30 flex items-center justify-between text-xs text-gray-500">
          <span>اختصار لوحة المفاتيح: المسح المستمر عبر الباركود يعمل مباشرة في هذه الشاشة.</span>
          <button
            onClick={() => setCounts({})}
            className="text-red-500 hover:underline cursor-pointer flex items-center gap-1 font-bold"
          >
            <RotateCcw size={14} />
            إعادة تعيين الجرد الحالي
          </button>
        </div>
      </motion.div>

      {/* Confirmation Modal */}
      <AnimatePresence>
        {showConfirmModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-navy-900/90 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white dark:bg-navy-800 rounded-3xl p-6 md:p-8 max-w-md w-full border border-navy-100 dark:border-navy-700 shadow-2xl space-y-6 text-right"
            >
              <div className="flex items-center gap-3 text-amber-500">
                <AlertTriangle size={32} />
                <h4 className="text-lg font-black text-navy-900 dark:text-white">تأكيد اعتماد تسوية الجرد</h4>
              </div>

              <div className="space-y-3 bg-gray-50 dark:bg-navy-900/50 p-4 rounded-2xl border border-navy-100 dark:border-navy-700 text-xs">
                <p className="text-gray-600 dark:text-gray-300">
                  سيتم إنشاء سند تسوية مخزنية رسمي وتعديل أرصدة الأصناف المحصورة فورياً لتطابق الأرصدة الفعلية المعدودة.
                </p>
                <div className="border-t border-navy-200 dark:border-navy-700 pt-2 space-y-1 font-bold">
                  <div className="flex justify-between">
                    <span>عدد الأصناف المعدلة:</span>
                    <span>{totals.countedItemsCount} صنف</span>
                  </div>
                  <div className="flex justify-between text-red-500">
                    <span>إجمالي العجز:</span>
                    <span>-{totals.totalDeficitQty} حبة ({totals.totalDeficitValue.toLocaleString()} ر.ي)</span>
                  </div>
                  <div className="flex justify-between text-emerald-500">
                    <span>إجمالي الفائض:</span>
                    <span>+{totals.totalSurplusQty} حبة ({totals.totalSurplusValue.toLocaleString()} ر.ي)</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowConfirmModal(false)}
                  className="flex-1 py-3 bg-gray-100 dark:bg-navy-700 text-navy-900 dark:text-white rounded-2xl font-bold text-sm cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  onClick={handleCommitReconciliation}
                  disabled={isSubmitting}
                  className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl font-black text-sm shadow-lg shadow-emerald-500/25 flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSubmitting ? 'جاري الاعتماد...' : 'تأكيد التسوية'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

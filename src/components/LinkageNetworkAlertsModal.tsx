import React, { useState, useEffect } from 'react';
import { 
  Bell, 
  TrendingDown, 
  Check, 
  X, 
  Tag, 
  ShoppingBag, 
  Building2, 
  Zap, 
  RefreshCw,
  CheckCircle2
} from 'lucide-react';
import { motion } from 'motion/react';
import { LinkageNetworkAlert } from '../types';
import { 
  subscribeToLinkageAlerts, 
  syncProductCostFromAlert, 
  markLinkageAlertAsRead
} from '../services/linkageNetworkAlertsService';

interface LinkageNetworkAlertsModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownerId: string;
  onNavigateToWholesale?: (supplierId: string, productId: string) => void;
}

export default function LinkageNetworkAlertsModal({
  isOpen,
  onClose,
  ownerId,
  onNavigateToWholesale
}: LinkageNetworkAlertsModalProps) {
  const [alerts, setAlerts] = useState<LinkageNetworkAlert[]>([]);
  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Subscribe to live linkage alerts
  useEffect(() => {
    if (!isOpen || !ownerId) return;
    const unsub = subscribeToLinkageAlerts(ownerId, (items) => {
      setAlerts(items);
    });
    return () => unsub();
  }, [isOpen, ownerId]);

  if (!isOpen) return null;

  const handleSyncCost = async (alert: LinkageNetworkAlert) => {
    setSyncingId(alert.id);
    try {
      const res = await syncProductCostFromAlert({
        merchantOwnerId: ownerId,
        alertId: alert.id,
        productId: alert.productId,
        newCost: alert.newPrice
      });
      if (res) {
        setSuccessToast(`✓ تم تحديث ومزامنة تكلفة (${alert.productName}) إلى ${alert.newPrice.toLocaleString()} ر.ي بنجاح`);
        setTimeout(() => setSuccessToast(null), 3500);
      }
    } catch (err) {
      console.error('Failed to sync cost:', err);
    } finally {
      setSyncingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md" dir="rtl">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="w-full max-w-2xl bg-slate-900 border border-gold-500/40 rounded-3xl p-6 shadow-2xl text-white space-y-4 max-h-[90vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-gold-500/20 to-amber-500/10 border border-gold-500/30 flex items-center justify-center text-gold-400">
              <Zap size={24} className="text-gold-400" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-gold-300">
                إشعارات وتنبيهات شبكة التجار المرتبطين (Linkage Alerts)
              </h3>
              <p className="text-xs text-slate-400 font-bold mt-0.5">
                تحديثات فورية لأسعار وتخفيضات وعروض الموردين المرتبطين بك
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 hover:bg-white/10 text-slate-400 hover:text-white rounded-full transition-colors cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Success Toast */}
        {successToast && (
          <div className="p-3 bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 rounded-2xl text-xs font-black flex items-center gap-2">
            <CheckCircle2 size={16} />
            <span>{successToast}</span>
          </div>
        )}

        {/* Alerts List */}
        <div className="flex-1 overflow-y-auto space-y-3 p-1">
          {alerts.length === 0 ? (
            <div className="text-center py-12 space-y-3">
              <div className="w-16 h-16 mx-auto rounded-3xl bg-white/5 border border-white/10 flex items-center justify-center text-slate-500">
                <Bell size={28} />
              </div>
              <p className="text-sm font-black text-slate-300">لا توجد تنبيهات أسعار جديدة من الموردين حالياً</p>
              <p className="text-xs text-slate-500">سيتم إشعارك فور قيام أي مورد مرتبط بتعديل سعر منتج مشترك أو إطلاق عرض ترويجي.</p>
            </div>
          ) : (
            alerts.map((alert) => {
              const isDrop = alert.changeType === 'price_drop';
              const isPromo = alert.changeType === 'promotion';

              return (
                <div
                  key={alert.id}
                  className={`p-4 rounded-2xl border transition-all space-y-3 ${
                    !alert.isRead 
                      ? 'bg-gradient-to-r from-slate-900 via-navy-900 to-slate-900 border-gold-500/40 shadow-lg shadow-gold-500/5' 
                      : 'bg-white/5 border-white/10 opacity-80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div className={`p-2 rounded-xl shrink-0 ${
                        isDrop ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' :
                        isPromo ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' :
                        'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                      }`}>
                        {isDrop ? <TrendingDown size={18} /> : isPromo ? <Tag size={18} /> : <RefreshCw size={18} />}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-white">
                            {alert.productName}
                          </span>
                          {alert.discountPercentage && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-black border border-emerald-500/30">
                              خصم {alert.discountPercentage}% 📉
                            </span>
                          )}
                          {alert.promotionDetails?.offerBadge && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-black border border-amber-500/30">
                              {alert.promotionDetails.offerBadge} 🔥
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 font-bold mt-0.5 flex items-center gap-1">
                          <Building2 size={12} className="text-gold-400" />
                          <span>المورد: {alert.supplierName}</span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => markLinkageAlertAsRead(alert.id)}
                      className="text-[10px] text-slate-500 hover:text-white transition-colors"
                      title="تحديد كمقروء"
                    >
                      ✓ مقروء
                    </button>
                  </div>

                  {/* Price Comparison Block */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-black/40 p-3 rounded-xl border border-white/5 font-mono text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block font-sans">السعر السابق:</span>
                      <span className="text-slate-400 line-through font-bold">{alert.oldPrice.toLocaleString()} ر.ي</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-emerald-400 block font-sans">السعر الجديد المخفض:</span>
                      <span className="text-emerald-400 font-black text-sm">{alert.newPrice.toLocaleString()} ر.ي</span>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <span className="text-[10px] text-gold-400 block font-sans">قيمة التوفير للقطعة:</span>
                      <span className="text-gold-400 font-black">+{Math.max(0, alert.oldPrice - alert.newPrice).toLocaleString()} ر.ي</span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="text-[10px] text-slate-500 font-bold">
                      {alert.actionTaken === 'synced_cost' ? (
                        <span className="text-emerald-400 flex items-center gap-1 font-black">
                          <Check size={12} />
                          تمت مزامنة سعر التكلفة لديك
                        </span>
                      ) : (
                        <span>ينصح بتحديث سعر التكلفة فوراً لزيادة هامش الربح</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={alert.actionTaken === 'synced_cost' || syncingId === alert.id}
                        onClick={() => handleSyncCost(alert)}
                        className="py-1.5 px-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-slate-950 font-black text-xs rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <Zap size={13} />
                        <span>{syncingId === alert.id ? 'جاري المزامنة...' : 'مزامنة التكلفة فوراً'}</span>
                      </button>

                      {onNavigateToWholesale && (
                        <button
                          type="button"
                          onClick={() => {
                            onNavigateToWholesale(alert.supplierId, alert.productId);
                            onClose();
                          }}
                          className="py-1.5 px-3 bg-gold-500/20 hover:bg-gold-500/30 text-gold-400 border border-gold-500/40 font-black text-xs rounded-xl transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <ShoppingBag size={13} />
                          <span>طلب كمية</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end pt-3 border-t border-white/10 text-xs shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-black rounded-xl cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </motion.div>
    </div>
  );
}

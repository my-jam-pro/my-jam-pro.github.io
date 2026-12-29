import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { 
  X, 
  WifiOff, 
  QrCode, 
  Copy, 
  Check, 
  Printer, 
  Download, 
  AlertTriangle, 
  ShieldCheck, 
  FileText,
  Phone,
  User,
  ShoppingBag
} from 'lucide-react';

export interface OfflineCartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  unit?: string;
}

export interface OfflineOrderPayload {
  version: number;
  shopId: string;
  shopName?: string;
  customerName: string;
  customerPhone: string;
  customerType: string;
  paymentMethod: string;
  fulfillmentType?: 'pickup' | 'delivery';
  workshopName?: string;
  deliveryAddress?: string;
  deliveryPhone?: string;
  driverNotes?: string;
  currency?: string;
  displayCurrency?: string;
  displayTotal?: number;
  exchangeRateSnapshot?: {
    baseCurrency: string;
    baseAmount: number;
    displayCurrency: string;
    displayAmount: number;
    exchangeRate: number;
    label?: string;
  };
  items: {
    id: string;
    n: string;     // name
    p: number;     // unit price
    q: number;     // quantity
  }[];
  subtotal: number;
  total: number;
  timestamp: number;
  notes?: string;
}

interface OfflineOrderQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderData: OfflineOrderPayload;
}

export const OfflineOrderQrModal: React.FC<OfflineOrderQrModalProps> = ({
  isOpen,
  onClose,
  orderData
}) => {
  const [copied, setCopied] = useState(false);
  const [qrSize, setQrSize] = useState<number>(240);

  if (!isOpen) return null;

  // Compact serialized string for quick QR laser scanner reading
  const compactQrData = JSON.stringify({
    type: 'JAM_OFFLINE_ORDER',
    v: orderData.version || 1,
    sid: orderData.shopId,
    cn: orderData.customerName,
    cp: orderData.customerPhone,
    ct: orderData.customerType,
    pm: orderData.paymentMethod,
    tot: orderData.total,
    ts: orderData.timestamp,
    itms: orderData.items.map(it => `${it.id}:${it.q}:${it.p}`)
  });

  const handleCopyJson = () => {
    navigator.clipboard.writeText(compactQrData);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrintVoucher = () => {
    window.print();
  };

  return (
    <div 
      className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-6 bg-slate-950/90 backdrop-blur-md overflow-y-auto"
      dir="rtl"
    >
      <div className="relative w-full max-w-lg bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border border-amber-500/30 rounded-3xl shadow-2xl p-5 sm:p-7 text-slate-100 space-y-5 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
              <WifiOff size={24} className="animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-black text-white">باركود السلة للطوارئ (أوفلاين)</h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Offline QR
                </span>
              </div>
              <p className="text-xs text-slate-400 font-medium mt-0.5">
                تعذر رفع الطلب بسبب انقطاع الإنترنت. اعرض هذا الباركود للمحاسب
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition-all"
          >
            <X size={18} />
          </button>
        </div>

        {/* Warning Notice */}
        <div className="bg-amber-950/40 border border-amber-500/30 rounded-2xl p-3.5 flex items-start gap-3">
          <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-200 leading-relaxed font-medium">
            <span className="font-bold text-amber-300">سلتك محفوظة بأمان على جهازك!</span>{' '}
            لا حاجة للاتصال بالإنترنت، يمكن لكاشير المتجر مسح هذا الرمز بكاميرا النظام أو القارئ الليزري لاعتماد الطلب وطباعة الفاتورة فورياً.
          </div>
        </div>

        {/* High-Contrast QR Code Card */}
        <div className="bg-white p-5 rounded-2xl flex flex-col items-center justify-center shadow-inner border-2 border-amber-500/40 mx-auto max-w-[290px]">
          <div className="p-2 bg-white rounded-xl">
            <QRCodeSVG
              value={compactQrData}
              size={qrSize}
              level="M"
              includeMargin={true}
              className="mx-auto"
            />
          </div>
          <div className="text-[11px] font-mono text-slate-800 font-bold text-center mt-2 flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-emerald-600" />
            <span>مشفر لنظام JAM System Pro</span>
          </div>
          <div className="text-[10px] text-slate-500 text-center mt-0.5">
            {orderData.items.length} أصناف • {orderData.total.toLocaleString()} ريال
          </div>
        </div>

        {/* Customer & Order Summary Card */}
        <div className="bg-slate-800/60 border border-slate-700/60 rounded-2xl p-4 space-y-2.5 text-xs">
          <div className="flex items-center justify-between text-slate-300">
            <span className="flex items-center gap-1.5 text-slate-400 font-semibold">
              <User size={14} className="text-amber-400" />
              العميل:
            </span>
            <span className="font-bold text-white">{orderData.customerName}</span>
          </div>
          <div className="flex items-center justify-between text-slate-300">
            <span className="flex items-center gap-1.5 text-slate-400 font-semibold">
              <Phone size={14} className="text-amber-400" />
              الهاتف:
            </span>
            <span className="font-mono font-bold text-white dir-ltr">{orderData.customerPhone}</span>
          </div>
          <div className="flex items-center justify-between text-slate-300">
            <span className="flex items-center gap-1.5 text-slate-400 font-semibold">
              <ShoppingBag size={14} className="text-amber-400" />
              طريقة الاستلام:
            </span>
            <span className={`font-bold px-2 py-0.5 rounded text-[11px] ${
              orderData.fulfillmentType === 'delivery'
                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
            }`}>
              {orderData.fulfillmentType === 'delivery' ? '🛵 توصيل وشحن' : '🏬 استلام من الصالة'}
            </span>
          </div>
          {orderData.workshopName && (
            <div className="flex items-center justify-between text-slate-300">
              <span className="text-slate-400 font-semibold">المحل / الورشة:</span>
              <span className="font-bold text-white">{orderData.workshopName}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-slate-300">
            <span className="flex items-center gap-1.5 text-slate-400 font-semibold">
              <ShoppingBag size={14} className="text-amber-400" />
              طريقة الدفع:
            </span>
            <span className="font-bold px-2 py-0.5 rounded bg-slate-700 text-amber-300">
              {orderData.paymentMethod === 'cash' ? 'نقداً بالمحل' : orderData.paymentMethod === 'transfer' ? 'حوالة بنكية' : 'دين على الحساب'}
            </span>
          </div>
          <div className="pt-2 border-t border-slate-700/80 flex items-center justify-between text-sm font-black">
            <span className="text-slate-300">الإجمالي النهائي:</span>
            <div className="text-left font-mono">
              <div className="text-emerald-400 text-base">{orderData.total.toLocaleString()} {orderData.currency || 'ر.ي'}</div>
              {orderData.displayCurrency && orderData.displayCurrency !== orderData.currency && (
                <div className="text-[11px] text-amber-400 font-medium">
                  المعادل: {orderData.displayTotal?.toLocaleString()} {orderData.displayCurrency} ({orderData.exchangeRateSnapshot?.label})
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            onClick={handleCopyJson}
            className="flex items-center justify-center gap-2 py-3 px-4 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 hover:text-white rounded-xl text-xs font-bold transition-all"
          >
            {copied ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
            <span>{copied ? 'تم النسخ!' : 'نسخ شفرة الطلب'}</span>
          </button>
          <button
            onClick={handlePrintVoucher}
            className="flex items-center justify-center gap-2 py-3 px-4 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-amber-500/20 transition-all active:scale-95"
          >
            <Printer size={16} />
            <span>طباعة / حفظ الرمز</span>
          </button>
        </div>

        {/* Footer Note */}
        <p className="text-[11px] text-center text-slate-400">
          يمكنك أخذ لقطة شاشة (Screenshot) للشاشة الحالية لعرضها للمحاسب في أي وقت
        </p>

      </div>
    </div>
  );
};

export default OfflineOrderQrModal;

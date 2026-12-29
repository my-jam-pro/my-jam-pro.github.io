import React, { useEffect, useMemo } from 'react';
import { X, FileText, Calendar } from 'lucide-react';

interface CurtainDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  icon?: React.ReactNode;
  themeColor?: string;
  children: React.ReactNode;
}

export const CurtainDrawer: React.FC<CurtainDrawerProps> = ({
  isOpen,
  onClose,
  title,
  icon,
  children,
}) => {
  const voucherNo = useMemo(() => `INV-${Math.floor(10000 + Math.random() * 90000)}`, [isOpen]);
  const todayStr = useMemo(
    () => new Date().toLocaleDateString('ar-YE', { year: 'numeric', month: '2-digit', day: '2-digit' }),
    []
  );

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center p-1.5 sm:p-3 bg-black/50 backdrop-blur-[2px] animate-fade-in overflow-x-hidden"
      dir="rtl"
      onClick={onClose}
    >
      {/* نافذة الفاتورة السريعة الموزونة والثابتة 100% بدون أي سحب يمين أو يسار */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-[560px] max-h-[92vh] flex flex-col bg-[#0f141e] text-white rounded-2xl border-2 border-[#d4af37] shadow-[0_20px_60px_rgba(0,0,0,0.85)] overflow-hidden"
      >
        <div className="m-1 sm:m-1.5 flex flex-col flex-1 min-h-0 border border-dashed border-[#d4af37]/45 rounded-xl overflow-hidden bg-[#131926]">
          {/* ترويسة السند المالي التقليدي — الطباعة والمشاركة تظهر فقط بعد اعتماد وحفظ الفاتورة */}
          <div className="px-2.5 sm:px-3.5 py-2 bg-gradient-to-l from-[#1a2234] via-[#151c2c] to-[#1a2234] border-b-2 border-[#d4af37]/40 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-[#d4af37]/15 border border-[#d4af37]/50 flex items-center justify-center text-[#d4af37] shrink-0">
                {icon || <FileText className="w-4 h-4" />}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h2 className="text-xs sm:text-sm font-black text-[#f5d77f] tracking-tight truncate">
                    {title}
                  </h2>
                  <span className="px-1.5 py-0.5 rounded bg-[#d4af37]/15 border border-[#d4af37]/30 text-[#f5d77f] font-mono text-[9px] sm:text-[10px] font-black shrink-0">
                    #{voucherNo}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[9px] sm:text-[10px] font-bold text-slate-300 mt-0.5">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-[#d4af37]" />
                    {todayStr}
                  </span>
                  <span className="text-slate-600">|</span>
                  <span className="text-amber-300/90 font-black">قيد الإعداد — اعتمد لإصدار الفاتورة</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/40 flex items-center justify-center text-rose-300 transition-colors cursor-pointer"
                title="إغلاق الفاتورة (ESC)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* محتوى الفاتورة - مثبت بدون أي سحب أفقي */}
          <div className="p-2.5 sm:p-3.5 overflow-y-auto overflow-x-hidden flex-1 custom-scrollbar">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CurtainDrawer;

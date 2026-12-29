import React, { useState } from 'react';
import { 
  Calendar, Eye, PenTool, Wrench, ShoppingCart, Package, 
  Wallet, User, Building2, ChevronDown, Sparkles, 
  ArrowUpRight, ArrowDownLeft, FileText, Signal, ArrowLeftRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface SmartAIQuickActionsBarProps {
  onSelectPrompt: (prompt: string, autoSubmit?: boolean) => void;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  mode: 'entry' | 'display';
  onToggleMode: () => void;
  suggestedMatch?: { originalText: string; matchedName: string; type: string } | null;
  onApplySuggestion?: (matchedName: string) => void;
  onOpenOCR?: () => void;
}

export const SmartAIQuickActionsBar: React.FC<SmartAIQuickActionsBarProps> = ({
  onSelectPrompt,
  selectedDate,
  onSelectDate,
  mode,
  onToggleMode,
  suggestedMatch,
  onApplySuggestion,
  onOpenOCR
}) => {
  const [activeFlyout, setActiveFlyout] = useState<string | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);

  const toggleFlyout = (key: string) => {
    setActiveFlyout(prev => prev === key ? null : key);
  };

  const todayStr = new Date().toISOString().split('T')[0];

  const handleDatePreset = (preset: 'today' | 'yesterday' | 'week' | 'month') => {
    const d = new Date();
    if (preset === 'today') {
      onSelectDate(d.toISOString().split('T')[0]);
      onSelectPrompt('اعرض لي استعلام كشف وأرباح ومبيعات اليوم تفصيلياً', true);
    } else if (preset === 'yesterday') {
      d.setDate(d.getDate() - 1);
      const str = d.toISOString().split('T')[0];
      onSelectDate(str);
      onSelectPrompt(`اعرض لي استعلام كشف ومبيعات يوم أمس (${str})`, true);
    } else if (preset === 'week') {
      onSelectPrompt('أعطني تقرير استعلام حركة الأسبوع والأرباح والمصروفات', true);
    } else if (preset === 'month') {
      onSelectPrompt('أعطني ملخص استعلام إيرادات ومصاريف وأرباح الشهر', true);
    }
    setShowDatePicker(false);
  };

  return (
    <div className="space-y-2 select-none" dir="rtl">
      {/* COMPACT TOP ROW: DATE & INQUIRY MODE BADGE */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 bg-slate-800/80 p-1.5 sm:p-2 rounded-2xl border border-slate-700/80">
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Quick Date Presets */}
          <div className="flex items-center bg-slate-900/90 rounded-xl p-0.5 border border-slate-700/60 text-xs">
            <button
              type="button"
              onClick={() => handleDatePreset('today')}
              className={`px-2 py-1 rounded-lg font-bold transition-all ${
                selectedDate === todayStr ? 'bg-amber-600 text-white shadow-sm' : 'text-slate-300 hover:text-white'
              }`}
            >
              اليوم
            </button>
            <button
              type="button"
              onClick={() => handleDatePreset('yesterday')}
              className="px-2 py-1 rounded-lg font-bold text-slate-300 hover:text-white transition-all"
            >
              أمس
            </button>
            <button
              type="button"
              onClick={() => handleDatePreset('week')}
              className="px-2 py-1 rounded-lg font-bold text-slate-300 hover:text-white transition-all"
            >
              الأسبوع
            </button>
            <button
              type="button"
              onClick={() => handleDatePreset('month')}
              className="px-2 py-1 rounded-lg font-bold text-slate-300 hover:text-white transition-all"
            >
              الشهر
            </button>
          </div>

          {/* Date Picker Button */}
          <div className="relative">
            <button
              type="button"
              id="ai-btn-date-picker"
              onClick={() => setShowDatePicker(!showDatePicker)}
              className="px-2.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-700 text-slate-200 border border-slate-700/60 text-xs font-bold flex items-center gap-1.5 transition-all"
              title="تاريخ مخصص للاستعلام"
            >
              <Calendar size={13} className="text-amber-500" />
              <span className="font-mono">{selectedDate === todayStr ? 'اليوم' : selectedDate}</span>
              <ChevronDown size={12} className="text-slate-400" />
            </button>

            <AnimatePresence>
              {showDatePicker && (
                <motion.div
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 5 }}
                  className="absolute top-full mt-1.5 right-0 z-50 bg-slate-900 border border-slate-700 rounded-2xl p-2.5 shadow-2xl w-60 space-y-2"
                >
                  <label className="text-[11px] font-bold text-slate-400 block">حدد تاريخ الاستعلام:</label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      onSelectDate(e.target.value);
                      onSelectPrompt(`اعرض لي استعلام كشف عمليات يوم ${e.target.value}`, true);
                      setShowDatePicker(false);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-xl border border-slate-700 bg-slate-950 text-white text-xs font-bold"
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Read-Only Inquiry Mode Indicator */}
          <span
            id="ai-btn-toggle-view-input"
            className="px-2.5 py-1 rounded-xl text-xs font-black flex items-center gap-1.5 bg-blue-600/20 text-blue-300 border border-blue-500/40 shadow-sm"
            title="المساعد الذكي مخصص للاستفسارات والاستشارات المالية فقط دون تسجيل قيود أو تسديد"
          >
            <Eye size={13} className="text-blue-400" />
            <span>وضع الاستفسارات والاستشارات فقط (بدون ترحيل قيود أو تسديد) 🛡️</span>
          </span>
        </div>
      </div>

      {/* INQUIRY-ONLY QUICK BUTTONS */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={() => onSelectPrompt('كم رصيد الصندوق الرئيسي والبنوك وأرباح اليوم؟', true)}
          className="px-2.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1 border border-slate-700/80 hover:border-amber-500 bg-slate-900 text-amber-400 whitespace-nowrap transition-all cursor-pointer"
        >
          <Wallet size={13} className="text-amber-500" />
          <span>استعلام الأرصدة والصناديق</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectPrompt('أعطني تقريراً عن إجمالي المبيعات والأرباح اليوم', true)}
          className="px-2.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1 border border-slate-700/80 hover:border-blue-400 bg-slate-900 text-slate-200 whitespace-nowrap transition-all cursor-pointer"
        >
          <ShoppingCart size={13} className="text-blue-400" />
          <span>استعلام المبيعات</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectPrompt('ما هي أبرز ديون العملاء المستحقة التحصيل حالياً؟', true)}
          className="px-2.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1 border border-slate-700/80 hover:border-emerald-400 bg-slate-900 text-slate-200 whitespace-nowrap transition-all cursor-pointer"
        >
          <User size={13} className="text-emerald-400" />
          <span>استعلام ديون العملاء</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectPrompt('ما هي أرصدة ومستحقات الموردين الحالية؟', true)}
          className="px-2.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1 border border-slate-700/80 hover:border-purple-400 bg-slate-900 text-slate-200 whitespace-nowrap transition-all cursor-pointer"
        >
          <Building2 size={13} className="text-purple-400" />
          <span>استعلام الموردين</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectPrompt('ما هي الأصناف الناقصة أو التي أوشكت على النفاد في المخزن؟', true)}
          className="px-2.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1 border border-slate-700/80 hover:border-rose-400 bg-slate-900 text-slate-200 whitespace-nowrap transition-all cursor-pointer"
        >
          <Package size={13} className="text-rose-400" />
          <span>استعلام نواقص المخزن</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectPrompt('احسب لي هامش الربح الصافي ونسبة السيولة السريعة للمحل', true)}
          className="px-2.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1 border border-slate-700/80 hover:border-teal-400 bg-slate-900 text-slate-200 whitespace-nowrap transition-all cursor-pointer"
        >
          <Sparkles size={13} className="text-teal-400" />
          <span>تحليل السيولة والربحية</span>
        </button>
      </div>

      {/* Smart Match Suggestion (Compact) */}
      <AnimatePresence>
        {suggestedMatch && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="p-2 rounded-xl bg-amber-600/10 border border-amber-600/30 flex items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-1.5 text-amber-300 font-bold truncate">
              <Sparkles size={14} className="text-amber-500 shrink-0" />
              <span>هل تقصد: <strong>{suggestedMatch.matchedName}</strong>؟</span>
            </div>

            {onApplySuggestion && (
              <button
                type="button"
                onClick={() => onApplySuggestion(suggestedMatch.matchedName)}
                className="px-2 py-0.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-black text-xs shrink-0"
              >
                تطبيق ✓
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default SmartAIQuickActionsBar;

import React, { useState } from 'react';
import { Sparkles, MessageCircle, ArrowRight, X, ShieldCheck, Zap } from 'lucide-react';

interface BecomePartnerBannerProps {
  className?: string;
}

export const BecomePartnerBanner: React.FC<BecomePartnerBannerProps> = ({ className = '' }) => {
  const [isVisible, setIsVisible] = useState(true);

  if (!isVisible) return null;

  const handleContactWhatsApp = () => {
    const text = encodeURIComponent(
      'السلام عليكم ورحمة الله، أرغب في الاشتراك بنظام JAM System Pro وتفعيل منظومة الطلب الذاتي وعزل المتجر بالباركود الثابت والشبكة المحلية لمؤسستي.'
    );
    window.open(`https://wa.me/967777503191?text=${text}`, '_blank');
  };

  return (
    <div 
      className={`relative overflow-hidden bg-gradient-to-r from-amber-950/80 via-slate-900 to-amber-950/80 border-b border-amber-500/30 text-slate-100 shadow-lg ${className}`}
      dir="rtl"
    >
      {/* Decorative Glow */}
      <div className="absolute -top-10 -right-10 w-32 h-32 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />
      <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-yellow-500/10 rounded-full blur-2xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 py-2.5 sm:py-3 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-right">
        
        {/* Left: Persuasive Hook */}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-400 to-yellow-600 text-slate-950 flex items-center justify-center shrink-0 shadow-md shadow-amber-500/20">
            <Sparkles size={16} className="animate-spin-slow" />
          </div>
          <div>
            <p className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5 flex-wrap justify-center sm:justify-start">
              <span>هل تمتلك متجراً أو ورشة صيانة؟</span>
              <span className="text-amber-400 font-bold">انضم لشبكة JAM System Pro</span>
              <span className="hidden md:inline text-slate-300 font-medium">واجعل زبائنك يطلبون بباركود محلك فورياً!</span>
            </p>
            <p className="text-[10px] sm:text-[11px] text-slate-400 font-medium hidden sm:block">
              نظام نقاط بيع سحابي وأوفلاين متكامل • باركود خاص لمتجرك • شبكة محلية بدون إنترنت
            </p>
          </div>
        </div>

        {/* Right: CTA & Dismiss */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleContactWhatsApp}
            className="px-4 py-2 bg-gradient-to-r from-emerald-500 via-emerald-600 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-black rounded-xl text-xs flex items-center gap-2 shadow-lg shadow-emerald-600/30 active:scale-95 transition-all cursor-pointer"
          >
            <MessageCircle size={15} />
            <span>🚀 اطلب نسختك الآن</span>
          </button>

          <button
            onClick={() => setIsVisible(false)}
            className="w-7 h-7 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-all"
            title="إغلاق التنبيه"
          >
            <X size={14} />
          </button>
        </div>

      </div>
    </div>
  );
};

export default BecomePartnerBanner;

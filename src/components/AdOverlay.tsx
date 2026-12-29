import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ExternalLink, Megaphone, ChevronDown, ChevronUp, Sparkles, MessageCircle } from 'lucide-react';
import { Ad, adService } from '../services/adService';

interface AdOverlayProps {
  ads: Ad[];
  isOpen: boolean;
  onClose: () => void;
}

export default function AdOverlay({ ads, isOpen, onClose }: AdOverlayProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [isMinimized, setIsMinimized] = useState(false);
  const currentAd = ads && ads.length > 0 ? ads[currentIdx] : null;

  useEffect(() => {
    if (isOpen && currentAd) {
      adService.trackView(currentAd.id);
    }
  }, [isOpen, currentAd]);

  if (!currentAd || !isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.95 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="fixed bottom-4 left-4 z-40 max-w-sm w-[92vw] sm:w-96 select-none pointer-events-auto"
        dir="rtl"
      >
        <div className="bg-slate-900/95 dark:bg-slate-950/95 border border-amber-500/40 rounded-2xl shadow-2xl backdrop-blur-md overflow-hidden text-white">
          {/* Top Bar with Controls */}
          <div className="px-3.5 py-2 bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-amber-500/20 border-b border-amber-500/20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="p-1 rounded-lg bg-amber-500 text-slate-950 font-black text-[10px] flex items-center gap-1 shadow-sm">
                <Megaphone size={12} />
                <span>عروض تجار B2B</span>
              </span>
              <span className="text-[10px] font-bold text-amber-300">
                ({currentIdx + 1}/{ads.length})
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title={isMinimized ? 'توسيع الإعلان' : 'تصغير الإعلان'}
              >
                {isMinimized ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
                title="إغلاق الإعلان"
              >
                <X size={15} />
              </button>
            </div>
          </div>

          {/* Collapsible Content */}
          {!isMinimized && (
            <div className="p-3 space-y-2.5">
              {currentAd.imageUrl && (
                <div className="relative h-28 sm:h-32 w-full rounded-xl overflow-hidden bg-slate-800">
                  <img
                    src={currentAd.imageUrl}
                    alt={currentAd.title}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent" />
                  <span className="absolute bottom-1.5 right-2 text-xs font-black text-white drop-shadow-md">
                    {currentAd.title}
                  </span>
                </div>
              )}

              {!currentAd.imageUrl && (
                <h4 className="text-xs font-black text-amber-300 leading-tight">
                  {currentAd.title}
                </h4>
              )}

              {/* Footer controls & links */}
              <div className="flex items-center justify-between pt-1 text-xs">
                {/* Carousel dots */}
                <div className="flex items-center gap-1">
                  {ads.length > 1 && ads.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setCurrentIdx(i)}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        i === currentIdx ? 'w-5 bg-amber-400' : 'w-1.5 bg-slate-700 hover:bg-slate-500'
                      }`}
                    />
                  ))}
                </div>

                {currentAd.link && (
                  <a
                    href={currentAd.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => adService.trackClick(currentAd.id)}
                    className="px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] flex items-center gap-1 transition-all active:scale-95 shadow-sm"
                  >
                    <span>طلب وتفاصيل</span>
                    <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

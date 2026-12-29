import React, { useState, useEffect } from 'react';
import { MessageCircle, Video, FileText, Calculator, X, Bot } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useLocation } from 'react-router-dom';
import CommercialCalculator from './CommercialCalculator';

type QuickToolId = 'calculator' | 'notes' | 'chat' | 'mediaplayer' | 'assistant';

interface RadialToolItem {
  id: QuickToolId;
  label: string;
  title: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
  iconColor: string;
  activeBg: string;
  idleBg: string;
  borderColor: string;
}

const RADIAL_TOOLS: RadialToolItem[] = [
  {
    id: 'calculator',
    label: 'الحاسبة',
    title: 'الحاسبة التجارية',
    icon: Calculator,
    iconColor: 'text-amber-400',
    activeBg: 'bg-amber-500 text-slate-950 border-amber-300',
    idleBg: 'bg-slate-900/95 hover:bg-amber-500/20 text-amber-300',
    borderColor: 'border-amber-400/50',
  },
  {
    id: 'notes',
    label: 'المفكرة',
    title: 'المفكرة والملاحظات',
    icon: FileText,
    iconColor: 'text-teal-400',
    activeBg: 'bg-teal-500 text-slate-950 border-teal-300',
    idleBg: 'bg-slate-900/95 hover:bg-teal-500/20 text-teal-300',
    borderColor: 'border-teal-400/50',
  },
  {
    id: 'chat',
    label: 'الدردشة',
    title: 'الدردشة والمساندة',
    icon: MessageCircle,
    iconColor: 'text-indigo-400',
    activeBg: 'bg-indigo-500 text-white border-indigo-300',
    idleBg: 'bg-slate-900/95 hover:bg-indigo-500/20 text-indigo-300',
    borderColor: 'border-indigo-400/50',
  },
  {
    id: 'mediaplayer',
    label: 'الميديا',
    title: 'المركز التعليمي والميديا',
    icon: Video,
    iconColor: 'text-orange-400',
    activeBg: 'bg-orange-500 text-slate-950 border-orange-300',
    idleBg: 'bg-slate-900/95 hover:bg-orange-500/20 text-orange-300',
    borderColor: 'border-orange-400/50',
  },
  {
    id: 'assistant',
    label: 'المحاسب الذكي',
    title: 'المحاسب الذكي والمستشار المالي',
    icon: Bot,
    iconColor: 'text-sky-400',
    activeBg: 'bg-sky-500 text-slate-950 border-sky-300',
    idleBg: 'bg-slate-900/95 hover:bg-sky-500/20 text-sky-300',
    borderColor: 'border-sky-400/50',
  },
];

export default function JamFloatingActionDock() {
  const [isCalcOpen, setIsCalcOpen] = useState(false);
  const [noteCount, setNoteCount] = useState(0);

  // Dock Visibility State (User can toggle on/off from sidebar or settings)
  const [isDockHidden, setIsDockHidden] = useState<boolean>(() => {
    return localStorage.getItem('jam_show_floating_dock') === 'false';
  });

  // Circular Radial Menu open/close state
  const [isRadialOpen, setIsRadialOpen] = useState(false);

  // Mutual Exclusivity: Single state managing the active tool across all options
  const [activeTool, setActiveTool] = useState<QuickToolId | null>(null);

  // Calm sequential icon index for the closed bottom launcher button
  const [cyclingIndex, setCyclingIndex] = useState(0);

  const location = useLocation();

  // Close everything cleanly on route navigation
  useEffect(() => {
    setActiveTool(null);
    setIsRadialOpen(false);
  }, [location.pathname]);

  // Sync the child component visibility when central activeTool changes
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('toggle-jam-chat', { detail: { open: activeTool === 'chat' } }));
    window.dispatchEvent(new CustomEvent('toggle-jam-scratchpad', { detail: { open: activeTool === 'notes' } }));
    window.dispatchEvent(new CustomEvent('toggle-jam-media-player', { detail: { open: activeTool === 'mediaplayer' } }));
    window.dispatchEvent(new CustomEvent('toggle-jam-assistant', { detail: { open: activeTool === 'assistant' } }));
    setIsCalcOpen(activeTool === 'calculator');
  }, [activeTool]);

  // Sync external tool closure back to our central activeTool state
  useEffect(() => {
    const handleToolClosed = (e: Event) => {
      const customEvent = e as CustomEvent;
      const closedTool = customEvent.detail?.tool;
      setActiveTool(current => (current === closedTool ? null : current));
    };

    window.addEventListener('jam-tool-closed', handleToolClosed);
    return () => window.removeEventListener('jam-tool-closed', handleToolClosed);
  }, []);

  // Listen to other components calling global toggles
  useEffect(() => {
    const handleChatToggle = (e: Event) => {
      const customEvent = e as CustomEvent;
      const forceOpen = customEvent.detail?.open;
      if (forceOpen === true) {
        setActiveTool(curr => (curr !== 'chat' ? 'chat' : curr));
      } else if (forceOpen === false) {
        setActiveTool(curr => (curr === 'chat' ? null : curr));
      }
    };

    const handleNotesToggle = (e: Event) => {
      const customEvent = e as CustomEvent;
      const forceOpen = customEvent.detail?.open;
      if (forceOpen === true) {
        setActiveTool(curr => (curr !== 'notes' ? 'notes' : curr));
      } else if (forceOpen === false) {
        setActiveTool(curr => (curr === 'notes' ? null : curr));
      }
    };

    const handleMediaToggle = (e: Event) => {
      const customEvent = e as CustomEvent;
      const forceOpen = customEvent.detail?.open;
      if (forceOpen === true) {
        setActiveTool(curr => (curr !== 'mediaplayer' ? 'mediaplayer' : curr));
      } else if (forceOpen === false) {
        setActiveTool(curr => (curr === 'mediaplayer' ? null : curr));
      }
    };

    const handleAssistantToggle = (e: Event) => {
      const customEvent = e as CustomEvent;
      const forceOpen = customEvent.detail?.open;
      if (forceOpen === true) {
        setActiveTool(curr => (curr !== 'assistant' ? 'assistant' : curr));
      } else if (forceOpen === false) {
        setActiveTool(curr => (curr === 'assistant' ? null : curr));
      }
    };

    const handleDockVisibilityToggle = (e: Event) => {
      const customEvent = e as CustomEvent;
      const hide = customEvent.detail?.hide;
      if (typeof hide === 'boolean') {
        setIsDockHidden(hide);
        localStorage.setItem('jam_show_floating_dock', hide ? 'false' : 'true');
      } else {
        setIsDockHidden(prev => {
          const next = !prev;
          localStorage.setItem('jam_show_floating_dock', next ? 'false' : 'true');
          return next;
        });
      }
    };

    window.addEventListener('toggle-jam-chat', handleChatToggle);
    window.addEventListener('toggle-jam-scratchpad', handleNotesToggle);
    window.addEventListener('toggle-jam-media-player', handleMediaToggle);
    window.addEventListener('toggle-jam-assistant', handleAssistantToggle);
    window.addEventListener('toggle-jam-floating-dock', handleDockVisibilityToggle);

    return () => {
      window.removeEventListener('toggle-jam-chat', handleChatToggle);
      window.removeEventListener('toggle-jam-scratchpad', handleNotesToggle);
      window.removeEventListener('toggle-jam-media-player', handleMediaToggle);
      window.removeEventListener('toggle-jam-assistant', handleAssistantToggle);
      window.removeEventListener('toggle-jam-floating-dock', handleDockVisibilityToggle);
    };
  }, []);

  // Calmly cycle the launcher icon one after another when the circular menu is closed
  useEffect(() => {
    if (isRadialOpen || isDockHidden) return;
    const interval = window.setInterval(() => {
      setCyclingIndex(prev => (prev + 1) % RADIAL_TOOLS.length);
    }, 3200);
    return () => window.clearInterval(interval);
  }, [isRadialOpen, isDockHidden]);

  // Close radial menu on Escape key
  useEffect(() => {
    if (!isRadialOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsRadialOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isRadialOpen]);

  // Get note count from localStorage to display subtle badge inside the radial menu
  const updateNoteCount = () => {
    try {
      const saved = localStorage.getItem('jam_quick_notes_list');
      if (saved) {
        const parsed = JSON.parse(saved);
        setNoteCount(Array.isArray(parsed) ? parsed.length : 0);
      } else {
        setNoteCount(0);
      }
    } catch {
      setNoteCount(0);
    }
  };

  useEffect(() => {
    updateNoteCount();
    const handleStorage = () => updateNoteCount();
    window.addEventListener('storage', handleStorage);
    window.addEventListener('click', updateNoteCount);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('click', updateNoteCount);
    };
  }, []);

  const handleSelectTool = (toolId: QuickToolId) => {
    // Hide the circular radial menu immediately upon selection
    setIsRadialOpen(false);

    if (toolId === 'assistant') {
      setActiveTool(null);
      window.dispatchEvent(new CustomEvent('open-smart-ai-accountant'));
      return;
    }

    setActiveTool(current => (current === toolId ? null : toolId));
  };

  const currentTool = RADIAL_TOOLS[cyclingIndex] || RADIAL_TOOLS[0];
  const CurrentCyclingIcon = currentTool.icon;

  // Radial geometry: 5 icons arranged evenly around a 360-degree circle
  const radialRadius = 104;

  return (
    <>
      {/* Commercial Calculator Overlay */}
      <CommercialCalculator
        isOpen={isCalcOpen}
        onClose={() => {
          setIsCalcOpen(false);
          setActiveTool(null);
        }}
      />

      {/* Unified Bottom Circular Launcher (Mobile & Desktop) */}
      {!isDockHidden && (
        <div
          id="jam-floating-dock-wrapper"
          className="fixed left-5 z-[9990] select-none"
          style={{ bottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))' }}
        >
          <button
            type="button"
            onClick={() => setIsRadialOpen(prev => !prev)}
            aria-label={isRadialOpen ? 'إغلاق قائمة الأدوات السريعة' : `الأدوات السريعة — ${currentTool.title}`}
            title={isRadialOpen ? 'إغلاق القائمة الدائرية' : currentTool.title}
            style={{
              width: 54,
              height: 54,
              minWidth: 54,
              minHeight: 54,
              padding: 0,
              borderRadius: '9999px',
              background: 'linear-gradient(145deg, rgba(15, 23, 42, 0.96) 0%, rgba(3, 7, 18, 0.98) 100%)',
              border: '2px solid rgba(212, 175, 55, 0.72)',
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.06) inset',
            }}
            className="w-10 h-10 p-1 flex items-center justify-center rounded-full cursor-pointer transition-transform duration-200 hover:scale-105 active:scale-95"
          >
            <AnimatePresence mode="wait" initial={false}>
              {isRadialOpen ? (
                <motion.span
                  key="radial-close"
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ duration: 0.2 }}
                  className="flex items-center justify-center text-amber-300"
                >
                  <X size={23} />
                </motion.span>
              ) : (
                <motion.span
                  key={currentTool.id}
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.45, ease: 'easeInOut' }}
                  className="flex items-center justify-center"
                >
                  <CurrentCyclingIcon size={24} className={currentTool.iconColor} />
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </div>
      )}

      {/* Circular Radial Wheel Overlay */}
      <AnimatePresence>
        {isRadialOpen && !isDockHidden && (
          <div
            className="fixed inset-0 z-[99990] flex items-end justify-center select-none"
            dir="rtl"
          >
            {/* Soft Dismissible Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={() => setIsRadialOpen(false)}
              className="fixed inset-0 bg-slate-950/65 backdrop-blur-[3px]"
            />

            {/* Radial Circle Container positioned cleanly above bottom safe area */}
            <div
              className="relative z-10 flex items-center justify-center"
              style={{
                width: 280,
                height: 280,
                marginBottom: 'calc(4.5rem + env(safe-area-inset-bottom, 0px))',
              }}
            >
              {/* Subtle Circular Orbit Track */}
              <motion.div
                initial={{ opacity: 0, scale: 0.55 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.55 }}
                transition={{ duration: 0.24, ease: 'easeOut' }}
                className="absolute rounded-full border border-amber-400/25 bg-slate-950/55 shadow-[0_0_50px_rgba(0,0,0,0.65)] pointer-events-none"
                style={{ width: 224, height: 224 }}
              />

              {/* Central Hub Close Button */}
              <motion.button
                type="button"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.6 }}
                transition={{ duration: 0.2 }}
                onClick={() => setIsRadialOpen(false)}
                aria-label="إغلاق الدائرة"
                style={{
                  width: 56,
                  height: 56,
                  minWidth: 56,
                  minHeight: 56,
                  padding: 0,
                  borderRadius: '9999px',
                  background: 'linear-gradient(145deg, #1e293b 0%, #020617 100%)',
                  border: '2px solid rgba(212, 175, 55, 0.75)',
                }}
                className="w-10 h-10 p-1 relative z-20 flex items-center justify-center rounded-full text-amber-300 shadow-[0_8px_24px_rgba(0,0,0,0.6)] hover:scale-105 active:scale-95 transition-transform cursor-pointer"
              >
                <X size={24} />
              </motion.button>

              {/* Circularly Arranged Tool Buttons */}
              {RADIAL_TOOLS.map((tool, index) => {
                const Icon = tool.icon;
                const angleDeg = -90 + (index * 360) / RADIAL_TOOLS.length;
                const angleRad = (angleDeg * Math.PI) / 180;
                const x = Math.round(Math.cos(angleRad) * radialRadius);
                const y = Math.round(Math.sin(angleRad) * radialRadius);
                const isActive = activeTool === tool.id;

                return (
                  <motion.div
                    key={tool.id}
                    initial={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
                    animate={{ opacity: 1, x, y, scale: 1 }}
                    exit={{ opacity: 0, x: 0, y: 0, scale: 0.4 }}
                    transition={{
                      type: 'spring',
                      stiffness: 340,
                      damping: 26,
                      delay: index * 0.03,
                    }}
                    className="absolute z-20 flex flex-col items-center gap-1.5"
                    style={{
                      left: '50%',
                      top: '50%',
                      marginLeft: -36,
                      marginTop: -27,
                      width: 72,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectTool(tool.id)}
                      title={tool.title}
                      style={{
                        width: 54,
                        height: 54,
                        minWidth: 54,
                        minHeight: 54,
                        padding: 0,
                        borderRadius: '9999px',
                      }}
                      className={`w-10 h-10 p-1 relative flex items-center justify-center rounded-full border-2 shadow-[0_8px_22px_rgba(0,0,0,0.55)] transition-transform duration-150 hover:scale-110 active:scale-95 cursor-pointer ${
                        isActive ? tool.activeBg : `${tool.idleBg} ${tool.borderColor}`
                      }`}
                    >
                      <Icon size={23} className={isActive ? '' : tool.iconColor} />
                      {tool.id === 'notes' && noteCount > 0 && (
                        <span className="absolute -top-1 -left-1 min-w-[19px] h-[19px] px-1 rounded-full bg-teal-400 text-slate-950 font-black text-[10px] flex items-center justify-center border border-slate-950 shadow">
                          {noteCount}
                        </span>
                      )}
                    </button>
                    <span className="text-[10px] font-black text-slate-100 bg-slate-950/90 border border-white/10 px-2 py-0.5 rounded-full whitespace-nowrap shadow">
                      {tool.label}
                    </span>
                  </motion.div>
                );
              })}
            </div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}

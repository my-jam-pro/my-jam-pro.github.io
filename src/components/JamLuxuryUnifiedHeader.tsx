import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Menu, 
  Sun, 
  Moon, 
  ShoppingBasket, 
  Bell, 
  Maximize2, 
  Minimize2, 
  RefreshCw, 
  LogOut, 
  Wifi, 
  Bluetooth, 
  KeyRound, 
  ChevronRight, 
  ChevronLeft, 
  Layers, 
  Info,
  Lock,
  Bot,
  Sparkles,
  Zap,
  QrCode,
  Camera,
  CheckCircle2,
  Search
} from 'lucide-react';
import { useFullscreen } from '../hooks/useFullscreen';
import { OfflineSyncStatusDock } from './OfflineSyncStatusDock';
import AboutSystemModal from './AboutSystemModal';
import { hardwareService } from '../services/hardwareService';
import LiveExchangeRateMiniWidget from './LiveExchangeRateMiniWidget';
import DynamicPresenceModal from './DynamicPresenceModal';
import WorkerAttendanceScannerModal from './WorkerAttendanceScannerModal';
import { attendanceCryptoService } from '../services/attendanceCryptoService';

export interface JamUnifiedHeaderProps {
  storeName: string;
  userRole: 'SUPERADMIN' | 'MANAGER' | 'SALES_STAFF' | string;
  totalPendingTasks: number;
  onMasterBellClick: () => void;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onToggleOrdersDrawer: () => void;
  pendingOrdersCount: number;
  profile?: any;
  shopSettings?: any;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  isOrdersDrawerOpen?: boolean;
  isJamPanelOpen?: boolean;
  currentPageTitle?: string;
  onLogout?: () => void;
  onSync?: () => void;
  onOpenKeyGen?: () => void;
  onOpenDailyShiftClose?: () => void;
  onOpenVariantsSelector?: () => void;
  onOpenSmartAccountant?: () => void;
  onOpenSearch?: () => void;
}

export const JamLuxuryUnifiedHeader: React.FC<JamUnifiedHeaderProps> = ({
  storeName,
  userRole,
  totalPendingTasks,
  onMasterBellClick,
  isSidebarOpen,
  onToggleSidebar,
  isDark,
  onToggleTheme,
  onToggleOrdersDrawer,
  pendingOrdersCount,
  profile,
  shopSettings,
  isFullscreen: parentIsFullscreen,
  onToggleFullscreen,
  isOrdersDrawerOpen = false,
  isJamPanelOpen = false,
  currentPageTitle,
  onLogout,
  onSync,
  onOpenKeyGen,
  onOpenDailyShiftClose,
  onOpenVariantsSelector,
  onOpenSmartAccountant,
  onOpenSearch
}) => {
  const navigate = useNavigate();
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const { isFullscreen: localIsFullscreen, toggleFullscreen: localToggleFullscreen } = useFullscreen();
  const [isSyncing, setIsSyncing] = useState(false);

  const isFullscreen = parentIsFullscreen !== undefined ? parentIsFullscreen : localIsFullscreen;

  // ----------------------------------------------------
  // Scrollable Actions Bar: Refs & Drag / Scroll State
  // ----------------------------------------------------
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const isMouseDownRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftStartRef = useRef(0);
  const isDraggingRef = useRef(false);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [hasOverflow, setHasOverflow] = useState(false);

  // Update scroll limits and arrows visibility
  const updateScrollIndicators = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const { scrollWidth, clientWidth, scrollLeft } = el;
    const overflow = scrollWidth > clientWidth + 4;
    setHasOverflow(overflow);

    if (!overflow) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }

    const maxScroll = scrollWidth - clientWidth;
    const absScroll = Math.abs(scrollLeft);

    setCanScrollLeft(absScroll < maxScroll - 4 || scrollLeft > 4);
    setCanScrollRight(absScroll > 4 || scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    updateScrollIndicators();
    el.addEventListener('scroll', updateScrollIndicators, { passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateScrollIndicators();
      });
      resizeObserver.observe(el);
    }

    window.addEventListener('resize', updateScrollIndicators);

    return () => {
      el.removeEventListener('scroll', updateScrollIndicators);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', updateScrollIndicators);
    };
  }, [updateScrollIndicators]);

  // Mouse wheel horizontal scroll handler
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (delta !== 0) {
      el.scrollBy({
        left: delta,
        behavior: 'auto'
      });
      updateScrollIndicators();
    }
  };

  // Mouse drag-to-scroll handlers (Grab and Drag)
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!el) return;

    isMouseDownRef.current = true;
    startXRef.current = e.pageX - el.offsetLeft;
    scrollLeftStartRef.current = el.scrollLeft;
    isDraggingRef.current = false;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = scrollContainerRef.current;
    if (!isMouseDownRef.current || !el) return;

    const x = e.pageX - el.offsetLeft;
    const walk = x - startXRef.current;

    if (Math.abs(walk) > 5) {
      isDraggingRef.current = true;
      el.scrollLeft = scrollLeftStartRef.current - walk;
      updateScrollIndicators();
    }
  };

  const endDrag = () => {
    isMouseDownRef.current = false;
    setTimeout(() => {
      isDraggingRef.current = false;
    }, 60);
  };

  const handleCaptureClick = (e: React.MouseEvent) => {
    if (isDraggingRef.current) {
      e.stopPropagation();
      e.preventDefault();
    }
  };

  // Smooth button scroll triggers
  const handleScrollByAmount = (amount: number) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollBy({
      left: amount,
      behavior: 'smooth'
    });
    setTimeout(updateScrollIndicators, 200);
  };

  // ----------------------------------------------------
  // Hardware Notifications & Dynamic Per-Shop Badge State
  // ----------------------------------------------------
  const [hardwareToast, setHardwareToast] = useState<{ title: string; desc: string; type: 'bt' | 'wifi' | 'notif' | 'sync' } | null>(null);

  const showHardwareNotification = (title: string, desc: string, type: 'bt' | 'wifi' | 'notif' | 'sync') => {
    setHardwareToast({ title, desc, type });
    setTimeout(() => {
      setHardwareToast(prev => (prev?.title === title ? null : prev));
    }, 3500);
  };

  // Unique identifier for the currently active shop
  const currentShopId = profile?.ownerId || (profile as any)?.shopId || shopSettings?.shopId || shopSettings?.ownerId || profile?.uid || 'default_shop';


  // 🟢 Attendance Presence states (Dynamic Rolling OTP vs Worker Selfie Scanner)
  const [isDynamicPresenceOpen, setIsDynamicPresenceOpen] = useState(false);
  const [isWorkerScannerOpen, setIsWorkerScannerOpen] = useState(false);
  const [isCheckedInToday, setIsCheckedInToday] = useState(false);

  const isOwnerOrSuperAdmin = profile ? (
    ['owner', 'manager', 'admin', 'superadmin', 'developer'].includes((profile.role || '').toLowerCase()) ||
    ['a777503191@gmail.com', 'joad7723@gmail.com', 'system@jam-pro.net'].includes((profile.email || '').toLowerCase())
  ) : false;

  const isEmployee = profile ? (
    ['employee', 'staff', 'cashier', 'sales', 'engineer', 'delivery_agent', 'packer', 'worker'].includes((profile.role || '').toLowerCase()) ||
    (!isOwnerOrSuperAdmin && !['customer', 'supplier', 'guest'].includes((profile.role || '').toLowerCase()))
  ) : false;

  useEffect(() => {
    if (profile?.uid) {
      setIsCheckedInToday(attendanceCryptoService.isCheckedInToday(profile.uid, currentShopId));
    }
    const handleAttendanceChange = () => {
      if (profile?.uid) {
        setIsCheckedInToday(attendanceCryptoService.isCheckedInToday(profile.uid, currentShopId));
      }
    };
    window.addEventListener('jam-attendance-verified', handleAttendanceChange);
    return () => window.removeEventListener('jam-attendance-verified', handleAttendanceChange);
  }, [profile?.uid, currentShopId]);


  // Per-shop seen counts for bell and sidebar notifications
  const [seenBellCount, setSeenBellCount] = useState<number>(() => {
    try {
      const v = localStorage.getItem(`jam_seen_bell_${currentShopId}`);
      return v !== null ? parseInt(v, 10) : 0;
    } catch {
      return 0;
    }
  });

  const [seenSidebarCount, setSeenSidebarCount] = useState<number>(() => {
    try {
      const v = localStorage.getItem(`jam_seen_sidebar_${currentShopId}`);
      return v !== null ? parseInt(v, 10) : 0;
    } catch {
      return 0;
    }
  });

  // Reload seen counts when shop changes
  useEffect(() => {
    try {
      const bSaved = localStorage.getItem(`jam_seen_bell_${currentShopId}`);
      setSeenBellCount(bSaved !== null ? parseInt(bSaved, 10) : 0);
      const sSaved = localStorage.getItem(`jam_seen_sidebar_${currentShopId}`);
      setSeenSidebarCount(sSaved !== null ? parseInt(sSaved, 10) : 0);
    } catch {}
  }, [currentShopId]);

  // When notifications panel opens, dismiss bell counter for this shop
  useEffect(() => {
    if (isJamPanelOpen && totalPendingTasks > 0) {
      setSeenBellCount(totalPendingTasks);
      try {
        localStorage.setItem(`jam_seen_bell_${currentShopId}`, String(totalPendingTasks));
      } catch {}
    }
  }, [isJamPanelOpen, totalPendingTasks, currentShopId]);

  // When sidebar opens, dismiss sidebar counter for this shop
  useEffect(() => {
    if (isSidebarOpen && totalPendingTasks > 0) {
      setSeenSidebarCount(totalPendingTasks);
      try {
        localStorage.setItem(`jam_seen_sidebar_${currentShopId}`, String(totalPendingTasks));
      } catch {}
    }
  }, [isSidebarOpen, totalPendingTasks, currentShopId]);

  // Synchronize downwards if notifications are read or cleared externally
  useEffect(() => {
    if (totalPendingTasks < seenBellCount) {
      setSeenBellCount(totalPendingTasks);
      try {
        localStorage.setItem(`jam_seen_bell_${currentShopId}`, String(totalPendingTasks));
      } catch {}
    }
    if (totalPendingTasks < seenSidebarCount) {
      setSeenSidebarCount(totalPendingTasks);
      try {
        localStorage.setItem(`jam_seen_sidebar_${currentShopId}`, String(totalPendingTasks));
      } catch {}
    }
  }, [totalPendingTasks, seenBellCount, seenSidebarCount, currentShopId]);

  // Effective badge counters (disappear immediately when opened)
  const effectiveBellCount = isJamPanelOpen ? 0 : Math.max(0, totalPendingTasks - seenBellCount);
  const effectiveSidebarCount = isSidebarOpen ? 0 : Math.max(0, totalPendingTasks - seenSidebarCount);

  const handleNotificationsClick = async () => {
    // Hide badge immediately upon opening
    setSeenBellCount(totalPendingTasks);
    try {
      localStorage.setItem(`jam_seen_bell_${currentShopId}`, String(totalPendingTasks));
    } catch {}
    try {
      await hardwareService.requestNotificationPermission();
    } catch (e) {
      console.warn('Notification permission note:', e);
    }
    onMasterBellClick();
  };

  const handleToggleSidebar = () => {
    // If opening sidebar, hide its badge immediately
    if (!isSidebarOpen) {
      setSeenSidebarCount(totalPendingTasks);
      try {
        localStorage.setItem(`jam_seen_sidebar_${currentShopId}`, String(totalPendingTasks));
      } catch {}
    }
    onToggleSidebar();
  };

  // Clock interval
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleLocalSync = async () => {
    setIsSyncing(true);
    if (onSync) {
      try {
        await onSync();
      } catch (err) {
        console.warn('Sync callback error:', err);
      }
    }
    // Also trigger offline queue sync across the app
    window.dispatchEvent(new CustomEvent('app-trigger-sync'));
    setTimeout(() => {
      setIsSyncing(false);
    }, 600);
  };

  const toggleFullscreen = () => {
    if (onToggleFullscreen) {
      onToggleFullscreen();
      return;
    }
    localToggleFullscreen();
  };

  const getNormalizedRole = (role: string) => {
    const r = (role || '').toLowerCase();
    if (r === 'superadmin') return 'SUPERADMIN';
    if (r === 'manager' || r === 'owner') return 'MANAGER';
    return 'SALES_STAFF';
  };

  const getRoleBadgeStyle = (role: string) => {
    const r = getNormalizedRole(role);
    if (r === 'SUPERADMIN') {
      return {
        background: isDark ? 'rgba(234, 179, 8, 0.12)' : 'rgba(234, 179, 8, 0.08)',
        border: '1px solid rgba(234, 179, 8, 0.35)',
        color: '#eab308'
      };
    } else if (r === 'MANAGER') {
      return {
        background: isDark ? 'rgba(56, 189, 248, 0.12)' : 'rgba(14, 165, 233, 0.08)',
        border: '1px solid rgba(56, 189, 248, 0.35)',
        color: '#38bdf8'
      };
    } else {
      return {
        background: isDark ? 'rgba(16, 185, 129, 0.12)' : 'rgba(5, 150, 105, 0.08)',
        border: '1px solid rgba(16, 185, 129, 0.35)',
        color: '#10b981'
      };
    }
  };

  const normalizedRole = getNormalizedRole(userRole);

  // ----------------------------------------------------
  // Uniform Styling Tokens for all Action Buttons
  // ----------------------------------------------------
  const baseBtn = "h-9 sm:h-10 rounded-xl transition-all duration-200 border flex items-center justify-center cursor-pointer active:scale-95 shrink-0 select-none shadow-sm focus:outline-none";
  const iconBtn = `${baseBtn} w-9 sm:w-10`;
  const textBtn = `${baseBtn} px-2.5 sm:px-3 text-xs font-black gap-1.5 whitespace-nowrap`;

  return (
    <header 
      id="jam-luxury-unified-header"
      className="w-full flex items-center justify-between px-2 sm:px-3 md:px-5 py-1 transition-all duration-200 select-none"
      style={{
        minHeight: '46px',
        background: 'linear-gradient(180deg, #0B1120 0%, #0F172A 100%)',
        borderBottom: '1px solid rgba(229, 184, 59, 0.35)',
        zIndex: 100,
        position: 'relative',
        gap: '6px'
      }} 
      dir="rtl"
    >
      {/* ============================================================ */}
      {/* 1. Right Section: Sidebar Edge Toggle, Store Branding, Notifications, Role Badge & Search */}
      {/* ============================================================ */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* زر القائمة الجانبية - في أقصى الطرف بلون ذهبي فاتح متناسق */}
        <button
          id="btn-toggle-sidebar"
          onClick={handleToggleSidebar}
          className={`${iconBtn} relative group transition-all duration-200 cursor-pointer border shadow-md active:scale-95 shrink-0 select-none ${
            isSidebarOpen 
              ? 'bg-gradient-to-br from-[#D4A72C] via-[#E5B83B] to-[#B88917] text-slate-950 border-[#F2C94C] shadow-[0_0_12px_rgba(229,184,59,0.45)]' 
              : 'bg-gradient-to-br from-[#DEB238] to-[#B88917] hover:from-[#E5B83B] hover:to-[#C59B27] border-[#F2C94C]/80 text-slate-950 shadow-sm'
          }`}
          title={isSidebarOpen ? 'إغلاق القائمة الجانبية ❮' : 'فتح القائمة الجانبية ❯'}
        >
          <Menu size={18} className="text-slate-950 stroke-[2.5] shrink-0 group-hover:scale-110 transition-transform" />

          {/* Dynamic per-shop notification counter on sidebar button */}
          {effectiveSidebarCount > 0 && !isSidebarOpen && (
            <span 
              id="sidebar-dynamic-notif-badge"
              className="absolute -top-1.5 -left-1.5 bg-gradient-to-r from-red-600 to-rose-600 text-white text-[10px] font-black min-w-[18px] h-[18px] rounded-full flex items-center justify-center px-1 shadow-md shadow-red-500/40 animate-pulse border-2 border-slate-900 z-30"
            >
              {effectiveSidebarCount > 99 ? '99+' : effectiveSidebarCount}
            </span>
          )}
        </button>

        <div className="w-8 h-8 rounded-xl bg-slate-900 border border-[#E5B83B]/45 flex items-center justify-center shrink-0 overflow-hidden">
          <img
            src={shopSettings?.shopLogo || '/assets/icons/merchant-app-icon.png?v=royal104'}
            alt="شعار"
            referrerPolicy="no-referrer"
            className="w-6 h-6 object-contain rounded-md"
            onError={(e) => {
              const target = e.currentTarget as HTMLImageElement;
              if (!target.src.includes('merchant-app-icon.png')) {
                target.src = '/assets/icons/merchant-app-icon.png?v=royal104';
              }
            }}
          />
        </div>
        {(() => {
          const dynamicShopLabel =
            [
              shopSettings?.shopName,
              shopSettings?.storeName,
              shopSettings?.name,
              storeName,
              profile?.shopName,
              (profile as any)?.storeName,
              (profile as any)?.businessName,
            ]
              .map((v) => (typeof v === 'string' ? v.trim() : ''))
              .find((v) => v.length > 0 && v !== 'العصر الحديث للأنظمة المحاسبية (MEAS)') ||
            'JAM System Pro';
          return (
            <div
              className="flex items-center min-w-0 px-2.5 sm:px-3 py-1 rounded-xl bg-gradient-to-l from-amber-400/14 via-amber-500/[0.06] to-transparent"
              title={dynamicShopLabel}
            >
              <span className="font-black text-[#F8DC7A] drop-shadow-[0_1px_6px_rgba(242,201,76,0.22)] tracking-tight text-[15px] sm:text-[17px] md:text-[19px] leading-tight truncate max-w-[140px] sm:max-w-[220px] md:max-w-[280px]">
                {dynamicShopLabel}
              </span>
            </div>
          );
        })()}

        {/* زر الإشعارات الموحد - فوري وفي المتناول دائماً */}
        <button
          id="header-btn-notifications"
          onClick={handleNotificationsClick}
          className={`${iconBtn} relative group transition-all duration-200 border cursor-pointer active:scale-95 shrink-0 select-none shadow-sm focus:outline-none ${
            isJamPanelOpen
              ? 'bg-[#DEB238] border-[#F2C94C] text-slate-950 font-black shadow-lg shadow-[#DEB238]/30'
              : 'bg-slate-900/95 border-[#E5B83B]/45 text-[#F2C94C] hover:bg-slate-800 hover:border-[#F2C94C] hover:text-[#F8DC7A] shadow-[0_0_10px_rgba(229,184,59,0.18)]'
          }`}
          title="الإشعارات والمركز الموحد للمحل والطلبيات 🔔"
        >
          <Bell size={18} className={`shrink-0 ${effectiveBellCount > 0 && !isJamPanelOpen ? "animate-bounce text-[#F2C94C]" : "text-[#F2C94C]"}`} />
          {effectiveBellCount > 0 && !isJamPanelOpen && (
            <span 
              id="header-dynamic-bell-badge"
              className="absolute -top-1.5 -left-1.5 bg-gradient-to-r from-red-600 to-rose-600 text-white text-[10px] font-black min-w-[18px] h-[18px] rounded-full flex items-center justify-center px-1 shadow-md shadow-red-500/40 animate-pulse border-2 border-slate-900 z-30"
            >
              {effectiveBellCount > 99 ? '99+' : effectiveBellCount}
            </span>
          )}
        </button>

        {/* Role Badge */}
        <div 
          className="hidden xs:flex items-center justify-center h-[20px] shrink-0"
          style={{
            ...getRoleBadgeStyle(userRole),
            borderRadius: '6px',
            padding: '2px 8px'
          }}
        >
          <span className="text-[9px] font-black tracking-wider font-mono">
            {normalizedRole}
          </span>
        </div>

        {/* 🔍 زر وشريط البحث السريع في أعلى الصفحة (Header) */}
        <button
          id="header-btn-quick-search"
          type="button"
          onClick={() => {
            if (onOpenSearch) {
              onOpenSearch();
            } else {
              window.dispatchEvent(new CustomEvent('open-command-palette'));
            }
          }}
          className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl border transition-all text-xs cursor-pointer shadow-sm select-none shrink-0 bg-slate-900/90 hover:bg-slate-800 text-slate-200 hover:text-white border-slate-700/80 hover:border-[#E5B83B]/60"
          title="البحث الشامل الفوري والتنقل السريع (Ctrl+K)"
        >
          <Search size={14} className="text-[#F2C94C] shrink-0" />
          <span className="hidden sm:inline text-[11px] font-bold text-slate-200">بحث</span>
          <kbd className="hidden md:inline-block text-[9px] font-mono px-1 py-0.5 rounded bg-black/30 border border-white/10 text-slate-400">Ctrl+K</kbd>
        </button>
      </div>

      {/* ============================================================ */}
      {/* 2. Center Section: Clock & System Dates (Exchange Rate moved to Lower Shortcuts Bar) */}
      {/* ============================================================ */}
      <div className="flex items-center justify-center gap-2 shrink-0">
        <div className="hidden xl:flex items-center gap-2.5 py-1 px-3.5 rounded-xl border bg-slate-950/75 border-slate-800 text-slate-200 shadow-inner" dir="rtl">
          <span className="font-black text-xs text-[#F2C94C]">
            🕒 {currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: 'Asia/Aden' })}
          </span>
          <span className="text-slate-600">|</span>
          <div className="flex items-center gap-2 text-[10px] text-slate-200 font-medium">
            <span>📅 {new Intl.DateTimeFormat('ar-YE', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Aden' }).format(currentTime)}</span>
            <span className="font-bold text-[#F2C94C]">🕌 {new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Aden' }).format(currentTime)}</span>
          </div>
        </div>
      </div>

      {/* ============================================================ */}
      {/* 3. Left Section: REBUILT SCROLLABLE ACTION BUTTONS BAR       */}
      {/* ============================================================ */}
      <div className="relative flex items-center min-w-0 flex-1 justify-end">
        {/* Scroll Left Quick Arrow Indicator */}
        {hasOverflow && (
          <button
            type="button"
            onClick={() => handleScrollByAmount(-180)}
            className="hidden sm:flex items-center justify-center w-6 h-9 rounded-lg transition-all duration-150 shrink-0 z-10 mx-0.5 border bg-slate-900/90 text-slate-300 border-slate-800 hover:bg-slate-800 hover:text-white shadow-sm cursor-pointer"
            title="تمرير لليسار ◀"
          >
            <ChevronRight size={14} />
          </button>
        )}

        {/* Scrollable Track Container */}
        <div 
          ref={scrollContainerRef}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={endDrag}
          onMouseLeave={endDrag}
          onClickCapture={handleCaptureClick}
          className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto overflow-y-hidden py-1 px-1 custom-header-scroll select-none touch-pan-x flex-nowrap min-w-0 cursor-grab active:cursor-grabbing"
          style={{
            scrollbarWidth: 'none',
            WebkitOverflowScrolling: 'touch'
          }}
        >
          {/* [1] ⚡ Universal Offline Sync Status Dock */}
          <OfflineSyncStatusDock profile={profile} />

          {/* [1.2] 🟢 باركود الحضور اللحظي لشاشة المالك */}
          {isOwnerOrSuperAdmin && (
            <button
              id="header-btn-dynamic-presence"
              onClick={() => setIsDynamicPresenceOpen(true)}
              className={`${iconBtn} relative bg-gradient-to-r from-emerald-500/20 via-teal-500/20 to-emerald-500/20 text-emerald-400 border-emerald-500/40 hover:border-emerald-300 hover:shadow-[0_0_12px_rgba(16,185,129,0.3)] transition-all`}
              title="🟢 باركود الحضور اللحظي للمحل (شاشة الكمبيوتر الرئيسية للمالك)"
            >
              <QrCode size={17} className="text-emerald-400 shrink-0" />
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-400 rounded-full animate-ping" />
            </button>
          )}

          {/* 📸 زر فتح الكاميرا لمسح باركود الحضور (يظهر للموظفين والعمال فقط) */}
          {isEmployee && (
            <button
              id="header-btn-worker-attendance"
              onClick={() => setIsWorkerScannerOpen(true)}
              className={`${textBtn} ${
                isCheckedInToday
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/25'
                  : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white border-emerald-400 shadow-md shadow-emerald-500/25 animate-pulse'
              }`}
              title={isCheckedInToday ? '✅ تم إثبات حضورك اليوم بنجاح (انقر لإعادة الفتح أو الفحص)' : '📸 مسح باركود شاشة المحل بالكاميرا لتأكيد الحضور'}
            >
              {isCheckedInToday ? (
                <>
                  <CheckCircle2 size={15} className="text-emerald-400" />
                  <span className="text-[11px] font-bold">حاضر اليوم ✅</span>
                </>
              ) : (
                <>
                  <Camera size={15} className="text-white" />
                  <span className="text-[11px] font-bold">📸 مسح باركود الحضور</span>
                </>
              )}
            </button>
          )}

          {/* [1.5] 🤖 ✨ المحاسب الذكي - AI Smart Accountant Quick Control Button */}
          <button
            id="header-btn-smart-accountant"
            onClick={() => {
              if (onOpenSmartAccountant) {
                onOpenSmartAccountant();
              } else {
                window.dispatchEvent(new CustomEvent('open-smart-ai-accountant'));
              }
            }}
            className={`${iconBtn} relative overflow-hidden bg-gradient-to-r from-[#E5B83B]/20 via-[#F2C94C]/25 to-[#E5B83B]/20 text-[#F2C94C] border-[#E5B83B]/50 hover:border-[#F2C94C] hover:shadow-[0_0_15px_rgba(242,201,76,0.35)] active:scale-95 group transition-all shrink-0`}
            title="المحاسب الذكي والمدير المالي الفوري (Google Gemini AI Pro) 🤖✨"
          >
            <Bot size={18} className="text-[#F2C94C] shrink-0 group-hover:scale-110 group-hover:rotate-6 transition-transform" />
            <Sparkles size={11} className="text-[#F8DC7A] absolute top-1 left-1 animate-pulse" />
          </button>

          {/* [3] 🖥️ Fullscreen Toggle Button (زر ملء الشاشة بدون نص وبحجم مناسب) */}
          <button
            id="header-btn-fullscreen"
            onClick={toggleFullscreen}
            className={`${iconBtn} bg-slate-900/90 border-slate-800 text-sky-400 hover:bg-slate-800 hover:border-sky-500/40`}
            title={isFullscreen ? 'تصغير الشاشة 🗗' : 'ملء الشاشة 🗖'}
          >
            {isFullscreen ? (
              <Minimize2 size={17} className="shrink-0 text-sky-400" />
            ) : (
              <Maximize2 size={17} className="shrink-0 text-sky-400" />
            )}
          </button>

          {/* [4] ☀️/🌙 Per-User Theme Mode Switcher (Standard White <-> Luxury Dark) */}
          {onToggleTheme && (
            <button
              id="header-btn-theme-toggle"
              onClick={onToggleTheme}
              className={`${iconBtn} ${
                isDark 
                  ? 'bg-slate-900/90 border-slate-800 text-[#F2C94C] hover:bg-slate-800 hover:border-[#F2C94C]/50 hover:text-[#F8DC7A]' 
                  : 'bg-[#F2C94C]/20 border-[#F2C94C] text-[#F8DC7A] hover:bg-[#F2C94C]/30'
              }`}
              title={isDark ? 'التحويل إلى الثيم العادي الأبيض (صفحات وفواتير بيضاء) ☀️' : 'التحويل إلى الثيم الداكن الفاخر 🌙'}
            >
              {isDark ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          )}

          {/* [5] 🔒 Shift / Daily Register Close Button (بدون نص مكرر) */}
          {onOpenDailyShiftClose && (
            <button
              id="header-btn-daily-shift"
              onClick={onOpenDailyShiftClose}
              className={`${iconBtn} bg-[#E5B83B]/15 text-[#F2C94C] border-[#E5B83B]/35 hover:bg-[#E5B83B]/25 hover:border-[#F2C94C]/60`}
              title="إغلاق اليومية والوردية وتسليم الصندوق 🔒"
            >
              <Lock size={17} className="text-[#F2C94C] shrink-0" />
            </button>
          )}

          {/* [7] 🔑 B2B Key Generator Trigger (بدون نص مكرر) */}
          {onOpenKeyGen && (
            <button
              id="header-btn-key-gen"
              onClick={onOpenKeyGen}
              className={`${iconBtn} bg-gradient-to-r from-[#E5B83B]/20 via-[#DEB238]/15 to-[#E5B83B]/20 border-[#E5B83B]/45 text-[#F2C94C] hover:border-[#F2C94C]`}
              title="توليد وتجديد مفاتيح الارتباط بين التجار (B2B Linkage Keys) 🔑"
            >
              <KeyRound size={17} className="text-[#F2C94C] shrink-0" />
            </button>
          )}

          {/* [8] 👁️ Toggle Floating Action Dock Trigger */}
          <button
            id="header-btn-floating-dock"
            onClick={() => {
              window.dispatchEvent(new CustomEvent('toggle-jam-floating-dock'));
            }}
            className={`${iconBtn} bg-slate-900/90 border-slate-800 text-[#F2C94C] hover:bg-slate-800 hover:border-[#E5B83B]/50`}
            title="إظهار / إخفاء الأزرار العائمة ومسرع المنظومة 👁️"
          >
            <Layers size={17} />
          </button>

          {/* [9] 🔄 Refresh & Cloud Data Sync Trigger */}
          <button
            id="header-btn-sync"
            onClick={handleLocalSync}
            className={`${iconBtn} bg-slate-900/90 border-slate-800 text-teal-400 hover:bg-slate-800 hover:border-teal-500/50`}
            title="مزامنة وتحديث البيانات السحابية 🔄"
          >
            <RefreshCw size={17} className={isSyncing ? 'animate-spin' : ''} />
          </button>

          {/* [10] 🧺 Sales & Orders Basket Drawer Trigger */}
          <button
            id="header-btn-orders-drawer"
            onClick={onToggleOrdersDrawer}
            className={`relative ${iconBtn} ${
              isOrdersDrawerOpen
                ? 'bg-[#DEB238] border-[#F2C94C] text-slate-950 font-bold shadow-md'
                : 'bg-slate-900/90 border-slate-800 text-[#F2C94C] hover:bg-slate-800 hover:border-[#E5B83B]/50'
            }`}
            title="سلة المبيعات والطلبيات الجارية"
          >
            <ShoppingBasket size={17} />
            {pendingOrdersCount > 0 && (
              <span className="absolute -top-1 -left-1 bg-[#F2C94C] text-slate-950 text-[9px] font-black min-w-[16px] h-4 rounded-full flex items-center justify-center px-1 shadow-md">
                {pendingOrdersCount}
              </span>
            )}
          </button>

          {/* [12] ℹ️ System Info / Overview Modal Trigger */}
          <button
            id="header-btn-about-system"
            onClick={() => setIsAboutModalOpen(true)}
            className={`${iconBtn} bg-[#E5B83B]/15 border-[#E5B83B]/45 text-[#F2C94C] hover:bg-[#E5B83B]/25 hover:border-[#F2C94C] shadow-[0_0_10px_rgba(242,201,76,0.15)]`}
            title="وصف النظام والمنظومة الذكية ℹ️"
          >
            <Info size={16} className="text-[#F2C94C]" />
          </button>

          {/* [13] 🚪 Official Logout Trigger */}
          {onLogout && (
            <button
              id="header-btn-logout"
              onClick={onLogout}
              className={`${iconBtn} bg-slate-900/90 border-slate-800 text-rose-400 hover:bg-rose-950/30 hover:border-rose-500/50 hover:text-rose-300`}
              title="تسجيل الخروج الرسمي 🚪"
            >
              <LogOut size={16} />
            </button>
          )}
        </div>

        {/* Scroll Right Quick Arrow Indicator */}
        {hasOverflow && (
          <button
            type="button"
            onClick={() => handleScrollByAmount(180)}
            className="hidden sm:flex items-center justify-center w-6 h-9 rounded-lg transition-all duration-150 shrink-0 z-10 mx-0.5 border bg-slate-900/90 text-slate-300 border-slate-800 hover:bg-slate-800 hover:text-white shadow-sm cursor-pointer"
            title="تمرير لليمين ▶"
          >
            <ChevronLeft size={14} />
          </button>
        )}
      </div>

      {/* ============================================================ */}
      {/* 4. Floating Hardware Toast Notification Pill                  */}
      {/* ============================================================ */}
      {hardwareToast && (
        <div 
          id="hardware-status-toast"
          className="absolute top-[calc(100%+8px)] left-4 z-[300] bg-slate-950/95 border border-amber-500/40 text-white rounded-2xl p-3 shadow-2xl flex items-center gap-3 backdrop-blur-md animate-in fade-in duration-150"
        >
          <div className={`p-2 rounded-xl text-slate-950 font-black ${
            hardwareToast.type === 'bt' ? 'bg-indigo-400' :
            hardwareToast.type === 'wifi' ? 'bg-emerald-400' : 'bg-amber-400'
          }`}>
            {hardwareToast.type === 'bt' ? <Bluetooth size={16} /> :
             hardwareToast.type === 'wifi' ? <Wifi size={16} /> : <Bell size={16} />}
          </div>
          <div className="text-right">
            <div className="text-xs font-black text-amber-300">{hardwareToast.title}</div>
            <div className="text-[11px] text-zinc-300 font-medium">{hardwareToast.desc}</div>
          </div>
          <button 
            onClick={() => setHardwareToast(null)} 
            className="text-zinc-500 hover:text-white p-1 text-xs cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* ============================================================ */}
      {/* 5. About System Modal Component                               */}
      {/* ============================================================ */}
      <AboutSystemModal
        isOpen={isAboutModalOpen}
        onClose={() => setIsAboutModalOpen(false)}
        isDark={isDark}
        currentStoreName={storeName}
      />


      {/* ============================================================ */}
      {/* 7. Dynamic Presence Modal (Owner Kiosk Rolling OTP)          */}
      {/* ============================================================ */}
      <DynamicPresenceModal
        isOpen={isDynamicPresenceOpen}
        onClose={() => setIsDynamicPresenceOpen(false)}
        profile={profile}
        shopId={currentShopId}
        shopName={storeName}
      />

      {/* ============================================================ */}
      {/* 8. Worker Attendance Scanner Modal (Selfie & Rolling QR)     */}
      {/* ============================================================ */}
      <WorkerAttendanceScannerModal
        isOpen={isWorkerScannerOpen}
        onClose={() => setIsWorkerScannerOpen(false)}
        profile={profile}
        shopId={currentShopId}
        shopName={storeName}
        onSuccess={() => {
          setIsCheckedInToday(true);
        }}
      />
    </header>
  );
};
